//! Previous, Play/Pause and Next under the preview Windows shows when you point at the taskbar button.
//! Windows draws the buttons and tells the main window when one is clicked; the page does the rest.

use tauri::WebviewWindow;

/// Shows Play or Pause, and greys the buttons out while there's no song.
#[tauri::command]
pub fn taskbar_state(window: WebviewWindow, playing: bool, song: bool) {
    if window.label() != "main" {
        return;
    }
    let w = window.clone();
    // The taskbar may only be spoken to from the thread that owns the window.
    let _ = window.run_on_main_thread(move || imp::show(&w, playing, song));
}

#[cfg(not(windows))]
mod imp {
    pub fn show(_: &tauri::WebviewWindow, _: bool, _: bool) {}
}

#[cfg(windows)]
mod imp {
    use std::cell::RefCell;
    use tauri::{Emitter, WebviewWindow};
    use windows::core::w;
    use windows::Win32::Foundation::{ERROR_SUCCESS, HWND, LPARAM, LRESULT, WPARAM};
    use windows::Win32::System::Com::{CoCreateInstance, CLSCTX_INPROC_SERVER};
    use windows::Win32::System::Registry::{RegGetValueW, HKEY_CURRENT_USER, RRF_RT_REG_DWORD};
    use windows::Win32::UI::Shell::{
        DefSubclassProc, ITaskbarList3, SetWindowSubclass, TaskbarList, THBF_DISABLED, THBF_ENABLED, THBN_CLICKED,
        THB_FLAGS, THB_ICON, THB_TOOLTIP, THUMBBUTTON,
    };
    use windows::Win32::UI::WindowsAndMessaging::{
        CreateIcon, GetSystemMetrics, RegisterWindowMessageW, HICON, SM_CXSMICON, WM_COMMAND, WM_SETTINGCHANGE,
    };

    const PREV: u32 = 1;
    const TOGGLE: u32 = 2;
    const NEXT: u32 = 3;

    struct Bar {
        window: WebviewWindow,
        list: ITaskbarList3,
        created: u32, // the message Windows sends when the taskbar button is there, also after Explorer restarts
        added: bool,
        playing: bool,
        song: bool,
        light: bool,
        icons: [HICON; 4], // previous, play, pause, next
    }

    thread_local!(static BAR: RefCell<Option<Bar>> = const { RefCell::new(None) });

    pub fn show(window: &WebviewWindow, playing: bool, song: bool) {
        BAR.with_borrow_mut(|bar| {
            if bar.is_none() {
                *bar = start(window);
            }
            if let Some(b) = bar {
                (b.playing, b.song) = (playing, song);
                b.draw();
            }
        });
    }

    fn start(window: &WebviewWindow) -> Option<Bar> {
        let hwnd = window.hwnd().ok()?;
        unsafe {
            let list: ITaskbarList3 = CoCreateInstance(&TaskbarList, None, CLSCTX_INPROC_SERVER).ok()?;
            list.HrInit().ok()?;
            let created = RegisterWindowMessageW(w!("TaskbarButtonCreated"));
            if !SetWindowSubclass(hwnd, Some(proc), 1, 0).as_bool() {
                return None;
            }
            let light = light_taskbar();
            Some(Bar { window: window.clone(), list, created, added: false, playing: false, song: false, light, icons: icons(light) })
        }
    }

    impl Bar {
        fn draw(&mut self) {
            let Ok(hwnd) = self.window.hwnd() else { return };
            let flags = if self.song { THBF_ENABLED } else { THBF_DISABLED };
            let middle = if self.playing { (self.icons[2], "Pause") } else { (self.icons[1], "Play") };
            let buttons = [(PREV, self.icons[0], "Previous"), (TOGGLE, middle.0, middle.1), (NEXT, self.icons[3], "Next")].map(|(id, icon, tip)| {
                let mut b = THUMBBUTTON { dwMask: THB_ICON | THB_TOOLTIP | THB_FLAGS, iId: id, hIcon: icon, dwFlags: flags, ..Default::default() };
                for (to, from) in b.szTip.iter_mut().zip(tip.encode_utf16()) {
                    *to = from;
                }
                b
            });
            // Windows takes the buttons once per taskbar button; after that they can only be changed.
            unsafe {
                if self.added {
                    let _ = self.list.ThumbBarUpdateButtons(hwnd, &buttons);
                } else {
                    self.added = self.list.ThumbBarAddButtons(hwnd, &buttons).is_ok();
                }
            }
        }
    }

