/// Longest single line that is checked for a key.
const MAX_LINE: usize = 400;

/// Prefixes that providers document for their keys, with the shortest total length that counts.
const KEY_PREFIXES: &[(&str, usize)] = &[
    ("AKIA", 20),
    ("ASIA", 20),
    ("AIza", 39),
    ("ghp_", 36),
    ("gho_", 36),
    ("ghu_", 36),
    ("ghs_", 36),
    ("ghr_", 36),
    ("github_pat_", 40),
    ("glpat-", 26),
    ("npm_", 40),
    ("sk-", 40),
    ("sk_live_", 24),
    ("rk_live_", 24),
    ("xoxb-", 24),
    ("xoxp-", 24),
    ("xapp-", 24),
];

/// Recognizes private keys and the API keys of some providers by their published formats. It cannot
/// recognize passwords or every kind of secret, and the interface must not suggest that it does.
pub fn looks_like_known_key(text: &str) -> bool {
    if text.contains("-----BEGIN ") && text.contains("PRIVATE KEY-----") {
        return true;
    }
    let line = text.trim();
    if line.len() > MAX_LINE || line.contains('\n') {
        return false;
    }
    line.split(|c: char| c.is_whitespace() || matches!(c, '=' | '"' | '\'' | ':' | ',')).any(|token| {
        KEY_PREFIXES.iter().any(|(prefix, length)| {
            token.starts_with(prefix)
                && token.len() >= *length
                && token.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'_' || b == b'-')
                && token.bytes().any(|b| b.is_ascii_digit())
        })
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn recognizes_documented_key_formats() {
        let filler = "a1B2c3D4e5F6g7H8i9J0k1L2m3N4o5P6q7R8s9T0";
        for text in [
            format!("ghp_{filler}"),
            format!("export TOKEN=\"sk_live_{filler}\""),
            "AKIAIOSFODNN7EXAMPLE".into(),
            "-----BEGIN RSA PRIVATE KEY-----\nabc\n-----END RSA PRIVATE KEY-----".into(),
        ] {
            assert!(looks_like_known_key(&text));
        }
    }

    #[test]
    fn leaves_ordinary_text_alone() {
        for text in [
            "sk-learn is a library",
            "npm_config_cache",
            "ghp_",
            "AKIA",
            "https://example.com/sk-1",
            "BEGIN PUBLIC KEY",
        ] {
            assert!(!looks_like_known_key(text), "{text}");
        }
    }
}
