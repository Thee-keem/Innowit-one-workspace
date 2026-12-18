//! Windows session-end handler (WM_QUERYENDSESSION / WM_ENDSESSION).
//!
//! Tauri 2 does not expose a RunEvent for Windows logoff/shutdown. This module
//! installs a message-only window with a dedicated WndProc to intercept
//! WM_QUERYENDSESSION and WM_ENDSESSION, then runs the same bounded graceful
//! shutdown used by ExitRequested and tray quit.
//!
//! The handler is idempotent with the existing ExitRequested path via the
//! shared `ExitGuard` once-only guard.

#[cfg(windows)]
use {
    std::sync::Arc,
    std::time::Instant,
    tauri::{AppHandle, Runtime},
    windows::Win32::Foundation::{HINSTANCE, HWND, LPARAM, LRESULT, WPARAM},
    windows::Win32::UI::WindowsAndMessaging::{
        CreateWindowExW, DefWindowProcW, DestroyWindow, RegisterClassExW,
        SetWindowLongPtrW, UnregisterClassW, WNDCLASSEXW, WM_ENDSESSION, WM_QUERYENDSESSION,
        CS_HREDRAW, CS_VREDRAW, GWLP_USERDATA, HWND_MESSAGE, WINDOW_EX_STYLE, WINDOW_STYLE,
    },
    windows::core::PCWSTR,
};

#[cfg(windows)]
use crate::exit_guard::{ExitGuard, run_graceful_shutdown, ExitRequestResult};
#[cfg(windows)]
use crate::lifecycle::LifecycleState;

/// Registers a message-only window to handle Windows session end messages.
///
/// Returns a handle that must be kept alive for the duration of the application.
/// When dropped, the window is destroyed and the class unregistered.
#[cfg(windows)]
pub fn register_session_end_handler<R: Runtime>(
    app: AppHandle<R>,
    lifecycle: Arc<LifecycleState>,
    exit_guard: Arc<ExitGuard>,
) -> Result<SessionEndHandle, anyhow::Error> {
    use std::ffi::OsStr;
    use std::os::windows::ffi::OsStrExt;

    // Get module handle
    let hinst = HINSTANCE(std::ptr::null_mut());

    // Class name
    let class_name: Vec<u16> = OsStr::new("InnowitOneSessionEnd\0").encode_wide().collect();
    let class_name_pcwstr = PCWSTR(class_name.as_ptr());

    // Register window class
    let wnd_class = WNDCLASSEXW {
        cbSize: std::mem::size_of::<WNDCLASSEXW>() as u32,
        style: CS_HREDRAW | CS_VREDRAW,
        lpfnWndProc: Some(session_end_wndproc),
        cbClsExtra: 0,
        cbWndExtra: 0,
        hInstance: hinst,
        hIcon: Default::default(),
        hCursor: Default::default(),
        hbrBackground: Default::default(),
        lpszMenuName: PCWSTR::null(),
        lpszClassName: class_name_pcwstr,
        hIconSm: Default::default(),
    };

    let atom = unsafe { RegisterClassExW(&wnd_class) };
    if atom == 0 {
        let err = windows::core::Error::from_win32();
        return Err(anyhow::anyhow!("Failed to register session-end window class: {}", err));
    }

    // Create message-only window (HWND_MESSAGE = -3)
    let hwnd_result = unsafe {
        CreateWindowExW(
            WINDOW_EX_STYLE(0),
            class_name_pcwstr,
            PCWSTR::null(),
            WINDOW_STYLE(0),
            0, 0, 0, 0,
            HWND_MESSAGE,
            None,
            hinst,
            None,
        )
    };

    let hwnd = match hwnd_result {
        Ok(h) => h,
        Err(err) => {
            let _ = unsafe { UnregisterClassW(class_name_pcwstr, hinst) };
            return Err(anyhow::anyhow!("Failed to create message-only window: {}", err));
        }
    };

    if hwnd.0.is_null() {
        let _ = unsafe { UnregisterClassW(class_name_pcwstr, hinst) };
        return Err(anyhow::anyhow!("CreateWindowExW returned NULL handle"));
    }

    // Store our context in the window's user data
    let context = SessionEndContext {
        app: app.clone(),
        lifecycle,
        exit_guard,
    };
    let context_box = Box::new(context);
    let context_ptr = Box::into_raw(context_box);

    unsafe {
        SetWindowLongPtrW(hwnd, GWLP_USERDATA, context_ptr as isize);
    }

    log::info!("Windows session-end handler registered (HWND: {:?})", hwnd.0);

    Ok(SessionEndHandle {
        hwnd,
        class_name,
        hinst,
    })
}

/// Handle for the session-end message window. Dropping it cleans up.
#[cfg(windows)]
pub struct SessionEndHandle {
    hwnd: HWND,
    class_name: Vec<u16>,
    hinst: HINSTANCE,
}

#[cfg(windows)]
impl Drop for SessionEndHandle {
    fn drop(&mut self) {
        unsafe {
            let _ = DestroyWindow(self.hwnd);
            let class_name_pcwstr = PCWSTR(self.class_name.as_ptr());
            let _ = UnregisterClassW(class_name_pcwstr, self.hinst);
        }
    }
}

