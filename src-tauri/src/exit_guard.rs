//! Pure, unit-testable shutdown orchestration state machine (DEF-012).
//!
//! This module extracts the exit/shutdown logic from the Tauri event handlers
//! into a standalone state machine that can be tested without a running app.
//! Both tray quit, ExitRequested, and Windows session-end use this same guard.

use std::sync::atomic::{AtomicBool, Ordering};
use std::time::Instant;

/// Internal state of the exit guard.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ExitState {
    /// No exit has been requested yet.
    Idle,
    /// An exit request was received; shutdown is running.
    ShuttingDown,
    /// Shutdown completed (successfully or with errors).
    Complete,
}

/// Result of an exit request.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ExitRequestResult {
    /// Shutdown started; caller should await the shutdown future.
    Started,
    /// Shutdown already in progress; caller should wait for the existing one.
    AlreadyInProgress,
    /// Shutdown already complete; caller may exit immediately.
    AlreadyComplete,
}

/// A thread-safe, once-only exit guard that coordinates shutdown across
/// multiple entry points (tray, ExitRequested, WM_ENDSESSION).
///
/// The guard itself does not perform shutdown work; it only manages the
/// state transitions. The actual shutdown logic is provided by the caller
/// via a closure, ensuring the guard remains pure and testable.
pub struct ExitGuard {
    state: AtomicBool,       // false = Idle, true = ShuttingDown or Complete
    complete: AtomicBool,    // true = Complete
}

impl ExitGuard {
    /// Creates a new exit guard in the idle state.
    pub const fn new() -> Self {
        Self {
            state: AtomicBool::new(false),
            complete: AtomicBool::new(false),
        }
    }

    /// Attempts to start a graceful shutdown.
    ///
    /// Returns `ExitRequestResult::Started` if this call initiates shutdown
    /// (the caller MUST run the shutdown work and then call `mark_complete()`).
    /// Returns `ExitRequestResult::AlreadyInProgress` if another caller is
    /// already running shutdown.
    /// Returns `ExitRequestResult::AlreadyComplete` if shutdown has finished.
    pub fn try_start_shutdown(&self) -> ExitRequestResult {
        // Fast path: already complete
        if self.complete.load(Ordering::SeqCst) {
            return ExitRequestResult::AlreadyComplete;
        }

        // Try to transition from Idle -> ShuttingDown
        match self.state.compare_exchange(
            false,
            true,
            Ordering::SeqCst,
            Ordering::SeqCst,
        ) {
            Ok(_) => ExitRequestResult::Started,
            Err(_) => {
                // State was already true - check if complete
                if self.complete.load(Ordering::SeqCst) {
                    ExitRequestResult::AlreadyComplete
                } else {
                    ExitRequestResult::AlreadyInProgress
                }
            }
        }
    }

    /// Marks shutdown as complete. Must be called exactly once after a
    /// successful `try_start_shutdown()` returns `Started`.
    pub fn mark_complete(&self) {
        self.complete.store(true, Ordering::SeqCst);
    }

    /// Returns the current state for diagnostics/testing.
    pub fn state(&self) -> ExitState {
        if self.complete.load(Ordering::SeqCst) {
            ExitState::Complete
        } else if self.state.load(Ordering::SeqCst) {
            ExitState::ShuttingDown
        } else {
            ExitState::Idle
        }
    }

    /// Resets the guard to idle state. ONLY for testing.
    #[cfg(test)]
    pub fn reset_for_test(&self) {
        self.state.store(false, Ordering::SeqCst);
        self.complete.store(false, Ordering::SeqCst);
    }
}

impl Default for ExitGuard {
    fn default() -> Self {
        Self::new()
    }
}

