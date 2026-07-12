use tauri::{Emitter, RunEvent, menu::{MenuBuilder, SubmenuBuilder, MenuItemBuilder}};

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
    .plugin(tauri_plugin_clipboard_manager::init())
    .setup(|app| {
      // Build macOS menu bar
      let new_item = MenuItemBuilder::with_id("new", "New").accelerator("CmdOrCtrl+N").build(app)?;
      let open_item = MenuItemBuilder::with_id("open", "Open...").accelerator("CmdOrCtrl+O").build(app)?;
      let save_item = MenuItemBuilder::with_id("save", "Save").accelerator("CmdOrCtrl+S").build(app)?;
      let save_as_item = MenuItemBuilder::with_id("save_as", "Save As...").accelerator("CmdOrCtrl+Shift+S").build(app)?;
      let export_pdf_item = MenuItemBuilder::with_id("export_pdf", "Export PDF...").build(app)?;

      let file_menu = SubmenuBuilder::new(app, "File")
        .item(&new_item)
        .item(&open_item)
        .separator()
        .item(&save_item)
        .item(&save_as_item)
        .separator()
        .item(&export_pdf_item)
        .build()?;

      let toggle_sidebar_item = MenuItemBuilder::with_id("toggle_sidebar", "Toggle Sidebar").accelerator("CmdOrCtrl+\\").build(app)?;
      let toggle_source_item = MenuItemBuilder::with_id("toggle_source", "Toggle Source Mode").accelerator("CmdOrCtrl+Shift+M").build(app)?;

      let view_menu = SubmenuBuilder::new(app, "View")
        .item(&toggle_sidebar_item)
        .item(&toggle_source_item)
        .build()?;

      // Edit menu — required on macOS for Cmd+C/V/X/A/Z to work
      let edit_menu = SubmenuBuilder::new(app, "Edit")
        .undo()
        .redo()
        .separator()
        .cut()
        .copy()
        .paste()
        .separator()
        .select_all()
        .build()?;

      let ai_settings_item = MenuItemBuilder::with_id("ai_settings", "AI Settings").accelerator("CmdOrCtrl+J").build(app)?;
      let hermes_item = MenuItemBuilder::with_id("hermes", "Hermes Agent").accelerator("CmdOrCtrl+Shift+H").build(app)?;

      let tools_menu = SubmenuBuilder::new(app, "Tools")
        .item(&ai_settings_item)
        .item(&hermes_item)
        .build()?;

      let shortcuts_item = MenuItemBuilder::with_id("shortcuts", "Keyboard Shortcuts").accelerator("CmdOrCtrl+?").build(app)?;

      let help_menu = SubmenuBuilder::new(app, "Help")
        .item(&shortcuts_item)
        .build()?;

      let menu = MenuBuilder::new(app)
        .item(&file_menu)
        .item(&edit_menu)
        .item(&view_menu)
        .item(&tools_menu)
        .item(&help_menu)
        .build()?;

      app.set_menu(menu)?;

      // Handle menu events
      let handle = app.handle().clone();
      app.on_menu_event(move |_app, event| {
        match event.id().as_ref() {
          "new" => { let _ = handle.emit("menu-new", ()); },
          "open" => { let _ = handle.emit("menu-open", ()); },
          "save" => { let _ = handle.emit("menu-save", ()); },
          "save_as" => { let _ = handle.emit("menu-save-as", ()); },
          "export_pdf" => { let _ = handle.emit("menu-export-pdf", ()); },
          "toggle_sidebar" => { let _ = handle.emit("menu-toggle-sidebar", ()); },
          "toggle_source" => { let _ = handle.emit("menu-toggle-source", ()); },
          "ai_settings" => { let _ = handle.emit("menu-ai-settings", ()); },
          "hermes" => { let _ = handle.emit("menu-hermes", ()); },
          "shortcuts" => { let _ = handle.emit("menu-shortcuts", ()); },
          _ => {}
        }
      });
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
