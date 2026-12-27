//! The only place that knows what an edition includes. Everything else asks here.

use serde::Serialize;

use crate::error::{AppError, AppResult};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Edition {
    Free,
    Pro,
}

/// `None` means without a limit. Pinned items and items in collections do not count as history.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Features {
    pub edition: Edition,
    pub history_items: u32,
    pub images: Option<u32>,
    pub pinned_items: Option<u32>,
    pub collections: Option<u32>,
}

const FREE: Features = Features {
    edition: Edition::Free,
    history_items: 100,
    images: Some(25),
    pinned_items: Some(25),
    collections: Some(3),
};

const PRO: Features = Features {
    edition: Edition::Pro,
    history_items: 10_000,
    images: None,
    pinned_items: None,
    collections: None,
};

impl Features {
    /// Release builds take the edition from the build. Development builds can switch it when they start.
    pub fn current() -> Self {
        #[cfg(debug_assertions)]
        if let Ok(edition) = std::env::var("RECOLLO_EDITION") {
            return Self::named(Some(&edition));
        }
        Self::named(option_env!("RECOLLO_BUILD_EDITION"))
    }

    fn named(edition: Option<&str>) -> Self {
        if edition == Some("pro") {
            PRO
        } else {
            FREE
        }
    }

    pub fn check_pin(&self, pinned: i64) -> AppResult<()> {
        within(self.pinned_items, pinned).then_some(()).ok_or(AppError::PinLimit)
    }

    pub fn check_collection(&self, collections: i64) -> AppResult<()> {
        within(self.collections, collections).then_some(()).ok_or(AppError::CollectionLimit)
    }

    pub fn check_history_limit(&self, wanted: u32) -> AppResult<()> {
        (wanted <= self.history_items).then_some(()).ok_or(AppError::HistoryLimit)
    }

    /// A full history makes room by dropping its oldest item. A history that is over the limit, which
    /// happens after a change to a smaller edition, takes nothing new, so no existing item is lost.
    pub fn is_over(&self, history_items: i64, images: i64) -> bool {
        history_items > i64::from(self.history_items)
            || self.images.is_some_and(|limit| images > i64::from(limit))
    }
}

fn within(limit: Option<u32>, count: i64) -> bool {
    limit.is_none_or(|limit| count < i64::from(limit))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn unknown_editions_are_free() {
        assert_eq!(Features::named(None), FREE);
        assert_eq!(Features::named(Some("PRO!")), FREE);
        assert_eq!(Features::named(Some("pro")), PRO);
    }

    #[test]
    fn limits_stop_additions_but_a_full_history_still_rolls() {
        assert!(FREE.check_pin(24).is_ok() && FREE.check_pin(25).is_err() && PRO.check_pin(9999).is_ok());
        assert!(FREE.check_collection(2).is_ok() && FREE.check_collection(3).is_err());
        assert!(FREE.check_history_limit(100).is_ok() && FREE.check_history_limit(101).is_err());
        assert!(!FREE.is_over(100, 25) && FREE.is_over(101, 0) && FREE.is_over(50, 26));
        assert!(!PRO.is_over(10_000, 10_000));
    }
}
