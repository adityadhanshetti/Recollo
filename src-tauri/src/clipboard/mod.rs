mod access;
mod capture;
mod files;
mod image;
mod image_files;
mod listener;
mod reader;
mod shell_icon;
mod source;
mod writer;

pub use access::{format_id, OpenedClipboard};
pub use capture::{file_thumbnail, text_item, CaptureService};
pub use image::ImageEncoding;
pub use listener::ClipboardListener;
pub use writer::{write, ClipboardPayload};

use tokio::sync::OwnedSemaphorePermit;

/// What one clipboard change held, as far as Recollo supports it.
#[derive(Debug, Default)]
pub struct Snapshot {
    pub text: Option<String>,
    pub html: Option<String>,
    pub files: Vec<String>,
    pub image: Option<CopiedImage>,
    /// Which change of the clipboard this was, to notice later ones.
    pub sequence: u32,
    /// File name of the program that owns the clipboard, such as `chrome.exe`.
    pub source_application: Option<String>,
}

#[derive(Debug)]
pub struct CopiedImage {
    pub bytes: Vec<u8>,
    pub encoding: ImageEncoding,
    /// This image's share of the memory that waiting images may use together.
    pub memory: Option<OwnedSemaphorePermit>,
}
