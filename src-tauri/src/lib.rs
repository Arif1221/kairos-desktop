mod backup;
mod clock;
mod files;
mod link;
mod local;
mod offline;
mod place;
mod remote;
mod stream;
mod taskbar;
mod update;
mod widget;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let app = tauri::Builder::default();
    // One Kairos at a time, first of all plugins. A development build may run beside the installed one.
    #[cfg(not(debug_assertions))]
    let app = app.plugin(tauri_plugin_single_instance::init(link::again));
    app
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
        .manage(remote::Remote::default())
        .manage(link::Link::default())
        .setup(|app| {
            link::keep(app.handle(), std::env::args());
            Ok(place::restore(app)?)
        })
        .invoke_handler(tauri::generate_handler![
            stream::stream_register,
            stream::stream_forget,
            clock::clock_offset,
            link::link_take,
            remote::remote_find,
            remote::remote_connect,
            remote::remote_send,
            remote::remote_close,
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
