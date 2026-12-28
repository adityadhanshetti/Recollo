# Architecture

Rust owns the data and everything that touches Windows. React only draws the interface, through typed commands.

```text
Windows clipboard -> listener -> reader -> capture policy -> bounded queue
                                                                  |
                      SQLite and image files <- repository <- capture service (classify, hash, limits)
                                                    |
                                    commands and events (ids only)
                                         |                 |
                                     dashboard           popup -> paste controller -> previous program
```

## Backend modules

| Module | Responsibility |
| --- | --- |
| `clipboard` | Listener thread, reading, writing, image and file formats, capture service |
| `capture_policy` | Private markers, excluded programs, known key formats |
| `classification` | Category and code language, by fixed rules |
| `storage` | Migrations, items, collections, image files, file references |
| `search`, `retention` | Search conditions, cleaning up |
| `entitlements` | What an edition includes. The only place that knows |
| `paste`, `shortcuts`, `window`, `tray`, `startup` | Windows integration |
| `backup` | Creating, checking and restoring backups |
| `images` | Serving stored images to the interface |
| `settings`, `commands`, `events`, `error` | Settings, and the interface's way in and out |

## Capture

- A thread with a hidden window receives `WM_CLIPBOARDUPDATE`. Nothing polls.
- Opening a busy clipboard is tried 10 times within 450 ms. Then that copy is skipped.
- Files win over text, and text over images, because Windows programs often add the weaker forms of the same copy.
- A copy that holds only pictures, videos or sound is a media item, stored as category `image`. It still pastes as
  files. A mixed copy is a file item. Media files that older versions listed under Files move at the next start.
- File icons and video frames come from the Windows shell when they are shown, and are not stored. Shortcuts, network
  files and files that OneDrive has not downloaded are skipped.
- Duplicates are found by a hash. For text it ignores the kind of line ending. For images it covers the pixels, so one
  picture is one item however it was encoded.
- Recollo marks its own writes with a private format and skips them.
- The queue holds 32 copies, and images waiting in it may use 320 MB together. Then the listener waits.

## Storage

- SQLite in WAL mode with foreign keys and `secure_delete`, in the local and not the roaming profile.
- Search uses an FTS5 index of three-character groups, so it finds parts of words in any script. Shorter words use a
  direct comparison.
- Migrations are embedded and checksummed. Never edit one that has shipped. A database from a newer version is refused.
- Image files are named after their content, written under a temporary name and then renamed. Files without a row are
  removed at the start, and rows without an item when something is deleted.

## Board

`components/board` draws the columns in both windows. Each column loads its pinned items and pages of 30 recent ones.
Empty columns are hidden. The list or grid choice and the History column are kept in the page's local storage, which
holds nothing that was copied.

## Logo

The logo is a magpie, a bird known for collecting, with a copied slip in its beak. `icons/source.svg` is the drawing and
`icons/source-small.svg` a bolder cut for 32 pixels and less. The paper clip in the interface only marks pinned items.

## Glass

Windows blurs what is behind both windows (`DWMWA_SYSTEMBACKDROP_TYPE`), and the page tints it with translucent colors.
Where Windows refuses, `window` puts a solid color behind the page. `tests/contrast.test.ts` checks that text keeps a
contrast of 4.5 to 1 over the worst backdrop.

## Popup

- It is a page of its own that stays loaded and hidden, so opening it only shows a window.
- A hidden page cannot take the keyboard until it has been drawn once, so it asks for the focus after its first frame.
- Pasting restores the previous window, waits until the shortcut keys are released, checks that the window is still in
  front, and then sends `Ctrl+V`. If any step fails, the item stays on the clipboard and the popup says so.

## Editions

Free includes 100 items, 25 images, 25 pins and 3 collections. Pro includes 10,000 items and no other limits. A full
history drops its oldest item. A history that is over the limit, after a change from Pro to Free, takes nothing new and
loses nothing, and the interface explains why.

## Security

- Copied content is untrusted. It is drawn as text, highlighted code included, and never as markup.
- Each window may call only the commands in its file in `capabilities`. The popup cannot change settings.
- The content security policy blocks every remote address. `recollo.localhost` is answered inside the process.
- Image size is checked before decoding. Backups may contain only the file names that Recollo writes.
- File dialogs open from Rust, so a page never names a path.
- WebView2 switches in `tauri.conf.json` turn off its account lookups. Both windows must use the same switches.
  [Privacy and data](privacy.md#network) explains why.

## Dependencies

| Dependency | Why |
| --- | --- |
| `tauri` with the single instance, global shortcut and dialog plugins | Shell, tray, one running copy, shortcut, file dialogs |
| `sqlx` | SQLite and migrations, with SQLite compiled in |
| `windows` | Clipboard, focus, keyboard input, registry |
| `image`, `sha2`, `zip` | Image formats, content hashes, backups |
| `react`, `zustand`, `lucide-react`, Tailwind CSS | Interface, state, icons, styles |
| `@tanstack/react-virtual`, `lowlight` | Long lists, code colors |
| `@fontsource-variable/*` | Instrument Sans and JetBrains Mono, bundled |
