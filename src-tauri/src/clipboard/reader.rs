use windows::Win32::{
    Foundation::HWND,
    System::Ole::{CF_DIB, CF_HDROP, CF_UNICODETEXT},
};

use super::{
    access::{format_id, sequence, OpenedClipboard, HTML, ORIGIN, PNG},
    files, source, CopiedImage, ImageEncoding, Snapshot,
};
use crate::{
    capture_policy::{self, Exclusions},
    error::AppResult,
};

const MAX_TEXT_BYTES: usize = 8 * 1024 * 1024;
const MAX_HTML_BYTES: usize = 4 * 1024 * 1024;
const MAX_FILE_LIST_BYTES: usize = 4 * 1024 * 1024;
/// Room for an uncompressed 8K screenshot.
const MAX_IMAGE_BYTES: usize = 160 * 1024 * 1024;

/// Reads the current clipboard. `None` means there is nothing Recollo should look at.
pub fn read(window: HWND, exclusions: &Exclusions) -> AppResult<Option<Snapshot>> {
    let source_application = source::clipboard_owner();
    if source_application.as_deref().is_some_and(|name| exclusions.contains(name)) {
        return Ok(None);
    }
    let clipboard = OpenedClipboard::open(window)?;
    let sequence = sequence();

    if clipboard.has(format_id(ORIGIN)) || capture_policy::is_marked_private(&clipboard) {
        return Ok(None);
    }

    // Copied files can come with their names as text, and copied cells with a picture of themselves.
    // The first kind found describes the copy best, and the rest is not read at all.
    let files = clipboard.read(CF_HDROP.0.into(), MAX_FILE_LIST_BYTES).map(|bytes| files::decode(&bytes));
    if let Some(files) = files.filter(|files| !files.is_empty()) {
        return Ok(Some(Snapshot { files, source_application, sequence, ..Default::default() }));
    }
    let text = clipboard.read(CF_UNICODETEXT.0.into(), MAX_TEXT_BYTES).map(|bytes| decode_utf16(&bytes));
    if text.as_ref().is_none_or(|text| text.trim().is_empty()) {
        return Ok(Some(Snapshot {
            image: read_image(&clipboard),
            source_application,
            sequence,
            ..Default::default()
        }));
    }

    Ok(Some(Snapshot {
        text,
        html: clipboard.read(format_id(HTML), MAX_HTML_BYTES).map(|bytes| decode_utf8(&bytes)),
        source_application,
        sequence,
        ..Default::default()
    }))
}

/// PNG keeps transparency, so it is preferred over the bitmap that Windows always offers.
fn read_image(clipboard: &OpenedClipboard) -> Option<CopiedImage> {
    let read = |format, encoding| {
        clipboard.read(format, MAX_IMAGE_BYTES).map(|bytes| CopiedImage { bytes, encoding, memory: None })
    };
    read(format_id(PNG), ImageEncoding::Png).or_else(|| read(CF_DIB.0.into(), ImageEncoding::Dib))
}

/// Clipboard text ends at the first NUL. Anything behind it is left over memory.
fn decode_utf16(bytes: &[u8]) -> String {
    let units: Vec<u16> = bytes
        .as_chunks::<2>()
        .0
        .iter()
        .map(|pair| u16::from_le_bytes(*pair))
        .take_while(|unit| *unit != 0)
        .collect();
    String::from_utf16_lossy(&units)
}

fn decode_utf8(bytes: &[u8]) -> String {
    let end = bytes.iter().position(|byte| *byte == 0).unwrap_or(bytes.len());
    String::from_utf8_lossy(&bytes[..end]).into_owned()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn text_stops_at_nul_and_survives_broken_surrogates() {
        let bytes: Vec<u8> =
            [0x0068u16, 0xD800, 0x0069, 0, 0x0078].iter().flat_map(|unit| unit.to_le_bytes()).collect();
        assert_eq!(decode_utf16(&bytes), "h\u{FFFD}i");
        assert_eq!(decode_utf16(&bytes[..1]), "");
    }
}
