<div align="center">

<img src="docs/images/logo.png" width="96" height="96" alt="Recollo logo: a magpie with a slip in its beak">

# Recollo

**Everything you copied, one shortcut away**

An offline clipboard manager for Windows. Press `Alt+V` in any program, find what you copied, press `Enter`.

**[Download Recollo 0.3.1 for Windows](https://github.com/adityadhanshetti/Recollo/releases/download/v0.3.1/Recollo_0.3.1_x64-setup.exe)**

[All versions](#download) · [Features](#features) · [Shortcuts](#shortcuts) · [Privacy](#privacy)

</div>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/popup-dark.png">
  <img src="docs/images/popup-light.png" alt="The Recollo popup with columns for history, text, code, links, files, media and colors">
</picture>

## Features

- **Tell copies apart at a glance.** Text, code, links, files, media and colors each have their own column and look.
- **Paste from anywhere.** The popup opens over the program you are in and pastes straight into it.
- **Search as you type.** Find text, addresses and file names in your history.
- **See it before you paste.** Hold `Alt` for the whole item: highlighted code, every picture of a copy, or a color in
  other notations.
- **Keep what matters.** Pin items, group them in collections and save your own snippets.
- **Clean links.** Tracking parts such as `utm_source` are left out when you paste a link from Recollo.
- **At home on Windows 11.** Frosted glass windows in light and dark.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/preview-dark.png">
  <img src="docs/images/preview-light.png" alt="The popup while Alt is held, showing a whole SQL query">
</picture>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/window-dark.png">
  <img src="docs/images/window-light.png" alt="The Recollo window with the whole history in columns">
</picture>

## Download

| Version | Released | What is new | Size | Installer |
| --- | --- | --- | --- | --- |
| **0.3.1** (latest) | 29 Dec 2026 | The popup can be moved, and reopens where you left it | 4.3 MB | [Download](https://github.com/adityadhanshetti/Recollo/releases/download/v0.3.1/Recollo_0.3.1_x64-setup.exe) |
| 0.3.0 | 29 Dec 2026 | Frosted glass windows and the magpie logo | 4.3 MB | [Download](https://github.com/adityadhanshetti/Recollo/releases/download/v0.3.0/Recollo_0.3.0_x64-setup.exe) |
| 0.2.0 | 29 Dec 2026 | A column for each type, hold to preview, video and sound, link cleaning | 4.2 MB | [Download](https://github.com/adityadhanshetti/Recollo/releases/download/v0.2.0/Recollo_0.2.0_x64-setup.exe) |
| 0.1.2 | 29 Dec 2026 | Every picture and file of a copy is shown | 4.2 MB | [Download](https://github.com/adityadhanshetti/Recollo/releases/download/v0.1.2/Recollo_0.1.2_x64-setup.exe) |
| 0.1.1 | 29 Dec 2026 | Copied picture files appear with the images | 4.2 MB | [Download](https://github.com/adityadhanshetti/Recollo/releases/download/v0.1.1/Recollo_0.1.1_x64-setup.exe) |
| 0.1.0 | 28 Dec 2026 | First version | 3.8 MB | [Download](https://github.com/adityadhanshetti/Recollo/releases/download/v0.1.0/Recollo_0.1.0_x64-setup.exe) |

For 64-bit Windows 11 and Windows 10. Recollo was tested on Windows 11 only. Release notes are on the
[releases page](https://github.com/adityadhanshetti/Recollo/releases).

### Install

1. Download the installer and open it. It needs no admin rights.
2. Windows may show "Windows protected your PC", because the installer is not code signed. Choose **More info**, then
   **Run anyway**.
3. Open Recollo from the Start menu, copy something, and press `Alt+V`.

To update, quit Recollo from the tray icon and run the newer installer. Your history stays. On a Windows 10 computer
without Microsoft's WebView2 Runtime, the installer downloads it, which is the only step that needs the internet.

<details>
<summary>Check your download (SHA-256)</summary>

```text
74d2851da117fc2230fab06d933afd1d5acee4a33a10bdfcc162c1cb63e67265  Recollo_0.3.1_x64-setup.exe
a8b88781acebda20de9f80718cce11185ad64fa6003da7a75530c2aabb25548f  Recollo_0.3.0_x64-setup.exe
ab93cb76cca5ea9ec68ff866619029ce9b8f95e284df87d0ee7551798512bd5f  Recollo_0.2.0_x64-setup.exe
4416f9417e439e0b354f8a9575c5c29d2fcfb3373adcd922956921c5c7415d0f  Recollo_0.1.2_x64-setup.exe
ea6583fab0a89710cdb739cada2e41359be0882f765e5eb0fe5ac28360808e0d  Recollo_0.1.1_x64-setup.exe
eadfda1d250428b7261b7ae4a694864d6d6c09c3a4e2ad9c30fbbf96533d28ef  Recollo_0.1.0_x64-setup.exe
```

Compare with `Get-FileHash .\Recollo_0.3.1_x64-setup.exe` in PowerShell.

</details>

## Shortcuts

| Key | Action |
| --- | --- |
| `Alt+V` | Open or close the popup. You can change it in Settings |
| Arrow keys | Move between items and columns |
| `Tab`, `Shift+Tab` | Go to the next or previous column |
| `Enter` | Paste into the program you came from |
| `Shift+Enter` | Paste without formatting. Files paste as paths |
| Hold `Alt` | Show the whole item |
| `Ctrl+P` | Pin or unpin |
| `Delete` | Delete, when the cursor is at the end of the search |
| `Ctrl+H` | Show or hide the History column |
| `Escape` | Close |

Drag the popup by its top or bottom bar to move it, and by an edge to resize it. It opens the same way next time.

Windows does not let a normal program type into one that runs as administrator. Recollo then copies the item and asks
you to press `Ctrl+V`.

## Privacy

- Your history stays on your computer. Recollo has no account, no cloud and no telemetry.
- Copies that a program marks as private are skipped. So are common password managers, programs and sites you exclude,
  and API keys in well-known formats.
- You can pause saving at any time, and choose how long and how much to keep.

**Your history is not encrypted, and Recollo cannot recognize passwords.** Anyone who can open your Windows account can
read it. [Privacy and data](docs/privacy.md) says what is stored, where, and how to remove it.

## Limits

Recollo keeps up to 100 items, 25 media items, 25 pins and 3 collections. Pinned items and items in collections stay
when older history is cleaned up.

## More

- [Build Recollo yourself](docs/development.md)
- [Architecture](docs/architecture.md)
- [Test results and open points](docs/release-status.md)
- [Third-party notices](THIRD_PARTY_NOTICES.md)
