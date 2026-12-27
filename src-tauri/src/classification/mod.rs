//! Decides what kind of text was copied. Everything here is local, deterministic and best effort.

mod code;
mod color;

use crate::storage::Category;

/// Large texts are judged by their beginning.
const INSPECTED_BYTES: usize = 20_000;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Classification {
    pub category: Category,
    pub language: Option<&'static str>,
}

pub fn classify(text: &str) -> Classification {
    let trimmed = text.trim();
    let plain = |category| Classification { category, language: None };

    if is_link(trimmed) {
        return plain(Category::Link);
    }
    if color::is_color(trimmed) {
        return plain(Category::Color);
    }
    if is_json(trimmed) {
        return Classification { category: Category::Code, language: Some("json") };
    }
    let start = &trimmed[..trimmed.floor_char_boundary(INSPECTED_BYTES)];
    match code::detect(start) {
        Some(language) => Classification { category: Category::Code, language },
        None => plain(Category::Text),
    }
}

fn is_link(text: &str) -> bool {
    if text.len() > 8192 || text.chars().any(char::is_whitespace) {
        return false;
    }
    let with_scheme;
    let candidate = if text.len() > 4 && text.is_char_boundary(4) && text[..4].eq_ignore_ascii_case("www.") {
        with_scheme = format!("https://{text}");
        &with_scheme
    } else {
        text
    };
    let Ok(url) = tauri::Url::parse(candidate) else {
        return false;
    };
    match url.scheme() {
        "http" | "https" | "ftp" => url.host_str().is_some_and(|host| !host.is_empty()),
        "mailto" => url.path().contains('@'),
        _ => false,
    }
}

fn is_json(text: &str) -> bool {
    let shaped =
        (text.starts_with('{') && text.ends_with('}')) || (text.starts_with('[') && text.ends_with(']'));
    // The brackets are one byte each, so slicing between them is safe once the shape is known.
    shaped
        && text.len() > 2
        && !text[1..text.len() - 1].trim().is_empty()
        && serde_json::from_str::<serde::de::IgnoredAny>(text).is_ok()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn category(text: &str) -> Category {
        classify(text).category
    }

    #[test]
    fn links() {
        for text in [
            "https://example.com/a?b=c#d",
            "http://localhost:3000",
            " www.rust-lang.org ",
            "mailto:a@b.co",
            "ftp://host/file",
        ] {
            assert_eq!(category(text), Category::Link, "{text}");
        }
        for text in [
            "see https://example.com",
            "C:\\Users\\me",
            "javascript:alert(1)",
            "http://",
            "note: this",
            "www.",
        ] {
            assert_ne!(category(text), Category::Link, "{text}");
        }
    }

    #[test]
    fn colors() {
        for text in [
            "#fff",
            "#FFAA00",
            "#ffaa0080",
            "rgb(249, 115, 22)",
            "rgba(0 0 0 / 50%)",
            "hsl(173, 80%, 40%)",
            "hwb(271 33% 3%)",
            "oklab(0.86 -0.0058 0.1730)",
            "oklch(0.66 0.2118 354.3)",
            "lab(66.8 -52.2 17.7)",
            "cmyk(0%, 50%, 100%, 0%)",
            "hsl(120deg 50% 50%)",
        ] {
            assert_eq!(category(text), Category::Color, "{text}");
        }
        for text in
            ["#ff", "#ggg", "#1234567", "rgb(1, 2)", "rgb(a, b, c)", "#fff and #000", "issue #123 ", "red"]
        {
            assert_ne!(category(text), Category::Color, "{text}");
        }
    }

    #[test]
    fn languages_with_clear_evidence_are_named() {
        let cases = [
            ("json", "{\"a\": [1, 2], \"b\": null}"),
            ("sql", "SELECT id, name FROM users WHERE age > 21;"),
            ("sql", "create table t (\n  id integer primary key\n);"),
            ("sql", "SELECT name, COUNT(*)\nFROM customers\nGROUP BY name;"),
            ("python", "import os\n\ndef main(path):\n    print(os.listdir(path))"),
            ("rust", "fn main() {\n    let mut x = Vec::new();\n    println!(\"{x:?}\");\n}"),
            ("javascript", "const total = items.reduce((a, b) => a + b, 0);\nconsole.log(total);"),
            ("typescript", "interface User {\n  name: string;\n  age: number;\n}"),
            ("html", "<div class=\"card\">\n  <p>Hi</p>\n</div>"),
            ("css", "body {\n  color: red;\n  margin: 0;\n}"),
            ("java", "public class Main {\n  public static void main(String[] args) {\n    System.out.println(1);\n  }\n}"),
            ("cpp", "#include <iostream>\nint main() { std::cout << 1; }"),
            ("go", "package main\n\nfunc main() {\n\tx := 1\n\tfmt.Println(x)\n}"),
            ("bash", "git commit -m \"fix\""),
            ("bash", "npm install react"),
            ("powershell", "Get-ChildItem | Where-Object { $_.Length -gt 1 }"),
        ];
        for (language, text) in cases {
            let result = classify(text);
            assert_eq!((result.category, result.language), (Category::Code, Some(language)), "{text}");
        }
    }

    #[test]
    fn unclear_code_is_generic_code() {
        let result = classify("foo(bar);\nbaz(qux);\nif (x) {\n  y();\n}");
        assert_eq!(result, Classification { category: Category::Code, language: None });
    }

    #[test]
    fn prose_stays_text() {
        for text in [
            "Select an item from the list where possible.",
            "Dear team,\n\nLet me know if this works; I can import the data (again) tomorrow.\n\nThanks",
            "Meeting notes:\n- const effort\n- function rooms\n- class trip",
            "git is a version control system",
            "[1]",
            "[ ]",
            "{}",
            "1, 2, 3",
            "a < b and c > d",
            "Update the settings and set a reminder",
            "नमस्ते दुनिया",
            "👍",
            "price = 5",
        ] {
            let result = classify(text);
            // A list of numbers in brackets is valid JSON, so it is allowed to be code.
            if text != "[1]" {
                assert_eq!(result.category, Category::Text, "{text}");
            }
        }
    }

    #[test]
    fn hostile_input_does_not_panic() {
        for text in [
            "",
            "(",
            "rgb(",
            "rgb()",
            "é#",
            "<",
            "\u{0}\u{0}",
            &"(".repeat(50_000),
            &"é".repeat(30_000),
            &"[".repeat(100_000),
        ] {
            classify(text);
        }
    }
}