/// Context stored in the window's GWLP_USERDATA.
#[cfg(windows)]
struct SessionEndContext<R: Runtime> {
    app: AppHandle<R>,
    lifecycle: Arc<LifecycleState>,
    exit_guard: Arc<ExitGuard>,
}

/// Window procedure for the message-only window.
#[cfg(windows)]
unsafe extern "system" fn session_end_wndproc(
    hwnd: HWND,
    msg: u32,
    wparam: WPARAM,
    lparam: LPARAM,
) -> LRESULT {
    use windows::Win32::UI::WindowsAndMessaging::GetWindowLongPtrW;

    // Retrieve our context
    let context_ptr = GetWindowLongPtrW(hwnd, GWLP_USERDATA) as *mut SessionEndContext<tauri::Wry>;
    if context_ptr.is_null() {
        return DefWindowProcW(hwnd, msg, wparam, lparam);
    }

    let context = &*context_ptr;

    match msg {
        WM_QUERYENDSESSION => {
            // Windows is asking if we can close. Return TRUE to allow shutdown.
            // We do NOT start shutdown here; we only acknowledge.
            log::info!("WM_QUERYENDSESSION received - allowing shutdown");
            return LRESULT(1); // TRUE = allow shutdown
        }

        WM_ENDSESSION => {
            // wParam != 0 means session IS ending (logoff/shutdown).
            // wParam == 0 means session end was cancelled.
            let ending = wparam.0 != 0;

            if ending {
                log::info!("WM_ENDSESSION received (wParam={}, lParam={}) - initiating graceful shutdown", wparam.0, lparam.0);
                // Run the same bounded graceful shutdown as ExitRequested/tray
                let app = context.app.clone();
                let lifecycle = context.lifecycle.clone();
                let exit_guard = context.exit_guard.clone();

                // Spawn on the async runtime so we don't block the message thread
                tauri::async_runtime::spawn(async move {
                    run_session_end_shutdown(app, lifecycle, exit_guard).await;
                });

                // Return 0 to indicate we processed the message
                return LRESULT(0);
            } else {
                log::info!("WM_ENDSESSION received but session end cancelled (wParam=0)");
                return LRESULT(0);
            }
        }

        _ => {}
    }

    DefWindowProcW(hwnd, msg, wparam, lparam)
}

/// Runs the graceful shutdown from the session-end path.
/// This is bounded to ~15 seconds to avoid Windows killing the process.
#[cfg(windows)]
async fn run_session_end_shutdown<R: Runtime>(
    app: AppHandle<R>,
    lifecycle: Arc<LifecycleState>,
    exit_guard: Arc<ExitGuard>,
) {
    // Hard bound: Windows gives us ~5-20 seconds before forced termination.
    // We enforce a 15s overall bound on the message thread side.
    // The actual shutdown runs on the async runtime; we just ensure
    // the exit_guard coordinates with other paths.
    let overall_start = Instant::now();
    const HARD_BOUND_MS: u128 = 15_000;

    // Try to start shutdown via the shared guard
    let result = exit_guard.try_start_shutdown();

    match result {
        ExitRequestResult::Started => {
            log::info!("Session-end: acquired shutdown lock, running graceful shutdown");

            // Run the actual shutdown with timeout
            let shutdown_fut = async {
                let (result, elapsed) = run_graceful_shutdown(&lifecycle, || lifecycle.shutdown()).await;
                (result, elapsed)
            };

            // Apply hard bound
            let shutdown_result = tokio::time::timeout(
                std::time::Duration::from_millis(HARD_BOUND_MS as u64),
                shutdown_fut,
            ).await;

            match shutdown_result {
                Ok((Ok(()), elapsed)) => {
                    log::info!("Session-end shutdown completed successfully in {} ms", elapsed);
                }
                Ok((Err(err), elapsed)) => {
                    log::error!("Session-end shutdown finished with errors after {} ms: {:#}", elapsed, err);
                }
                Err(_) => {
                    log::error!("Session-end shutdown timed out after {} ms; forcing exit", HARD_BOUND_MS);
                }
            }

            exit_guard.mark_complete();

            // Signal Tauri to exit
            let total_elapsed = overall_start.elapsed().as_millis();
            log::info!("Session-end orchestration total: {} ms", total_elapsed);
            app.exit(0);
        }

        ExitRequestResult::AlreadyInProgress => {
            log::info!("Session-end: shutdown already in progress via another path; waiting for completion");
            // Wait for the other path to complete (with a short poll)
            for _ in 0..150 { // ~15 seconds max
                if exit_guard.state() == crate::exit_guard::ExitState::Complete {
                    break;
                }
                tokio::time::sleep(std::time::Duration::from_millis(100)).await;
            }
            app.exit(0);
        }

        ExitRequestResult::AlreadyComplete => {
            log::info!("Session-end: shutdown already complete; exiting immediately");
            app.exit(0);
        }
    }
}

// Non-Windows stub
#[cfg(not(windows))]
pub fn register_session_end_handler<R: Runtime>(
    _app: AppHandle<R>,
    _lifecycle: Arc<LifecycleState>,
    _exit_guard: Arc<ExitGuard>,
) -> Result<(), anyhow::Error> {
    Ok(())
}

#[cfg(not(windows))]
pub struct SessionEndHandle;