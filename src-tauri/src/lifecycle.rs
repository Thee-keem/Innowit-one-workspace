//! Application lifecycle management - startup, shutdown, health monitoring

use anyhow::{Result, Context};
use serde::Serialize;
use std::sync::Arc;
use tokio::sync::{Mutex, RwLock};
use tauri::{AppHandle, Emitter, Runtime};
use crate::config::{AppConfig, PortAllocator};
use crate::sidecar::{BackendConfig, BackendHealth};
use crate::secrets::{initialize_secrets, get_backend_secrets};

/// Shared lifecycle state
#[derive(Clone)]
pub struct LifecycleState {
    inner: Arc<LifecycleInner>,
}

struct LifecycleInner {
    config: RwLock<AppConfig>,
    sidecar_manager: Mutex<Option<crate::sidecar::SidecarManager>>,
    backend_config: RwLock<Option<BackendConfig>>,
    startup_complete: RwLock<bool>,
    startup_phase: RwLock<String>,
    startup_error: RwLock<Option<String>>,
    shutting_down: RwLock<bool>,
}

/// Startup status surfaced to the frontend so it can gate module requests and
/// show a real error instead of "Failed to fetch" (DEF-006).
#[derive(Debug, Clone, Serialize)]
pub struct StartupStatus {
    pub phase: String,
    pub ready: bool,
    pub error: Option<String>,
    pub backend: Option<BackendConfig>,
}

impl LifecycleState {
    pub fn new() -> Self {
        let config = AppConfig::load_or_default().unwrap_or_default();
        Self {
            inner: Arc::new(LifecycleInner {
                config: RwLock::new(config),
                sidecar_manager: Mutex::new(None),
                backend_config: RwLock::new(None),
                startup_complete: RwLock::new(false),
                startup_phase: RwLock::new("idle".to_string()),
                startup_error: RwLock::new(None),
                shutting_down: RwLock::new(false),
            }),
        }
    }

    /// Initialize the lifecycle manager and start services.
    ///
    /// Failures are never swallowed: they are recorded for `startup_status`,
    /// emitted to the frontend as `backend-error`, and returned to the caller.
    pub async fn initialize<R: Runtime>(&self, app: AppHandle<R>) -> Result<()> {
        *self.inner.startup_phase.write().await = "starting".to_string();
        *self.inner.startup_error.write().await = None;

        let result = self.start_services(app.clone()).await;

        match &result {
            Ok(()) => {
                *self.inner.startup_phase.write().await = "ready".to_string();
                *self.inner.startup_error.write().await = None;
            }
            Err(err) => {
                let message = format!("{:#}", err);
                log::error!("Lifecycle initialization failed: {}", message);
                *self.inner.startup_phase.write().await = "failed".to_string();
                *self.inner.startup_error.write().await = Some(message.clone());
                if let Err(emit_err) = app.emit(
                    "backend-error",
                    serde_json::json!({ "message": message, "phase": "failed" }),
                ) {
                    log::error!("Failed to emit backend-error event: {}", emit_err);
                }
            }
        }

        result
    }

    /// The actual startup sequence (PostgreSQL -> migrations -> backend).
    async fn start_services<R: Runtime>(&self, app: AppHandle<R>) -> Result<()> {
        log::info!("Initializing Innowit One lifecycle manager");

        // Check if we're in development mode
        let is_dev = cfg!(debug_assertions);
        
        if is_dev {
            log::info!("Development mode detected - skipping sidecar startup (use external backend)");
            *self.inner.startup_complete.write().await = true;
            return Ok(());
        }

        // Allocate ports if not already set, and re-allocate any port that a
        // previous (possibly crashed) run still holds so startup never fails
        // with "address already in use".
        {
            let mut config = self.inner.config.write().await;
            let mut changed = false;
            if config.postgres_port == 0 {
                config.postgres_port = PortAllocator::find_free_port(54320, 54330)?;
                changed = true;
            }
            if config.api_port == 0 || !PortAllocator::is_port_free(config.api_port) {
                config.api_port = PortAllocator::find_free_port(3100, 3200)?;
                changed = true;
            }
            if changed {
                config.save()?;
            }
        }

        // Initialize secrets
        initialize_secrets().context("Failed to initialize secrets")?;

        // Create sidecar manager
        let config = self.inner.config.read().await.clone();
        let mut sidecar_manager = crate::sidecar::SidecarManager::new(config.clone());

        // Determine if this is first run
        let first_run = !config.first_run_completed;

        // Start PostgreSQL -> migrations -> backend. If any phase fails, stop
        // whatever already started so a failed launch never leaks processes.
        let started: Result<BackendConfig> = async {
            sidecar_manager
                .start_postgres(first_run)
                .await
                .context("Failed to start PostgreSQL")?;

            let secrets = get_backend_secrets().context("Failed to get backend secrets")?;
            sidecar_manager
                .run_migrations(&secrets)
                .await
                .context("Failed to run database migrations")?;

            sidecar_manager
                .start_backend(secrets)
                .await
                .context("Failed to start Express backend")
        }
        .await;

        let backend_config = match started {
            Ok(config) => config,
            Err(err) => {
                log::error!("Startup failed, stopping partially started services: {:#}", err);
                if let Err(stop_err) = sidecar_manager.stop_all().await {
                    log::error!("Cleanup after failed startup also failed: {:#}", stop_err);
                }
                return Err(err);
            }
        };

        // Store backend config for frontend
        *self.inner.backend_config.write().await = Some(backend_config.clone());
        *self.inner.sidecar_manager.lock().await = Some(sidecar_manager);

        // Update config
        {
            let mut config = self.inner.config.write().await;
            config.update_last_startup();
            if first_run {
                config.complete_first_run();
            }
            config.save()?;
        }

        *self.inner.startup_complete.write().await = true;

        // Emit backend-ready event to frontend
        app.emit("backend-ready", serde_json::json!({
            "apiUrl": backend_config.public_api_url,
            "wsUrl": backend_config.public_api_url.replace("http://", "ws://"),
        }))?;

        log::info!("Lifecycle initialization complete - backend ready at {}", backend_config.public_api_url);
        Ok(())
    }

