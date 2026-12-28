# Test results and open points

Measured on 28 December 2026 with version 0.1.0 on one Windows 11 computer (build 26300, WebView2 159).

## Automated checks, all passing

Version 0.1.1: 47 Rust tests, 23 interface tests, and `engine.py` and `media.py` on the real program. The other scripts in
`tests/windows` last ran on version 0.1.0.

## Performance

| Measurement | Result |
| --- | --- |
| Popup in front after `Alt+V` | 11 to 32 ms (debug build) |
| Start until the list shows, 10,000 items | 1.0 s |
| Search or load a page, 10,000 items | 1 to 3 ms |
| Processor time in the tray | 62 ms in 20 s |
| Memory in the tray | 224 MB, of which `recollo.exe` 15 MB and WebView2 the rest |
| 4K screenshot until stored | 3.0 s (debug build; not measured in the release build) |
| Outside connections in 30 to 40 s | None. A build without the WebView2 switches made some within seconds |

## Not tested

- Windows 10, a clean Windows installation, and a computer that is disconnected from the internet
- Pasting into Notepad, VS Code, a browser, Word, File Explorer and Terminal. Pasting was tested in a test window
- Pasting while a program with admin rights is in front
- Clicking the tray menu, the backup file dialogs, and starting at an actual sign-in
- Screen readers

## Not included

- Custom paste slots and advanced organization for Pro
- Encrypted storage
- Code signing, so SmartScreen may warn about the installer
