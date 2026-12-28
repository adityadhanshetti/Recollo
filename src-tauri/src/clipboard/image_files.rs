//! Pictures copied as files, for example in File Explorer. The files themselves are never kept.

use std::{io::Cursor, os::windows::fs::MetadataExt, path::Path};

use image::{metadata::Orientation, DynamicImage, ImageDecoder, ImageReader, RgbaImage};

use super::image::limits;
use crate::storage::is_remote;

const EXTENSIONS: [&str; 14] =
    ["jpg", "jpeg", "jfif", "png", "gif", "webp", "bmp", "tif", "tiff", "heic", "heif", "avif", "svg", "ico"];
const MAX_FILE_BYTES: u64 = 64 * 1024 * 1024;
/// Offline, recall on open, and recall on data access: reading such a file would download it.
const NOT_ON_THIS_COMPUTER: u32 = 0x1000 | 0x4_0000 | 0x40_0000;

pub fn are_all_images(paths: &[String]) -> bool {
    !paths.is_empty()
        && paths.iter().all(|path| {
            let extension = Path::new(path).extension().and_then(|extension| extension.to_str());
            extension.is_some_and(|own| EXTENSIONS.iter().any(|known| own.eq_ignore_ascii_case(known)))
        })
}

/// Reads a picture for its preview. `None` when it is missing, not on this computer or not readable.
pub fn read(path: &str) -> Option<RgbaImage> {
    let path = Path::new(path);
    if is_remote(path) {
        return None;
    }
    let metadata = std::fs::metadata(path).ok()?;
    let is_here = metadata.file_attributes() & NOT_ON_THIS_COMPUTER == 0;
    if !metadata.is_file() || !is_here || metadata.len() > MAX_FILE_BYTES {
        return None;
    }
    let bytes = std::fs::read(path).ok()?;
    let mut reader = ImageReader::new(Cursor::new(bytes)).with_guessed_format().ok()?;
    reader.limits(limits());
    let mut decoder = reader.into_decoder().ok()?;
    // Phones store photos sideways and note how to turn them.
    let orientation = decoder.orientation().unwrap_or(Orientation::NoTransforms);
    let mut image = DynamicImage::from_decoder(decoder).ok()?;
    image.apply_orientation(orientation);
    Some(image.into_rgba8())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_copies_made_of_pictures_count_as_images() {
        let list = |paths: &[&str]| are_all_images(&paths.iter().map(|p| p.to_string()).collect::<Vec<_>>());
        assert!(list(&[r"C:\a\photo.JPEG", r"C:\a.b\shot.png"]));
        assert!(!list(&[r"C:\a\photo.jpg", r"C:\a\notes.pdf"]));
        assert!(!list(&[r"C:\a\png"]));
        assert!(!list(&[]));
    }

    #[test]
    fn unreadable_files_have_no_preview() {
        let dir = tempfile::tempdir().unwrap();
        let broken = dir.path().join("broken.png");
        std::fs::write(&broken, "not a picture").unwrap();
        assert!(read(&broken.display().to_string()).is_none());
        assert!(read(&dir.path().join("gone.png").display().to_string()).is_none());
        assert!(read(r"\\server.invalid\share\a.png").is_none());
    }
}
