use serde::{ser::SerializeStruct, Serialize, Serializer};

#[derive(Debug, thiserror::Error)]
pub enum AppError {
    #[error("database error")]
    Database(#[from] sqlx::Error),
    #[error("database migration error")]
    Migration(#[from] sqlx::migrate::MigrateError),
    #[error("file system error")]
    Io(#[from] std::io::Error),
    #[error("could not encode a setting")]
    Encoding(#[from] serde_json::Error),
    #[error("the clipboard is held by another program")]
    ClipboardBusy,
    #[error("the clipboard listener did not start")]
    ClipboardListener,
    #[error("a setting is outside its allowed range")]
    InvalidSetting,
    #[error("the shortcut belongs to another program")]
    ShortcutTaken,
    #[error("the image could not be decoded")]
    UnreadableImage,
    #[error("the stored image is gone")]
    ImageMissing,
    #[error("pin limit")]
    PinLimit,
    #[error("collection limit")]
    CollectionLimit,
    #[error("history limit")]
    HistoryLimit,
    #[error("invalid name")]
    InvalidName,
    #[error("name taken")]
    NameTaken,
    #[error("invalid program")]
    InvalidProgram,
    #[error("startup blocked")]
    StartupBlocked,
    #[error("invalid backup")]
    InvalidBackup,
    #[error("the text is empty or too long")]
    InvalidSnippet,
    #[error("no such item")]
    ItemNotFound,
    #[error("window system error")]
    Window(#[from] tauri::Error),
}

pub type AppResult<T> = Result<T, AppError>;

impl AppError {
    pub fn code(&self) -> &'static str {
        match self {
            Self::Database(_) | Self::Migration(_) => "storage_unavailable",
            Self::Io(_) => "file_access",
            Self::Encoding(_) | Self::InvalidSetting => "invalid_value",
            Self::ClipboardBusy => "clipboard_busy",
            Self::ClipboardListener => "monitoring_unavailable",
            Self::ShortcutTaken => "shortcut_taken",
            Self::UnreadableImage => "unreadable_image",
            Self::ImageMissing => "image_missing",
            Self::PinLimit => "pin_limit",
            Self::CollectionLimit => "collection_limit",
            Self::HistoryLimit => "history_limit",
            Self::InvalidName => "invalid_name",
            Self::NameTaken => "name_taken",
            Self::InvalidProgram => "invalid_program",
            Self::StartupBlocked => "startup_blocked",
            Self::InvalidBackup => "invalid_backup",
            Self::InvalidSnippet => "invalid_snippet",
            Self::ItemNotFound => "item_not_found",
            Self::Window(_) => "window_unavailable",
        }
    }

    /// Text that is safe to show. Internal details stay out because they can hold paths or content.
    pub fn user_message(&self) -> &'static str {
        match self {
            Self::Migration(sqlx::migrate::MigrateError::VersionMissing(_)) => {
                "This history was created by a newer version of Recollo. Install the latest version to open it."
            }
            Self::Database(_) | Self::Migration(_) => {
                "Recollo could not read or write its local database."
            }
            Self::Io(_) => "Recollo could not access its data folder.",
            Self::Encoding(_) | Self::InvalidSetting => "That setting could not be saved.",
            Self::ClipboardBusy => "Another program is using the clipboard. Try again in a moment.",
            Self::ClipboardListener => "Windows did not let Recollo watch the clipboard.",
            Self::ShortcutTaken => "Another program already uses that shortcut. Choose a different one.",
            Self::UnreadableImage => "That image could not be read.",
            Self::ImageMissing => "The saved image file is missing from the data folder.",
            Self::PinLimit => "This edition keeps a limited number of pinned items. Unpin one to pin another.",
            Self::CollectionLimit => "This edition has a limited number of collections. Delete one to add another.",
            Self::HistoryLimit => "This edition keeps a shorter history. Choose a smaller number.",
            Self::InvalidName => "Use a name of 1 to 60 characters.",
            Self::NameTaken => "A collection with that name already exists.",
            Self::InvalidProgram => "Enter the file name of a program, such as notepad.exe.",
            Self::StartupBlocked => "Windows did not allow that change. Check Startup apps in the Windows settings.",
            Self::InvalidBackup => "That file is not a complete Recollo backup. Your history is unchanged.",
            Self::InvalidSnippet => "Enter some text, up to about a million characters.",
            Self::ItemNotFound => "That item is no longer in your history.",
            Self::Window(_) => "Windows did not complete that action.",
        }
    }
}

impl From<zip::result::ZipError> for AppError {
    fn from(error: zip::result::ZipError) -> Self {
        match error {
            zip::result::ZipError::Io(error) => Self::Io(error),
            _ => Self::InvalidBackup,
        }
    }
}

impl Serialize for AppError {
    fn serialize<S: Serializer>(&self, serializer: S) -> Result<S::Ok, S::Error> {
        let mut state = serializer.serialize_struct("AppError", 2)?;
        state.serialize_field("code", self.code())?;
        state.serialize_field("message", self.user_message())?;
        state.end()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn serialized_errors_hide_internal_details() {
        let error = AppError::Io(std::io::Error::other(r"C:\Users\someone\secret.txt"));
        let json = serde_json::to_string(&error).unwrap();
        assert!(json.contains(r#""code":"file_access""#));
        assert!(!json.contains("secret"));
    }
}
