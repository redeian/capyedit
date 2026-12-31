use tauri::{Emitter, EventTarget, Manager, WebviewUrl, WebviewWindowBuilder, menu::{MenuBuilder, SubmenuBuilder, MenuItemBuilder}};
#[cfg(any(target_os = "macos", target_os = "ios"))]
use tauri::RunEvent;
#[cfg(target_os = "macos")]
use tauri::{LogicalPosition, TitleBarStyle};
use std::path::{Path, PathBuf};
use std::process::Command;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
#[cfg(target_os = "macos")]
use std::time::Duration;
use tauri_plugin_fs::FsExt;

#[derive(serde::Serialize)]
struct LatexCompileOutput {
  code: i32,
  stdout: String,
  stderr: String,
}

fn validate_latex_inputs(file_path: &str, engine: &str) -> Result<(PathBuf, &'static str), String> {
  let allowed_engine = match engine {
    "xelatex" => "xelatex",
    "pdflatex" => "pdflatex",
    "lualatex" => "lualatex",
    _ => return Err(format!("Unsupported LaTeX engine: {engine}")),
  };

  if file_path.is_empty() || file_path.contains('\0') {
    return Err("Invalid LaTeX file path.".to_string());
  }

  let path = PathBuf::from(file_path);
  let ext = path
    .extension()
    .and_then(|e| e.to_str())
    .map(|e| e.to_ascii_lowercase());
  if !matches!(ext.as_deref(), Some("tex") | Some("latex")) {
    return Err("Only .tex and .latex files can be compiled.".to_string());
  }

  if path.parent().is_none() || path.file_name().is_none() {
    return Err("LaTeX file path must include a directory and filename.".to_string());
  }

  Ok((path, allowed_engine))
}

fn build_tex_search_path() -> String {
  let existing = std::env::var("PATH").unwrap_or_default();
  #[cfg(unix)]
  {
    let extra = "/Library/TeX/texbin:/usr/local/bin:/opt/homebrew/bin";
    if existing.is_empty() {
      extra.to_string()
    } else {
      format!("{extra}:{existing}")
    }
  }
  #[cfg(not(unix))]
  {
    existing
  }
}

fn find_executable_in_path(bin: &str, path_env: &str) -> Option<PathBuf> {
  for dir in std::env::split_paths(path_env) {
    let candidate = dir.join(bin);
    if candidate.is_file() {
      return Some(candidate);
    }
    #[cfg(windows)]
    {
      let candidate_exe = dir.join(format!("{bin}.exe"));
      if candidate_exe.is_file() {
        return Some(candidate_exe);
      }
    }
  }
  None
}

fn build_latex_command_args(use_latexmk: bool, engine: &str, file_name: &str) -> Vec<String> {
  let safe_file = format!("./{file_name}");
  if use_latexmk {
    let engine_flag = match engine {
      "xelatex" => "-xelatex",
      "lualatex" => "-lualatex",
      _ => "-pdf",
    };
    vec![
      engine_flag.to_string(),
      "-no-shell-escape".to_string(),
      "-interaction=nonstopmode".to_string(),
      "-halt-on-error".to_string(),
      safe_file,
    ]
  } else {
    vec![
      "-no-shell-escape".to_string(),
      "-interaction=nonstopmode".to_string(),
      "-halt-on-error".to_string(),
      safe_file,
    ]
  }
}

