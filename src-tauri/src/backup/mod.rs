//! A backup is a ZIP file with a clean copy of the database and the image files. It is not encrypted.
//!
//! Restoring happens in two steps. The backup is first unpacked and checked in a folder of its own, so a
//! bad file never touches the current history. The swap happens at the next start, before anything is open.

use std::{
    fs::{self, File},
    io::{self, Read},
    path::{Path, PathBuf},
};

use serde::Serialize;
use sqlx::SqlitePool;
use zip::{write::SimpleFileOptions, CompressionMethod, ZipArchive, ZipWriter};

use crate::{
    error::{AppError, AppResult},
    storage::{self, AssetStore, DATABASE_FILE},
};

pub const EXTENSION: &str = "recollo-backup";
const ASSETS: &str = "assets";
const STAGED: &str = "restore";
const REPLACED: &str = "replaced";
/// Exists once the user confirmed. Without it, a leftover staging folder is discarded.
const CONFIRMED: &str = "confirmed";
const MAX_ENTRIES: usize = 200_000;
const MAX_ENTRY_BYTES: u64 = 8 * 1024 * 1024 * 1024;

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct BackupContents {
    pub items: i64,
    pub collections: i64,
}

pub async fn create(
    pool: &SqlitePool,
    assets: &AssetStore,
    data_dir: &Path,
    target: PathBuf,
) -> AppResult<()> {
    let snapshot = data_dir.join("backup.tmp");
    remove(&snapshot)?;
    // Nothing may be added or deleted between the copy of the database and the copy of the images.
    let _guard = assets.lock().await;
    sqlx::query("VACUUM INTO ?").bind(snapshot.to_string_lossy()).execute(pool).await?;
    let folder = data_dir.join(ASSETS);
    let database = snapshot.clone();
    let result = blocking(move || {
        // A failed backup must not replace an older good one.
        let unfinished = target.with_extension("tmp");
        let written = write_archive(&unfinished, &database, &folder)
            .and_then(|()| fs::rename(&unfinished, &target).map_err(AppError::from));
        if written.is_err() {
            let _ = fs::remove_file(&unfinished);
        }
        written
    })
    .await;
    remove(&snapshot)?;
    result
}

fn write_archive(target: &Path, database: &Path, assets: &Path) -> AppResult<()> {
    let mut archive = ZipWriter::new(File::create(target)?);
    let options = SimpleFileOptions::default().large_file(true);
    archive.start_file(DATABASE_FILE, options)?;
    io::copy(&mut File::open(database)?, &mut archive)?;
    if assets.exists() {
        for folder in fs::read_dir(assets)? {
            for file in fs::read_dir(folder?.path())? {
                let path = file?.path();
                let name = path.strip_prefix(assets).unwrap_or(&path).to_string_lossy().replace('\\', "/");
                let name = format!("{ASSETS}/{name}");
                if is_asset(&name) {
                    // PNG data does not get smaller.
                    archive.start_file(name, options.compression_method(CompressionMethod::Stored))?;
                    io::copy(&mut File::open(path)?, &mut archive)?;
                }
            }
        }
    }
    archive.finish()?.sync_all()?;
    Ok(())
}

/// Unpacks and checks a backup without changing the current history.
pub async fn stage(data_dir: &Path, archive: PathBuf) -> AppResult<BackupContents> {
    discard(data_dir)?;
    let staged = data_dir.join(STAGED);
    let folder = staged.clone();
    let result = match blocking(move || unpack(&archive, &folder)).await {
        Ok(()) => inspect(&staged).await,
        Err(error) => Err(error),
    };
    if result.is_err() {
        discard(data_dir)?;
    }
    result
}

