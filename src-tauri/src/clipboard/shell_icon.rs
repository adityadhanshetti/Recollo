//! The icon that File Explorer shows for a file, or a frame of a video.

use std::{mem::size_of, path::Path};

use image::RgbaImage;
use windows::{
    core::HSTRING,
    Win32::{
        Foundation::SIZE,
        Graphics::Gdi::{
            CreateCompatibleDC, DeleteDC, DeleteObject, GetDIBits, GetObjectW, BITMAP, BITMAPINFO,
            BITMAPINFOHEADER, DIB_RGB_COLORS, HBITMAP,
        },
        System::Com::{CoInitializeEx, CoUninitialize, COINIT_APARTMENTTHREADED},
        UI::Shell::{
            IShellItemImageFactory, SHCreateItemFromParsingName, SIIGBF_ICONONLY, SIIGBF_RESIZETOFIT,
            SIIGBF_THUMBNAILONLY,
        },
    },
};

use super::image_files::{is_video, local_metadata};

const ICON_SIDE: i32 = 96;
const FRAME_SIDE: i32 = 320;
/// Shortcuts take their icon from somewhere else, which can be a network location or a web site.
const POINTS_ELSEWHERE: [&str; 5] = ["lnk", "url", "website", "library-ms", "searchconnector-ms"];

/// Blocks for a moment, so call it from a thread that may wait.
pub fn read(path: &str) -> Option<RgbaImage> {
    let file = Path::new(path);
    let extension = file.extension().and_then(|extension| extension.to_str()).unwrap_or_default();
    if POINTS_ELSEWHERE.iter().any(|known| extension.eq_ignore_ascii_case(known)) {
        return None;
    }
    local_metadata(file)?;
    // Every successful call needs its own CoUninitialize, also when the thread was ready before.
    let is_ready = unsafe { CoInitializeEx(None, COINIT_APARTMENTTHREADED) }.is_ok();
    // Only videos are opened for a picture. For the rest, Windows looks up the icon of the type.
    let image = if is_video(path) {
        ask(path, FRAME_SIDE, SIIGBF_THUMBNAILONLY)
    } else {
        ask(path, ICON_SIDE, SIIGBF_ICONONLY)
    };
    if is_ready {
        unsafe { CoUninitialize() };
    }
    image
}

fn ask(path: &str, side: i32, kind: windows::Win32::UI::Shell::SIIGBF) -> Option<RgbaImage> {
    unsafe {
        let factory: IShellItemImageFactory = SHCreateItemFromParsingName(&HSTRING::from(path), None).ok()?;
        let bitmap = factory.GetImage(SIZE { cx: side, cy: side }, SIIGBF_RESIZETOFIT | kind).ok()?;
        let image = pixels(bitmap);
        let _ = DeleteObject(bitmap.into());
        image
    }
}

unsafe fn pixels(bitmap: HBITMAP) -> Option<RgbaImage> {
    let mut details = BITMAP::default();
    let size = size_of::<BITMAP>() as i32;
    if GetObjectW(bitmap.into(), size, Some((&raw mut details).cast())) == 0 {
        return None;
    }
    let (width, height) = (details.bmWidth, details.bmHeight);
    if !(1..=1024).contains(&width) || !(1..=1024).contains(&height) {
        return None;
    }
    let mut info = BITMAPINFO {
        bmiHeader: BITMAPINFOHEADER {
            biSize: size_of::<BITMAPINFOHEADER>() as u32,
            biWidth: width,
            // Negative means that the first row is the top one.
            biHeight: -height,
            biPlanes: 1,
            biBitCount: 32,
            ..Default::default()
        },
        ..Default::default()
    };
    let mut bytes = vec![0u8; width as usize * height as usize * 4];
    let context = CreateCompatibleDC(None);
    let rows = GetDIBits(
        context,
        bitmap,
        0,
        height as u32,
        Some(bytes.as_mut_ptr().cast()),
        &mut info,
        DIB_RGB_COLORS,
    );
    let _ = DeleteDC(context);
    if rows != height {
        return None;
    }
    let is_opaque = bytes.as_chunks::<4>().0.iter().all(|pixel| pixel[3] == 0);
    for pixel in bytes.as_chunks_mut::<4>().0 {
        pixel.swap(0, 2);
        let alpha = u32::from(pixel[3]);
        if is_opaque {
            pixel[3] = 255;
        } else if alpha > 0 {
            // Windows stores the channels already multiplied by the opacity.
            pixel[..3]
                .iter_mut()
                .for_each(|channel| *channel = (u32::from(*channel) * 255 / alpha).min(255) as u8);
        }
    }
    RgbaImage::from_raw(width as u32, height as u32, bytes)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn local_files_have_an_icon_and_shortcuts_are_left_alone() {
        let dir = tempfile::tempdir().unwrap();
        let named = |name: &str| {
            let path = dir.path().join(name);
            std::fs::write(&path, "x").unwrap();
            path.display().to_string()
        };
        let icon = read(&named("notes.txt")).unwrap();
        assert!(icon.pixels().any(|pixel| pixel.0[3] > 0));
        assert!(read(&dir.path().display().to_string()).is_some());
        // Not a real video, so it has no frame.
        assert!(read(&named("clip.mp4")).is_none());
        assert!(read(&named("page.url")).is_none());
        assert!(read(&dir.path().join("gone.txt").display().to_string()).is_none());
        assert!(read(r"\\server.invalid\share\a.txt").is_none());
    }
}
