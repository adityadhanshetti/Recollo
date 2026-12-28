//! Serves stored images to the interface as `recollo://image/<id>` and `recollo://thumbnail/<id>`,
//! and small pictures of copied files as `recollo://file/<id>/<position>`.
//! WebView2 answers these addresses inside the process, so nothing reaches the network.

use tauri::{
    http::{header, Request, Response, StatusCode},
    Manager, UriSchemeContext, UriSchemeResponder, Wry,
};

use tokio::sync::Semaphore;

use crate::{
    clipboard::file_thumbnail,
    error::{AppError, AppResult},
    AppState,
};

pub const SCHEME: &str = "recollo";

/// Photos take a lot of memory while they are read, so only a few are read at a time.
static READING: Semaphore = Semaphore::const_new(3);

#[derive(Debug, PartialEq, Eq)]
enum Wanted {
    Image(i64),
    Thumbnail(i64),
    /// A copied file by its position. The page never names a path.
    File(i64, usize),
}

async fn load(state: &AppState, wanted: Wanted) -> AppResult<Vec<u8>> {
    let (id, position) = match wanted {
        Wanted::Image(id) => return state.repository.image(id, false).await,
        Wanted::Thumbnail(id) => return state.repository.image(id, true).await,
        Wanted::File(id, position) => (id, position),
    };
    let mut files = state.repository.payload(id).await?.files;
    if position >= files.len() {
        return Err(AppError::ItemNotFound);
    }
    let path = files.swap_remove(position);
    let _turn = READING.acquire().await;
    tauri::async_runtime::spawn_blocking(move || file_thumbnail(&path))
        .await
        .unwrap_or(Err(AppError::ImageMissing))
}

pub fn respond(context: UriSchemeContext<'_, Wry>, request: Request<Vec<u8>>, responder: UriSchemeResponder) {
    let app = context.app_handle().clone();
    tauri::async_runtime::spawn(async move {
        let image = match (parse(request.uri().path()), app.try_state::<AppState>()) {
            (Some(wanted), Some(state)) => load(&state, wanted).await.ok(),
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

fn parse(path: &str) -> Option<Wanted> {
    let mut parts = path.trim_start_matches('/').split('/');
    let (kind, id) = (parts.next()?, parts.next()?.parse().ok()?);
    let wanted = match kind {
        "image" => Wanted::Image(id),
        "thumbnail" => Wanted::Thumbnail(id),
        "file" => Wanted::File(id, parts.next()?.parse().ok()?),
        _ => return None,
    };
    parts.next().is_none().then_some(wanted)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_numbers_are_accepted() {
        assert_eq!(parse("/image/12"), Some(Wanted::Image(12)));
        assert_eq!(parse("/thumbnail/3"), Some(Wanted::Thumbnail(3)));
        assert_eq!(parse("/file/3/0"), Some(Wanted::File(3, 0)));
        for path in [
            "/",
            "/image/",
            "/image/../recollo.db",
            "/file/1",
            "/file/1/C:",
            "/file/1/-1",
            "/file/1/2/3",
            "/image/1/2",
        ] {
            assert_eq!(parse(path), None, "{path}");
        }
    }
}