/// Executes the bounded graceful shutdown with structured logging.
///
/// This is the single implementation used by all exit paths. It returns
/// a Result and the elapsed milliseconds for evidence logging.
pub async fn run_graceful_shutdown<F, Fut>(
    _lifecycle: &crate::lifecycle::LifecycleState,
    shutdown_fn: F,
) -> (Result<(), anyhow::Error>, u128)
where
    F: FnOnce() -> Fut,
    Fut: std::future::Future<Output = Result<(), anyhow::Error>>,
{
    let overall_start = Instant::now();
    log::info!("Graceful shutdown started");

    // Run the actual shutdown (stop_backend then stop_postgres)
    let shutdown_start = Instant::now();
    let result = shutdown_fn().await;
    let shutdown_elapsed = shutdown_start.elapsed().as_millis();

    match &result {
        Ok(()) => {
            log::info!("Graceful shutdown complete in {} ms", shutdown_elapsed);
        }
        Err(err) => {
            log::error!("Graceful shutdown finished with errors after {} ms: {:#}", shutdown_elapsed, err);
        }
    }

    let total_elapsed = overall_start.elapsed().as_millis();
    log::info!("Shutdown orchestration total: {} ms", total_elapsed);

    (result, total_elapsed)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::Arc;
    use std::time::Duration;
    use tokio::time::sleep;

    #[tokio::test]
    async fn duplicate_exit_requests_run_cleanup_exactly_once() {
        let guard = Arc::new(ExitGuard::new());
        let guard2 = guard.clone();
        let guard3 = guard.clone();

        // First request starts shutdown
        assert_eq!(guard.try_start_shutdown(), ExitRequestResult::Started);
        assert_eq!(guard.state(), ExitState::ShuttingDown);

        // Second request sees shutdown in progress
        assert_eq!(guard2.try_start_shutdown(), ExitRequestResult::AlreadyInProgress);
        assert_eq!(guard2.state(), ExitState::ShuttingDown);

        // Third request also sees in progress
        assert_eq!(guard3.try_start_shutdown(), ExitRequestResult::AlreadyInProgress);

        // Mark complete
        guard.mark_complete();
        assert_eq!(guard.state(), ExitState::Complete);
        assert_eq!(guard2.state(), ExitState::Complete);
        assert_eq!(guard3.state(), ExitState::Complete);

        // After complete, new requests return AlreadyComplete
        let guard4 = ExitGuard::new();
        guard4.mark_complete(); // simulate completed
        assert_eq!(guard4.try_start_shutdown(), ExitRequestResult::AlreadyComplete);
    }

    #[tokio::test]
    async fn later_requests_after_completion_allow_exit_immediately() {
        let guard = ExitGuard::new();
        guard.mark_complete(); // Simulate shutdown already done

        // Any new request should get AlreadyComplete
        assert_eq!(guard.try_start_shutdown(), ExitRequestResult::AlreadyComplete);
        assert_eq!(guard.state(), ExitState::Complete);
    }

    #[tokio::test]
    async fn exit_request_during_in_progress_shutdown_does_not_start_second() {
        let guard = Arc::new(ExitGuard::new());
        let guard2 = guard.clone();

        // Start shutdown
        assert_eq!(guard.try_start_shutdown(), ExitRequestResult::Started);

        // Simulate shutdown taking some time
        let handle = tokio::spawn(async move {
            sleep(Duration::from_millis(50)).await;
            guard.mark_complete();
        });

        // During shutdown, another request comes in
        sleep(Duration::from_millis(10)).await;
        assert_eq!(guard2.try_start_shutdown(), ExitRequestResult::AlreadyInProgress);

        // Wait for shutdown to complete
        handle.await.unwrap();

        // Now it should be complete
        assert_eq!(guard2.try_start_shutdown(), ExitRequestResult::AlreadyComplete);
    }

    #[tokio::test]
    async fn state_transitions_idle_shuttingdown_complete() {
        let guard = ExitGuard::new();

        assert_eq!(guard.state(), ExitState::Idle);
        assert_eq!(guard.try_start_shutdown(), ExitRequestResult::Started);
        assert_eq!(guard.state(), ExitState::ShuttingDown);
        guard.mark_complete();
        assert_eq!(guard.state(), ExitState::Complete);
        assert_eq!(guard.try_start_shutdown(), ExitRequestResult::AlreadyComplete);
    }

    #[tokio::test]
    async fn reset_for_test_works() {
        let guard = ExitGuard::new();
        assert_eq!(guard.try_start_shutdown(), ExitRequestResult::Started);
        guard.mark_complete();
        assert_eq!(guard.state(), ExitState::Complete);

        guard.reset_for_test();
        assert_eq!(guard.state(), ExitState::Idle);
        assert_eq!(guard.try_start_shutdown(), ExitRequestResult::Started);
    }
}
