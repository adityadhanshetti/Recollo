/// Each marker found counts once. A language needs two of them and more than any other language.
const MARKERS: &[(&str, &[&str])] = &[
    (
        "rust",
        &[
            "fn ",
            "let mut ",
            "impl ",
            "pub fn ",
            "println!(",
            "&self",
            "::new(",
            "-> Result<",
            "use std::",
            "match ",
        ],
    ),
    (
        "python",
        &[
            "def ",
            "    return ",
            "print(",
            "self.",
            "elif ",
            "__init__",
            "import ",
            "lambda ",
            "None",
            "\"\"\"",
        ],
    ),
    (
        "javascript",
        &[
            "const ",
            "=> ",
            "console.log(",
            "===",
            "function ",
            "document.",
            "require(",
            "async ",
            "let ",
            "useEffect(",
        ],
    ),
    (
        "typescript",
        &[
            "interface ",
            ": string",
            ": number",
            ": boolean",
            "export type ",
            "as const",
            ": void",
            "readonly ",
        ],
    ),
    (
        "java",
        &[
            "public class ",
            "public static void ",
            "System.out.",
            "private final ",
            "@Override",
            "import java.",
            "String[] ",
        ],
    ),
    (
        "csharp",
        &[
            "using System",
            "namespace ",
            "Console.WriteLine(",
            "public async Task",
            "get; set;",
            "string[] args",
        ],
    ),
    ("cpp", &["#include <iostream>", "std::", "cout <<", "template <", "nullptr", "int main("]),
    (
        "c",
        &["#include <stdio.h>", "#include <stdlib.h>", "printf(", "malloc(", "int main(", "typedef struct"],
    ),
    ("go", &["package ", "func ", ":= ", "fmt.", "import (", "chan ", "err != nil"]),
    ("php", &["<?php", "$this->", "echo ", "function ", "=> "]),
    ("ruby", &["def ", "end\n", "puts ", "require '", ".each do |", "attr_accessor "]),
    ("swift", &["import SwiftUI", "import UIKit", "var body: some View", "guard let ", "func ", "if let "]),
    ("kotlin", &["fun ", "val ", "println(", "data class ", "?: ", "when ("]),
];

/// `None` means not code. `Some(None)` means code in an uncertain language.
pub fn detect(text: &str) -> Option<Option<&'static str>> {
    if let Some(language) = detect_by_shape(text) {
        return Some(Some(language));
    }
    let is_structured = looks_structured(text);
    if !is_structured {
        return None;
    }

    let mut best = (0, "");
    let mut runner_up = 0;
    for (language, markers) in MARKERS {
        let score = markers.iter().filter(|marker| contains_marker(text, marker)).count();
        if score > best.0 {
            runner_up = best.0;
            best = (score, language);
        } else {
            runner_up = runner_up.max(score);
        }
    }
    Some((best.0 >= 2 && best.0 > runner_up).then_some(best.1))
}

/// Formats that are recognizable from their outline.
fn detect_by_shape(text: &str) -> Option<&'static str> {
    let lower = text.to_ascii_lowercase();
    if lower.starts_with("#!") {
        return Some(if lower.lines().next()?.contains("python") { "python" } else { "bash" });
    }
    if lower.starts_with("<?php") {
        return Some("php");
    }
    if lower.starts_with("<?xml") {
        return Some("xml");
    }
    if lower.starts_with('<') && lower.ends_with('>') && (lower.contains("</") || lower.contains("/>")) {
        return Some("html");
    }
    if is_sql(text, &lower) {
        return Some("sql");
    }
    if is_css(text) {
        return Some("css");
    }
    shell(text, &lower)
}