fn unpack(archive: &Path, folder: &Path) -> AppResult<()> {
    let mut archive = ZipArchive::new(File::open(archive)?)?;
    if archive.len() > MAX_ENTRIES {
        return Err(AppError::InvalidBackup);
    }
    fs::create_dir_all(folder.join(ASSETS))?;
    for index in 0..archive.len() {
        let entry = archive.by_index(index)?;
        // Only names that Recollo itself writes are accepted, so no entry can leave the folder.
        let name = entry.name()?.into_owned();
        if name != DATABASE_FILE && !is_asset(&name) {
            return Err(AppError::InvalidBackup);
        }
        let path = folder.join(&name);
        if let Some(parent) = path.parent() {
            fs::create_dir_all(parent)?;
        }
        let written = io::copy(&mut entry.take(MAX_ENTRY_BYTES + 1), &mut File::create(path)?)?;
        if written > MAX_ENTRY_BYTES {
            return Err(AppError::InvalidBackup);
        }
    }
    folder.join(DATABASE_FILE).exists().then_some(()).ok_or(AppError::InvalidBackup)
}

async fn inspect(staged: &Path) -> AppResult<BackupContents> {
    // Opening also brings a backup from an older version up to date.
    let pool = storage::open(staged).await.map_err(|error| match error {
        AppError::Database(_) => AppError::InvalidBackup,
        other => other,
    })?;
    let result = async {
        let state: String = sqlx::query_scalar("PRAGMA integrity_check(1)").fetch_one(&pool).await?;
        if state != "ok" {
            return Err(AppError::InvalidBackup);
        }
        let (items, collections) = sqlx::query_as(
            "SELECT (SELECT COUNT(*) FROM clipboard_items), (SELECT COUNT(*) FROM collections)",
        )
        .fetch_one(&pool)
        .await?;
        Ok(BackupContents { items, collections })
    }
    .await;
    pool.close().await;
    result
}

/// Marks the staged backup for the next start.
pub fn confirm(data_dir: &Path) -> AppResult<()> {
    let staged = data_dir.join(STAGED);
    if !staged.join(DATABASE_FILE).exists() {
        return Err(AppError::InvalidBackup);
    }
    Ok(fs::write(staged.join(CONFIRMED), [])?)
}

pub fn discard(data_dir: &Path) -> AppResult<()> {
    remove(&data_dir.join(STAGED))
}

/// Swaps in a confirmed backup. Every step can be repeated, so an interruption is finished next time.
pub fn finish_restore(data_dir: &Path) -> AppResult<()> {
    let staged = data_dir.join(STAGED);
    let replaced = data_dir.join(REPLACED);
    if staged.join(CONFIRMED).exists() {
        fs::create_dir_all(&replaced)?;
        if staged.join(DATABASE_FILE).exists() {
            // The log belongs to the old database and must never be applied to the new one.
            for suffix in ["-wal", "-shm"] {
                remove(&data_dir.join(format!("{DATABASE_FILE}{suffix}")))?;
            }
        }
        for name in [ASSETS, DATABASE_FILE] {
            let (new, current, old) = (staged.join(name), data_dir.join(name), replaced.join(name));
            if new.exists() {
                if current.exists() {
                    remove(&old)?;
                    fs::rename(&current, &old)?;
                }
                fs::rename(&new, &current)?;
            }
        }
    }
    remove(&staged)?;
    remove(&replaced)
}

/// `assets/ab/<64 hex digits>.png`
fn is_asset(name: &str) -> bool {
    let is_hex = |text: &str, length| {
        text.len() == length && text.bytes().all(|byte| matches!(byte, b'0'..=b'9' | b'a'..=b'f'))
    };
    let parts: Vec<&str> = name.split('/').collect();
    matches!(parts[..], [ASSETS, folder, file]
        if is_hex(folder, 2) && file.strip_suffix(".png").is_some_and(|hash| is_hex(hash, 64)))
}

fn remove(path: &Path) -> AppResult<()> {
    let result = if path.is_dir() { fs::remove_dir_all(path) } else { fs::remove_file(path) };
    match result {
        Err(error) if error.kind() != io::ErrorKind::NotFound => Err(error.into()),
        _ => Ok(()),
    }
}

