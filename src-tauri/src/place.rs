//! The main window opens where you left it, and the page is told when nobody can see the window (src/lib/unseen.ts).
//! (Full screen is remembered by the page: `useFull` in src/ui/nav.ts.)

use std::{fs, path::PathBuf, sync::Mutex, time::Duration};
use tauri::{App, AppHandle, Emitter, Manager, WebviewWindow, Window, WindowEvent};

/// Left, top, right, bottom of the window when it isn't maximised, and whether it is.
type Place = (i32, i32, i32, i32, bool);

#[derive(Default)]
pub struct Last(Mutex<Option<Place>>);

fn file(app: &AppHandle) -> Option<PathBuf> {
    app.path().app_data_dir().ok().map(|d| d.join("window.json"))
}

fn parse(text: &str) -> Option<Place> {
    serde_json::from_str(text).ok().filter(|&(l, t, r, b, _): &Place| r > l && b > t)
}

/// The window starts hidden (tauri.conf.json), so it is never seen jumping to its place.
pub fn restore(app: &App) -> tauri::Result<()> {
    let Some(w) = app.get_webview_window("main") else { return Ok(()) };
    if let Some(p) = file(app.handle()).and_then(|f| fs::read_to_string(f).ok()).and_then(|s| parse(&s)) {
        imp::put(&w, p);
        if p.4 {
            w.maximize()?;
        }
    }
    // The normal Interface size (ZOOM in App.tsx), before anything shows, so the opening never shrinks.
    w.set_zoom(0.9)?;
    w.show()?;
    w.set_focus()?;
    // Windows doesn't tell when another window comes to lie over this one.
    std::thread::spawn(move || {
        let (mut was, mut looks) = (false, 0u32);
        loop {
            std::thread::sleep(Duration::from_millis(250));
            let now = imp::unseen(&w);
            if now != was {
                let _ = w.emit_to("main", "unseen", now);
                was = now;
            }
            // Unseen for half a minute: the web view gives back what it can do without. Going to another window and back stays quick.
            let long = looks >= 120;
            looks = if now { looks.saturating_add(1) } else { 0 };
            if long != (looks >= 120) {
                imp::spare(&w, !long);
            }
        }
    });
    Ok(())
}

pub fn on_event(window: &Window, event: &WindowEvent) {
    match event {
        WindowEvent::Moved(_) | WindowEvent::Resized(_) => {
            let Some(w) = window.get_webview_window("main") else { return };
            // Hidden: still opening. Full screen isn't a place to come back to.
            if w.is_visible().unwrap_or(false) && !w.is_fullscreen().unwrap_or(true) {
                if let Some(p) = imp::get(&w) {
                    *window.state::<Last>().0.lock().unwrap() = Some(p);
                }
            }
        }
        // Back at once, not at the next look.
        WindowEvent::Focused(true) => {
            let _ = window.emit_to("main", "unseen", false);
        }
        // Also when you go to another window: Windows doesn't ask an app to close when it shuts down in a hurry.
        WindowEvent::CloseRequested { .. } | WindowEvent::Focused(false) => {
            let last = *window.state::<Last>().0.lock().unwrap();
            if let (Some(p), Some(f)) = (last, file(window.app_handle())) {
                let _ = f.parent().map(fs::create_dir_all);
                let _ = fs::write(f, serde_json::to_string(&p).unwrap_or_default());
            }
        }
        _ => {}
    }
}

#[cfg(not(windows))]
mod imp {
    pub fn get(_: &tauri::WebviewWindow) -> Option<super::Place> {
        None
    }
    pub fn put(_: &tauri::WebviewWindow, _: super::Place) {}
    pub fn unseen(_: &tauri::WebviewWindow) -> bool {
        false
    }
    pub fn spare(_: &tauri::WebviewWindow, _: bool) {}
}

#[cfg(windows)]
mod imp {
    use super::{Place, WebviewWindow};
    use webview2_com::Microsoft::Web::WebView2::Win32::{
        ICoreWebView2_19, COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_LOW, COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_NORMAL,
    };
    use windows::core::Interface;
    use windows::Win32::Foundation::{HWND, RECT};
    use windows::Win32::UI::WindowsAndMessaging::{
        GetForegroundWindow, GetShellWindow, GetSystemMetrics, GetWindowLongW, GetWindowPlacement, GetWindowRect, GetWindowThreadProcessId,
        IsIconic, SetWindowPlacement, GWL_EXSTYLE, SM_CXVIRTUALSCREEN, SM_CYVIRTUALSCREEN, SM_XVIRTUALSCREEN, SM_YVIRTUALSCREEN, SW_HIDE,
        SW_SHOWMAXIMIZED, SW_SHOWMINIMIZED, WINDOWPLACEMENT, WPF_RESTORETOMAXIMIZED, WS_EX_LAYERED, WS_EX_TOPMOST,
    };

