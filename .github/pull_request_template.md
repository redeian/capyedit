## Summary

<!-- Briefly describe what this PR changes and why. -->

## Changes

-

## Verification Checklist

- [ ] `npm run verify` passes (`oxlint --deny-warnings src && tsc -b && vitest run && vite build`)
- [ ] `npm run test` passes (if touching UI, editor behavior, shortcuts, themes, or `e2e/`)
- [ ] `cd src-tauri && cargo test && cargo clippy --all-targets -- -D warnings` passes (if touching `src-tauri/`)
- [ ] Preserves all 3 themes (Light, Dark, Sage) using semantic CSS tokens
