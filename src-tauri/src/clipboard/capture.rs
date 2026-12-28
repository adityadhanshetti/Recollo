use sha2::{Digest, Sha256};

use std::{sync::Arc, time::Duration};

use super::{access, image, image_files, shell_icon, CopiedImage, Snapshot};
use crate::{
    capture_policy,
    classification::classify,
    entitlements::Features,
    error::{AppError, AppResult},
    retention::HistoryCleanup,
    settings::SettingsService,
    storage::{hex, Category, ClipboardRepository, Content, NewItem, SavedItem},
};

const KEY_LIFETIME: Duration = Duration::from_secs(90);

/// Turns clipboard snapshots into history entries.
#[derive(Clone)]
pub struct CaptureService {
    repository: ClipboardRepository,
    cleanup: HistoryCleanup,
    settings: Arc<SettingsService>,
    features: Features,
}

/// What storing one snapshot changed.
pub struct Captured {
    pub item: SavedItem,
    pub removed: u64,
}

impl CaptureService {
    pub fn new(
        repository: ClipboardRepository,
        cleanup: HistoryCleanup,
        settings: Arc<SettingsService>,
        features: Features,
    ) -> Self {
        Self { repository, cleanup, settings, features }
    }

    pub async fn clean_up(&self) -> AppResult<u64> {
        self.cleanup.run(&self.settings.current()).await
    }

    /// Moves picture files that older versions listed under Files. Returns how many moved.
    pub async fn move_media_files(&self) -> AppResult<usize> {
        let mut moved = 0;
        for (id, list) in self.repository.file_lists().await? {
            let paths: Vec<String> = list.lines().map(str::to_owned).collect();
            if !image_files::are_all_media(&paths) {
                continue;
            }
            // Going over the limit of the edition would stop new copies from being saved.
            let images = self.repository.overview().await?.removable_images;
            if self.features.images.is_some_and(|limit| images >= i64::from(limit)) {
                break;
            }
            let work = tauri::async_runtime::spawn_blocking(move || picture_previews(&paths));
            let previews = work.await.map_err(|_| AppError::UnreadableImage)??;
            self.repository.turn_into_image(id, &previews).await?;
            moved += 1;
        }
        Ok(moved)
    }

    /// Returns `None` when the snapshot holds nothing worth keeping.
    pub async fn process(&self, snapshot: Snapshot) -> AppResult<Option<Captured>> {
        let settings = self.settings.current();
        let item = if !snapshot.files.is_empty() {
            // Pictures are read and scaled for their preview, which must not happen on the async threads.
            let work = tauri::async_runtime::spawn_blocking(move || file_item(&snapshot.files));
            Some(work.await.map_err(|_| AppError::UnreadableImage)??)
        } else if let Some(image) = snapshot.image {
            // Decoding keeps a processor core busy, which must not happen on the async threads.
            let work = tauri::async_runtime::spawn_blocking(move || image_item(&image));
            Some(work.await.map_err(|_| AppError::UnreadableImage)??)
        } else {
            let Some(text) = snapshot.text.filter(|text| !text.trim().is_empty()) else {
                return Ok(None);
            };
            if settings.skip_known_keys && capture_policy::looks_like_known_key(&text) {
                if settings.clear_known_keys {
                    clear_later(snapshot.sequence);
                }
                return Ok(None);
            }
            let item = text_item(text, snapshot.html);
            if item.category == Category::Link
                && capture_policy::is_excluded_link(&item.searchable_text, &settings.excluded_links)
            {
                return Ok(None);
            }
            Some(item)
        };
        let Some(mut item) = item else {
            return Ok(None);
        };
        item.source_application = snapshot.source_application;
        if !self.repository.exists(&item.content_hash).await? {
            let overview = self.repository.overview().await?;
            if self.features.is_over(overview.removable, overview.removable_images) {
                return Ok(None);
            }
        }
        let item = self.repository.save(&item).await?;
        let mut removed = 0;
        if item.created {
            removed = self.cleanup.run(&settings).await? + self.cleanup.make_room(&self.features).await?;
        }
        Ok(Some(Captured { item, removed }))
    }
}

/// Takes a copied key off the clipboard after enough time to paste it.
fn clear_later(sequence: u32) {
    tauri::async_runtime::spawn(async move {
        tokio::time::sleep(KEY_LIFETIME).await;
        let _ = tauri::async_runtime::spawn_blocking(move || access::clear_if_unchanged(sequence)).await;
    });
}

pub fn text_item(text: String, html: Option<String>) -> NewItem {
    let class = classify(&text);
    NewItem {
        category: class.category,
        content_hash: text_hash(&text),
        language: class.language.map(str::to_owned),
        source_application: None,
        searchable_text: text.clone(),
        contents: [Some(Content::Text(text)), html.map(Content::Html)].into_iter().flatten().collect(),
    }
}

fn file_item(paths: &[String]) -> AppResult<NewItem> {
    let list = paths.join("\n");
    let is_image = image_files::are_all_media(paths);
    let mut contents = vec![Content::Files(list.clone())];
    if is_image {
        contents.extend(picture_previews(paths)?);
    }
    Ok(NewItem {
        category: if is_image { Category::Image } else { Category::File },
        content_hash: content_hash("files", &[list.as_bytes()]),
        language: None,
        source_application: None,
        searchable_text: list,
        contents,
    })
}

