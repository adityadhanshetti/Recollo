# Test results and open points

Measured on 29 December 2026 with version 0.2.0 on one Windows 11 computer (build 26300, WebView2 159), unless a row
names another version.

## Automated checks, all passing

Version 0.3.1: 51 Rust tests, 31 interface tests and `drag.py` (debug build). The other scripts last ran on 0.3.0.

Version 0.3.0: 51 Rust tests, 30 interface tests, and `popup.py`, `app.mjs` and `network.ps1` (debug build).

Version 0.2.0: 51 Rust tests, 28 interface tests, and `engine.py`, `media.py`, `popup.py`, `app.mjs` and `network.ps1` on the real
program. The network check used a release build with its own identifier. `installer.ps1` last ran on version 0.1.0.

## Performance

| Measurement | Result |
| --- | --- |
| Popup in front after `Alt+V` | 21 ms (debug build, one run) |
| Start until the board shows, 10,000 items | 0.4 s |
| Search or load a page, 10,000 items | 1 to 5 ms |
| Load all columns with a search, 10,000 items | 10 to 11 ms |
| Processor time in the tray | 47 ms in 20 s |
| Memory in the tray, 10,000 items | 297 MB, of which `recollo.exe` 19 MB and WebView2 the rest |
| 4K screenshot until stored | 3.0 s (version 0.1.0, debug build) |
| Outside connections in 25 s | None |

## Not tested

- The installer of 0.3.1, and upgrading to 0.2.0 or later from an earlier version
- The solid look on Windows 10 and with transparency effects turned off
- Frames of real videos. Only a file that is not a real video was tried
- Clearing a skipped key from the clipboard after 90 seconds
- Windows 10, a clean Windows installation, and a computer that is disconnected from the internet
- Pasting into Notepad, VS Code, a browser, Word, File Explorer and Terminal. Pasting was tested in a test window
- Pasting while a program with admin rights is in front
- Clicking the tray menu, the backup file dialogs, and starting at an actual sign-in
- Screen readers

## Not included

- Cloud sync, website icons and online link previews, because Recollo stays offline
- Search that forgives typing mistakes, dragging items into other programs, and a filter for adult sites
- Custom paste slots and advanced organization for Pro
- Encrypted storage
- Code signing, so SmartScreen may warn about the installer