    const EMPTY: WINDOWPLACEMENT = WINDOWPLACEMENT { length: size_of::<WINDOWPLACEMENT>() as u32, ..unsafe { std::mem::zeroed() } };

    pub fn get(w: &WebviewWindow) -> Option<Place> {
        let mut p = EMPTY;
        unsafe { GetWindowPlacement(HWND(w.hwnd().ok()?.0), &mut p) }.ok()?;
        let r = p.rcNormalPosition;
        let small = p.showCmd == SW_SHOWMINIMIZED.0 as u32;
        let max = p.showCmd == SW_SHOWMAXIMIZED.0 as u32 || small && p.flags.contains(WPF_RESTORETOMAXIMIZED);
        Some((r.left, r.top, r.right, r.bottom, max))
    }

    /// Windows itself brings a place on a screen that is gone back into view.
    pub fn put(w: &WebviewWindow, (left, top, right, bottom, _): Place) {
        let Ok(h) = w.hwnd() else { return };
        let p = WINDOWPLACEMENT { showCmd: SW_HIDE.0 as u32, rcNormalPosition: RECT { left, top, right, bottom }, ..EMPTY };
        let _ = unsafe { SetWindowPlacement(HWND(h.0), &p) };
    }

    /// Asks the web view to hold little memory, or as much as it likes. Pages and sound go on; an old web view that doesn't know this leaves it.
    pub fn spare(w: &WebviewWindow, on: bool) {
        let level = if on { COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_LOW } else { COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_NORMAL };
        let _ = w.with_webview(move |view| unsafe {
            if let Ok(web) = view.controller().CoreWebView2().and_then(|c| c.cast::<ICoreWebView2_19>()) {
                let _ = web.SetMemoryUsageTargetLevel(level);
            }
        });
    }

    /// Minimised, or all of it behind the window you are using.
    /// shortcut: several windows that only cover it together don't count, look at each of them if that matters
    pub fn unseen(w: &WebviewWindow) -> bool {
        let Ok(h) = w.hwnd() else { return false };
        let h = HWND(h.0);
        unsafe {
            if IsIconic(h).as_bool() {
                return true;
            }
            let top = GetForegroundWindow();
            // What lies over everything can be see-through, like the one you cut a screenshot with.
            if top.is_invalid() || top == h || GetWindowLongW(top, GWL_EXSTYLE) as u32 & (WS_EX_LAYERED | WS_EX_TOPMOST).0 != 0 {
                return false;
            }
            // The desktop fills the screen too, but it is behind this window.
            let (mut shell, mut owner) = (0, 0);
            GetWindowThreadProcessId(GetShellWindow(), Some(&mut shell));
            GetWindowThreadProcessId(top, Some(&mut owner));
            if owner == shell {
                return false;
            }
            let (mut a, mut b) = (RECT::default(), RECT::default());
            if GetWindowRect(h, &mut a).is_err() || GetWindowRect(top, &mut b).is_err() {
                return false;
            }
            let (x, y) = (GetSystemMetrics(SM_XVIRTUALSCREEN), GetSystemMetrics(SM_YVIRTUALSCREEN));
            let (right, bottom) = (x + GetSystemMetrics(SM_CXVIRTUALSCREEN), y + GetSystemMetrics(SM_CYVIRTUALSCREEN));
            b.left <= a.left.max(x) && b.top <= a.top.max(y) && b.right >= a.right.min(right) && b.bottom >= a.bottom.min(bottom)
        }
    }
}

#[cfg(test)]
mod tests {
    use super::parse;

    #[test]
    fn reads_only_a_real_place() {
        assert_eq!(parse("[-8,20,1200,900,true]"), Some((-8, 20, 1200, 900, true)));
        assert_eq!(parse("[5,5,5,900,false]"), None);
        assert_eq!(parse(""), None);
        assert_eq!(parse("[1,2]"), None);
    }
}
