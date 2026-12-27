/// Hex colors and the CSS color functions. Plain names such as "red" stay text, because they usually are.
pub fn is_color(text: &str) -> bool {
    if let Some(digits) = text.strip_prefix('#') {
        return matches!(digits.len(), 3 | 4 | 6 | 8) && digits.bytes().all(|byte| byte.is_ascii_hexdigit());
    }
    if text.len() > 80 {
        return false;
    }
    let Some((name, arguments)) = text.strip_suffix(')').and_then(|text| text.split_once('(')) else {
        return false;
    };
    let channels = match name.trim_end().to_ascii_lowercase().as_str() {
        "rgb" | "rgba" | "hsl" | "hsla" | "hwb" | "lab" | "lch" | "oklab" | "oklch" => 3,
        "cmyk" | "device-cmyk" => 4,
        _ => return false,
    };
    let mut values = arguments.split([',', '/', ' ']).filter(|part| !part.is_empty());
    let count = values.clone().count();
    // One more value than channels is the opacity.
    (count == channels || count == channels + 1) && values.all(is_channel)
}

fn is_channel(value: &str) -> bool {
    let number =
        ["%", "deg", "rad", "turn"].iter().find_map(|unit| value.strip_suffix(unit)).unwrap_or(value);
    value == "none" || number.parse::<f64>().is_ok_and(f64::is_finite)
}
