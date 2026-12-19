# Desktop build and Steam

## Decision: Electron

Checked in December 2026, before committing to Tauri:

| | Electron | Tauri |
|---|---|---|
| Steamworks bindings | `steamworks.js` (widely used, Node native addon); `steamworks-ffi-node` (newer, covers Workshop/UGC, experimental overlay on all three OSes) | `steamworks-rs` crate; the only Tauri plugin found (`tauri-plugin-hal-steamworks`) targets Tauri 1.x and was last updated in 2024 |
| Workshop (UGC) | Exposed by the Node libraries above | Possible via `steamworks-rs`, no Tauri-specific guide |
| Steam overlay | Works with `electronEnableSteamOverlay()` but has known issues (Windows-focused, some crash reports) | Reported not to hook WebView2 windows |
| Shipped Steam games | Many | Few |

Electron's Steam path is clearly more proven, so the desktop shell will be Electron. The overlay is
fragile on both, but a menu-driven sim doesn't depend on it. Achievements, cloud saves and
Workshop matter more, and Electron handles those.

## Architecture (built in step 5b)

```
Electron main process (platform/electron/main.ts: glue only)
  ├─ modsPackSource(Documents/Studio Head/Mods)    platform/desktop/modsSource.ts
  ├─ fsSaveStore(Documents/Studio Head/Saves)      platform/node/fsSaveStore.ts
  ├─ studio-mod://pack/<mod>/<file>                mod images and fonts, locked to the mods folder
  └─ later: Steam (steamworks.js or steamworks-ffi-node), Workshop item folders as more mod roots
          ▲ IPC through the preload bridge (platform/electron/preload.ts → window.studioHead)
Game window (the same React UI as the browser build; sandboxed, context isolation, no Node)
  ├─ packs = bundled packs (inside the app) + the mods folder, renamed "mods:<folder>"
  ├─ saves = window.studioHead.saves (IndexedDB in the browser build)
  └─ engine runs here, unchanged
```

The engine reads content only through `PackSource` and `combinePackSources()`, so Workshop folders
will be one more source, with no engine changes. Steam calls will stay in the main process.

Testing:
- `tests/desktop.test.ts` runs the main-process code on real temporary folders: the example mod,
  a mod portrait, seven kinds of broken mod, path escapes, and save files.
- `npm run test:desktop` drives the real app with Playwright against a throwaway folder: mod listed,
  broken mod reported, mod image served, studio started, save file on disk, continue after restart.
  `STUDIO_HEAD_EXE=release/linux-unpacked/studio-head node tools/dev/desktop-check.cjs` runs the same
  check on a packaged build.

## Plan

- **Step 5b: done.** Built as described above; the notes below were the plan.
- **Step 5b, right after step 5 (minimal playable UI). Agreed.** Electron shell with a real mods folder,
  saves on disk and a packaged build for Windows, macOS and Linux. Its tests must load mods from a
  real folder on disk through the Electron main process, since that is the point of the desktop build. Until then the browser build only
  sees the bundled `packs/` folder (a browser can't read arbitrary folders without a file picker).
- **After version one:** Steamworks integration (achievements, cloud saves, Workshop upload and
  subscribe) once there is a Steam app id to test against.

## Sources

- steamworks.js: https://github.com/ceifa/steamworks.js
- steamworks-ffi-node: https://dev.to/arty_prof/steamworks-ffi-node-a-steamworks-sdk-library-for-javascript-game-frameworks-15h1
- tauri-plugin-hal-steamworks: https://docs.rs/tauri-plugin-hal-steamworks
- steamworks-rs: https://github.com/PounceLight/steamworks-rs
- WebView2 overlay discussion: https://github.com/MicrosoftEdge/WebView2Feedback/discussions/4019