/// A small picture of one copied file, made when it is shown and never stored: the picture itself, a
/// frame of a video, or the icon that Windows has for the file.
pub fn file_thumbnail(path: &str) -> AppResult<Vec<u8>> {
    let picture = if image_files::is_picture(path) { image_files::read(path) } else { None };
    let pixels = picture.or_else(|| shell_icon::read(path)).ok_or(AppError::ImageMissing)?;
    image::encode_png(&image::thumbnail(&pixels).unwrap_or(pixels))
}

/// Pictures of the first file that can be read, or nothing.
fn picture_previews(paths: &[String]) -> AppResult<Vec<Content>> {
    const TRIED: usize = 5;
    let Some(pixels) = paths
        .iter()
        .filter(|path| image_files::is_picture(path))
        .take(TRIED)
        .find_map(|path| image_files::read(path))
    else {
        return Ok(Vec::new());
    };
    let preview = image::preview(&pixels).unwrap_or(pixels);
    let mut contents = vec![Content::Image(image::encode_png(&preview)?)];
    if let Some(small) = image::thumbnail(&preview) {
        contents.push(Content::Thumbnail(image::encode_png(&small)?));
    }
    Ok(contents)
}

/// The hash covers the pixels, so the same picture is one item however a program encoded it.
fn image_item(copied: &CopiedImage) -> AppResult<NewItem> {
    let pixels = image::decode(&copied.bytes, copied.encoding)?;
    let (width, height) = pixels.dimensions();
    let mut contents = vec![Content::Image(image::encode_png(&pixels)?)];
    if let Some(small) = image::thumbnail(&pixels) {
        contents.push(Content::Thumbnail(image::encode_png(&small)?));
    }
    Ok(NewItem {
        category: Category::Image,
        content_hash: content_hash("image", &[&width.to_le_bytes(), &height.to_le_bytes(), pixels.as_raw()]),
        language: None,
        source_application: None,
        searchable_text: format!("Image {width} × {height}"),
        contents,
    })
}

/// Line endings do not make text a different item: programs convert them freely.
pub fn text_hash(text: &str) -> String {
    content_hash("text", &[text.replace("\r\n", "\n").as_bytes()])
}

fn content_hash(kind: &str, parts: &[&[u8]]) -> String {
    let mut hasher = Sha256::new();
    hasher.update(kind.as_bytes());
    hasher.update([0]);
    parts.iter().for_each(|part| hasher.update(part));
    hex(&hasher.finalize())
}

#[cfg(test)]
mod tests {
    use super::{super::ImageEncoding, *};
    use crate::{
        settings::SettingsPatch,
        storage::{AssetStore, HistoryQuery, Section},
    };

    fn copied(text: &str) -> Snapshot {
        Snapshot { text: Some(text.into()), ..Default::default() }
    }

    async fn service(dir: &tempfile::TempDir) -> (CaptureService, ClipboardRepository, sqlx::SqlitePool) {
        let pool = crate::storage::open(dir.path()).await.unwrap();
        let assets = AssetStore::new(dir.path().into(), pool.clone());
        let repository = ClipboardRepository::new(pool.clone(), assets.clone());
        let settings = Arc::new(SettingsService::load(pool.clone()).await.unwrap());
        let cleanup = HistoryCleanup::new(pool.clone(), assets);
        (CaptureService::new(repository.clone(), cleanup, settings, Features::current()), repository, pool)
    }

    #[tokio::test]
    async fn one_picture_in_two_encodings_is_one_item_and_leaves_no_files_behind() {
        let dir = tempfile::tempdir().unwrap();
        let (capture, repository, pool) = service(&dir).await;
        let pixels = ::image::RgbaImage::from_fn(900, 500, |x, y| ::image::Rgba([x as u8, y as u8, 9, 255]));
        let png = image::encode_png(&pixels).unwrap();
        let copied = |bytes, encoding| Snapshot {
            image: Some(CopiedImage { bytes, encoding, memory: None }),
            ..Default::default()
        };
        let first = capture.process(copied(png.clone(), ImageEncoding::Png)).await.unwrap().unwrap().item;
        let dib = image::encode_dib(&pixels);
        let again = capture.process(copied(dib, ImageEncoding::Dib)).await.unwrap().unwrap().item;
        assert_eq!((again.id, again.created), (first.id, false));

        let restored = repository.payload(first.id).await.unwrap().png.unwrap();
        assert_eq!(image::decode(&restored, ImageEncoding::Png).unwrap(), pixels);
        let small = repository.image(first.id, true).await.unwrap();
        assert_eq!(image::decode(&small, ImageEncoding::Png).unwrap().width(), 320);
        assert!(capture.process(copied(vec![1, 2, 3], ImageEncoding::Png)).await.is_err());

        repository.delete(first.id).await.unwrap();
        let files = std::fs::read_dir(dir.path().join("assets")).unwrap().flatten();
        assert_eq!(files.map(|folder| std::fs::read_dir(folder.path()).unwrap().count()).sum::<usize>(), 0);
        pool.close().await;
    }

