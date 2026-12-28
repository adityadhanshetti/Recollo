/// Hex colors, the CSS color functions, and the color values of Swift and Kotlin. Plain names such as "red" stay text, because they usually are.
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
    if is_code_color(name, arguments) {
        return true;
    }
    let channels = match name.trim_end().to_ascii_lowercase().as_str() {
        "rgb" | "rgba" | "hsl" | "hsla" | "hsv" | "hsb" | "hwb" | "lab" | "lch" | "oklab" | "oklch" => 3,
        "cmyk" | "device-cmyk" => 4,
        _ => return false,
    };
    let mut values = arguments.split([',', '/', ' ']).filter(|part| !part.is_empty());
    let count = values.clone().count();
    // One more value than channels is the opacity.
    (count == channels || count == channels + 1) && values.all(is_channel)
}

/// `UIColor(red: 0.2, green: 0.4, blue: 0.3, alpha: 1)`, the same for `NSColor` and SwiftUI's `Color`,
/// and `Color(0xFF336644)`.
fn is_code_color(name: &str, arguments: &str) -> bool {
    if !matches!(name, "UIColor" | "NSColor" | "Color") {
        return false;
    }
    if let Some(digits) = arguments.trim().strip_prefix("0x") {
        return name == "Color"
            && matches!(digits.len(), 6 | 8)
            && digits.bytes().all(|b| b.is_ascii_hexdigit());
    }
    let mut labels = Vec::new();
    for part in arguments.split(',') {
        let Some((label, value)) = part.split_once(':') else { return false };
        if !value.trim().parse::<f64>().is_ok_and(f64::is_finite) {
            return false;
        }
        labels.push(label.trim());
    }
    matches!(labels[..], ["red", "green", "blue"] | ["red", "green", "blue", "alpha" | "opacity"])
}

fn is_channel(value: &str) -> bool {
    let number =
        ["%", "deg", "rad", "turn"].iter().find_map(|unit| value.strip_suffix(unit)).unwrap_or(value);
    value == "none" || number.parse::<f64>().is_ok_and(f64::is_finite)
}

#[cfg(test)]
mod tests {
    use super::is_color;

    #[test]
    fn color_values_of_code_are_recognized() {
        for color in [
            "UIColor(red: 0.2, green: 0.4, blue: 0.3, alpha: 1.0)",
            "NSColor(red: 1, green: 0, blue: 0)",
            "Color(red: 0.2, green: 0.4, blue: 0.3)",
            "Color(0xFF336644)",
            "hsv(120, 50%, 50%)",
        ] {
            assert!(is_color(color), "{color}");
        }
        for other in
            ["Color(name)", "UIColor(0xFF336644)", "Color(red: x, green: 1, blue: 1)", "Color(0xFFZZ)"]
        {
            assert!(!is_color(other), "{other}");
        }
    }
}
