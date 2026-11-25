import type { Page } from "@playwright/test";

const FS_MOCK = `
  export async function readTextFile() { return "# Mock Content\\n\\nThis is test content."; }
  export async function readFile() { return new Uint8Array(); }
  export async function writeTextFile() { return; }
  export async function writeFile() { return; }
  export async function mkdir() { return; }
  export async function exists() { return true; }
  export async function readDir() { return []; }
  export async function remove() { return; }
  export async function rename() { return; }
  export async function copyFile() { return; }
  export async function stat() { return { size: 0, isFile: true, isDir: false, isDirectory: false, mtime: null }; }
`;

const DIALOG_MOCK = `
  export async function open() { return "/mock/path/test.md"; }
  export async function save() { return "/mock/path/saved.md"; }
  export async function ask() { return true; }
  export async function confirm() { return true; }
  export async function message() { return; }
`;

const CORE_MOCK = `
  let callbackCounter = 0;
  const callbacks = new Map();
  export function transformCallback(fn, once) {
    const id = ++callbackCounter;
    callbacks.set(id, fn);
    return id;
  }
  export function invoke(cmd, args) {
    return Promise.resolve(null);
  }
  export function convertFileSrc(path) { return path; }
  export function isTauri() { return true; }
`;

const HTTP_MOCK = `
  export async function fetch() { return new Response("{}"); }
  export function getClient() { return Promise.resolve({}); }
`;

const EVENT_MOCK = `
  export async function listen() { return () => {}; }
  export async function emit() { return; }
`;

const WEBVIEW_MOCK = `
  export function getCurrentWebview() {
    return {
      listen: async () => () => {},
      onCloseRequested: async () => () => {},
      setTitle: async () => {},
    };
  }
`;

const WEBVIEW_WINDOW_MOCK = `
  export class WebviewWindow {
    constructor(label, options) {}
    async listen() { return () => {}; }
    async setTitle() {}
    async setTheme() {}
    async close() {}
  }
  export function getCurrentWebviewWindow() {
    return {
      listen: async () => () => {},
      onCloseRequested: async () => () => {},
      setTitle: async () => {},
      setTheme: async () => {},
      close: async () => {},
    };
  }
  export function getAllWebviewWindows() { return [{ close: async () => {} }]; }
`;

const WINDOW_MOCK = `
  export function getCurrentWindow() {
    return {
      listen: async () => () => {},
      onCloseRequested: async () => () => {},
      setTitle: async () => {},
    };
  }
  export class Window {
    constructor(label) {}
    async listen() { return () => {}; }
    async setTitle() {}
    async close() {}
  }
`;

const SHELL_MOCK = `
  export async function open() { return; }
  export class Command {
    static create(command, args) {
      return new Command(command, args);
    }
    constructor(command, args) {
      this.command = command;
      this.args = args;
    }
    async execute() {
      return { code: 0, stdout: "Hermes CLI mock", stderr: "" };
    }
    async spawn() {
      return { stdout: { on: () => {} }, stderr: { on: () => {} } };
    }
  }
`;

const CLIPBOARD_MOCK = `
  export async function writeText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
    }
  }
  export async function readText() {
    if (navigator.clipboard && navigator.clipboard.readText) {
      return await navigator.clipboard.readText();
    }
    return "";
  }
  export async function writeImage() { return; }
`;

const PATH_MOCK = `
  export async function homeDir() { return "/mock/home"; }
  export async function join(...parts) { return parts.join("/").replace(/[/]+/g, "/"); }
`;

const DPI_MOCK = `
  export class LogicalPosition {
    constructor(x, y) { this.x = x; this.y = y; }
  }
`;

const LOG_MOCK = `
  export function debug() {}
  export function info() {}
  export function warn() {}
  export function error() {}
`;

/**
 * Sets up Tauri API mocks on the given page by intercepting module requests.
 * Call this in each test's beforeEach to ensure Tauri APIs are mocked.
 */
