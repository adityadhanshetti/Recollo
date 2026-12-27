use sqlx::SqlitePool;

use crate::{
    entitlements::Features,
    error::AppResult,
    settings::Settings,
    storage::{now, AssetStore},
};

const MEGABYTE: i64 = 1024 * 1024;
const DAY: i64 = 24 * 60 * 60 * 1000;

/// Removes items that are too old or beyond a limit. Pinned items and items in collections always stay.
#[derive(Clone)]
pub struct HistoryCleanup {
    pool: SqlitePool,
    assets: AssetStore,
}

impl HistoryCleanup {
    pub fn new(pool: SqlitePool, assets: AssetStore) -> Self {
        Self { pool, assets }
    }

    /// Returns how many items were removed.
    pub async fn run(&self, settings: &Settings) -> AppResult<u64> {
        let oldest = match settings.retention_days {
            0 => i64::MIN,
            days => now() - i64::from(days) * DAY,
        };
        let mut removed = sqlx::query(
            "DELETE FROM clipboard_items WHERE is_pinned = 0 AND last_copied_at < ?
             AND id NOT IN (SELECT clipboard_item_id FROM collection_items)",
        )
        .bind(oldest)
        .execute(&self.pool)
        .await?
        .rows_affected();
        removed += self.keep_newest(settings.history_limit, false).await?;
        // Kept images count towards the space first, because they stay in any case.
        removed += sqlx::query(
            "DELETE FROM clipboard_items WHERE id IN (
                SELECT id FROM (
                    SELECT items.id, items.id NOT IN (SELECT clipboard_item_id FROM collection_items) AND items.is_pinned = 0 AS is_removable,
                        SUM(SUM(assets.byte_size)) OVER (
                        ORDER BY items.is_pinned = 0 AND items.id NOT IN (SELECT clipboard_item_id FROM collection_items), items.last_copied_at DESC, items.id DESC
                    ) AS total
                    FROM clipboard_items AS items
                    JOIN clipboard_formats AS formats ON formats.clipboard_item_id = items.id
                    JOIN assets ON assets.id = formats.asset_id
                    GROUP BY items.id
                ) WHERE is_removable AND total > ?)",
        )
        .bind(i64::from(settings.image_storage) * MEGABYTE)
        .execute(&self.pool)
        .await?
        .rows_affected();
        if removed > 0 {
            self.assets.remove_unused().await?;
        }
        Ok(removed)
    }

    /// Applies the limits of the edition after an item was added.
    pub async fn make_room(&self, features: &Features) -> AppResult<u64> {
        let mut removed = self.keep_newest(features.history_items, false).await?;
        if let Some(images) = features.images {
            removed += self.keep_newest(images, true).await?;
        }
        if removed > 0 {
            self.assets.remove_unused().await?;
        }
        Ok(removed)
    }

    async fn keep_newest(&self, count: u32, only_images: bool) -> AppResult<u64> {
        let result = sqlx::query(
            "DELETE FROM clipboard_items WHERE id IN (
                SELECT id FROM clipboard_items
                WHERE is_pinned = 0 AND (NOT ? OR primary_category = 'image')
                    AND id NOT IN (SELECT clipboard_item_id FROM collection_items)
                ORDER BY last_copied_at DESC, id DESC LIMIT -1 OFFSET ?)",
        )
        .bind(only_images)
        .bind(count)
        .execute(&self.pool)
        .await?;
        Ok(result.rows_affected())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    async fn insert(pool: &SqlitePool, hash: &str, age_days: i64, pinned: bool) {
        sqlx::query("INSERT INTO clipboard_items (primary_category, content_hash, first_copied_at, last_copied_at, is_pinned) VALUES ('text', ?, 0, ?, ?)")
            .bind(hash)
            .bind(now() - age_days * DAY)
            .bind(pinned)
            .execute(pool)
            .await
            .unwrap();
    }

    async fn remaining(pool: &SqlitePool) -> Vec<String> {
        sqlx::query_scalar("SELECT content_hash FROM clipboard_items ORDER BY content_hash")
            .fetch_all(pool)
            .await
            .unwrap()
    }

    #[tokio::test]
    async fn items_in_collections_are_kept_and_editions_drop_only_the_oldest() {
        let dir = tempfile::tempdir().unwrap();
        let pool = crate::storage::open(dir.path()).await.unwrap();
        for (hash, age) in [("a", 1), ("b", 2), ("c", 3), ("kept", 500)] {
            insert(&pool, hash, age, false).await;
        }
        let collections = crate::storage::CollectionRepository::new(pool.clone());
        let id = collections.create("Work").await.unwrap();
        collections.add_item(id, 4).await.unwrap();
        let cleanup = HistoryCleanup::new(pool.clone(), AssetStore::new(dir.path().into(), pool.clone()));
        let settings = Settings { history_limit: 100, retention_days: 30, ..Default::default() };
        assert_eq!(cleanup.run(&settings).await.unwrap(), 0);
        let features = Features { history_items: 2, ..Features::current() };
        assert_eq!(cleanup.make_room(&features).await.unwrap(), 1);
        assert_eq!(remaining(&pool).await, ["a", "b", "kept"]);
        pool.close().await;
    }

    #[tokio::test]
    async fn age_and_count_limits_spare_pinned_items() {
        let dir = tempfile::tempdir().unwrap();
        let pool = crate::storage::open(dir.path()).await.unwrap();
        for (hash, age, pinned) in
            [("a", 0, false), ("b", 1, false), ("c", 2, false), ("d", 40, false), ("p", 400, true)]
        {
            insert(&pool, hash, age, pinned).await;
        }
        let assets = AssetStore::new(dir.path().into(), pool.clone());
        let cleanup = HistoryCleanup::new(pool.clone(), assets);

        let keep_all = Settings { history_limit: 100, retention_days: 0, ..Default::default() };
        assert_eq!(cleanup.run(&keep_all).await.unwrap(), 0);
        let month = Settings { retention_days: 30, ..keep_all.clone() };
        assert_eq!(cleanup.run(&month).await.unwrap(), 1);
        let two = Settings { history_limit: 2, ..keep_all };
        assert_eq!(cleanup.run(&two).await.unwrap(), 1);
        assert_eq!(remaining(&pool).await, ["a", "b", "p"]);

        // Together 90 MB: the pinned image and the newest one fit into 60 MB.
        for hash in ["a", "b", "p"] {
            sqlx::query("INSERT INTO assets (relative_path, media_type, byte_size, content_hash, created_at) VALUES (?1, '', 31457280, ?1, 0)")
                .bind(hash)
                .execute(&pool)
                .await
                .unwrap();
            sqlx::query("INSERT INTO clipboard_formats (clipboard_item_id, format_type, asset_id) SELECT items.id, 'image', assets.id FROM clipboard_items AS items, assets WHERE items.content_hash = ?1 AND assets.content_hash = ?1")
                .bind(hash)
                .execute(&pool)
                .await
                .unwrap();
        }
        let small = Settings { image_storage: 60, ..month };
        assert_eq!(cleanup.run(&small).await.unwrap(), 1);
        assert_eq!(remaining(&pool).await, ["a", "p"]);
        pool.close().await;
    }
}
