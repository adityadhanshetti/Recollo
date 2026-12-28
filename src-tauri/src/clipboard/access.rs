use std::{ffi::c_void, slice, thread, time::Duration};

use windows::{
    core::{w, PCWSTR},
    Win32::{
        Foundation::{GlobalFree, HANDLE, HGLOBAL, HWND},
        System::{
            DataExchange::{
                CloseClipboard, EmptyClipboard, GetClipboardData, GetClipboardSequenceNumber,
                IsClipboardFormatAvailable, OpenClipboard, RegisterClipboardFormatW, SetClipboardData,
            },
            Memory::{GlobalAlloc, GlobalLock, GlobalSize, GlobalUnlock, GMEM_MOVEABLE},
        },
    },
};

use crate::error::{AppError, AppResult};

pub const HTML: PCWSTR = w!("HTML Format");
pub const PNG: PCWSTR = w!("PNG");
pub const DROP_EFFECT: PCWSTR = w!("Preferred DropEffect");
/// Marks Recollo's own writes, so the listener does not record them again.
pub const ORIGIN: PCWSTR = w!("Recollo Origin");

/// Other programs may hold the clipboard for a moment. The waits add up to 450 ms, then Recollo gives up.
const OPEN_ATTEMPTS: u64 = 10;

/// Registered formats keep one number per Windows session, so asking again is cheap and safe.
pub fn format_id(name: PCWSTR) -> u32 {
    unsafe { RegisterClipboardFormatW(name) }
}

/// Changes with every copy in any program.
pub fn sequence() -> u32 {
    unsafe { GetClipboardSequenceNumber() }
}

/// Empties the clipboard, unless something else was copied since.
pub fn clear_if_unchanged(sequence_then: u32) -> AppResult<()> {
    let clipboard = OpenedClipboard::open(HWND::default())?;
    // Nobody else can change it while it is open.
    if sequence() == sequence_then {
        clipboard.clear()?;
    }
    Ok(())
}

/// The open clipboard. Dropping it always closes the clipboard again.
pub struct OpenedClipboard(());

impl OpenedClipboard {
    pub fn open(owner: HWND) -> AppResult<Self> {
        for attempt in 0..OPEN_ATTEMPTS {
            if unsafe { OpenClipboard(Some(owner)) }.is_ok() {
                return Ok(Self(()));
            }
            thread::sleep(Duration::from_millis(attempt * 10));
        }
        Err(AppError::ClipboardBusy)
    }

    pub fn has(&self, format: u32) -> bool {
        unsafe { IsClipboardFormatAvailable(format) }.is_ok()
    }

    /// Copies the data of one format, or `None` when it is missing, empty or larger than `limit` bytes.
    pub fn read(&self, format: u32, limit: usize) -> Option<Vec<u8>> {
        if !self.has(format) {
            return None;
        }
        // For delayed rendering this call makes the owner produce the data now.
        let handle = HGLOBAL(unsafe { GetClipboardData(format) }.ok()?.0);
        let size = unsafe { GlobalSize(handle) };
        if size == 0 || size > limit {
            return None;
        }
        let pointer = unsafe { GlobalLock(handle) };
        if pointer.is_null() {
            return None;
        }
        // The lock keeps `size` bytes readable until GlobalUnlock.
        let bytes = unsafe { slice::from_raw_parts(pointer.cast::<u8>(), size) }.to_vec();
        let _ = unsafe { GlobalUnlock(handle) };
        Some(bytes)
    }

    pub fn clear(&self) -> AppResult<()> {
        unsafe { EmptyClipboard() }.map_err(|_| AppError::ClipboardBusy)
    }

    pub fn write(&self, format: u32, bytes: &[u8]) -> AppResult<()> {
        unsafe {
            let memory =
                GlobalAlloc(GMEM_MOVEABLE, bytes.len().max(1)).map_err(|_| AppError::ClipboardBusy)?;
            let pointer = GlobalLock(memory).cast::<u8>();
            if pointer.is_null() {
                let _ = GlobalFree(Some(memory));
                return Err(AppError::ClipboardBusy);
            }
            std::ptr::copy_nonoverlapping(bytes.as_ptr(), pointer, bytes.len());
            let _ = GlobalUnlock(memory);
            // Windows owns the memory after a successful call; on failure it is still ours to free.
            if SetClipboardData(format, Some(HANDLE(memory.0.cast::<c_void>()))).is_err() {
                let _ = GlobalFree(Some(memory));
                return Err(AppError::ClipboardBusy);
            }
        }
        Ok(())
    }
}

impl Drop for OpenedClipboard {
    fn drop(&mut self) {
        let _ = unsafe { CloseClipboard() };
    }
}
