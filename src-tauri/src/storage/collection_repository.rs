use serde::Serialize;
use sqlx::SqlitePool;

use super::now;
use crate::error::{AppError, AppResult};

const MAX_NAME: usize = 60;

#[derive(Debug, Clone, PartialEq, Eq, Serialize, sqlx::FromRow)]
#[serde(rename_all = "camelCase")]
pub struct Collection {
    pub id: i64,
    pub name: String,
    pub item_count: i64,
}

/// Named groups of items. Items in a collection are kept, like pinned ones.
#[derive(Clone)]
pub struct CollectionRepository {
    pool: SqlitePool,
}

impl CollectionRepository {
    pub fn new(pool: SqlitePool) -> Self {
        Self { pool }
    }

    pub async fn list(&self) -> AppResult<Vec<Collection>> {
        let collections = sqlx::query_as(
            "SELECT id, name, (SELECT COUNT(*) FROM collection_items WHERE collection_id = collections.id) AS item_count
             FROM collections ORDER BY name COLLATE NOCASE",
        )
        .fetch_all(&self.pool)
        .await?;
        Ok(collections)
    }

    pub async fn create(&self, name: &str) -> AppResult<i64> {
        sqlx::query_scalar("INSERT INTO collections (name, created_at) VALUES (?, ?) RETURNING id")
            .bind(valid_name(name)?)
            .bind(now())
            .fetch_one(&self.pool)
            .await
            .map_err(name_error)
    }

    pub async fn rename(&self, id: i64, name: &str) -> AppResult<()> {
        sqlx::query("UPDATE collections SET name = ? WHERE id = ?")
            .bind(valid_name(name)?)
            .bind(id)
            .execute(&self.pool)
            .await
            .map_err(name_error)?;
        Ok(())
    }

    /// Its items stay in the history.
    pub async fn delete(&self, id: i64) -> AppResult<()> {
        sqlx::query("DELETE FROM collections WHERE id = ?").bind(id).execute(&self.pool).await?;
        Ok(())
    }

    pub async fn add_item(&self, collection_id: i64, item_id: i64) -> AppResult<()> {
        sqlx::query(
            "INSERT OR IGNORE INTO collection_items (collection_id, clipboard_item_id) VALUES (?, ?)",
        )
        .bind(collection_id)
        .bind(item_id)
        .execute(&self.pool)
        .await
        // Only a missing item or collection can break this rule.
        .map_err(|error| match error.as_database_error() {
            Some(cause) if cause.is_foreign_key_violation() => AppError::ItemNotFound,
            _ => error.into(),
        })?;
        Ok(())
    }

    pub async fn remove_item(&self, collection_id: i64, item_id: i64) -> AppResult<()> {
        sqlx::query("DELETE FROM collection_items WHERE collection_id = ? AND clipboard_item_id = ?")
            .bind(collection_id)
            .bind(item_id)
            .execute(&self.pool)
            .await?;
        Ok(())
    }
}

fn valid_name(name: &str) -> AppResult<&str> {
    let name = name.trim();
    let is_valid = !name.is_empty() && name.chars().count() <= MAX_NAME && !name.contains(char::is_control);
    is_valid.then_some(name).ok_or(AppError::InvalidName)
}

fn name_error(error: sqlx::Error) -> AppError {
    match error.as_database_error() {
        Some(cause) if cause.is_unique_violation() => AppError::NameTaken,
        _ => error.into(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn names_are_checked_and_missing_items_refused() {
        let dir = tempfile::tempdir().unwrap();
        let pool = crate::storage::open(dir.path()).await.unwrap();
        let collections = CollectionRepository::new(pool.clone());
        let id = collections.create("  Work ").await.unwrap();
        assert!(matches!(collections.create("work").await, Err(AppError::NameTaken)));
        for invalid in ["", "  ", "a\nb", &"x".repeat(61)] {
            assert!(matches!(collections.create(invalid).await, Err(AppError::InvalidName)));
        }
        collections.rename(id, "Home").await.unwrap();
        assert_eq!(
            collections.list().await.unwrap(),
            [Collection { id, name: "Home".into(), item_count: 0 }]
        );
        assert!(matches!(collections.add_item(id, 99).await, Err(AppError::ItemNotFound)));
        collections.delete(id).await.unwrap();
        assert!(collections.list().await.unwrap().is_empty());
        pool.close().await;
    }
}
