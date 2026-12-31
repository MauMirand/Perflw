//! Pictures: their size, and smaller copies of them.
use crate::fail::{Fail, Res};
use image::{codecs::jpeg::JpegEncoder, imageops::FilterType, DynamicImage, ImageDecoder, ImageFormat, ImageReader};
use std::io::Cursor;

fn bad() -> Fail { Fail::new("ERR_IMAGE", "This picture could not be read.") }
fn open(data: &[u8]) -> Res<DynamicImage> {
    let mut reader = ImageReader::new(Cursor::new(data)).with_guessed_format().map_err(|_| bad())?;
    let mut limits = image::Limits::default();
    limits.max_alloc = Some(512 * 1024 * 1024);
    reader.limits(limits);
    let mut decoder = reader.into_decoder().map_err(|_| bad())?;
    let turn = decoder.orientation().ok();
    let mut picture = DynamicImage::from_decoder(decoder).map_err(|_| bad())?;
    if let Some(turn) = turn { picture.apply_orientation(turn); } // a photo from a phone says which way is up
    Ok(picture)
}
pub fn size(data: &[u8]) -> Res<(u32, u32)> {
    // The whole picture is read, not its first lines alone: a damaged file must not count as a picture.
    let p = open(data)?; Ok((p.width(), p.height()))
}
/// `kind`: "jpg" (with `quality`) or "png". `white`: no see-through parts.
pub fn resize(data: &[u8], width: u32, height: u32, kind: &str, quality: u8, white: bool) -> Res<Vec<u8>> {
    let small = open(data)?.resize_exact(width.max(1), height.max(1), FilterType::CatmullRom);
    let mut out = Cursor::new(Vec::new());
    if kind == "jpg" {
        JpegEncoder::new_with_quality(&mut out, quality).encode_image(&small.to_rgb8()).map_err(|_| bad())?;
    } else {
        let done = if white {
            let mut flat = small.to_rgba8();
            for p in flat.pixels_mut() { let a = p.0[3] as u32; for c in 0..3 { p.0[c] = ((p.0[c] as u32 * a + 255 * (255 - a) + 127) / 255) as u8; } p.0[3] = 255; }
            DynamicImage::ImageRgba8(flat)
        } else { small };
        done.write_to(&mut out, ImageFormat::Png).map_err(|_| bad())?;
    }
    Ok(out.into_inner())
}
