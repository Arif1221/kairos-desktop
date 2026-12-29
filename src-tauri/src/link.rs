// A tapped Listen together invite: Windows starts Kairos with the link as its argument (the installer registers "kairos-together").

use std::sync::Mutex;
use tauri::{AppHandle, Emitter, Manager, State};

/// The link the window hasn't taken yet.
#[derive(Default)]
pub struct Link(Mutex<Option<String>>);

pub fn keep(app: &AppHandle, args: impl Iterator<Item = String>) {
    if let Some(link) = args.skip(1).find(|a| a.starts_with("kairos-together:") && a.len() < 200) {
        *app.state::<Link>().0.lock().unwrap() = Some(link);
        let _ = app.emit_to("main", "link", ());
    }
}

/// Kairos was started while it was already open: bring that window up instead of a second one.
#[cfg(not(debug_assertions))]
pub fn again(app: &AppHandle, args: Vec<String>, _folder: String) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.unminimize();
        let _ = window.set_focus();
    }
    keep(app, args.into_iter());
}

#[tauri::command]
pub fn link_take(link: State<Link>) -> Option<String> {
    link.0.lock().unwrap().take()
}
