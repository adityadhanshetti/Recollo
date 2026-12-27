//! Serves stored images to the interface as `recollo://image/<id>` and `recollo://thumbnail/<id>`.
//! WebView2 answers these addresses inside the process, so nothing reaches the network.

use tauri::{
    http::{header, Request, Response, StatusCode},
    Manager, UriSchemeContext, UriSchemeResponder, Wry,
};

use crate::AppState;

pub const SCHEME: &str = "recollo";

pub fn respond(context: UriSchemeContext<'_, Wry>, request: Request<Vec<u8>>, responder: UriSchemeResponder) {
    let app = context.app_handle().clone();
    tauri::async_runtime::spawn(async move {
        let image = match (parse(request.uri().path()), app.try_state::<AppState>()) {
            (Some((id, is_thumbnail)), Some(state)) => state.repository.image(id, is_thumbnail).await.ok(),
            _ => None,
        };
        let status = if image.is_some() { StatusCode::OK } else { StatusCode::NOT_FOUND };
        let response = Response::builder()
            .status(status)
            .header(header::CONTENT_TYPE, "image/png")
            .header(header::X_CONTENT_TYPE_OPTIONS, "nosniff")
            // Deleted images must not live on in the browser cache.
            .header(header::CACHE_CONTROL, "no-store")
            .body(image.unwrap_or_default());
        if let Ok(response) = response {
            responder.respond(response);
        }
    });
}

fn parse(path: &str) -> Option<(i64, bool)> {
    let (kind, id) = path.trim_start_matches('/').split_once('/')?;
    let is_thumbnail = match kind {
        "image" => false,
        "thumbnail" => true,
        _ => return None,
    };
    Some((id.parse().ok()?, is_thumbnail))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_item_numbers_are_accepted() {
        assert_eq!(parse("/image/12"), Some((12, false)));
        assert_eq!(parse("/thumbnail/3"), Some((3, true)));
        for path in ["/", "/image/", "/image/../recollo.db", "/file/1", "/image/1/2"] {
            assert_eq!(parse(path), None, "{path}");
        }
    }
}
