use std::{collections::HashSet, sync::RwLock};

use serde::Serialize;
use sqlx::SqlitePool;

use crate::error::{AppError, AppResult};

#[derive(Debug, Clone, PartialEq, Eq, Serialize, sqlx::FromRow)]
#[serde(rename_all = "camelCase")]
pub struct ExcludedApplication {
    pub id: i64,
    pub application_identifier: String,
    pub display_name: String,
}

/// Programs whose copies are never read. A copy in memory answers without waiting for the database.
pub struct Exclusions {
    pool: SqlitePool,
    names: RwLock<HashSet<String>>,
}

impl Exclusions {
    pub async fn load(pool: SqlitePool) -> AppResult<Self> {
        let exclusions = Self { pool, names: RwLock::default() };
        exclusions.reload().await?;
        Ok(exclusions)
    }

    pub fn contains(&self, executable: &str) -> bool {
        self.names.read().unwrap_or_else(|e| e.into_inner()).contains(&executable.to_lowercase())
    }

    pub async fn list(&self) -> AppResult<Vec<ExcludedApplication>> {
        let applications = sqlx::query_as(
            "SELECT id, application_identifier, display_name FROM excluded_applications
             WHERE enabled = 1 ORDER BY display_name COLLATE NOCASE",
        )
        .fetch_all(&self.pool)
        .await?;
        Ok(applications)
    }

    /// Takes the file name of a program, such as `notepad.exe`.
    pub async fn add(&self, executable: &str) -> AppResult<()> {
        let executable = executable.trim();
        let name = executable.to_lowercase().strip_suffix(".exe").map(str::len).unwrap_or(0);
        let is_file_name = !executable.contains(|c: char| c.is_control() || r#"\/:*?"<>|"#.contains(c));
        if name == 0 || executable.len() > 255 || !is_file_name {
            return Err(AppError::InvalidProgram);
        }
        sqlx::query(
            "INSERT INTO excluded_applications (application_identifier, display_name) VALUES (?, ?)
             ON CONFLICT (application_identifier) DO UPDATE SET enabled = 1",
        )
        .bind(executable)
        .bind(&executable[..executable.len() - 4])
        .execute(&self.pool)
        .await?;
        self.reload().await
    }

    pub async fn remove(&self, id: i64) -> AppResult<()> {
        sqlx::query("DELETE FROM excluded_applications WHERE id = ?").bind(id).execute(&self.pool).await?;
        self.reload().await
    }

    async fn reload(&self) -> AppResult<()> {
        let names = self.list().await?.into_iter().map(|app| app.application_identifier.to_lowercase());
        *self.names.write().unwrap_or_else(|e| e.into_inner()) = names.collect();
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn password_managers_are_excluded_from_the_start_and_the_list_can_change() {
        let dir = tempfile::tempdir().unwrap();
        let pool = crate::storage::open(dir.path()).await.unwrap();
        let exclusions = Exclusions::load(pool.clone()).await.unwrap();
        assert!(exclusions.contains("keepassxc.EXE") && !exclusions.contains("notepad.exe"));

        exclusions.add(" Notepad.exe ").await.unwrap();
        exclusions.add("NOTEPAD.EXE").await.unwrap();
        assert!(exclusions.contains("notepad.exe"));
        for invalid in ["", ".exe", "notepad", r"C:\a.exe", "a/b.exe", "a\n.exe"] {
            assert!(exclusions.add(invalid).await.is_err(), "{invalid}");
        }

        let entries = Exclusions::load(pool.clone()).await.unwrap().list().await.unwrap();
        let notepad: Vec<_> = entries.iter().filter(|app| app.display_name == "Notepad").collect();
        assert_eq!(notepad.len(), 1);
        exclusions.remove(notepad[0].id).await.unwrap();
        assert!(!exclusions.contains("notepad.exe"));
        pool.close().await;
    }
}
