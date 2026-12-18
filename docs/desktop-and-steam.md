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

## Architecture

```
Electron main process (Node)
  ├─ Steam (steamworks.js or steamworks-ffi-node): achievements, cloud saves, Workshop
  ├─ fsPackSource(<install>/packs)               bundled base pack
  ├─ fsPackSource(<user data>/mods)              player's mods folder
  ├─ fsPackSource(<each Workshop item folder>)   subscribed Workshop items
  └─ saves on disk (<user data>/saves)
          ▲ IPC (preload script exposes a PackSource + SaveStore, the same interface the browser build implements with IndexedDB)
Renderer (the same React UI as the browser build)
  └─ engine runs here, unchanged
```

The engine already reads content only through the `PackSource` interface, and
`combinePackSources()` merges several roots. Workshop items and the mods folder are just more
roots, so no engine changes are needed. Steam calls stay in the main process; the renderer calls
them over IPC.

## Plan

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
