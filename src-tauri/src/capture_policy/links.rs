/// Parameters that only tell a site where a visitor came from.
const TRACKERS: &[&str] = &[
    "fbclid",
    "gclid",
    "gbraid",
    "wbraid",
    "dclid",
    "msclkid",
    "yclid",
    "twclid",
    "ttclid",
    "igshid",
    "igsh",
    "mc_cid",
    "mc_eid",
    "mkt_tok",
    "_hsenc",
    "_hsmi",
    "vero_id",
    "oly_anon_id",
    "oly_enc_id",
    "srsltid",
];

fn is_tracker(parameter: &str) -> bool {
    let name = parameter.split('=').next().unwrap_or_default().to_ascii_lowercase();
    name.starts_with("utm_") || TRACKERS.contains(&name.as_str())
}

/// The link without tracking parameters, or `None` when the text is not a link or has none. The
/// interface has the same rules for its preview, in `src/services/links.ts`.
pub fn without_tracking(text: &str) -> Option<String> {
    let link = text.trim();
    if !(link.starts_with("http://") || link.starts_with("https://") || link.starts_with("www."))
        || link.contains(char::is_whitespace)
    {
        return None;
    }
    let (address, fragment) = link.split_at(link.find('#').unwrap_or(link.len()));
    let (page, query) = address.split_once('?')?;
    let kept: Vec<&str> = query.split('&').filter(|parameter| !is_tracker(parameter)).collect();
    if kept.len() == query.split('&').count() {
        return None;
    }
    let mark = if kept.is_empty() { "" } else { "?" };
    Some(format!("{page}{mark}{}{fragment}", kept.join("&")))
}

/// A rule such as `example.com` covers that site and its subdomains. With a path, such as
/// `example.com/private`, it covers the addresses that start with it.
pub fn is_excluded_link(link: &str, rules: &[String]) -> bool {
    let link = plain(link);
    rules.iter().map(|rule| plain(rule)).filter(|rule| !rule.is_empty()).any(|rule| {
        let host_end = link.find(['/', '?', '#', ':']).unwrap_or(link.len());
        let starts = std::iter::once(0).chain(link[..host_end].match_indices('.').map(|(at, _)| at + 1));
        starts.into_iter().any(|start| {
            link[start..].strip_prefix(rule.as_str()).is_some_and(|rest| {
                rule.contains('/') || rest.is_empty() || rest.starts_with(['/', '?', '#', ':'])
            })
        })
    })
}

fn plain(link: &str) -> String {
    let link = link.trim().to_lowercase();
    let link = link.split_once("://").map_or(link.as_str(), |(_, rest)| rest);
    link.strip_prefix("www.").unwrap_or(link).trim_end_matches('/').to_owned()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_tracking_parameters_are_removed() {
        let clean = |link| without_tracking(link);
        assert_eq!(
            clean("https://a.example/?utm_source=x&id=7&fbclid=1#top").as_deref(),
            Some("https://a.example/?id=7#top")
        );
        assert_eq!(clean(" https://a.example/p?gclid=1 ").as_deref(), Some("https://a.example/p"));
        for untouched in
            ["https://a.example/?id=7", "https://a.example/#?utm_source=x", "see ?utm_source=x", "text"]
        {
            assert_eq!(clean(untouched), None, "{untouched}");
        }
    }

    #[test]
    fn rules_cover_a_site_and_not_its_lookalikes() {
        let rules = vec!["example.com".to_owned(), "https://www.shop.example/private/".to_owned()];
        for link in [
            "https://example.com",
            "http://www.example.com/a?b",
            "https://mail.EXAMPLE.com:8080/",
            "shop.example/private/7",
        ] {
            assert!(is_excluded_link(link, &rules), "{link}");
        }
        for link in [
            "https://notexample.com",
            "https://example.com.evil.test",
            "https://a.test/?u=example.com",
            "https://shop.example/public",
        ] {
            assert!(!is_excluded_link(link, &rules), "{link}");
        }
        assert!(!is_excluded_link("https://a.test", &[" ".into()]));
    }
}
