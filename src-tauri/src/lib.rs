mod backup;
mod local;
mod offline;
mod stream;
mod update;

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
        .manage(local::Library::default())
        .manage(update::Updater::default())
        .invoke_handler(tauri::generate_handler![
            stream::stream_register,
            stream::stream_forget,
            backup::backup_write,
            backup::backup_read,
            offline::offline_save,
            offline::offline_list,
            offline::offline_remove,
            offline::offline_clear_cache,
            local::local_scan,
            update::update_download,
            update::update_install
        ])
        // The <audio> element plays from stream://<videoId>; Rust fetches the bytes.
        .register_asynchronous_uri_scheme_protocol("stream", stream::protocol)
        .run(tauri::generate_context!())
        .expect("error while running Kairos Music");
}
