mod asset_store;
mod clipboard_repository;
mod collection_repository;
mod file_reference;
pub use file_reference::is_remote;

pub use asset_store::AssetStore;
pub use collection_repository::{Collection, CollectionRepository};

#[cfg(test)]
pub use clipboard_repository::Section;
pub use clipboard_repository::{
    now, Category, ClipboardRepository, Content, HistoryOverview, HistoryPage, HistoryQuery, ItemDetail,
    NewItem, SavedItem,
};

use std::{path::Path, time::Duration};

use sqlx::{
    sqlite::{SqliteConnectOptions, SqliteJournalMode, SqlitePoolOptions, SqliteSynchronous},
    SqlitePool,
};

use crate::error::AppResult;

pub const DATABASE_FILE: &str = "recollo.db";

/// Opens the database in `data_dir`, creating it and applying pending migrations.
pub async fn open(data_dir: &Path) -> AppResult<SqlitePool> {
    std::fs::create_dir_all(data_dir)?;

    let options = SqliteConnectOptions::new()
        .filename(data_dir.join(DATABASE_FILE))
        .create_if_missing(true)
        .foreign_keys(true)
        .journal_mode(SqliteJournalMode::Wal)
        .synchronous(SqliteSynchronous::Normal)
        .busy_timeout(Duration::from_secs(5))
        // Overwrite deleted rows, so cleared history does not linger in free pages.
        .pragma("secure_delete", "ON");

    let pool = SqlitePoolOptions::new().max_connections(4).connect_with(options).await?;

    sqlx::migrate!("./migrations").run(&pool).await?;
    Ok(pool)
}

pub fn hex(bytes: &[u8]) -> String {
    use std::fmt::Write;
    bytes.iter().fold(String::with_capacity(bytes.len() * 2), |mut out, byte| {
        let _ = write!(out, "{byte:02x}");
        out
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn reopening_keeps_data_and_does_not_rerun_migrations() {
        let dir = tempfile::tempdir().unwrap();
        let pool = open(dir.path()).await.unwrap();
        sqlx::query("INSERT INTO settings (key, value) VALUES ('k', 'v')").execute(&pool).await.unwrap();
        pool.close().await;

        let pool = open(dir.path()).await.unwrap();
        let value: String =
            sqlx::query_scalar("SELECT value FROM settings WHERE key = 'k'").fetch_one(&pool).await.unwrap();
        assert_eq!(value, "v");
        pool.close().await;
    }

    #[tokio::test]
    async fn connections_enforce_foreign_keys_and_secure_delete() {
        let dir = tempfile::tempdir().unwrap();
        let pool = open(dir.path()).await.unwrap();
        let secure: i64 = sqlx::query_scalar("PRAGMA secure_delete").fetch_one(&pool).await.unwrap();
        assert_eq!(secure, 1);
        let orphan = sqlx::query(
            "INSERT INTO clipboard_formats (clipboard_item_id, format_type, text_payload) VALUES (99, 'text', 'x')",
        )
        .execute(&pool)
        .await;
        assert!(orphan.is_err());
        pool.close().await;
    }

    #[tokio::test]
    async fn a_database_from_a_newer_version_is_refused_with_a_clear_message() {
        let dir = tempfile::tempdir().unwrap();
        let pool = open(dir.path()).await.unwrap();
        sqlx::query(
            "INSERT INTO _sqlx_migrations (version, description, success, checksum, execution_time) VALUES (9999, 'future', 1, x'00', 0)",
        )
        .execute(&pool)
        .await
        .unwrap();
        pool.close().await;

        let error = open(dir.path()).await.unwrap_err();
        assert!(error.user_message().contains("newer version"));
    }

    #[tokio::test]
    async fn a_corrupt_database_is_reported_and_left_untouched() {
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join(DATABASE_FILE);
        let garbage = vec![b'x'; 8192];
        std::fs::write(&file, &garbage).unwrap();
        let error = open(dir.path()).await.unwrap_err();
        assert_eq!(error.code(), "storage_unavailable");
        assert_eq!(std::fs::read(&file).unwrap(), garbage);
    }
}
