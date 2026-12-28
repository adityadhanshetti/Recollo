use std::time::{SystemTime, UNIX_EPOCH};

use serde::{Deserialize, Serialize};
use sqlx::{QueryBuilder, Sqlite, SqliteConnection, SqlitePool};

use super::{
    asset_store::AssetStore,
    file_reference::{self, FileReference},
};
use crate::{
    clipboard::ClipboardPayload,
    error::{AppError, AppResult},
    search,
};

/// Search and list excerpts work on the start of a text. The full text is stored separately.
const SEARCHABLE_CHARACTERS: usize = 64 * 1024;
const EXCERPT_CHARACTERS: i64 = 400;
const PREVIEW_CHARACTERS: usize = 200_000;
/// Checking files takes a disk access each, so only the first ones are listed.
const LISTED_FILES: usize = 100;
const DEFAULT_PAGE: u32 = 50;
const MAX_PAGE: u32 = 200;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, sqlx::Type)]
#[serde(rename_all = "lowercase")]
#[sqlx(rename_all = "lowercase")]
pub enum Category {
    Text,
    Code,
    Link,
    Image,
    File,
    Color,
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Section {
    #[default]
    All,
    Text,
    Code,
    Links,
    Images,
    Files,
    Colors,
    Pinned,
}

impl Section {
    fn category(self) -> Option<Category> {
        match self {
            Self::All | Self::Pinned => None,
            Self::Text => Some(Category::Text),
            Self::Code => Some(Category::Code),
            Self::Links => Some(Category::Link),
            Self::Images => Some(Category::Image),
            Self::Files => Some(Category::File),
            Self::Colors => Some(Category::Color),
        }
    }
}

pub struct NewItem {
    pub category: Category,
    pub content_hash: String,
    /// What search and the lists see. The contents hold the exact copy.
    pub searchable_text: String,
    pub language: Option<String>,
    pub source_application: Option<String>,
    pub contents: Vec<Content>,
}

/// One representation of an item.
pub enum Content {
    Text(String),
    Html(String),
    /// Paths, one per line. Windows allows no line breaks in them.
    Files(String),
    /// PNG data, as are thumbnails.
    Image(Vec<u8>),
    Thumbnail(Vec<u8>),
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct SavedItem {
    pub id: i64,
    pub created: bool,
}

/// The last item of the previous page. Paging by position stays correct while new items arrive.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Cursor {
    pub last_copied_at: i64,
    pub id: i64,
}

#[derive(Debug, Clone, Default, Deserialize)]
#[serde(rename_all = "camelCase", default, deny_unknown_fields)]
pub struct HistoryQuery {
    pub section: Section,
    pub search: String,
    pub source_application: Option<String>,
    /// Limits the result to pinned or to unpinned items.
    pub pinned: Option<bool>,
    pub collection_id: Option<i64>,
    pub cursor: Option<Cursor>,
    pub limit: Option<u32>,
}

#[derive(Debug, Clone, Serialize, sqlx::FromRow)]
#[serde(rename_all = "camelCase")]
pub struct ItemSummary {
    pub id: i64,
    pub category: Category,
    pub excerpt: String,
    pub language: Option<String>,
    pub source_application: Option<String>,
    pub first_copied_at: i64,
    pub last_copied_at: i64,
    pub copy_count: i64,
    pub is_pinned: bool,
    /// How many files were copied together. Pictures can be files or image data, which counts as 0.
    pub file_count: i64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct HistoryPage {
    pub items: Vec<ItemSummary>,
    pub next_cursor: Option<Cursor>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ItemDetail {
    #[serde(flatten)]
    pub summary: ItemSummary,
    pub text: Option<String>,
    pub is_truncated: bool,
    pub character_count: usize,
    pub has_formatting: bool,
    pub files: Vec<FileReference>,
    /// Ids of the collections that hold this item.
    pub collections: Vec<i64>,
}

/// How many items each dashboard section holds.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, sqlx::FromRow)]
#[serde(rename_all = "camelCase")]
pub struct HistoryOverview {
    pub all: i64,
    pub text: i64,
    pub code: i64,
    pub links: i64,
    pub images: i64,
    pub files: i64,
    pub colors: i64,
    pub pinned: i64,
    pub collections: i64,
    /// Items that cleaning up may remove: neither pinned nor in a collection.
    pub removable: i64,
    pub removable_images: i64,
}

#[derive(Clone)]
pub struct ClipboardRepository {
    pool: SqlitePool,
    assets: AssetStore,
}

const SUMMARY_COLUMNS: &str = "items.id, items.primary_category AS category, items.detected_language AS language, \
     items.source_application, items.first_copied_at, items.last_copied_at, items.copy_count, items.is_pinned, \
     COALESCE((SELECT length(formats.text_payload) - length(replace(formats.text_payload, char(10), '')) + 1 \
     FROM clipboard_formats AS formats WHERE formats.clipboard_item_id = items.id \
     AND formats.format_type = 'files'), 0) AS file_count";

impl ClipboardRepository {
    pub fn new(pool: SqlitePool, assets: AssetStore) -> Self {
        Self { pool, assets }
    }

    /// Stores an item, or refreshes the existing one with the same content.
    pub async fn save(&self, item: &NewItem) -> AppResult<SavedItem> {
        let now = now();
        let searchable: String = item.searchable_text.chars().take(SEARCHABLE_CHARACTERS).collect();
        let _assets = self.assets.lock().await;
        let mut transaction = self.pool.begin().await?;

        let (id, copy_count): (i64, i64) = sqlx::query_as(
            "INSERT INTO clipboard_items
                (primary_category, content_hash, searchable_text, detected_language, source_application, first_copied_at, last_copied_at)
             VALUES (?, ?, ?, ?, ?, ?, ?)
             ON CONFLICT (content_hash) DO UPDATE SET
                last_copied_at = MAX(last_copied_at, excluded.last_copied_at),
                copy_count = copy_count + 1,
                source_application = COALESCE(excluded.source_application, source_application)
             RETURNING id, copy_count",
        )
        .bind(item.category)
        .bind(&item.content_hash)
        .bind(&searchable)
        .bind(&item.language)
        .bind(&item.source_application)
        .bind(now)
        .bind(now)
        .fetch_one(&mut *transaction)
        .await?;

        let created = copy_count == 1;
        if created {
            self.add_contents(&mut transaction, id, &item.contents, now).await?;
        }
        transaction.commit().await?;
        Ok(SavedItem { id, created })
    }

    async fn add_contents(
        &self,
        connection: &mut SqliteConnection,
        id: i64,
        contents: &[Content],
        now: i64,
    ) -> AppResult<()> {
        for content in contents {
            let (format, text, png) = match content {
                Content::Text(text) => ("text", Some(text), None),
                Content::Html(html) => ("html", Some(html), None),
                Content::Files(paths) => ("files", Some(paths), None),
                Content::Image(png) => ("image", None, Some(png)),
                Content::Thumbnail(png) => ("thumbnail", None, Some(png)),
            };
            let mut asset_id = None;
            if let Some(png) = png {
                let file = self.assets.write(png)?;
                asset_id = sqlx::query_scalar::<_, i64>(
                    "INSERT INTO assets (relative_path, media_type, byte_size, content_hash, created_at)
                     VALUES (?, 'image/png', ?, ?, ?)
                     ON CONFLICT (content_hash) DO UPDATE SET relative_path = excluded.relative_path
                     RETURNING id",
                )
                .bind(file.relative_path)
                .bind(file.byte_size)
                .bind(file.content_hash)
                .bind(now)
                .fetch_optional(&mut *connection)
                .await?;
            }
            sqlx::query(
                "INSERT INTO clipboard_formats (clipboard_item_id, format_type, text_payload, asset_id)
                 VALUES (?, ?, ?, ?)",
            )
            .bind(id)
            .bind(format)
            .bind(text)
            .bind(asset_id)
            .execute(&mut *connection)
            .await?;
        }
        Ok(())
    }

    /// Items listed under Files with their paths, newest first.
    pub async fn file_lists(&self) -> AppResult<Vec<(i64, String)>> {
        let lists = sqlx::query_as(
            "SELECT items.id, formats.text_payload FROM clipboard_items AS items
             JOIN clipboard_formats AS formats ON formats.clipboard_item_id = items.id
             WHERE items.primary_category = 'file' AND formats.format_type = 'files'
             ORDER BY items.last_copied_at DESC, items.id DESC",
        )
        .fetch_all(&self.pool)
        .await?;
        Ok(lists)
    }

    /// Lists an item under Images and adds its previews.
    pub async fn turn_into_image(&self, id: i64, previews: &[Content]) -> AppResult<()> {
        let _assets = self.assets.lock().await;
        let mut transaction = self.pool.begin().await?;
        let changed = sqlx::query(
            "UPDATE clipboard_items SET primary_category = 'image' WHERE id = ? AND primary_category = 'file'",
        )
        .bind(id)
        .execute(&mut *transaction)
        .await?;
        // The item may have been deleted in the meantime.
        if changed.rows_affected() > 0 {
            self.add_contents(&mut transaction, id, previews, now()).await?;
        }
        transaction.commit().await?;
        Ok(())
    }

    pub async fn list(&self, query: &HistoryQuery) -> AppResult<HistoryPage> {
        let limit = query.limit.unwrap_or(DEFAULT_PAGE).clamp(1, MAX_PAGE);
        let mut sql = QueryBuilder::<Sqlite>::new("SELECT ");
        sql.push(SUMMARY_COLUMNS)
            .push(", substr(items.searchable_text, 1, ")
            .push_bind(EXCERPT_CHARACTERS)
            .push(") AS excerpt FROM clipboard_items AS items WHERE 1 = 1");
        if let Some(category) = query.section.category() {
            sql.push(" AND items.primary_category = ").push_bind(category);
        }
        if query.section == Section::Pinned {
            sql.push(" AND items.is_pinned = 1");
        }
        if let Some(pinned) = query.pinned {
            sql.push(" AND items.is_pinned = ").push_bind(pinned);
        }
        if let Some(source) = &query.source_application {
            sql.push(" AND items.source_application = ").push_bind(source);
        }
        if let Some(collection) = query.collection_id {
            sql.push(
                " AND items.id IN (SELECT clipboard_item_id FROM collection_items WHERE collection_id = ",
            )
            .push_bind(collection)
            .push(")");
        }
        search::push_conditions(&mut sql, &query.search);
        if let Some(cursor) = query.cursor {
            sql.push(" AND (items.last_copied_at, items.id) < (")
                .push_bind(cursor.last_copied_at)
                .push(", ")
                .push_bind(cursor.id)
                .push(")");
        }
        // One extra row tells whether another page exists.
        sql.push(" ORDER BY items.last_copied_at DESC, items.id DESC LIMIT ").push_bind(i64::from(limit) + 1);

        let mut items: Vec<ItemSummary> = sql.build_query_as().fetch_all(&self.pool).await?;
        let has_more = items.len() > limit as usize;
        items.truncate(limit as usize);
        let next_cursor = items
            .last()
            .filter(|_| has_more)
            .map(|item| Cursor { last_copied_at: item.last_copied_at, id: item.id });
        Ok(HistoryPage { items, next_cursor })
    }

    pub async fn get(&self, id: i64) -> AppResult<ItemDetail> {
        let mut sql = QueryBuilder::<Sqlite>::new("SELECT ");
        sql.push(SUMMARY_COLUMNS)
            .push(", substr(items.searchable_text, 1, ")
            .push_bind(EXCERPT_CHARACTERS)
            .push(") AS excerpt FROM clipboard_items AS items WHERE items.id = ")
            .push_bind(id);
        let summary: ItemSummary =
            sql.build_query_as().fetch_optional(&self.pool).await?.ok_or(AppError::ItemNotFound)?;
        let collections =
            sqlx::query_scalar("SELECT collection_id FROM collection_items WHERE clipboard_item_id = ?")
                .bind(id)
                .fetch_all(&self.pool)
                .await?;
        let payload = self.texts(id).await?;
        let character_count = payload.text.as_deref().map_or(0, |text| text.chars().count());
        let is_truncated = character_count > PREVIEW_CHARACTERS;
        let listed: Vec<String> = payload.files.into_iter().take(LISTED_FILES).collect();
        let files = tauri::async_runtime::spawn_blocking(|| {
            listed.into_iter().map(file_reference::describe).collect()
        })
        .await
        .unwrap_or_default();
        Ok(ItemDetail {
            summary,
            character_count,
            is_truncated,
            has_formatting: payload.html.is_some(),
            files,
            collections,
            text: payload.text.map(|text| {
                if is_truncated {
                    text.chars().take(PREVIEW_CHARACTERS).collect()
                } else {
                    text
                }
            }),
        })
    }

    /// Everything needed to put an item back on the clipboard.
    pub async fn payload(&self, id: i64) -> AppResult<ClipboardPayload> {
        let mut payload = self.texts(id).await?;
        if payload.text.is_none() && payload.files.is_empty() {
            payload.png = Some(self.image(id, false).await?);
        }
        Ok(payload)
    }

    /// The PNG data of an image item. Small images have no separate thumbnail and return themselves.
    pub async fn image(&self, id: i64, prefer_thumbnail: bool) -> AppResult<Vec<u8>> {
        let path: Option<String> = sqlx::query_scalar(
            "SELECT assets.relative_path FROM clipboard_formats AS formats
             JOIN assets ON assets.id = formats.asset_id
             WHERE formats.clipboard_item_id = ?
             ORDER BY (formats.format_type = 'thumbnail') = ? DESC LIMIT 1",
        )
        .bind(id)
        .bind(prefer_thumbnail)
        .fetch_optional(&self.pool)
        .await?;
        let path = path.ok_or(AppError::ItemNotFound)?;
        let assets = self.assets.clone();
        tauri::async_runtime::spawn_blocking(move || assets.read(&path))
            .await
            .unwrap_or(Err(AppError::ImageMissing))
    }

    async fn texts(&self, id: i64) -> AppResult<ClipboardPayload> {
        let rows: Vec<(String, Option<String>)> = sqlx::query_as(
            "SELECT format_type, text_payload FROM clipboard_formats WHERE clipboard_item_id = ?",
        )
        .bind(id)
        .fetch_all(&self.pool)
        .await?;
        if rows.is_empty() {
            return Err(AppError::ItemNotFound);
        }
        let mut payload = ClipboardPayload::default();
        for (format, text) in rows {
            match format.as_str() {
                "text" => payload.text = text,
                "html" => payload.html = text,
                "files" => payload.files = text.unwrap_or_default().lines().map(str::to_owned).collect(),
                _ => {}
            }
        }
        Ok(payload)
    }

    pub async fn set_pinned(&self, id: i64, is_pinned: bool) -> AppResult<()> {
        let result = sqlx::query("UPDATE clipboard_items SET is_pinned = ? WHERE id = ?")
            .bind(is_pinned)
            .bind(id)
            .execute(&self.pool)
            .await?;
        if result.rows_affected() == 0 {
            return Err(AppError::ItemNotFound);
        }
        Ok(())
    }

    /// The programs that appear in the history, for filtering.
    pub async fn source_applications(&self) -> AppResult<Vec<String>> {
        let names = sqlx::query_scalar(
            "SELECT DISTINCT source_application FROM clipboard_items
             WHERE source_application IS NOT NULL ORDER BY source_application COLLATE NOCASE",
        )
        .fetch_all(&self.pool)
        .await?;
        Ok(names)
    }

    pub async fn delete(&self, id: i64) -> AppResult<()> {
        let result =
            sqlx::query("DELETE FROM clipboard_items WHERE id = ?").bind(id).execute(&self.pool).await?;
        if result.rows_affected() == 0 {
            return Err(AppError::ItemNotFound);
        }
        self.assets.remove_unused().await
    }

    pub async fn exists(&self, content_hash: &str) -> AppResult<bool> {
        let found =
            sqlx::query_scalar("SELECT EXISTS (SELECT 1 FROM clipboard_items WHERE content_hash = ?)")
                .bind(content_hash)
                .fetch_one(&self.pool)
                .await?;
        Ok(found)
    }

    /// Removes everything that is neither pinned nor in a collection and returns how many items went.
    pub async fn clear_removable(&self) -> AppResult<u64> {
        let result = sqlx::query(
            "DELETE FROM clipboard_items
             WHERE is_pinned = 0 AND id NOT IN (SELECT clipboard_item_id FROM collection_items)",
        )
        .execute(&self.pool)
        .await?;
        self.assets.remove_unused().await?;
        // Deleted text can also remain in the write-ahead log until it is checkpointed.
        sqlx::query("PRAGMA wal_checkpoint(TRUNCATE)").execute(&self.pool).await?;
        Ok(result.rows_affected())
    }

    pub async fn overview(&self) -> AppResult<HistoryOverview> {
        let overview = sqlx::query_as::<_, HistoryOverview>(
            r#"SELECT
                COUNT(*) AS "all",
                COUNT(*) FILTER (WHERE primary_category = 'text')  AS text,
                COUNT(*) FILTER (WHERE primary_category = 'code')  AS code,
                COUNT(*) FILTER (WHERE primary_category = 'link')  AS links,
                COUNT(*) FILTER (WHERE primary_category = 'image') AS images,
                COUNT(*) FILTER (WHERE primary_category = 'file')  AS files,
                COUNT(*) FILTER (WHERE primary_category = 'color') AS colors,
                COUNT(*) FILTER (WHERE is_pinned = 1)              AS pinned,
                (SELECT COUNT(*) FROM collections)                 AS collections,
                COUNT(*) FILTER (WHERE is_pinned = 0 AND id NOT IN (SELECT clipboard_item_id FROM collection_items)) AS removable,
                COUNT(*) FILTER (WHERE primary_category = 'image' AND is_pinned = 0
                    AND id NOT IN (SELECT clipboard_item_id FROM collection_items)) AS removable_images
            FROM clipboard_items"#,
        )
        .fetch_one(&self.pool)
        .await?;
        Ok(overview)
    }
}

pub fn now() -> i64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map_or(0, |elapsed| elapsed.as_millis() as i64)
}

#[cfg(test)]
mod tests {
    use super::*;

