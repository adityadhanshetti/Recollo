use std::io::Cursor;

use image::{
    codecs::{
        bmp::BmpDecoder,
        png::{CompressionType, FilterType, PngDecoder, PngEncoder},
    },
    DynamicImage, ImageDecoder, ImageEncoder, Limits, RgbaImage,
};

use crate::error::{AppError, AppResult};

/// Copied images are untrusted: a tiny file can claim to be enormous.
const MAX_SIDE: u32 = 20_000;
const MAX_DECODED_BYTES: u64 = 512 * 1024 * 1024;
const THUMBNAIL_SIDE: u32 = 320;
/// Enough for the preview pane. The original stays in its file.
const PREVIEW_SIDE: u32 = 960;
const DIB_HEADER: u32 = 40;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ImageEncoding {
    Png,
    /// A bitmap without its file header, the usual clipboard form.
    Dib,
}

pub fn decode(bytes: &[u8], encoding: ImageEncoding) -> AppResult<RgbaImage> {
    match encoding {
        ImageEncoding::Png => read(PngDecoder::new(Cursor::new(bytes)).map_err(unreadable)?),
        ImageEncoding::Dib => {
            let decoder = BmpDecoder::new_without_file_header(Cursor::new(bytes)).map_err(unreadable)?;
            let mut image = read(decoder)?;
            // Many programs leave the unused fourth byte at zero, which would mean invisible.
            if image.pixels().all(|pixel| pixel.0[3] == 0) {
                image.pixels_mut().for_each(|pixel| pixel.0[3] = 255);
            }
            Ok(image)
        }
    }
}

fn read(mut decoder: impl ImageDecoder) -> AppResult<RgbaImage> {
    decoder.set_limits(limits()).map_err(unreadable)?;
    if decoder.total_bytes() > MAX_DECODED_BYTES {
        return Err(AppError::UnreadableImage);
    }
    Ok(DynamicImage::from_decoder(decoder).map_err(unreadable)?.into_rgba8())
}

pub fn limits() -> Limits {
    let mut limits = Limits::default();
    limits.max_image_width = Some(MAX_SIDE);
    limits.max_image_height = Some(MAX_SIDE);
    limits.max_alloc = Some(MAX_DECODED_BYTES);
    limits
}

pub fn encode_png(image: &RgbaImage) -> AppResult<Vec<u8>> {
    let mut bytes = Vec::new();
    let encoder = PngEncoder::new_with_quality(&mut bytes, CompressionType::Fast, FilterType::Adaptive);
    let color = image::ExtendedColorType::Rgba8;
    encoder.write_image(image, image.width(), image.height(), color).map_err(unreadable)?;
    Ok(bytes)
}

/// A small copy for lists, or `None` when the image is small already.
pub fn thumbnail(image: &RgbaImage) -> Option<RgbaImage> {
    shrink(image, THUMBNAIL_SIDE)
}

/// A copy for the preview pane, or `None` when the image is small already.
pub fn preview(image: &RgbaImage) -> Option<RgbaImage> {
    shrink(image, PREVIEW_SIDE)
}

fn shrink(image: &RgbaImage, longest_side: u32) -> Option<RgbaImage> {
    let longest = image.width().max(image.height());
    if longest <= longest_side {
        return None;
    }
    let scaled = |side: u32| (u64::from(side) * u64::from(longest_side) / u64::from(longest)).max(1) as u32;
    Some(image::imageops::thumbnail(image, scaled(image.width()), scaled(image.height())))
}

/// Builds the bitmap form that nearly every program can paste.
pub fn encode_dib(image: &RgbaImage) -> Vec<u8> {
    let has_alpha = image.pixels().any(|pixel| pixel.0[3] != 255);
    let pixel_bytes = if has_alpha { 4 } else { 3 };
    let row = image.width() as usize * pixel_bytes;
    let padding = row.next_multiple_of(4) - row;
    let size = (row + padding) * image.height() as usize;

    let mut dib = Vec::with_capacity(DIB_HEADER as usize + size);
    dib.extend(DIB_HEADER.to_le_bytes());
    dib.extend((image.width() as i32).to_le_bytes());
    dib.extend((image.height() as i32).to_le_bytes());
    dib.extend(1u16.to_le_bytes());
    dib.extend((pixel_bytes as u16 * 8).to_le_bytes());
    dib.extend(0u32.to_le_bytes());
    dib.extend((size as u32).to_le_bytes());
    dib.extend([0; 16]);
    // Rows go from the bottom up.
    for pixels in image.rows().rev() {
        for pixel in pixels {
            let [red, green, blue, alpha] = pixel.0;
            dib.extend_from_slice(&[blue, green, red, alpha][..pixel_bytes]);
        }
        dib.resize(dib.len() + padding, 0);
    }
    dib
}

fn unreadable(_: image::ImageError) -> AppError {
    AppError::UnreadableImage
}

#[cfg(test)]
mod tests {
    use super::*;

    fn sample(width: u32, height: u32, alpha: u8) -> RgbaImage {
        RgbaImage::from_fn(width, height, |x, y| image::Rgba([x as u8, y as u8, 7, alpha]))
    }

    #[test]
    fn both_clipboard_forms_keep_every_pixel() {
        for image in [sample(5, 3, 255), sample(7, 2, 128)] {
            assert_eq!(decode(&encode_png(&image).unwrap(), ImageEncoding::Png).unwrap(), image);
        }
        let opaque = sample(5, 3, 255);
        assert_eq!(decode(&encode_dib(&opaque), ImageEncoding::Dib).unwrap(), opaque);
    }

    #[test]
    fn an_unused_alpha_channel_does_not_hide_the_image() {
        let decoded = decode(&encode_dib(&sample(4, 4, 0)), ImageEncoding::Dib).unwrap();
        assert!(decoded.pixels().all(|pixel| pixel.0[3] == 255));
    }

    #[test]
    fn damaged_and_oversized_images_are_refused() {
        let mut bomb = encode_dib(&sample(4, 4, 255));
        bomb[4..12].copy_from_slice(&[0xFF, 0xFF, 0xFF, 0x7F, 0xFF, 0xFF, 0xFF, 0x7F]);
        let png = encode_png(&sample(50, 50, 255)).unwrap();
        for (bytes, encoding) in [
            (&bomb[..], ImageEncoding::Dib),
            (&[][..], ImageEncoding::Dib),
            (&[1, 2, 3][..], ImageEncoding::Png),
            (&png[..png.len() / 2], ImageEncoding::Png),
        ] {
            assert!(matches!(decode(bytes, encoding), Err(AppError::UnreadableImage)));
        }
    }

    #[test]
    fn thumbnails_keep_the_proportions() {
        assert!(thumbnail(&sample(320, 100, 255)).is_none());
        assert_eq!(thumbnail(&sample(1600, 800, 255)).unwrap().dimensions(), (320, 160));
        assert_eq!(thumbnail(&sample(4000, 2, 255)).unwrap().dimensions(), (320, 1));
    }
}
