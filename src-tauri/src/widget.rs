//! The small player on the desktop: a second window without a frame or a taskbar button.

use tauri::{AppHandle, Manager, PhysicalPosition, WebviewUrl, WebviewWindowBuilder};

const LABEL: &str = "widget";
const SIZE: (f64, f64) = (372.0, 124.0);

/// Opens it where it was last (in screen pixels), or in the bottom right corner.
/// Async on purpose: on Windows, a window made in a plain command hangs the app.
#[tauri::command]
pub async fn widget_open(app: AppHandle, top: bool, at: Option<(i32, i32)>) -> Result<(), String> {
    if let Some(w) = app.get_webview_window(LABEL) {
        return w.show().map_err(|e| e.to_string());
    }
    let w = WebviewWindowBuilder::new(&app, LABEL, WebviewUrl::App("widget.html".into()))
        .title("Kairos widget")
        .inner_size(SIZE.0, SIZE.1)
        .resizable(false)
        .maximizable(false)
        .decorations(false)
        .transparent(true)
        .shadow(false)
        .skip_taskbar(true)
        .always_on_top(top)
        .focused(false)
        .visible(false)
        .build()
        .map_err(|e| e.to_string())?;
    let place = || -> tauri::Result<()> {
        let size = w.outer_size()?;
        // A screen it was on may be gone: then it starts in the corner again.
        let seen = at.filter(|&(x, y)| {
            let middle = (x + size.width as i32 / 2, y + size.height as i32 / 2);
            w.available_monitors().is_ok_and(|all| {
                all.iter().any(|m| {
                    let (p, s) = (m.position(), m.size());
                    middle.0 >= p.x && middle.0 < p.x + s.width as i32 && middle.1 >= p.y && middle.1 < p.y + s.height as i32
                })
            })
        });
        let to = match (seen, w.primary_monitor()?) {
            (Some((x, y)), _) => PhysicalPosition::new(x, y),
            (None, Some(m)) => {
                let area = m.work_area();
                let gap = (16.0 * m.scale_factor()) as i32;
                PhysicalPosition::new(
                    area.position.x + area.size.width as i32 - size.width as i32 - gap,
                    area.position.y + area.size.height as i32 - size.height as i32 - gap,
                )
            }
            _ => return Ok(()),
        };
        w.set_position(to)
    };
    let _ = place(); // wherever Windows put it is fine too
    w.show().map_err(|e| e.to_string())
}

#[tauri::command]
pub fn widget_top(app: AppHandle, top: bool) {
    if let Some(w) = app.get_webview_window(LABEL) {
        let _ = w.set_always_on_top(top);
    }
}

#[tauri::command]
pub fn widget_close(app: AppHandle) {
    if let Some(w) = app.get_webview_window(LABEL) {
        let _ = w.close();
    }
}
