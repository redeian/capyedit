# Security Policy

## Supported Versions

Security fixes are applied to the latest release on the `main` branch.

| Version | Supported |
| :--- | :--- |
| `main` / latest release | Yes |
| Older versions | No |

## Reporting a Vulnerability

Please **do not** report security vulnerabilities through public GitHub issues.

Instead, open a private report via **GitHub Security Advisories**:
https://github.com/redeian/capyedit/security/advisories/new

Include as much detail as possible:
- Affected version / commit
- Steps to reproduce or proof of concept
- Potential impact

We will acknowledge reports within a few days and coordinate a fix before public disclosure.

## Security Design Overview

CapyEdit is designed as a **local-first** desktop editor:
- **No telemetry or cloud API keys:** AI features connect exclusively to a user-configured local Ollama instance.
- **No arbitrary shell execution:** `tauri-plugin-shell` and `tauri-plugin-http` are not included in the binary or capabilities.
- **Hardened LaTeX compilation:** Local `.tex` → PDF compilation runs through an allowlisted Rust command (`compile_latex`) supporting only `xelatex`, `pdflatex`, and `lualatex`, with `-no-shell-escape` enabled and `./<filename>` argument prefixing.
- **Strict Content Security Policy:** Configured in `src-tauri/tauri.conf.json` to restrict scripts, frames, and network access to `self`, Tauri IPC, and local Ollama (`localhost:11434` / `127.0.0.1:11434`).
- **Safe HTML serialization:** Image and export renderers escape user-controlled attribute values.
