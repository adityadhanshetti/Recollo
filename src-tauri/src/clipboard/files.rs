//! File lists use the `DROPFILES` layout: a 20 byte header, then paths separated by NUL.

const HEADER: usize = 20;
const MAX_FILES: usize = 10_000;

pub fn decode(bytes: &[u8]) -> Vec<String> {
    let Some(header) = bytes.first_chunk::<HEADER>() else {
        return Vec::new();
    };
    let offset = u32::from_le_bytes([header[0], header[1], header[2], header[3]]) as usize;
    let is_unicode = header[16..20] != [0; 4];
    let Some(names) = bytes.get(offset..).filter(|_| offset >= HEADER) else {
        return Vec::new();
    };
    // Every program since Windows NT writes the Unicode form.
    if !is_unicode {
        return Vec::new();
    }
    let units: Vec<u16> = names.as_chunks::<2>().0.iter().map(|pair| u16::from_le_bytes(*pair)).collect();
    units
        .split(|unit| *unit == 0)
        .take_while(|name| !name.is_empty())
        .take(MAX_FILES)
        .map(String::from_utf16_lossy)
        .collect()
}

pub fn encode(paths: &[String]) -> Vec<u8> {
    let mut bytes = vec![0; HEADER];
    bytes[0] = HEADER as u8;
    bytes[16] = 1;
    for path in paths {
        bytes.extend(path.encode_utf16().chain([0]).flat_map(u16::to_le_bytes));
    }
    bytes.extend([0, 0]);
    bytes
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn lists_survive_the_round_trip_and_damaged_ones_are_empty() {
        let paths = vec![r"C:\a b\नमस्ते.txt".to_owned(), r"D:\x".to_owned()];
        assert_eq!(decode(&encode(&paths)), paths);
        for damaged in [&[][..], &[0; 19], &[255; 40], &[0; 40]] {
            assert!(decode(damaged).is_empty());
        }
    }
}
