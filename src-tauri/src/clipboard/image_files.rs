//! Pictures, videos and sound copied as files, for example in File Explorer. The files themselves are never kept.

use std::{fs::Metadata, io::Cursor, os::windows::fs::MetadataExt, path::Path};

use image::{metadata::Orientation, DynamicImage, ImageDecoder, ImageReader, RgbaImage};

use super::image::limits;
use crate::storage::is_remote;

const PICTURES: &[&str] = &[
    "jpg", "jpeg", "jfif", "png", "gif", "webp", "bmp", "tif", "tiff", "heic", "heif", "avif", "svg", "ico",
];
const VIDEOS: &[&str] = &["mp4", "m4v", "mov", "avi", "mkv", "webm", "wmv", "mpg", "mpeg"];
const SOUNDS: &[&str] = &["mp3", "wav", "m4a", "aac", "flac", "ogg", "opus", "wma", "aif", "aiff"];
const MAX_FILE_BYTES: u64 = 64 * 1024 * 1024;
/// Offline, recall on open, and recall on data access: reading such a file would download it.
const NOT_ON_THIS_COMPUTER: u32 = 0x1000 | 0x4_0000 | 0x40_0000;

fn is_one_of(path: &str, extensions: &[&str]) -> bool {
    let extension = Path::new(path).extension().and_then(|extension| extension.to_str());
    extension.is_some_and(|own| extensions.iter().any(|known| own.eq_ignore_ascii_case(known)))
}

pub fn is_picture(path: &str) -> bool {
    is_one_of(path, PICTURES)
}

pub fn is_video(path: &str) -> bool {
    is_one_of(path, VIDEOS)
}

/// Whether a copy holds nothing but pictures, videos and sound.
pub fn are_all_media(paths: &[String]) -> bool {
    let is_media = |path: &String| is_picture(path) || is_video(path) || is_one_of(path, SOUNDS);
    !paths.is_empty() && paths.iter().all(is_media)
}

/// The file's details when it is on this computer. Looking further could use the network.
pub fn local_metadata(path: &Path) -> Option<Metadata> {
    if is_remote(path) {
        return None;
    }
    std::fs::metadata(path).ok().filter(|metadata| metadata.file_attributes() & NOT_ON_THIS_COMPUTER == 0)
}

/// Reads a picture for its preview. `None` when it is missing, not on this computer or not readable.
pub fn read(path: &str) -> Option<RgbaImage> {
    let path = Path::new(path);
    let metadata = local_metadata(path)?;
    if !metadata.is_file() || metadata.len() > MAX_FILE_BYTES {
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
    fn only_copies_made_of_media_count() {
        let list = |paths: &[&str]| are_all_media(&paths.iter().map(|p| p.to_string()).collect::<Vec<_>>());
        assert!(list(&[r"C:\a\photo.JPEG", r"C:\a.b\shot.png"]));
        assert!(!list(&[r"C:\a\photo.jpg", r"C:\a\notes.pdf"]));
        assert!(list(&[r"C:\a\clip.MP4", r"C:\a\song.mp3", r"C:\a\shot.png"]));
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
