use std::{
    sync::{mpsc, Arc, Mutex},
    thread::{self, JoinHandle},
};

use tokio::sync::{mpsc::Sender, Semaphore};
use windows::{
    core::w,
    Win32::{
        Foundation::{HWND, LPARAM, LRESULT, WPARAM},
        System::{
            DataExchange::{AddClipboardFormatListener, RemoveClipboardFormatListener},
            LibraryLoader::GetModuleHandleW,
        },
        UI::WindowsAndMessaging::{
            CreateWindowExW, DefWindowProcW, DestroyWindow, DispatchMessageW, GetMessageW, PostMessageW,
            RegisterClassW, HWND_MESSAGE, MSG, WINDOW_EX_STYLE, WINDOW_STYLE, WM_APP, WM_CLIPBOARDUPDATE,
            WNDCLASSW,
        },
    },
};

use super::{reader, Snapshot};
use crate::{
    capture_policy::Exclusions,
    error::{AppError, AppResult},
    settings::SettingsService,
};

const STOP: u32 = WM_APP + 1;
const MIB: usize = 1024 * 1024;
/// Memory for images that wait to be stored, in MiB. The next image waits until there is room.
const IMAGE_MEMORY: usize = 320;

/// A thread with a hidden window that Windows notifies about every clipboard change. It never polls.
pub struct ClipboardListener {
    window: isize,
    thread: Mutex<Option<JoinHandle<()>>>,
}

impl ClipboardListener {
    pub fn start(
        snapshots: Sender<Snapshot>,
        settings: Arc<SettingsService>,
        exclusions: Arc<Exclusions>,
    ) -> AppResult<Self> {
        let (ready, started) = mpsc::channel();
        let thread = thread::Builder::new().name("clipboard-listener".into()).spawn(move || {
            match create_window() {
                Ok(window) => {
                    let _ = ready.send(Ok(window.0 as isize));
                    run(window, &snapshots, &settings, &exclusions);
                }
                Err(error) => {
                    let _ = ready.send(Err(error));
                }
            }
        })?;
        let window = started.recv().map_err(|_| AppError::ClipboardListener)??;
        Ok(Self { window, thread: Mutex::new(Some(thread)) })
    }

    /// The window that clipboard writes are made on behalf of.
    pub fn window(&self) -> HWND {
        HWND(self.window as *mut _)
    }

    /// Stops listening and waits for the thread. Later calls do nothing.
    pub fn stop(&self) {
        let thread = self.thread.lock().unwrap_or_else(|e| e.into_inner()).take();
        if let Some(thread) = thread {
            if unsafe { PostMessageW(Some(self.window()), STOP, WPARAM(0), LPARAM(0)) }.is_ok() {
                let _ = thread.join();
            }
        }
    }
}

unsafe extern "system" fn window_procedure(
    window: HWND,
    message: u32,
    wparam: WPARAM,
    lparam: LPARAM,
) -> LRESULT {
    DefWindowProcW(window, message, wparam, lparam)
}

fn create_window() -> AppResult<HWND> {
    let failed = |_| AppError::ClipboardListener;
    unsafe {
        let instance = GetModuleHandleW(None).map_err(failed)?.into();
        let class = w!("RecolloClipboardListener");
        // Registering twice in one process fails harmlessly; the existing class is the same.
        RegisterClassW(&WNDCLASSW {
            lpfnWndProc: Some(window_procedure),
            hInstance: instance,
            lpszClassName: class,
            ..Default::default()
        });
        let window = CreateWindowExW(
            WINDOW_EX_STYLE(0),
            class,
            None,
            WINDOW_STYLE(0),
            0,
            0,
            0,
            0,
            Some(HWND_MESSAGE),
            None,
            Some(instance),
            None,
        )
        .map_err(failed)?;
        if AddClipboardFormatListener(window).is_err() {
            let _ = DestroyWindow(window);
            return Err(AppError::ClipboardListener);
        }
        Ok(window)
    }
}

fn run(window: HWND, snapshots: &Sender<Snapshot>, settings: &SettingsService, exclusions: &Exclusions) {
    let image_memory = Arc::new(Semaphore::new(IMAGE_MEMORY));
    let mut message = MSG::default();
    // GetMessageW sleeps until a message arrives. It returns 0 for quit and -1 for an error.
    while unsafe { GetMessageW(&mut message, None, 0, 0) }.0 > 0 {
        match message.message {
            // Asked before the clipboard is opened, so nothing is read while monitoring is paused.
            WM_CLIPBOARDUPDATE if settings.current().monitoring => {
                // A clipboard that stays locked is skipped; the next copy is a new chance.
                if let Ok(Some(mut snapshot)) = reader::read(window, exclusions) {
                    if let Some(image) = &mut snapshot.image {
                        let size = image.bytes.len().div_ceil(MIB).min(IMAGE_MEMORY) as u32;
                        let permit = image_memory.clone().acquire_many_owned(size);
                        image.memory = tauri::async_runtime::block_on(permit).ok();
                    }
                    // A full queue makes this thread wait, which bounds the memory in use.
                    if snapshots.blocking_send(snapshot).is_err() {
                        break;
                    }
                }
            }
            WM_CLIPBOARDUPDATE => {}
            STOP => break,
            _ => unsafe {
                DispatchMessageW(&message);
            },
        }
    }
    unsafe {
        let _ = RemoveClipboardFormatListener(window);
        let _ = DestroyWindow(window);
    }
}