#[tauri::command]
async fn compile_latex(
  app: tauri::AppHandle,
  file_path: String,
  engine: String,
) -> Result<LatexCompileOutput, String> {
  let (path, allowed_engine) = validate_latex_inputs(&file_path, &engine)?;
  let dir = path
    .parent()
    .map(Path::to_path_buf)
    .ok_or_else(|| "LaTeX file has no parent directory.".to_string())?;
  let file_name = path
    .file_name()
    .map(|n| n.to_string_lossy().into_owned())
    .ok_or_else(|| "LaTeX file has no filename.".to_string())?;

  let res = tauri::async_runtime::spawn_blocking(move || -> Result<LatexCompileOutput, String> {
    let path_env = build_tex_search_path();
    let (executable, use_latexmk) = if let Some(p) = find_executable_in_path("latexmk", &path_env) {
      (p, true)
    } else if let Some(p) = find_executable_in_path(allowed_engine, &path_env) {
      (p, false)
    } else {
      return Ok(LatexCompileOutput {
        code: 127,
        stdout: String::new(),
        stderr: format!("! LaTeX compiler ({allowed_engine} / latexmk) not found in PATH."),
      });
    };

    let args = build_latex_command_args(use_latexmk, allowed_engine, &file_name);
    let output = Command::new(executable)
      .current_dir(&dir)
      .env("PATH", &path_env)
      .args(args)
      .output()
      .map_err(|e| format!("Failed to run LaTeX compiler: {e}"))?;

    Ok(LatexCompileOutput {
      code: output.status.code().unwrap_or(1),
      stdout: String::from_utf8_lossy(&output.stdout).into_owned(),
      stderr: String::from_utf8_lossy(&output.stderr).into_owned(),
    })
  })
  .await
  .map_err(|e| e.to_string())??;

  if res.code == 0 {
    let pdf_path = path.with_extension("pdf");
    allow_opened_file(&app, &pdf_path);
  }

  Ok(res)
}

static WINDOW_COUNTER: AtomicU64 = AtomicU64::new(1);
/// Tracks whether the default "main" window has been claimed by a file-open.
/// The first file opens the main window; subsequent files open new windows.
static MAIN_WINDOW_CLAIMED: AtomicBool = AtomicBool::new(false);

/// URL-encode a string for use in a query parameter.
fn url_encode(s: &str) -> String {
  let mut result = String::new();
  for byte in s.bytes() {
    match byte {
      b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => {
        result.push(byte as char);
      }
      b' ' => result.push_str("%20"),
      _ => result.push_str(&format!("%{:02X}", byte)),
    }
  }
  result
}

/// Build and show an editor webview window with macOS overlay titlebar styling.
fn build_editor_window(handle: &tauri::AppHandle, label: &str, url: WebviewUrl) {
  let builder = WebviewWindowBuilder::new(handle, label, url)
    .title("CapyEdit")
    .inner_size(1000.0, 700.0)
    .min_inner_size(600.0, 400.0)
    .resizable(true);

  #[cfg(target_os = "macos")]
  let builder = builder
    .title_bar_style(TitleBarStyle::Overlay)
    .hidden_title(true)
    .traffic_light_position(LogicalPosition::new(16.0, 20.0));

  let _ = builder.build();
}

/// Create the default blank editor window (when no file is being opened).
fn create_blank_window(handle: &tauri::AppHandle) {
  build_editor_window(handle, "main", WebviewUrl::App("index.html".into()));
}

/// Resolve a file path from CLI arguments or OS open events to an absolute path when possible.
fn resolve_open_path(path: &str) -> PathBuf {
  let candidate = Path::new(path);
  if candidate.is_absolute() {
    candidate.to_path_buf()
  } else if let Ok(cwd) = std::env::current_dir() {
    cwd.join(candidate)
  } else {
    candidate.to_path_buf()
  }
}

/// Grant runtime filesystem scope access for a file explicitly opened via CLI args or OS events.
fn allow_opened_file(handle: &tauri::AppHandle, path: &Path) {
  if let Some(scope) = handle.try_fs_scope() {
    let _ = scope.allow_file(path);
  }
  if let Some(scope) = handle.try_state::<tauri::scope::Scopes>() {
    let _ = scope.allow_file(path);
  }
}

