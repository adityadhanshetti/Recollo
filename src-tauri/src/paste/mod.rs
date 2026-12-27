use std::{
    mem::size_of,
    sync::atomic::{AtomicIsize, Ordering},
    thread,
    time::{Duration, Instant},
};

use serde::Serialize;
use windows::Win32::{
    Foundation::{CloseHandle, HANDLE, HWND},
    Security::{GetTokenInformation, TokenElevation, TOKEN_ELEVATION, TOKEN_QUERY},
    System::Threading::{
        GetCurrentProcessId, OpenProcess, OpenProcessToken, PROCESS_QUERY_LIMITED_INFORMATION,
    },
    UI::{
        Input::KeyboardAndMouse::{
            GetAsyncKeyState, SendInput, INPUT, INPUT_0, INPUT_KEYBOARD, KEYBDINPUT, KEYBD_EVENT_FLAGS,
            KEYEVENTF_KEYUP, VIRTUAL_KEY, VK_CONTROL, VK_LWIN, VK_MENU, VK_RWIN, VK_SHIFT, VK_V,
        },
        WindowsAndMessaging::{GetForegroundWindow, GetWindowThreadProcessId, IsWindow, SetForegroundWindow},
    },
};

const FOCUS_TIMEOUT: Duration = Duration::from_millis(400);
/// Someone may still hold the keys of the shortcut. Pasting then would send a different shortcut.
const RELEASE_TIMEOUT: Duration = Duration::from_millis(1500);
const STEP: Duration = Duration::from_millis(10);

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum PasteOutcome {
    Pasted,
    /// The item is on the clipboard, but the paste itself is left to the user.
    Copied,
}

/// Remembers which window was in use and pastes into it.
#[derive(Default)]
pub struct PasteController {
    target: AtomicIsize,
}

impl PasteController {
    /// Call before Recollo takes the focus.
    pub fn remember_target(&self) {
        let window = unsafe { GetForegroundWindow() };
        let is_own = process_id(window) == unsafe { GetCurrentProcessId() };
        self.target.store(if is_own { 0 } else { window.0 as isize }, Ordering::Relaxed);
    }

    /// The remembered window, if it still exists and accepts input from Recollo.
    pub fn target(&self) -> Option<HWND> {
        let window = HWND(self.target.load(Ordering::Relaxed) as *mut _);
        let exists = !window.is_invalid() && unsafe { IsWindow(Some(window)) }.as_bool();
        (exists && accepts_input(window)).then_some(window)
    }

    /// Gives the focus back. Returns whether Windows allowed it.
    pub fn restore_focus(&self) -> bool {
        self.target().is_some_and(focus)
    }

    /// Focuses the remembered window and presses Ctrl+V there. Blocks for a moment, so it needs its own thread.
    pub fn paste(&self) -> PasteOutcome {
        let pasted = self.target().is_some_and(|window| {
            focus(window)
                && wait_until(RELEASE_TIMEOUT, no_modifier_held)
                // The user may have switched windows while keys were held.
                && unsafe { GetForegroundWindow() } == window
                && press_paste()
        });
        if pasted {
            PasteOutcome::Pasted
        } else {
            PasteOutcome::Copied
        }
    }
}

fn focus(window: HWND) -> bool {
    unsafe {
        let _ = SetForegroundWindow(window);
    }
    wait_until(FOCUS_TIMEOUT, || unsafe { GetForegroundWindow() } == window)
}

fn wait_until(timeout: Duration, condition: impl Fn() -> bool) -> bool {
    let start = Instant::now();
    loop {
        if condition() {
            return true;
        }
        if start.elapsed() >= timeout {
            return false;
        }
        thread::sleep(STEP);
    }
}

fn no_modifier_held() -> bool {
    [VK_SHIFT, VK_CONTROL, VK_MENU, VK_LWIN, VK_RWIN]
        .iter()
        .all(|key| unsafe { GetAsyncKeyState(key.0.into()) } >= 0)
}

fn press_paste() -> bool {
    let key = |key: VIRTUAL_KEY, flags: KEYBD_EVENT_FLAGS| INPUT {
        r#type: INPUT_KEYBOARD,
        Anonymous: INPUT_0 { ki: KEYBDINPUT { wVk: key, dwFlags: flags, ..Default::default() } },
    };
    let press = KEYBD_EVENT_FLAGS(0);
    let inputs = [
        key(VK_CONTROL, press),
        key(VK_V, press),
        key(VK_V, KEYEVENTF_KEYUP),
        key(VK_CONTROL, KEYEVENTF_KEYUP),
    ];
    let sent = unsafe { SendInput(&inputs, size_of::<INPUT>() as i32) };
    sent as usize == inputs.len()
}

fn process_id(window: HWND) -> u32 {
    let mut id = 0;
    unsafe { GetWindowThreadProcessId(window, Some(&mut id)) };
    id
}

/// Windows silently drops input sent to a program that runs with more rights than Recollo.
fn accepts_input(window: HWND) -> bool {
    let own = is_elevated(unsafe { GetCurrentProcessId() }).unwrap_or(false);
    own || is_elevated(process_id(window)) == Some(false)
}

/// `None` when Windows does not let Recollo look, which happens for protected programs.
fn is_elevated(process_id: u32) -> Option<bool> {
    unsafe {
        let process = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, process_id).ok()?;
        let mut token = HANDLE::default();
        let opened = OpenProcessToken(process, TOKEN_QUERY, &mut token);
        let _ = CloseHandle(process);
        opened.ok()?;
        let mut elevation = TOKEN_ELEVATION::default();
        let mut length = 0;
        let result = GetTokenInformation(
            token,
            TokenElevation,
            Some((&raw mut elevation).cast()),
            size_of::<TOKEN_ELEVATION>() as u32,
            &mut length,
        );
        let _ = CloseHandle(token);
        result.ok()?;
        Some(elevation.TokenIsElevated != 0)
    }
}