    /// Trigger startup sequence (can be called from frontend if needed)
    pub async fn startup<R: Runtime>(&self, app: AppHandle<R>) -> Result<()> {
        let already_complete = *self.inner.startup_complete.read().await;
        if already_complete {
            log::info!("Startup already complete");
            return Ok(());
        }

        self.initialize(app).await
    }

    /// Graceful shutdown of all services. Idempotent: repeated calls (tray
    /// quit, ExitRequested, frontend command) return immediately once the
    /// first shutdown is in progress or complete.
    pub async fn shutdown(&self) -> Result<()> {
        {
            let mut shutting_down = self.inner.shutting_down.write().await;
            if *shutting_down {
                log::info!("Shutdown already in progress; ignoring duplicate request");
                return Ok(());
            }
            *shutting_down = true;
        }

        log::info!("Initiating graceful shutdown...");
        *self.inner.startup_phase.write().await = "stopping".to_string();

        // Get and stop sidecar manager
        let mut sidecar_manager = self.inner.sidecar_manager.lock().await.take();
        let stop_result = if let Some(mut manager) = sidecar_manager.take() {
            manager.stop_all().await
        } else {
            Ok(())
        };

        *self.inner.startup_complete.write().await = false;
        *self.inner.backend_config.write().await = None;
        *self.inner.startup_phase.write().await = "stopped".to_string();

        match stop_result {
            Ok(()) => {
                log::info!("Graceful shutdown complete");
                Ok(())
            }
            Err(err) => {
                log::error!("Graceful shutdown finished with errors: {:#}", err);
                Err(err)
            }
        }
    }

    /// Get full startup status for the frontend readiness gate.
    pub async fn startup_status(&self) -> StartupStatus {
        let phase = self.inner.startup_phase.read().await.clone();
        let error = self.inner.startup_error.read().await.clone();
        let backend = self.inner.backend_config.read().await.clone();
        // In development the backend is external, so phase alone decides.
        let ready = phase == "ready";
        StartupStatus {
            phase,
            ready,
            error,
            backend,
        }
    }

    /// Get backend configuration for frontend
    pub async fn get_backend_config(&self) -> Result<BackendConfig, String> {
        let config = self.inner.backend_config.read().await;
        config.clone().ok_or_else(|| "Backend not started yet".to_string())
    }

    /// Check backend health
    pub async fn check_backend_health(&self) -> Result<BackendHealth, String> {
        let manager_guard = self.inner.sidecar_manager.lock().await;
        if let Some(manager) = manager_guard.as_ref() {
            manager.check_backend_health().await.map_err(|e| e.to_string())
        } else {
            Ok(BackendHealth {
                status: "not_started".to_string(),
                database: "unknown".to_string(),
                timestamp: chrono::Utc::now().to_rfc3339(),
            })
        }
    }

    /// Check if startup is complete
    pub async fn is_startup_complete(&self) -> bool {
        *self.inner.startup_complete.read().await
    }

    /// Get current config
    pub async fn get_config(&self) -> AppConfig {
        self.inner.config.read().await.clone()
    }
}

impl Default for LifecycleState {
    fn default() -> Self {
        Self::new()
    }
}