/// Open a file in the editor. The first file claims the "main" window label.
/// Subsequent files each get their own window with a unique label.
fn open_file(handle: &tauri::AppHandle, path: String) {
  let resolved_path = resolve_open_path(&path);
  allow_opened_file(handle, &resolved_path);
  let resolved_str = resolved_path.to_string_lossy();
  let encoded = url_encode(&resolved_str);
  let url = format!("index.html?file={}", encoded);

  // Try to claim the main window label for the first file.
  if !MAIN_WINDOW_CLAIMED.swap(true, Ordering::SeqCst) {
    build_editor_window(handle, "main", WebviewUrl::App(url.into()));
    return;
  }

  // Create a new window for additional files.
  let counter = WINDOW_COUNTER.fetch_add(1, Ordering::SeqCst);
  let label = format!("editor-{}", counter);

  build_editor_window(handle, &label, WebviewUrl::App(url.into()));
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
  tauri::Builder::default()
    .plugin(tauri_plugin_dialog::init())
    .plugin(tauri_plugin_fs::init())
    .plugin(tauri_plugin_clipboard_manager::init())
    .plugin(tauri_plugin_process::init())
    .invoke_handler(tauri::generate_handler![compile_latex])
    .setup(|app| {
      #[cfg(desktop)]
      app.handle().plugin(tauri_plugin_updater::Builder::new().build())?;

      // Build macOS menu bar
      let new_item = MenuItemBuilder::with_id("new", "New").accelerator("CmdOrCtrl+N").build(app)?;
      let new_window_item = MenuItemBuilder::with_id("new_window", "New Window").accelerator("CmdOrCtrl+Shift+N").build(app)?;
      let open_item = MenuItemBuilder::with_id("open", "Open...").accelerator("CmdOrCtrl+O").build(app)?;
      let save_item = MenuItemBuilder::with_id("save", "Save").accelerator("CmdOrCtrl+S").build(app)?;
      let save_as_item = MenuItemBuilder::with_id("save_as", "Save As...").accelerator("CmdOrCtrl+Shift+S").build(app)?;
      let export_pdf_item = MenuItemBuilder::with_id("export_pdf", "Export PDF...").build(app)?;
      let export_word_item = MenuItemBuilder::with_id("export_word", "Export Word...").build(app)?;
      let export_pptx_item = MenuItemBuilder::with_id("export_pptx", "Export PowerPoint...").build(app)?;
      let close_window_item = MenuItemBuilder::with_id("close_window", "Close Window").accelerator("CmdOrCtrl+W").build(app)?;
      let quit_item = MenuItemBuilder::with_id("quit", "Quit CapyEdit").accelerator("CmdOrCtrl+Q").build(app)?;
      // Undo/redo are driven by the shared document-level history on the
      // frontend (works across WYSIWYG/source modes). Use id-based items so
      // their actions emit menu-undo / menu-redo to the focused window instead
      // of relying on macOS-only native PredefinedMenuItem undo/redo roles.
      let undo_item = MenuItemBuilder::with_id("undo", "Undo").accelerator("CmdOrCtrl+Z").build(app)?;
      let redo_item = MenuItemBuilder::with_id("redo", "Redo").accelerator("CmdOrCtrl+Shift+Z").build(app)?;

      let file_menu = SubmenuBuilder::new(app, "File")
        .item(&new_item)
        .item(&new_window_item)
        .item(&open_item)
        .separator()
        .item(&save_item)
        .item(&save_as_item)
        .separator()
        .item(&export_pdf_item)
        .item(&export_word_item)
        .item(&export_pptx_item)
        .separator()
        .item(&close_window_item)
        .item(&quit_item)
        .build()?;

      let toggle_sidebar_item = MenuItemBuilder::with_id("toggle_sidebar", "Toggle Sidebar").accelerator("CmdOrCtrl+E").build(app)?;
      let toggle_source_item = MenuItemBuilder::with_id("toggle_source", "Toggle Source Mode").accelerator("CmdOrCtrl+Shift+M").build(app)?;

      let present_item = MenuItemBuilder::with_id("present", "Present").accelerator("CmdOrCtrl+Shift+P").build(app)?;

      let view_menu = SubmenuBuilder::new(app, "View")
        .item(&toggle_sidebar_item)
        .item(&toggle_source_item)
        .separator()
        .item(&present_item)
        .build()?;

      // Edit menu — required on macOS for Cmd+C/V/X/A/Z to work
      let edit_menu = SubmenuBuilder::new(app, "Edit")
        .item(&undo_item)
        .item(&redo_item)
        .separator()
        .cut()
        .copy()
        .paste()
        .separator()
        .select_all()
        .build()?;

      let ai_settings_item = MenuItemBuilder::with_id("ai_settings", "AI Settings").accelerator("CmdOrCtrl+J").build(app)?;
      let cleanup_images_item = MenuItemBuilder::with_id("cleanup_images", "Clean Up Unused Images").build(app)?;

      let tools_menu = SubmenuBuilder::new(app, "Tools")
        .item(&ai_settings_item)
        .separator()
        .item(&cleanup_images_item)
        .build()?;

      let shortcuts_item = MenuItemBuilder::with_id("shortcuts", "Keyboard Shortcuts").accelerator("CmdOrCtrl+?").build(app)?;
      let about_item = MenuItemBuilder::with_id("about", "About CapyEdit").build(app)?;
      let check_updates_item = MenuItemBuilder::with_id("check_updates", "Check for Updates...").build(app)?;

      let help_menu = SubmenuBuilder::new(app, "Help")
        .item(&shortcuts_item)
        .separator()
        .item(&about_item)
        .item(&check_updates_item)
        .build()?;

      let menu = MenuBuilder::new(app)
        .item(&file_menu)
        .item(&edit_menu)
        .item(&view_menu)
        .item(&tools_menu)
        .item(&help_menu)
        .build()?;

      app.set_menu(menu)?;

      // Handle menu events.
      //
      // IMPORTANT: Most menu actions must be scoped to the **focused window only**.
      // Using `handle.emit()` broadcasts to ALL windows — so clicking "Save" would
      // save every open document simultaneously, and "Close Window" would close
      // every window at once. Instead, we emit to the focused window's webview.
      // Only "quit" remains global (it closes all windows).
      //
      // On the frontend, listeners use `getCurrentWebviewWindow().listen()` which
      // only receives events targeted to that window — providing defense in depth.
      let handle = app.handle().clone();
      app.on_menu_event(move |app_handle, event| {
        // Get the label of the focused window (if any)
        let focused_label = app_handle
          .webview_windows()
          .into_iter()
          .find_map(|(label, w)| match w.is_focused() {
            Ok(true) => Some(label),
            _ => None,
          });

        match event.id().as_ref() {
          // "quit" is the only action that should affect ALL windows
          "quit" => { let _ = handle.emit("menu-quit", ()); },
          // All other actions target the focused window only
          "new" => {
            if let Some(ref label) = focused_label {
              let _ = app_handle.emit_to(EventTarget::webview_window(label), "menu-new", ());
            }
          },
          "new_window" => {
            if let Some(ref label) = focused_label {
              let _ = app_handle.emit_to(EventTarget::webview_window(label), "menu-new-window", ());
            }
          },
          "open" => {
            if let Some(ref label) = focused_label {
              let _ = app_handle.emit_to(EventTarget::webview_window(label), "menu-open", ());
            }
          },
          "save" => {
            if let Some(ref label) = focused_label {
              let _ = app_handle.emit_to(EventTarget::webview_window(label), "menu-save", ());
            }
          },
          "save_as" => {
            if let Some(ref label) = focused_label {
              let _ = app_handle.emit_to(EventTarget::webview_window(label), "menu-save-as", ());
            }
          },
          "undo" => {
            if let Some(ref label) = focused_label {
              let _ = app_handle.emit_to(EventTarget::webview_window(label), "menu-undo", ());
            }
          },
          "redo" => {
            if let Some(ref label) = focused_label {
              let _ = app_handle.emit_to(EventTarget::webview_window(label), "menu-redo", ());
            }
          },
          "export_pdf" => {
            if let Some(ref label) = focused_label {
              let _ = app_handle.emit_to(EventTarget::webview_window(label), "menu-export-pdf", ());
            }
          },
          "export_word" => {
            if let Some(ref label) = focused_label {
              let _ = app_handle.emit_to(EventTarget::webview_window(label), "menu-export-word", ());
            }
          },
          "export_pptx" => {
            if let Some(ref label) = focused_label {
              let _ = app_handle.emit_to(EventTarget::webview_window(label), "menu-export-pptx", ());
            }
          },
          "close_window" => {
            if let Some(ref label) = focused_label {
              let _ = app_handle.emit_to(EventTarget::webview_window(label), "menu-close-window", ());
            }
          },
          "toggle_sidebar" => {
            if let Some(ref label) = focused_label {
              let _ = app_handle.emit_to(EventTarget::webview_window(label), "menu-toggle-sidebar", ());
            }
          },
          "toggle_source" => {
            if let Some(ref label) = focused_label {
              let _ = app_handle.emit_to(EventTarget::webview_window(label), "menu-toggle-source", ());
            }
          },
          "ai_settings" => {
            if let Some(ref label) = focused_label {
              let _ = app_handle.emit_to(EventTarget::webview_window(label), "menu-ai-settings", ());
            }
          },
          "cleanup_images" => {
            if let Some(ref label) = focused_label {
              let _ = app_handle.emit_to(EventTarget::webview_window(label), "menu-cleanup-images", ());
            }
          },
          "shortcuts" => {
            if let Some(ref label) = focused_label {
              let _ = app_handle.emit_to(EventTarget::webview_window(label), "menu-shortcuts", ());
            }
          },
          "about" => {
            if let Some(ref label) = focused_label {
              let _ = app_handle.emit_to(EventTarget::webview_window(label), "menu-about", ());
            }
          },
          "check_updates" => {
            if let Some(ref label) = focused_label {
              let _ = app_handle.emit_to(EventTarget::webview_window(label), "menu-check-updates", ());
            }
          },
          "present" => {
            if let Some(ref label) = focused_label {
              let _ = app_handle.emit_to(EventTarget::webview_window(label), "menu-present", ());
            }
          },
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
      let has_file_arg = args.iter().skip(1).any(|a| !a.starts_with('-'));

      for arg in args.iter().skip(1) {
        if !arg.starts_with('-') {
          open_file(&handle, arg.clone());
        }
      }

      // On macOS, file-open Apple Events arrive shortly after launch as
      // RunEvent::Opened. If we create a blank window immediately, we end up
      // with two windows (blank + file). So on macOS, defer the blank window
      // creation by 200ms — if a file event arrives in that window, it claims
      // the main window instead.
      #[cfg(target_os = "macos")]
      if !has_file_arg {
        let delayed_handle = app.handle().clone();
        std::thread::spawn(move || {
          std::thread::sleep(Duration::from_millis(200));
          if !MAIN_WINDOW_CLAIMED.swap(true, Ordering::SeqCst) {
            create_blank_window(&delayed_handle);
          }
        });
      }

      // On non-macOS, create blank window immediately if no file was passed.
      #[cfg(not(target_os = "macos"))]
      if !has_file_arg {
        create_blank_window(&handle);
      }

      Ok(())
    })
    .build(tauri::generate_context!())
    .expect("error while building tauri application")
    .run(|_app_handle, _event| {
      // macOS: files opened via double-click come through as Apple Events,
      // surfaced by Tauri as RunEvent::Opened with file:// URLs.
      #[cfg(any(target_os = "macos", target_os = "ios"))]
      if let RunEvent::Opened { urls } = _event {
        for url in urls {
          if let Ok(path) = url.to_file_path() {
            let path_str = path.to_string_lossy().to_string();
            open_file(_app_handle, path_str);
          }
        }
      }
    });
}

#[cfg(test)]
mod tests {
  use super::*;

  #[test]
  fn resolve_open_path_preserves_absolute_dotdir_path() {
    let raw = "/Users/test/capycode2/.agents/worktrees/knowledge-disk/docs/books/linear-algebra/REPORT.md";
    assert_eq!(resolve_open_path(raw), PathBuf::from(raw));
  }

  #[test]
  fn resolve_open_path_joins_relative_path_with_cwd() {
    let cwd = std::env::current_dir().expect("cwd should be available");
    let raw = ".agents/notes/My Report.md";
    assert_eq!(resolve_open_path(raw), cwd.join(raw));
  }

  #[test]
  fn url_encode_handles_dotdirs_and_spaces() {
    let raw = "/Users/test/.agents/My Report.md";
    assert_eq!(
      url_encode(raw),
      "%2FUsers%2Ftest%2F.agents%2FMy%20Report.md"
    );
  }

  #[test]
  fn tauri_conf_allows_leading_dot_paths_in_fs_plugin() {
    let conf: serde_json::Value =
      serde_json::from_str(include_str!("../tauri.conf.json")).expect("valid tauri.conf.json");
    assert_eq!(
      conf["plugins"]["fs"]["requireLiteralLeadingDot"],
      serde_json::Value::Bool(false)
    );
  }

  #[test]
  fn validate_latex_inputs_accepts_tex_and_latex_with_allowed_engines() {
    for engine in ["xelatex", "pdflatex", "lualatex"] {
      let (path, allowed) =
        validate_latex_inputs("/tmp/paper/main.tex", engine).expect("valid .tex input");
      assert_eq!(path, PathBuf::from("/tmp/paper/main.tex"));
      assert_eq!(allowed, engine);
    }
    let (path, allowed) =
      validate_latex_inputs("/tmp/paper/draft.LATEX", "pdflatex").expect("valid .LATEX input");
    assert_eq!(path, PathBuf::from("/tmp/paper/draft.LATEX"));
    assert_eq!(allowed, "pdflatex");
  }

  #[test]
  fn validate_latex_inputs_rejects_disallowed_engine_and_non_tex_extensions() {
    assert!(validate_latex_inputs("/tmp/paper/main.tex", "sh").is_err());
    assert!(validate_latex_inputs("/tmp/paper/main.tex", "xelatex; id").is_err());
    assert!(validate_latex_inputs("/tmp/paper/main.sh", "pdflatex").is_err());
    assert!(validate_latex_inputs("", "pdflatex").is_err());
    assert!(validate_latex_inputs("/tmp/paper/a\0b.tex", "pdflatex").is_err());
  }

  #[test]
  fn build_latex_command_args_uses_no_shell_escape_and_safe_filename_prefix() {
    let latexmk_args = build_latex_command_args(true, "xelatex", "-evil.tex");
    assert_eq!(latexmk_args[0], "-xelatex");
    assert!(latexmk_args.contains(&"-no-shell-escape".to_string()));
    assert!(latexmk_args.contains(&"-interaction=nonstopmode".to_string()));
    assert!(latexmk_args.contains(&"-halt-on-error".to_string()));
    assert_eq!(latexmk_args.last().map(String::as_str), Some("./-evil.tex"));

    let direct_args = build_latex_command_args(false, "pdflatex", "-evil.tex");
    assert!(!direct_args.contains(&"-pdf".to_string()));
    assert!(direct_args.contains(&"-no-shell-escape".to_string()));
    assert_eq!(direct_args.last().map(String::as_str), Some("./-evil.tex"));
  }

  #[test]
  fn tauri_capabilities_has_no_shell_execute() {
    let cap_raw = include_str!("../capabilities/default.json");
    assert!(!cap_raw.contains("shell:allow-execute"));
    assert!(!cap_raw.contains("shell:allow-spawn"));
    assert!(!cap_raw.contains("shell:allow-stdin-write"));
    assert!(!cap_raw.contains("shell:default"));
  }

  #[test]
  fn tauri_config_has_valid_updater_config() {
    let conf: serde_json::Value =
      serde_json::from_str(include_str!("../tauri.conf.json")).expect("valid tauri.conf.json");
    assert_eq!(
      conf["bundle"]["createUpdaterArtifacts"],
      serde_json::Value::Bool(true)
    );
    let pubkey = conf["plugins"]["updater"]["pubkey"]
      .as_str()
      .expect("updater pubkey must be a string");
    assert!(!pubkey.trim().is_empty(), "updater pubkey must not be empty");
    let endpoints = conf["plugins"]["updater"]["endpoints"]
      .as_array()
      .expect("updater endpoints must be an array");
    assert!(
      endpoints.iter().any(|e| {
        e.as_str() == Some("https://github.com/redeian/capyedit/releases/latest/download/latest.json")
      }),
      "updater endpoints must include GitHub Releases latest.json"
    );
  }
}
