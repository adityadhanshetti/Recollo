# Development

Recollo is built with Tauri 2, Rust, React and SQLite. [Architecture](architecture.md) explains how the parts fit.

## Run and build

You need Node.js 24, Rust stable (`x86_64-pc-windows-msvc`) and Visual Studio Build Tools 2022 with the MSVC x64 tools
and a Windows 11 SDK.

```powershell
npm ci
npm run tauri dev
```

Debug builds read two variables: `RECOLLO_DATA_DIR` keeps development data apart from your own, and
`RECOLLO_EDITION=pro` switches the edition. Release builds are Free unless `RECOLLO_BUILD_EDITION=pro` is set while
building.

```powershell
npm run tauri build
```

This writes the installer to `src-tauri/target/release/bundle/nsis/`.

## Test

```powershell
npm run typecheck
npm test
cargo test --manifest-path src-tauri/Cargo.toml
cargo clippy --manifest-path src-tauri/Cargo.toml --all-targets -- -D warnings
```

The scripts in `tests/windows` drive the real program with real copies and keys. Quit Recollo first and leave the
keyboard alone while they run. They put your clipboard back afterwards. All except the last two use the debug build,
from `npm run tauri build -- --debug --no-bundle`, and need Python 3.

| Script | Checks |
| --- | --- |
| `engine.py` | Capture, duplicates, contention, size limits, crash and shutdown |
| `media.py` | Images and files, also from other Windows programs |
| `popup.py` | Shortcut, focus, resizing and pasting into another window |
| `drag.py` | Moving the popup with the mouse. Can run beside an installed Recollo if the build has its own identifier |
| `app.mjs` | The dashboard, collections, exclusions, restart and restore |
| `network.ps1` | That no process of the release build connects to another computer |
| `installer.ps1` | Install, upgrade and uninstall. Needs two installers with different versions |

## Website

The product page is a project of its own in [`website`](../website/README.md). Its demo runs the interface from `src`.
