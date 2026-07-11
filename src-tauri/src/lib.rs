use tauri::{Emitter, RunEvent};

/// Emit a file path to the frontend so it can load the file.
/// The event is emitted with a small delay to ensure the webview is ready.
fn emit_open_file(handle: &tauri::AppHandle, path: String) {
  let handle = handle.clone();
  std::thread::spawn(move || {
    std::thread::sleep(std::time::Duration::from_millis(500));
    let _ = handle.emit("tauri://open-file", path);
  });
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
  tauri::Builder::default()
    .plugin(tauri_plugin_dialog::init())
    .plugin(tauri_plugin_fs::init())
    .plugin(tauri_plugin_shell::init())
    .plugin(tauri_plugin_http::init())
    .setup(|app| {
      if cfg!(debug_assertions) {
        app.handle().plugin(
          tauri_plugin_log::Builder::default()
            .level(log::LevelFilter::Info)
            .build(),
        )?;
      }

      // On Windows/Linux, files opened by double-clicking are passed as CLI args.
      // On macOS, they come through Apple Events (handled in RunEvent::Opened below).
      let handle = app.handle().clone();
      let args: Vec<String> = std::env::args().collect();
      for arg in args.iter().skip(1) {
        if !arg.starts_with('-') {
          emit_open_file(&handle, arg.clone());
        }
      }

      Ok(())
    })
    .build(tauri::generate_context!())
    .expect("error while building tauri application")
    .run(|app_handle, event| {
      // macOS: files opened via double-click come through as Apple Events,
      // surfaced by Tauri as RunEvent::Opened with file:// URLs.
      if let RunEvent::Opened { urls } = event {
        for url in urls {
          if let Ok(path) = url.to_file_path() {
            let path_str = path.to_string_lossy().to_string();
            emit_open_file(app_handle, path_str);
          }
        }
      }
    });
}