    pub async fn repository(dir: &tempfile::TempDir) -> ClipboardRepository {
        let pool = crate::storage::open(dir.path()).await.unwrap();
        ClipboardRepository::new(pool.clone(), AssetStore::new(dir.path().into(), pool))
    }

    pub fn item(text: &str, category: Category) -> NewItem {
        NewItem {
            category,
            content_hash: text.into(),
            searchable_text: text.into(),
            contents: vec![Content::Text(text.into())],
            language: None,
            source_application: None,
        }
    }

    #[tokio::test]
    async fn pages_cover_every_item_once_even_when_timestamps_tie() {
        let dir = tempfile::tempdir().unwrap();
        let repository = repository(&dir).await;
        for n in 0..25 {
            repository.save(&item(&format!("item {n}"), Category::Text)).await.unwrap();
        }
        sqlx::query("UPDATE clipboard_items SET last_copied_at = 5").execute(&repository.pool).await.unwrap();

        let mut seen = Vec::new();
        let mut cursor = None;
        loop {
            let page = repository
                .list(&HistoryQuery { cursor, limit: Some(10), ..Default::default() })
                .await
                .unwrap();
            seen.extend(page.items.iter().map(|item| item.id));
            cursor = page.next_cursor;
            if cursor.is_none() {
                break;
            }
        }
        assert_eq!(seen, (1..=25).rev().collect::<Vec<i64>>());
    }

