use std::sync::RwLock;

use serde::{de::DeserializeOwned, Deserialize, Serialize};
use sqlx::SqlitePool;

use crate::{
    error::{AppError, AppResult},
    shortcuts,
};

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Theme {
    #[default]
    System,
    Light,
    Dark,
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum CodeTheme {
    #[default]
    Moss,
    Harbor,
    Ember,
    Plain,
}

pub const HISTORY_LIMITS: std::ops::RangeInclusive<u32> = 10..=10_000;
pub const IMAGE_STORAGE: std::ops::RangeInclusive<u32> = 50..=50_000;
pub const MAX_RETENTION_DAYS: u32 = 3650;

/// Declares every setting once: its field, its type, its default and the check for new values.
macro_rules! settings {
    ($($(#[$doc:meta])* $field:ident: $type:ty = $default:expr, if $valid:expr;)*) => {
        #[derive(Debug, Clone, PartialEq, Eq, Serialize)]
        #[serde(rename_all = "camelCase")]
        pub struct Settings {
            $($(#[$doc])* pub $field: $type,)*
        }

        impl Default for Settings {
            fn default() -> Self {
                Self { $($field: $default,)* }
            }
        }

        /// A partial update. Unknown fields and wrong types are rejected while decoding the command.
        #[derive(Debug, Clone, Default, Deserialize)]
        #[serde(rename_all = "camelCase", deny_unknown_fields)]
        pub struct SettingsPatch {
            $(pub $field: Option<$type>,)*
        }

        impl Settings {
            /// A stored value that no longer decodes or passes its check keeps the default.
            fn restore(&mut self, key: &str, value: &str) {
                match key {
                    $(stringify!($field) => restore(&mut self.$field, value, $valid),)*
                    _ => {}
                }
            }

            fn apply(&mut self, patch: &SettingsPatch) {
                $(if let Some(value) = &patch.$field { self.$field = value.clone(); })*
            }
        }

        impl SettingsPatch {
            fn is_valid(&self) -> bool {
                true $(&& self.$field.as_ref().is_none_or($valid))*
            }

            fn encode(&self) -> AppResult<Vec<(&'static str, String)>> {
                let mut rows = Vec::new();
                $(if let Some(value) = &self.$field {
                    rows.push((stringify!($field), serde_json::to_string(value)?));
                })*
                Ok(rows)
            }
        }
    };
}

settings! {
    theme: Theme = Theme::System, if |_| true;
    close_to_tray: bool = true, if |_| true;
    /// Kept across restarts, so a paused Recollo never starts recording again by itself.
    monitoring: bool = true, if |_| true;
    history_limit: u32 = 100, if |limit| HISTORY_LIMITS.contains(limit);
    /// Zero keeps items until the history limit removes them.
    retention_days: u32 = 0, if |days| *days <= MAX_RETENTION_DAYS;
    /// Space for saved images, in megabytes.
    image_storage: u32 = 500, if |size| IMAGE_STORAGE.contains(size);
    skip_known_keys: bool = true, if |_| true;
    /// Empties the clipboard 90 seconds after a key was copied that Recollo skipped.
    clear_known_keys: bool = false, if |_| true;
    /// Pastes and copies links from the history without their tracking parameters.
    clean_links: bool = true, if |_| true;
    /// Sites whose links are never saved.
    excluded_links: Vec<String> = Vec::new(),
        if |links| links.len() <= 200 && links.iter().all(|link| (1..=200).contains(&link.trim().len()));
    code_theme: CodeTheme = CodeTheme::Moss, if |_| true;
    /// Size of the popup in logical pixels, kept when someone resizes it.
    quick_width: u32 = 1120, if |width| (560..=4000).contains(width);
    quick_height: u32 = 520, if |height| (320..=2400).contains(height);
    /// Where someone dragged the popup, in logical pixels from the corner of the screen's free area.
    quick_place: Option<(i32, i32)> = None, if |_| true;
    shortcut: String = "Alt+V".into(), if |text| shortcuts::parse(text).is_some();
}

fn restore<T: DeserializeOwned>(target: &mut T, value: &str, is_valid: impl Fn(&T) -> bool) {
    if let Ok(decoded) = serde_json::from_str(value) {
        if is_valid(&decoded) {
            *target = decoded;
        }
    }
}

/// Reads and writes settings, keeping a copy in memory for callers that cannot wait on the database.
pub struct SettingsService {
    pool: SqlitePool,
    current: RwLock<Settings>,
}

impl SettingsService {
    pub async fn load(pool: SqlitePool) -> AppResult<Self> {
        let rows: Vec<(String, String)> =
            sqlx::query_as("SELECT key, value FROM settings").fetch_all(&pool).await?;
        let mut settings = Settings::default();
        for (key, value) in rows {
            settings.restore(&key, &value);
        }
        Ok(Self { pool, current: RwLock::new(settings) })
    }

    pub fn current(&self) -> Settings {
        self.current.read().unwrap_or_else(|e| e.into_inner()).clone()
    }

    pub async fn update(&self, patch: SettingsPatch) -> AppResult<Settings> {
        if !patch.is_valid() {
            return Err(AppError::InvalidSetting);
        }
        let mut transaction = self.pool.begin().await?;
        for (key, value) in patch.encode()? {
            sqlx::query("INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value")
                .bind(key)
                .bind(value)
                .execute(&mut *transaction)
                .await?;
        }
        transaction.commit().await?;

        let mut current = self.current.write().unwrap_or_else(|e| e.into_inner());
        current.apply(&patch);
        Ok(current.clone())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn settings_survive_a_restart_and_patches_only_touch_their_fields() {
        let dir = tempfile::tempdir().unwrap();
        let pool = crate::storage::open(dir.path()).await.unwrap();
        let service = SettingsService::load(pool.clone()).await.unwrap();
        assert_eq!(service.current(), Settings::default());
        service
            .update(SettingsPatch { theme: Some(Theme::Dark), history_limit: Some(50), ..Default::default() })
            .await
            .unwrap();
        pool.close().await;

        let pool = crate::storage::open(dir.path()).await.unwrap();
        let service = SettingsService::load(pool.clone()).await.unwrap();
        assert_eq!(
            service.current(),
            Settings { theme: Theme::Dark, history_limit: 50, ..Default::default() }
        );
        pool.close().await;
    }

    #[tokio::test]
    async fn unusable_stored_values_fall_back_to_their_defaults() {
        let dir = tempfile::tempdir().unwrap();
        let pool = crate::storage::open(dir.path()).await.unwrap();
        sqlx::query("INSERT INTO settings (key, value) VALUES ('theme', '\"neon\"'), ('close_to_tray', 'false'), ('history_limit', '0'), ('gone', '1')")
            .execute(&pool)
            .await
            .unwrap();
        let service = SettingsService::load(pool.clone()).await.unwrap();
        assert_eq!(service.current(), Settings { close_to_tray: false, ..Default::default() });
        pool.close().await;
    }

    #[tokio::test]
    async fn invalid_changes_are_rejected_as_a_whole() {
        let dir = tempfile::tempdir().unwrap();
        let pool = crate::storage::open(dir.path()).await.unwrap();
        let service = SettingsService::load(pool.clone()).await.unwrap();
        let patch = SettingsPatch { theme: Some(Theme::Dark), history_limit: Some(5), ..Default::default() };
        assert!(matches!(service.update(patch).await, Err(AppError::InvalidSetting)));
        assert_eq!(service.current(), Settings::default());
        for json in [
            r#"{"theme":"neon"}"#,
            r#"{"closeToTray":"yes"}"#,
            r#"{"unknown":1}"#,
            r#"{"shortcut":7}"#,
            r#"{"historyLimit":-1}"#,
        ] {
            assert!(serde_json::from_str::<SettingsPatch>(json).is_err());
        }
        pool.close().await;
    }
}
