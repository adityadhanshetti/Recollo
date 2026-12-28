# Recollo

An offline clipboard manager for Windows 10 and 11, built with Tauri 2, Rust, React and SQLite.

- Saves text, code, links, colors, media and file references as you copy them, in a local database
- Shows one column for each type, and each type has its own look
- `Alt+V` opens a popup in any program: type to search, `Enter` pastes
- Pins, collections and saved snippets stay when older history is cleaned up
- Skips copies that a program marks as private, excluded programs, and common API key formats
- Frosted glass windows on Windows 11, solid ones on Windows 10 or with transparency effects turned off
- Makes no network connections. See [Privacy and data](docs/privacy.md)

## Install

Run `Recollo_0.3.0_x64-setup.exe`. It needs no admin rights. The file is not code signed, so Windows SmartScreen may
warn about it. Windows 11 includes the WebView2 Runtime that Recollo draws its window with. On a Windows 10 computer
without it, the installer downloads it from Microsoft, which is the only step that needs the internet.

## Popup keys

| Key | Action |
| --- | --- |
| `Alt+V` | Open or close. Change it in Settings |
| `Up`, `Down`, `Page Up`, `Page Down` | Move in a column |
| `Left`, `Right` | Move between columns, or between items in a grid |
| `Enter` | Paste into the program you came from |
| `Shift+Enter` | Paste without formatting. Files paste as paths |
| `Tab`, `Shift+Tab` | Go to the top of the next or previous column |
| Hold `Alt` | Show the whole item |
| `Ctrl+H` | Show or hide the History column |
| `Ctrl+P` | Pin or unpin |
| `Delete` | Delete, when the cursor is at the end of the search |
| `Escape` | Close |

Drag an edge of the popup to resize it. It keeps that size.

Windows does not let a normal program type into one that runs as administrator. Recollo then copies the item and asks
you to press `Ctrl+V`.

## Develop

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
| `app.mjs` | The dashboard, collections, exclusions, restart and restore |
| `network.ps1` | That no process of the release build connects to another computer |
| `installer.ps1` | Install, upgrade and uninstall. Needs two installers with different versions |

## Documentation

- [Architecture](docs/architecture.md)
- [Privacy and data](docs/privacy.md)
- [Test results and open points](docs/release-status.md)
- [Third-party notices](THIRD_PARTY_NOTICES.md)