    #[tokio::test]
    async fn clearing_keeps_pinned_items_and_leaves_no_text_on_disk() {
        let dir = tempfile::tempdir().unwrap();
        let repository = repository(&dir).await;
        let secret = "remove-this-marker-from-disk";
        repository.save(&item(secret, Category::Text)).await.unwrap();
        let kept = repository.save(&item("keep", Category::Link)).await.unwrap();
        repository.set_pinned(kept.id, true).await.unwrap();

        assert_eq!(repository.clear_removable().await.unwrap(), 1);
        let overview = repository.overview().await.unwrap();
        assert_eq!(overview, HistoryOverview { all: 1, links: 1, pinned: 1, ..Default::default() });
        for file in std::fs::read_dir(dir.path()).unwrap() {
            let bytes = std::fs::read(file.unwrap().path()).unwrap_or_default();
            assert!(!bytes.windows(secret.len()).any(|window| window == secret.as_bytes()));
        }
    }

    #[tokio::test]
    async fn deleting_removes_formats_and_reports_missing_items() {
        let dir = tempfile::tempdir().unwrap();
        let repository = repository(&dir).await;
        let saved = repository.save(&item("x", Category::Text)).await.unwrap();
        repository.delete(saved.id).await.unwrap();
        assert!(matches!(repository.delete(saved.id).await, Err(AppError::ItemNotFound)));
        assert!(matches!(repository.payload(saved.id).await, Err(AppError::ItemNotFound)));
        let formats: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM clipboard_formats")
            .fetch_one(&repository.pool)
            .await
            .unwrap();
        assert_eq!(formats, 0);
    }

