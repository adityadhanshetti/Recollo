use std::path::{Component, Path, Prefix};

use serde::Serialize;
use windows::{core::HSTRING, Win32::Storage::FileSystem::GetDriveTypeW};

const DRIVE_REMOTE: u32 = 4;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Availability {
    Available,
    Missing,
    /// Looking at a network location would contact another computer, so Recollo does not.
    Network,
}

/// A copied file. Recollo keeps the path, never the file itself.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FileReference {
    pub path: String,
    pub availability: Availability,
    pub is_folder: bool,
    pub byte_size: Option<u64>,
}

/// Looks at the disk, so call it from a thread that may wait.
pub fn describe(path: String) -> FileReference {
    if is_remote(Path::new(&path)) {
        return FileReference {
            path,
            availability: Availability::Network,
            is_folder: false,
            byte_size: None,
        };
    }
    let metadata = std::fs::metadata(&path).ok();
    FileReference {
        availability: if metadata.is_some() { Availability::Available } else { Availability::Missing },
        is_folder: metadata.as_ref().is_some_and(|data| data.is_dir()),
        byte_size: metadata.filter(|data| data.is_file()).map(|data| data.len()),
        path,
    }
}

/// Whether reading this path would contact another computer.
pub fn is_remote(path: &Path) -> bool {
    match path.components().next() {
        Some(Component::Prefix(prefix)) => match prefix.kind() {
            Prefix::Disk(letter) | Prefix::VerbatimDisk(letter) => {
                let root = HSTRING::from(format!("{}:\\", letter as char));
                unsafe { GetDriveTypeW(&root) == DRIVE_REMOTE }
            }
            _ => true,
        },
        _ => false,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn local_files_are_checked_and_network_paths_are_not() {
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("a.txt");
        std::fs::write(&file, "12345").unwrap();
        let found = describe(file.display().to_string());
        assert_eq!((found.availability, found.byte_size), (Availability::Available, Some(5)));
        assert!(describe(dir.path().display().to_string()).is_folder);
        assert_eq!(
            describe(dir.path().join("gone").display().to_string()).availability,
            Availability::Missing
        );
        assert_eq!(describe(r"\\server.invalid\share\a.txt".into()).availability, Availability::Network);
    }
}
