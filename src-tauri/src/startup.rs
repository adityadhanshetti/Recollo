//! Starting with Windows, through the user's own `Run` key. The registry is the only record of it, so
//! a change made in the Windows settings shows here too.

use windows::{
    core::{w, HSTRING, PCWSTR},
    Win32::System::Registry::{
        RegDeleteKeyValueW, RegGetValueW, RegSetKeyValueW, HKEY_CURRENT_USER, REG_SZ, RRF_RT_REG_SZ,
    },
};

use crate::error::{AppError, AppResult};

/// Tells Recollo to start in the tray, without opening its window.
pub const IN_TRAY: &str = "--in-tray";

const RUN: PCWSTR = w!(r"Software\Microsoft\Windows\CurrentVersion\Run");
const NAME: PCWSTR = w!("Recollo");

pub fn is_enabled() -> bool {
    unsafe { RegGetValueW(HKEY_CURRENT_USER, RUN, NAME, RRF_RT_REG_SZ, None, None, None) }.is_ok()
}

pub fn set_enabled(enabled: bool) -> AppResult<()> {
    let result = if enabled {
        let program = std::env::current_exe()?;
        // The quotes keep Windows from reading a folder name with a space as the end of the program.
        let command = HSTRING::from(format!("\"{}\" {IN_TRAY}", program.display()));
        let size = (command.len() + 1) * size_of::<u16>();
        unsafe {
            RegSetKeyValueW(
                HKEY_CURRENT_USER,
                RUN,
                NAME,
                REG_SZ.0,
                Some(command.as_ptr().cast()),
                size as u32,
            )
        }
    } else if is_enabled() {
        unsafe { RegDeleteKeyValueW(HKEY_CURRENT_USER, RUN, NAME) }
    } else {
        return Ok(());
    };
    result.ok().map_err(|_| AppError::StartupBlocked)
}

pub fn started_in_tray() -> bool {
    std::env::args().any(|argument| argument == IN_TRAY)
}