fn is_sql(text: &str, lower: &str) -> bool {
    // Statements are often spread over lines.
    let lower = lower.split_whitespace().collect::<Vec<_>>().join(" ");
    const STATEMENTS: &[(&str, &str)] = &[
        ("select ", " from "),
        ("insert into ", "values"),
        ("update ", " set "),
        ("delete from ", ""),
        ("create table ", "("),
        ("alter table ", ""),
        ("with ", " as ("),
    ];
    let matches = STATEMENTS.iter().any(|(start, then)| lower.starts_with(start) && lower.contains(then));
    // Prose can start with "Select ... from" too, so punctuation or capitals must back it up.
    matches
        && (text.ends_with(';')
            || text.contains('*')
            || text.contains('=')
            || (text.starts_with("SELECT") && text.contains("FROM")))
}

fn is_css(text: &str) -> bool {
    if !text.ends_with('}') || !text.contains('{') {
        return false;
    }
    let declarations: Vec<&str> = text
        .lines()
        .map(str::trim)
        .filter(|line| !line.is_empty() && !line.ends_with(['{', '}']) && !line.starts_with("/*"))
        .collect();
    !declarations.is_empty()
        && declarations.iter().all(|line| {
            line.ends_with(';')
                && line.split_once(':').is_some_and(|(name, value)| {
                    name.bytes().all(|b| b.is_ascii_lowercase() || b == b'-')
                        && !matches!(
                            value.trim_end_matches(';').trim(),
                            "string" | "number" | "boolean" | "any" | "void"
                        )
                })
        })
}

fn shell(text: &str, lower: &str) -> Option<&'static str> {
    const COMMANDS: &[(&str, &[&str])] = &[
        (
            "git",
            &[
                "add", "branch", "checkout", "clone", "commit", "diff", "fetch", "log", "merge", "pull",
                "push", "rebase", "reset", "stash", "status", "switch",
            ],
        ),
        ("npm", &["ci", "i", "init", "install", "run", "start", "test"]),
        ("pnpm", &["add", "dev", "i", "install", "run"]),
        ("yarn", &["add", "dev", "install", "run"]),
        ("cargo", &["add", "build", "check", "clippy", "install", "run", "test"]),
        ("docker", &["build", "compose", "exec", "logs", "ps", "pull", "run"]),
        ("pip", &["freeze", "install", "uninstall"]),
        ("kubectl", &["apply", "describe", "exec", "get", "logs"]),
        ("sudo", &["apt", "apt-get", "systemctl"]),
    ];
    if text.contains("$env:") || text.contains("$_.") || lower.starts_with("get-childitem") {
        return Some("powershell");
    }
    let mut words = text.lines().next()?.trim_start_matches("$ ").split_whitespace();
    let (program, action) = (words.next()?, words.next()?);
    COMMANDS.iter().any(|(name, actions)| *name == program && actions.contains(&action)).then_some("bash")
}

/// Whether the punctuation looks like a program rather than like sentences.
fn looks_structured(text: &str) -> bool {
    let lines: Vec<&str> = text.lines().map(str::trim_end).filter(|line| !line.trim().is_empty()).collect();
    let code_endings = lines.iter().filter(|line| line.ends_with([';', '{', '}', ')', ':', '('])).count();
    let indented_block = lines.windows(2).any(|pair| {
        pair[0].ends_with([':', '{'])
            && pair[1].starts_with([' ', '\t'])
            && pair[1].contains(['(', '=', ';', ':'])
    });
    let calls = text.contains("();") || text.contains(");") || text.contains("=> {") || text.contains(") {");
    (calls && code_endings * 2 >= lines.len()) || (indented_block && code_endings * 3 >= lines.len())
}

/// A marker that starts with a letter must start a word, so "fn " is not found in "autumn fn".
fn contains_marker(text: &str, marker: &str) -> bool {
    let needs_boundary = marker.starts_with(|c: char| c.is_ascii_alphabetic());
    text.match_indices(marker).any(|(index, _)| {
        !needs_boundary || !text[..index].ends_with(|c: char| c.is_alphanumeric() || c == '_')
    })
}
