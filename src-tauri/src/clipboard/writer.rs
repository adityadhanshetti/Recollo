use windows::Win32::{
    Foundation::HWND,
    System::Ole::{CF_DIB, CF_HDROP, CF_UNICODETEXT, DROPEFFECT_COPY},
};

use super::{
    access::{format_id, OpenedClipboard, DROP_EFFECT, HTML, ORIGIN, PNG},
    files,
    image::{self, ImageEncoding},
};
use crate::error::AppResult;

/// The representations of one item that go back on the clipboard together.
#[derive(Debug, Default)]
pub struct ClipboardPayload {
    pub text: Option<String>,
    pub html: Option<String>,
    pub files: Vec<String>,
    pub png: Option<Vec<u8>>,
}

pub fn write(owner: HWND, payload: &ClipboardPayload) -> AppResult<()> {
    let mut formats: Vec<(u32, Vec<u8>)> = vec![(format_id(ORIGIN), vec![1])];
    if let Some(text) = &payload.text {
        let bytes = text.encode_utf16().chain([0]).flat_map(u16::to_le_bytes).collect();
        formats.push((CF_UNICODETEXT.0.into(), bytes));
    }
    if let Some(html) = &payload.html {
        formats.push((format_id(HTML), html.bytes().chain([0]).collect()));
    }
    if !payload.files.is_empty() {
        formats.push((CF_HDROP.0.into(), files::encode(&payload.files)));
        // Pasting must copy the files even if they were cut the first time.
        formats.push((format_id(DROP_EFFECT), DROPEFFECT_COPY.0.to_le_bytes().to_vec()));
    }
    if let Some(png) = &payload.png {
        let pixels = image::decode(png, ImageEncoding::Png)?;
        formats.push((format_id(PNG), png.clone()));
        formats.push((CF_DIB.0.into(), image::encode_dib(&pixels)));
    }

    // Everything slow is done, so other programs lose the clipboard only for a moment.
    let clipboard = OpenedClipboard::open(owner)?;
    clipboard.clear()?;
    formats.iter().try_for_each(|(format, bytes)| clipboard.write(*format, bytes))
}