async fn blocking(work: impl FnOnce() -> AppResult<()> + Send + 'static) -> AppResult<()> {
    let failed = |_| AppError::Io(io::Error::other("the task stopped"));
    tauri::async_runtime::spawn_blocking(work).await.map_err(failed)?
}

#[cfg(test)]
mod tests {
    use std::io::Write;

    use super::*;
    use crate::storage::{Category, ClipboardRepository, Content, HistoryQuery, NewItem};

    async fn history(dir: &Path, name: &str) -> (SqlitePool, AssetStore, ClipboardRepository) {
        let pool = storage::open(dir).await.unwrap();
        let assets = AssetStore::new(dir.into(), pool.clone());
        let repository = ClipboardRepository::new(pool.clone(), assets.clone());
        let item = NewItem {
            category: Category::Image,
            content_hash: name.into(),
            searchable_text: name.into(),
            language: None,
            source_application: None,
            contents: vec![Content::Image(name.as_bytes().to_vec())],
        };
        repository.save(&item).await.unwrap();
        (pool, assets, repository)
    }

    #[tokio::test]
    async fn a_backup_replaces_the_history_only_after_confirmation() {
        let (old, new) = (tempfile::tempdir().unwrap(), tempfile::tempdir().unwrap());
        let file = old.path().join("copy.recollo-backup");
        let (pool, assets, _) = history(old.path(), "from backup").await;
        create(&pool, &assets, old.path(), file.clone()).await.unwrap();
        pool.close().await;
        history(new.path(), "current").await.0.close().await;

        let contents = stage(new.path(), file.clone()).await.unwrap();
        assert_eq!(contents, BackupContents { items: 1, collections: 0 });
        finish_restore(new.path()).unwrap();
        assert!(fs::read(new.path().join(DATABASE_FILE)).is_ok() && !new.path().join(STAGED).exists());

        stage(new.path(), file).await.unwrap();
        confirm(new.path()).unwrap();
        finish_restore(new.path()).unwrap();
        let pool = storage::open(new.path()).await.unwrap();
        let repository =
            ClipboardRepository::new(pool.clone(), AssetStore::new(new.path().into(), pool.clone()));
        let items = repository.list(&HistoryQuery::default()).await.unwrap().items;
        assert_eq!(items.iter().map(|item| item.excerpt.as_str()).collect::<Vec<_>>(), ["from backup"]);
        assert_eq!(repository.image(items[0].id, false).await.unwrap(), b"from backup");
        assert!(!new.path().join(REPLACED).exists());
        pool.close().await;
    }

    #[tokio::test]
    async fn foreign_and_damaged_files_are_refused_and_leave_nothing() {
        let dir = tempfile::tempdir().unwrap();
        let archive = |entries: &[(&str, &[u8])]| {
            let path = dir.path().join("bad.zip");
            let mut zip = ZipWriter::new(File::create(&path).unwrap());
            for (name, bytes) in entries {
                zip.start_file(*name, SimpleFileOptions::default()).unwrap();
                zip.write_all(bytes).unwrap();
            }
            zip.finish().unwrap();
            path
        };
        let garbage = [b'x'; 4096];
        let cases: [&[(&str, &[u8])]; 4] = [
            &[],
            &[("../outside.txt", b"x"), (DATABASE_FILE, b"")],
            &[(DATABASE_FILE, &garbage)],
            &[("assets/zz/a.png", b"x")],
        ];
        for entries in cases {
            let error = stage(dir.path(), archive(entries)).await.unwrap_err();
            assert_eq!(error.code(), "invalid_backup");
            assert!(!dir.path().join(STAGED).exists());
        }
        fs::write(dir.path().join("bad.zip"), "not a zip").unwrap();
        assert!(stage(dir.path(), dir.path().join("bad.zip")).await.is_err());
        assert!(confirm(dir.path()).is_err());
    }
}