export async function setupTauriMocks(page: Page) {
  // Intercept ALL Tauri module requests and return mock implementations
  await page.route("**/node_modules/.vite/deps/@tauri-apps*", async (route) => {
    const url = route.request().url();

    if (url.includes("api_core")) {
      await route.fulfill({ contentType: "application/javascript", body: CORE_MOCK });
    } else if (url.includes("plugin-dialog")) {
      await route.fulfill({ contentType: "application/javascript", body: DIALOG_MOCK });
    } else if (url.includes("plugin-fs")) {
      await route.fulfill({ contentType: "application/javascript", body: FS_MOCK });
    } else if (url.includes("plugin-http")) {
      await route.fulfill({ contentType: "application/javascript", body: HTTP_MOCK });
    } else if (url.includes("api_event")) {
      await route.fulfill({ contentType: "application/javascript", body: EVENT_MOCK });
    } else if (url.includes("api_path")) {
      await route.fulfill({ contentType: "application/javascript", body: PATH_MOCK });
    } else if (url.includes("api_dpi")) {
      await route.fulfill({ contentType: "application/javascript", body: DPI_MOCK });
    } else if (url.includes("api_webviewWindow") || url.includes("webviewWindow")) {
      await route.fulfill({ contentType: "application/javascript", body: WEBVIEW_WINDOW_MOCK });
    } else if (url.includes("api_webview")) {
      await route.fulfill({ contentType: "application/javascript", body: WEBVIEW_MOCK });
    } else if (url.includes("api_window") || url.includes("api-window")) {
      await route.fulfill({ contentType: "application/javascript", body: WINDOW_MOCK });
    } else if (url.includes("plugin-shell")) {
      await route.fulfill({ contentType: "application/javascript", body: SHELL_MOCK });
    } else if (url.includes("plugin-clipboard") || url.includes("plugin_clipboard")) {
      await route.fulfill({ contentType: "application/javascript", body: CLIPBOARD_MOCK });
    } else if (url.includes("plugin-log")) {
      await route.fulfill({ contentType: "application/javascript", body: LOG_MOCK });
    } else {
      await route.fulfill({ contentType: "application/javascript", body: "export {};" });
    }
  });

  // Also intercept non-optimized paths
  await page.route("**/node_modules/@tauri-apps/**/*.js", async (route) => {
    const url = route.request().url();

    if (url.includes("api/core") || url.includes("api_core")) {
      await route.fulfill({ contentType: "application/javascript", body: CORE_MOCK });
    } else if (url.includes("plugin-dialog")) {
      await route.fulfill({ contentType: "application/javascript", body: DIALOG_MOCK });
    } else if (url.includes("plugin-fs")) {
      await route.fulfill({ contentType: "application/javascript", body: FS_MOCK });
    } else if (url.includes("plugin-http")) {
      await route.fulfill({ contentType: "application/javascript", body: HTTP_MOCK });
    } else if (url.includes("api/event") || url.includes("api_event")) {
      await route.fulfill({ contentType: "application/javascript", body: EVENT_MOCK });
    } else if (url.includes("api/path") || url.includes("api_path")) {
      await route.fulfill({ contentType: "application/javascript", body: PATH_MOCK });
    } else if (url.includes("api/dpi") || url.includes("api_dpi")) {
      await route.fulfill({ contentType: "application/javascript", body: DPI_MOCK });
    } else if (url.includes("webviewWindow")) {
      await route.fulfill({ contentType: "application/javascript", body: WEBVIEW_WINDOW_MOCK });
    } else if (url.includes("api/webview") || url.includes("api_webview")) {
      await route.fulfill({ contentType: "application/javascript", body: WEBVIEW_MOCK });
    } else if (url.includes("api/window") || url.includes("api_window")) {
      await route.fulfill({ contentType: "application/javascript", body: WINDOW_MOCK });
    } else if (url.includes("plugin-shell")) {
      await route.fulfill({ contentType: "application/javascript", body: SHELL_MOCK });
    } else if (url.includes("plugin-clipboard")) {
      await route.fulfill({ contentType: "application/javascript", body: CLIPBOARD_MOCK });
    } else if (url.includes("plugin-log")) {
      await route.fulfill({ contentType: "application/javascript", body: LOG_MOCK });
    } else {
      await route.fulfill({ contentType: "application/javascript", body: "export {};" });
    }
  });

  // Set a global flag so the app can detect mock mode
  await page.addInitScript(() => {
    (window as any).__TAURI_MOCK__ = true;
  });
}