    unsafe extern "system" fn proc(hwnd: HWND, msg: u32, wp: WPARAM, lp: LPARAM, _: usize, _: usize) -> LRESULT {
        // try_borrow: Windows can call back in here while a call of ours to the taskbar is still running.
        BAR.with(|cell| {
            let Ok(mut bar) = cell.try_borrow_mut() else { return };
            let Some(b) = bar.as_mut() else { return };
            if msg == b.created {
                b.added = false;
                b.draw();
            } else if msg == WM_COMMAND && (wp.0 >> 16) as u32 & 0xffff == THBN_CLICKED {
                let what = match wp.0 as u32 & 0xffff {
                    PREV => "prev",
                    TOGGLE => "toggle",
                    NEXT => "next",
                    _ => return,
                };
                let _ = b.window.emit_to("main", "taskbar", what);
            } else if msg == WM_SETTINGCHANGE && light_taskbar() != b.light {
                b.light = !b.light;
                b.icons = icons(b.light); // the few old ones are small and this happens rarely
                b.draw();
            }
        });
        unsafe { DefSubclassProc(hwnd, msg, wp, lp) }
    }

    /// The taskbar has its own light or dark setting, apart from the one for apps.
    fn light_taskbar() -> bool {
        let mut on = 0u32;
        let mut size = 4u32;
        let got = unsafe {
            RegGetValueW(
                HKEY_CURRENT_USER,
                w!("Software\\Microsoft\\Windows\\CurrentVersion\\Themes\\Personalize"),
                w!("SystemUsesLightTheme"),
                RRF_RT_REG_DWORD,
                None,
                Some((&raw mut on).cast()),
                Some(&mut size),
            )
        };
        got == ERROR_SUCCESS && on == 1
    }

    fn icons(light: bool) -> [HICON; 4] {
        let size = unsafe { GetSystemMetrics(SM_CXSMICON) }.clamp(16, 64);
        let ink = if light { 30 } else { 255 };
        super::SHAPES.map(|shape| {
            let px = super::paint(size as usize, ink, shape);
            let mask = vec![0u8; (size * size) as usize]; // the picture has its own see-through parts
            unsafe { CreateIcon(None, size, size, 1, 32, mask.as_ptr(), px.as_ptr()) }.unwrap_or_default()
        })
    }

}

/// Whether a point (0 to 1, from the top left) is inside the picture.
type Shape = fn(f32, f32) -> bool;

fn right(x: f32, y: f32, from: f32, to: f32) -> bool {
    x >= from && x <= to && (y - 0.5).abs() <= 0.36 * (to - x) / (to - from)
}
fn next(x: f32, y: f32) -> bool {
    right(x, y, 0.16, 0.7) || ((0.72..=0.84).contains(&x) && (y - 0.5).abs() <= 0.34)
}

#[cfg_attr(not(windows), allow(dead_code))]
const SHAPES: [Shape; 4] = [
    |x, y| next(1.0 - x, y),
    |x, y| right(x, y, 0.22, 0.86),
    |x, y| ((0.22..=0.41).contains(&x) || (0.59..=0.78).contains(&x)) && (y - 0.5).abs() <= 0.34,
    next,
];

/// Draws a shape as blue, green, red, alpha bytes, with smooth edges.
#[cfg_attr(not(windows), allow(dead_code))]
fn paint(size: usize, ink: u8, inside: Shape) -> Vec<u8> {
    const FINE: usize = 4;
    let mut px = Vec::with_capacity(size * size * 4);
    for y in 0..size {
        for x in 0..size {
            let at = |i: usize, k: usize| (i as f32 + (k as f32 + 0.5) / FINE as f32) / size as f32;
            let hits = (0..FINE * FINE).filter(|k| inside(at(x, k % FINE), at(y, k / FINE))).count();
            px.extend([ink, ink, ink, (hits * 255 / (FINE * FINE)) as u8]);
        }
    }
    px
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn icons_are_drawn_the_right_way_round() {
        let alpha = |shape: Shape, x: usize, y: usize| paint(16, 255, shape)[(y * 16 + x) * 4 + 3];
        let [prev, play, pause, next] = SHAPES;
        assert_eq!((alpha(play, 5, 8), alpha(play, 0, 0)), (255, 0));
        assert_eq!((alpha(pause, 4, 8), alpha(pause, 7, 8)), (255, 0));
        // The upright bar is on the right for next and on the left for previous.
        assert!(alpha(next, 12, 4) > 128 && alpha(next, 3, 1) == 0);
        assert!(alpha(prev, 3, 4) > 128 && alpha(prev, 12, 1) == 0);
    }
}
