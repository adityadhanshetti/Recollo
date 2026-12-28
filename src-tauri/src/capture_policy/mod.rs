mod exclusions;
mod links;
mod secrets;

pub use exclusions::{ExcludedApplication, Exclusions};
pub use links::{is_excluded_link, without_tracking};
pub use secrets::looks_like_known_key;

use windows::core::w;

use crate::clipboard::OpenedClipboard;

/// Whether the copying program asked clipboard managers to stay away. Password managers use these formats.
pub fn is_marked_private(clipboard: &OpenedClipboard) -> bool {
    let present = |name| clipboard.has(crate::clipboard::format_id(name));
    if present(w!("ExcludeClipboardContentFromMonitorProcessing")) || present(w!("Clipboard Viewer Ignore")) {
        return true;
    }
    let include = crate::clipboard::format_id(w!("CanIncludeInClipboardHistory"));
    clipboard.read(include, 64).is_some_and(|value| value.iter().take(4).all(|byte| *byte == 0))
}
