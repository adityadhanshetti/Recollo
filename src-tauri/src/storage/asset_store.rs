use std::{
    collections::HashSet,
    fs, io,
    path::{Component, Path, PathBuf},
    sync::Arc,
};

use sha2::{Digest, Sha256};
use sqlx::SqlitePool;
use tokio::sync::{Mutex, MutexGuard};

use super::hex;
use crate::error::{AppError, AppResult};

const FOLDER: &str = "assets";

/// Image files next to the database. A file is named after its content, so equal files exist once.
#[derive(Clone)]
pub struct AssetStore {
    data_dir: PathBuf,
    pool: SqlitePool,
    /// Keeps the cleanup from deleting a file between its creation and its database row.
    changes: Arc<Mutex<()>>,
}

pub struct StoredFile {
    pub relative_path: String,
    pub content_hash: String,
    pub byte_size: i64,
}

impl AssetStore {
    pub fn new(data_dir: PathBuf, pool: SqlitePool) -> Self {
        Self { data_dir, pool, changes: Arc::default() }
    }

    /// Hold this from the first `write` until the rows that refer to the files are committed.
    pub async fn lock(&self) -> MutexGuard<'_, ()> {
        self.changes.lock().await
    }

    pub fn write(&self, png: &[u8]) -> AppResult<StoredFile> {
        let content_hash = hex(&Sha256::digest(png));
        let relative_path = format!("{FOLDER}/{}/{content_hash}.png", &content_hash[..2]);
        let path = self.data_dir.join(&relative_path);
        let is_stored = fs::metadata(&path).is_ok_and(|file| file.len() == png.len() as u64);
        if !is_stored {
            if let Some(folder) = path.parent() {
                fs::create_dir_all(folder)?;
            }
            // Renaming is atomic, so an interrupted write never leaves half an image under the real name.
            let unfinished = path.with_extension("tmp");
            fs::write(&unfinished, png)?;
            fs::rename(&unfinished, &path)?;
        }
        Ok(StoredFile { relative_path, content_hash, byte_size: png.len() as i64 })
    }

    pub fn read(&self, relative_path: &str) -> AppResult<Vec<u8>> {
        let path = self.resolve(relative_path).ok_or(AppError::ImageMissing)?;
        fs::read(path).map_err(|error| match error.kind() {
            io::ErrorKind::NotFound => AppError::ImageMissing,
            _ => error.into(),
        })
    }

    /// Paths come from the database, which a restored backup can replace, so they must stay in the folder.
    fn resolve(&self, relative_path: &str) -> Option<PathBuf> {
        let path = Path::new(relative_path);
        let is_inside =
            path.starts_with(FOLDER) && path.components().all(|part| matches!(part, Component::Normal(_)));
        is_inside.then(|| self.data_dir.join(path))
    }

    /// Deletes images that no item uses any more.
    pub async fn remove_unused(&self) -> AppResult<()> {
        let _guard = self.lock().await;
        let unused: Vec<(i64, String)> = sqlx::query_as(
            "SELECT id, relative_path FROM assets
             WHERE NOT EXISTS (SELECT 1 FROM clipboard_formats WHERE asset_id = assets.id)",
        )
        .fetch_all(&self.pool)
        .await?;
        for (id, relative_path) in unused {
            let removed = self.resolve(&relative_path).map_or(Ok(()), fs::remove_file);
            // The row stays when Windows refuses, for example during a virus scan, and the next run retries.
            if removed.is_ok() || removed.is_err_and(|error| error.kind() == io::ErrorKind::NotFound) {
                sqlx::query("DELETE FROM assets WHERE id = ?").bind(id).execute(&self.pool).await?;
            }
        }
        Ok(())
    }

    /// Deletes files without a row, which an interrupted write or a crash can leave behind.
    pub async fn remove_strays(&self) -> AppResult<()> {
        let _guard = self.lock().await;
        let known: Vec<String> =
            sqlx::query_scalar("SELECT relative_path FROM assets").fetch_all(&self.pool).await?;
        let known: HashSet<PathBuf> = known.iter().filter_map(|path| self.resolve(path)).collect();
        let Ok(folders) = fs::read_dir(self.data_dir.join(FOLDER)) else {
            return Ok(());
        };
        for file in
            folders.flatten().filter_map(|folder| fs::read_dir(folder.path()).ok()).flatten().flatten()
        {
            if !known.contains(&file.path()) {
                let _ = fs::remove_file(file.path());
            }
        }
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn unused_and_stray_files_are_removed() {
        let dir = tempfile::tempdir().unwrap();
        let pool = crate::storage::open(dir.path()).await.unwrap();
        let store = AssetStore::new(dir.path().into(), pool.clone());
        let unused = store.write(b"unused").unwrap();
        sqlx::query("INSERT INTO assets (relative_path, media_type, byte_size, content_hash, created_at) VALUES (?, 'image/png', 6, ?, 0)")
            .bind(&unused.relative_path)
            .bind(&unused.content_hash)
            .execute(&pool)
            .await
            .unwrap();
        let stray = store.write(b"stray").unwrap();

        store.remove_strays().await.unwrap();
        assert!(matches!(store.read(&stray.relative_path), Err(AppError::ImageMissing)));
        assert_eq!(store.read(&unused.relative_path).unwrap(), b"unused");
        store.remove_unused().await.unwrap();
        assert!(matches!(store.read(&unused.relative_path), Err(AppError::ImageMissing)));
        pool.close().await;
    }

    #[tokio::test]
    async fn paths_outside_the_folder_are_refused() {
        let dir = tempfile::tempdir().unwrap();
        let pool = crate::storage::open(dir.path()).await.unwrap();
        let store = AssetStore::new(dir.path().into(), pool.clone());
        for path in ["recollo.db", "assets/../recollo.db", "C:/Windows/win.ini", "/assets/a.png", ""] {
            assert!(matches!(store.read(path), Err(AppError::ImageMissing)), "{path}");
        }
        pool.close().await;
    }
}
