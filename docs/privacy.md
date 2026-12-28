# Privacy and data

Your clipboard history can contain passwords, messages and other private things. Recollo keeps it on your computer, but
**it is not encrypted**. Anyone who can open your Windows account can read it.

## What is stored, and where

Everything is in `%LOCALAPPDATA%\app.recollo.desktop`:

| Item | Content |
| --- | --- |
| `recollo.db` | History, collections, settings and excluded programs |
| `assets` | Copied images, their thumbnails and previews of picture files, as PNG files |
| `EBWebView` | Working files of WebView2, which draws the window |

For copied files, Recollo stores only the path. It checks whether local files still exist when you select the item. It
does not check network locations, because that would contact another computer.

For copied picture files, Recollo also stores a small preview of the first one it can read. It does not read pictures on
network drives or files that OneDrive has not downloaded.

For other local files, Windows supplies the icon, and for videos a frame. Windows opens a video to make its frame.

## What is not stored

- Copies that a program marks as private, which many password managers do
- Copies made in an excluded program. Common password managers are on that list from the start
- Private keys and API keys in some well-known formats, while that setting is on
- Links to sites you exclude
- Text over 8 MB and images over 160 MB
- Anything while monitoring is paused. A pause lasts until you resume, also after a restart

Recollo can also empty the clipboard 90 seconds after it skipped such a key, unless you copied something else. This is
off until you turn it on, and it does not remove the key from the Windows clipboard history (`Win+V`).

Links are saved as you copied them. Known tracking parts are left out when Recollo copies or pastes a link, unless you
turn that off.

Recollo cannot recognize passwords. A password copied from a web page or a note is saved like any other text.

## When items are deleted

- The oldest items go when the history reaches its limit, 100 by default
- Items also go after the number of days you set, if you set one
- The oldest images go when images need more than the space you allow, 500 MB by default
- Pinned items and items in collections stay until you delete them

Deleted text is overwritten in the database. Deleted image files are removed normally, and recovery tools may still
find them on the disk.

## Network

Recollo contains no telemetry, accounts or update check. The page it shows cannot load anything from the internet.

WebView2 is a Microsoft component with its own connections. Without changes it contacted Microsoft servers a few
seconds after each start, to look up the Windows account. Recollo turns those parts off, and the test in
`tests/windows/network.ps1` confirms it. The switches are not documented by Microsoft, so an update of WebView2 could
bring the connections back. Run the test again after such an update, or block `msedgewebview2.exe` in your firewall if
you need certainty.

## Backups

A backup is a ZIP file with the database and the images. It is not encrypted. Restoring replaces everything in Recollo.

## Removing Recollo

Uninstalling removes the program and its start with Windows. **Your history stays** unless you tick the box that
deletes the application data. To remove it later, delete the folder named above.
