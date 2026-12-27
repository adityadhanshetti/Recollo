use sqlx::{QueryBuilder, Sqlite};

/// The index stores groups of three characters, so shorter words are looked up directly.
const INDEXED_LENGTH: usize = 3;
const MAX_TERMS: usize = 12;

/// Adds conditions so that every word of `search` must appear somewhere in the item.
pub fn push_conditions(sql: &mut QueryBuilder<Sqlite>, search: &str) {
    let (indexed, short): (Vec<&str>, Vec<&str>) =
        search.split_whitespace().take(MAX_TERMS).partition(|term| term.chars().count() >= INDEXED_LENGTH);

    if !indexed.is_empty() {
        sql.push(" AND items.id IN (SELECT rowid FROM clipboard_search WHERE clipboard_search MATCH ")
            .push_bind(match_expression(&indexed))
            .push(")");
    }
    for term in short {
        sql.push(" AND items.searchable_text LIKE ").push_bind(like_pattern(term)).push(" ESCAPE '\\'");
    }
}

/// Quoting turns every word into a literal, so typed operators such as `AND` or `*` have no effect.
fn match_expression(terms: &[&str]) -> String {
    let quoted: Vec<String> = terms.iter().map(|term| format!("\"{}\"", term.replace('"', "\"\""))).collect();
    quoted.join(" AND ")
}

fn like_pattern(term: &str) -> String {
    let escaped = term.replace('\\', "\\\\").replace('%', "\\%").replace('_', "\\_");
    format!("%{escaped}%")
}
