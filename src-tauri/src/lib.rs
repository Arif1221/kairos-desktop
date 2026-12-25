mod backup;
mod files;
mod local;
mod offline;
mod place;
mod stream;
mod taskbar;
mod update;
mod widget;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        // fetch() for the webview that runs in Rust, so YouTube's API isn't blocked by CORS.
        .plugin(tauri_plugin_http::init())
        // Save and Open dialogs for backups.
        .plugin(tauri_plugin_dialog::init())
        // Opens the release page in the browser when an update is out.
        .plugin(tauri_plugin_opener::init())
        .manage(stream::Streams::default())
        .manage(files::Files::default())
        .manage(local::Library::default())
        .manage(update::Updater::default())
        .manage(place::Last::default())
        .setup(|app| Ok(place::restore(app)?))
        .invoke_handler(tauri::generate_handler![
            stream::stream_register,
            stream::stream_forget,
            backup::backup_write,
            backup::backup_read,
            backup::backup_auto,
            backup::backup_list,
            files::dl_fetch,
            files::dl_from_cache,
            files::dl_size,
            files::dl_read,
            files::dl_create,
            files::dl_write,
            files::dl_finish,
            files::dl_abort,
            files::dl_folder,
            files::dl_show,
            offline::offline_save,
            offline::offline_list,
            offline::offline_remove,
            offline::offline_clear_cache,
            local::local_scan,
            update::update_download,
            update::update_install,
            taskbar::taskbar_state,
            widget::widget_open,
            widget::widget_size,
            widget::widget_top,
            widget::widget_close
        ])
        // The <audio> element plays from stream://<videoId>; Rust fetches the bytes.
        .register_asynchronous_uri_scheme_protocol("stream", stream::protocol)
        // Closing Kairos closes the desktop widget too; on its own it would keep the app running unseen.
        .on_window_event(|window, event| {
            if window.label() != "main" {
                return;
            }
            place::on_event(window, event);
            if matches!(event, tauri::WindowEvent::Destroyed) {
                tauri::Manager::app_handle(window).exit(0);
            }
        })
        .run(tauri::generate_context!())
        .expect("error while running Kairos Music");
}
