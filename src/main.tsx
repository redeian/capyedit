import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import "./index.css";

if (
  typeof window !== "undefined" &&
  "__TAURI_INTERNALS__" in window &&
  /Mac/i.test(navigator.platform || navigator.userAgent)
) {
  document.documentElement.dataset.platform = "macos-tauri";
}

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