    #[tokio::test]
    async fn search_finds_every_word_and_treats_input_literally() {
        let dir = tempfile::tempdir().unwrap();
        let repository = repository(&dir).await;
        for text in [
            "The quick brown fox",
            "quick start guide",
            "100% done_now",
            "say \"hello\" AND wave",
            "नमस्ते दुनिया",
            "a-b",
        ] {
            repository.save(&item(text, Category::Text)).await.unwrap();
        }
        let search = async |search: &str| -> Vec<String> {
            let query = HistoryQuery { search: search.into(), ..Default::default() };
            repository.list(&query).await.unwrap().items.into_iter().map(|item| item.excerpt).collect()
        };
        assert_eq!(search("QUICK").await.len(), 2);
        assert_eq!(search("uic row").await, ["The quick brown fox"]);
        assert_eq!(search("fox to").await.len(), 0);
        assert_eq!(search("0%").await, ["100% done_now"]);
        assert_eq!(search("e_").await, ["100% done_now"]);
        assert_eq!(search("\"hello\" AND").await, ["say \"hello\" AND wave"]);
        assert_eq!(search("दुनिया").await, ["नमस्ते दुनिया"]);
        for hostile in
            ["\"", "*", "NEAR(", "searchable_text:", "'; DROP TABLE clipboard_items; --", "\\", "   "]
        {
            search(hostile).await;
        }
        repository.delete(1).await.unwrap();
        assert_eq!(search("quick").await, ["quick start guide"]);
    }

    #[tokio::test]
    async fn filters_combine() {
        let dir = tempfile::tempdir().unwrap();
        let repository = repository(&dir).await;
        let link = NewItem {
            source_application: Some("chrome.exe".into()),
            ..item("https://a.example", Category::Link)
        };
        let id = repository.save(&link).await.unwrap().id;
        repository.save(&item("example text", Category::Text)).await.unwrap();
        repository.set_pinned(id, true).await.unwrap();

        let query = HistoryQuery {
            section: Section::Links,
            search: "example".into(),
            source_application: Some("chrome.exe".into()),
            pinned: Some(true),
            ..Default::default()
        };
        assert_eq!(repository.list(&query).await.unwrap().items.len(), 1);
        assert!(repository
            .list(&HistoryQuery { pinned: Some(false), ..query })
            .await
            .unwrap()
            .items
            .is_empty());
        assert_eq!(repository.source_applications().await.unwrap(), ["chrome.exe"]);
    }
}