    #[tokio::test]
    async fn file_lists_keep_their_order_and_report_missing_files() {
        let dir = tempfile::tempdir().unwrap();
        let (capture, repository, pool) = service(&dir).await;
        let present = dir.path().join("recollo.db").display().to_string();
        let files = vec![r"C:\definitely\gone.pdf".to_owned(), present];
        let snapshot = Snapshot { files: files.clone(), ..Default::default() };
        let id = capture.process(snapshot).await.unwrap().unwrap().item.id;
        assert_eq!(repository.payload(id).await.unwrap().files, files);
        let detail = repository.get(id).await.unwrap();
        let states: Vec<_> = detail.files.iter().map(|file| file.byte_size.is_some()).collect();
        assert_eq!((states, detail.summary.file_count), (vec![false, true], 2));
        pool.close().await;
    }

    #[tokio::test]
    async fn picture_files_are_images_that_paste_as_files() {
        let dir = tempfile::tempdir().unwrap();
        let (capture, repository, pool) = service(&dir).await;
        let photo = dir.path().join("photo.JPG");
        let pixels = ::image::RgbImage::from_fn(1200, 600, |x, y| ::image::Rgb([x as u8, y as u8, 9]));
        pixels.save(&photo).unwrap();
        let gone = r"C:\definitely\gone.png".to_owned();
        for (files, has_preview) in
            [(vec![photo.display().to_string(), gone.clone()], true), (vec![gone.clone()], false)]
        {
            let snapshot = Snapshot { files: files.clone(), ..Default::default() };
            let id = capture.process(snapshot).await.unwrap().unwrap().item.id;
            let detail = repository.get(id).await.unwrap();
            assert_eq!(
                (detail.summary.category, detail.summary.file_count),
                (Category::Image, files.len() as i64)
            );
            let payload = repository.payload(id).await.unwrap();
            assert!(payload.files == files && payload.png.is_none());
            for (thumbnail, width) in [(false, 960), (true, 320)] {
                let stored = repository.image(id, thumbnail).await.ok();
                let stored = stored.map(|png| image::decode(&png, ImageEncoding::Png).unwrap().width());
                assert_eq!(stored, has_preview.then_some(width));
            }
        }
        let small = file_thumbnail(&photo.display().to_string()).unwrap();
        assert_eq!(image::decode(&small, ImageEncoding::Png).unwrap().width(), 320);
        assert!(file_thumbnail(&gone).is_err());
        assert!(file_thumbnail(&dir.path().join("recollo.db").display().to_string()).is_ok());
        assert!(photo.exists());
        pool.close().await;
    }

    #[tokio::test]
    async fn older_picture_files_move_to_images_up_to_the_limit() {
        let dir = tempfile::tempdir().unwrap();
        let (mut capture, repository, pool) = service(&dir).await;
        capture.features.images = Some(2);
        for name in ["a.png", "b.png", "c.png", "d.pdf"] {
            let list = format!(r"C:\gone\{name}");
            let item = NewItem {
                category: Category::File,
                content_hash: name.into(),
                language: None,
                source_application: None,
                searchable_text: list.clone(),
                contents: vec![Content::Files(list)],
            };
            repository.save(&item).await.unwrap();
        }
        assert_eq!(capture.move_media_files().await.unwrap(), 2);
        assert_eq!(capture.move_media_files().await.unwrap(), 0);
        let overview = repository.overview().await.unwrap();
        assert_eq!((overview.images, overview.files), (2, 2));
        pool.close().await;
    }

    #[tokio::test]
    async fn duplicates_update_one_entry_and_blank_text_is_ignored() {
        let dir = tempfile::tempdir().unwrap();
        let (capture, repository, pool) = service(&dir).await;

        let original = "  first\r\n\tline  ";
        let first = capture.process(copied(original)).await.unwrap().unwrap().item;
        capture.process(copied("second")).await.unwrap();
        let again = capture.process(copied("  first\n\tline  ")).await.unwrap().unwrap().item;
        assert!(first.created && !again.created);
        assert_eq!(first.id, again.id);
        assert!(capture.process(copied(" \r\n ")).await.unwrap().is_none());
        assert!(capture.process(copied("AKIAIOSFODNN7EXAMPLE")).await.unwrap().is_none());
        assert!(capture.process(Snapshot::default()).await.unwrap().is_none());
        let excluded =
            SettingsPatch { excluded_links: Some(vec!["example.com".into()]), ..Default::default() };
        capture.settings.update(excluded).await.unwrap();
        assert!(capture.process(copied("https://www.example.com/a")).await.unwrap().is_none());

        let page =
            repository.list(&HistoryQuery { section: Section::All, ..Default::default() }).await.unwrap();
        assert_eq!(page.items.len(), 2);
        assert_eq!((page.items[0].id, page.items[0].copy_count), (first.id, 2));
        // The text comes back exactly as it was first copied.
        assert_eq!(repository.payload(first.id).await.unwrap().text.as_deref(), Some(original));
        pool.close().await;
    }
}
