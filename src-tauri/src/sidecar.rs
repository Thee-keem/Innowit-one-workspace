//! Sidecar process management for PostgreSQL and Express backend

use anyhow::{Result, Context, bail};
use std::path::PathBuf;
use std::process::{Command, Stdio};
use std::sync::Arc;
use tokio::sync::Mutex;
use tokio::time::{Duration, sleep};
use reqwest::Client;
use serde::{Deserialize, Serialize};
use crate::config::AppConfig;
use crate::secrets::BackendSecrets;

/// Verify the app-local Microsoft Visual C++ runtime sits next to the bundled
/// PostgreSQL binaries (DEF-004). PostgreSQL 16 is MSVC-built and imports
/// VCRUNTIME140*.dll / MSVCP140.dll from its own directory; a clean Windows
/// install without the VC++ redistributable fails initdb with 0xC0000135.
fn ensure_vc_runtime(bin_dir: &std::path::Path) -> Result<()> {
    const REQUIRED: [&str; 3] = ["vcruntime140.dll", "vcruntime140_1.dll", "msvcp140.dll"];
    let missing: Vec<&str> = REQUIRED
        .iter()
        .copied()
        .filter(|dll| !bin_dir.join(dll).exists())
        .collect();

    if !missing.is_empty() {
        bail!(
            "Microsoft Visual C++ runtime is missing next to the bundled PostgreSQL binaries: {} (directory: {}). \
             Reinstall Innowit One, or install the Microsoft Visual C++ 2015-2022 Redistributable (x64).",
            missing.join(", "),
            bin_dir.display()
        );
    }

    Ok(())
}

/// Configuration for PostgreSQL sidecar
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PostgresConfig {
    pub port: u16,
    pub data_dir: PathBuf,
    pub bin_dir: PathBuf,
    pub database_name: String,
}

/// Configuration for Express backend sidecar (returned to frontend - NO SECRETS)
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BackendConfig {
    pub port: u16,
    pub host: String,
    pub public_api_url: String,
    pub ws_url: String,
    pub frontend_url: String,
    pub node_env: String,
}

/// Health status of backend
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BackendHealth {
    pub status: String,
    pub database: String,
    pub timestamp: String,
}

/// Managed process handle
struct ManagedProcess {
    name: String,
    child: Arc<Mutex<Option<std::process::Child>>>,
    pid: Option<u32>,
}

impl ManagedProcess {
    fn new(name: String) -> Self {
        Self {
            name,
            child: Arc::new(Mutex::new(None)),
            pid: None,
        }
    }

    async fn spawn(&mut self, mut cmd: Command) -> Result<u32> {
        let mut child = cmd
            .stdout(Stdio::piped())
            .stderr(Stdio::piped())
            .spawn()
            .with_context(|| format!("Failed to spawn {}", self.name))?;

        let pid = child.id();
        self.pid = Some(pid);
        *self.child.lock().await = Some(child);
        Ok(pid)
    }

    async fn kill(&mut self) -> Result<()> {
        if let Some(mut child) = self.child.lock().await.take() {
            #[cfg(windows)]
            {
                let _ = Command::new("taskkill")
                    .args(["/PID", &self.pid.unwrap().to_string(), "/T", "/F"])
                    .output();
            }
            #[cfg(not(windows))]
            {
                let _ = child.kill();
            }
            let _ = child.wait();
        }
        self.pid = None;
        Ok(())
    }

    fn is_running(&self) -> bool {
        self.pid.is_some()
    }
}

/// Sidecar manager for all background processes
pub struct SidecarManager {
    postgres: ManagedProcess,
    backend: ManagedProcess,
    config: AppConfig,
    http_client: Client,
}

impl SidecarManager {
    pub fn new(config: AppConfig) -> Self {
        let http_client = Client::builder()
            .timeout(Duration::from_secs(5))
            .build()
            .expect("Failed to create HTTP client");

        Self {
            postgres: ManagedProcess::new("PostgreSQL".to_string()),
            backend: ManagedProcess::new("Express Backend".to_string()),
            config,
            http_client,
        }
    }

    /// Initialize and start PostgreSQL
    pub async fn start_postgres(&mut self, first_run: bool) -> Result<()> {
        log::info!("Starting PostgreSQL on port {}", self.config.postgres_port);

        // Preflight the app-local VC++ runtime so a missing dependency produces
        // an actionable error instead of a STATUS_DLL_NOT_FOUND inside initdb.
        ensure_vc_runtime(&self.config.postgres_bin_dir()?)?;

        // Ensure data directory exists
        std::fs::create_dir_all(&self.config.postgres_data_dir()?)
            .context("Failed to create PostgreSQL data directory")?;

        // First run: initialize database cluster (idempotent)
        if first_run {
            self.init_postgres_cluster().await?;
        } else {
            // Check if cluster needs recovery (interrupted initdb)
            self.recover_postgres_cluster().await?;
        }

        // Start PostgreSQL server (without -k on Windows)
        let postgres_bin = self.config.postgres_bin_dir()?.join("postgres.exe");
        if !postgres_bin.exists() {
            bail!("PostgreSQL binary not found at {:?}. Ensure portable PostgreSQL is bundled.", postgres_bin);
        }

        let mut cmd = Command::new(&postgres_bin);
        cmd.arg("-D").arg(self.config.postgres_data_dir()?)
            .arg("-p").arg(self.config.postgres_port.to_string())
            .arg("-h").arg("127.0.0.1")
            .current_dir(&self.config.postgres_bin_dir()?.parent().unwrap());

        let pid = self.postgres.spawn(cmd).await?;
        log::info!("PostgreSQL started with PID {}", pid);

        // Wait for PostgreSQL to be ready
        self.wait_for_postgres_ready().await?;

        log::info!("PostgreSQL is ready on port {}", self.config.postgres_port);
        Ok(())
    }

    /// Initialize PostgreSQL database cluster (first run only) - idempotent
    async fn init_postgres_cluster(&self) -> Result<()> {
        let data_dir = self.config.postgres_data_dir()?;
        log::info!("Checking PostgreSQL cluster at {:?}", data_dir);

        // Check if cluster already exists (PG_VERSION file)
        let pg_version_path = data_dir.join("PG_VERSION");
        if pg_version_path.exists() {
            let version = std::fs::read_to_string(&pg_version_path)
                .context("Failed to read PG_VERSION")?
                .trim()
                .to_string();
            log::info!("PostgreSQL cluster already exists (version {}), skipping initdb", version);
            return Ok(());
        }

        // Check for partial initialization (non-empty data dir without PG_VERSION)
        if data_dir.exists() && data_dir.read_dir().map(|mut d| d.next().is_some()).unwrap_or(false) {
            log::warn!("PostgreSQL data directory exists but PG_VERSION is missing - possible interrupted initdb");
            // Clean up partial cluster
            std::fs::remove_dir_all(&data_dir)
                .context("Failed to remove partial PostgreSQL cluster")?;
            log::info!("Cleaned up partial cluster, will re-initialize");
        }

        // Run initdb
        log::info!("Initializing PostgreSQL cluster...");
        let initdb_bin = self.config.postgres_bin_dir()?.join("initdb.exe");
        if !initdb_bin.exists() {
            bail!("initdb binary not found at {:?}", initdb_bin);
        }

        let mut cmd = Command::new(&initdb_bin);
        cmd.arg("-D").arg(&data_dir)
            .arg("-U").arg("postgres")
            .arg("--auth=trust")
            .arg("--encoding=UTF8")
            .arg("--locale=C")
            .current_dir(&self.config.postgres_bin_dir()?.parent().unwrap());

        let output = cmd.output().context("Failed to run initdb")?;
        
        if !output.status.success() {
            let stderr = String::from_utf8_lossy(&output.stderr);
            let code = output.status.code();
            // Windows child status 0xC0000135 (STATUS_DLL_NOT_FOUND) arrives as
            // -1073741515 through std::process::ExitStatus::code() on Windows.
            let vc_hint = if matches!(code, Some(-1073741515)) {
                "\nThis usually means the Microsoft Visual C++ 2015-2022 runtime (x64) is missing. \
                 Install it, or reinstall Innowit One so vcruntime140.dll and msvcp140.dll ship \
                 next to initdb.exe."
            } else {
                ""
            };
            bail!("initdb failed (exit code {:?}): {}{}", code, stderr, vc_hint);
        }

        // Verify PG_VERSION was created
        if !pg_version_path.exists() {
            bail!("initdb completed but PG_VERSION not found");
        }

        let version = std::fs::read_to_string(&pg_version_path)
            .context("Failed to read PG_VERSION after initdb")?
            .trim()
            .to_string();
        log::info!("PostgreSQL cluster initialized successfully (version {})", version);
        Ok(())
    }

    /// Recover PostgreSQL cluster after interrupted initialization
    async fn recover_postgres_cluster(&self) -> Result<()> {
        let data_dir = self.config.postgres_data_dir()?;
        let pg_version_path = data_dir.join("PG_VERSION");
        
        if !pg_version_path.exists() {
            // No PG_VERSION but directory exists - check if it's empty
            if data_dir.exists() && data_dir.read_dir().map(|mut d| d.next().is_some()).unwrap_or(false) {
                log::warn!("Found partial PostgreSQL cluster without PG_VERSION, cleaning up for re-initialization");
                std::fs::remove_dir_all(&data_dir)
                    .context("Failed to remove partial PostgreSQL cluster")?;
                // Re-run initdb
                self.init_postgres_cluster().await?;
            }
        } else {
            let version = std::fs::read_to_string(&pg_version_path)
                .context("Failed to read PG_VERSION")?
                .trim()
                .to_string();
            log::info!("PostgreSQL cluster already initialized (version {})", version);
        }
        Ok(())
    }

    /// Wait for PostgreSQL to accept connections (using pg_isready so WAL
    /// recovery / "database system is starting up" does not race migrations)
    async fn wait_for_postgres_ready(&self) -> Result<()> {
        let mut attempts = 0;
        let max_attempts = 45; // 45 seconds max
        let pg_isready_bin = self
            .config
            .postgres_bin_dir()
            .ok()
            .map(|d| d.join("pg_isready.exe"))
            .filter(|p| p.exists());

        loop {
            let ready = if let Some(ref bin) = pg_isready_bin {
                let port_str = self.config.postgres_port.to_string();
                match Command::new(bin)
                    .args(["-h", "127.0.0.1", "-p", &port_str, "-U", "postgres"])
                    .stdout(Stdio::null())
                    .stderr(Stdio::null())
                    .status()
                {
                    Ok(status) => status.success(),
                    Err(_) => false,
                }
            } else {
                tokio::net::TcpStream::connect(("127.0.0.1", self.config.postgres_port))
                    .await
                    .is_ok()
            };

            if ready {
                return Ok(());
            }

            attempts += 1;
            if attempts >= max_attempts {
                bail!("PostgreSQL did not become ready within {} seconds", max_attempts);
            }
            sleep(Duration::from_secs(1)).await;
        }
    }

    /// Run database migrations using Prisma (bundled in backend sidecar)
    pub async fn run_migrations(&self, secrets: &BackendSecrets) -> Result<()> {
        log::info!("Running database migrations...");

        // Build DATABASE_URL
        let database_url = format!(
            "postgresql://postgres:{}@127.0.0.1:{}/{}?schema=public",
            secrets.postgres_password,
            self.config.postgres_port,
            self.config.database_name
        );

        // In production, run migrations via the bundled Node.js runtime + bundled Prisma CLI
        let sidecars_dir = self.config.sidecars_dir()?;
        let node_exe = Self::resolve_node_exe(&sidecars_dir)?;
        let prisma_cli = sidecars_dir.join("node_modules").join("prisma").join("build").join("index.js");
        let schema_path = sidecars_dir.join("prisma").join("schema.prisma");
        let query_engine = sidecars_dir.join("query_engine-windows.dll.node");

        if !prisma_cli.exists() {
            bail!("Bundled Prisma CLI not found at {:?}. Ensure backend is built.", prisma_cli);
        }
        if !schema_path.exists() {
            bail!("Bundled Prisma schema not found at {:?}. Ensure backend is built.", schema_path);
        }

        let mut cmd = Command::new(&node_exe);
        cmd.arg(&prisma_cli)
            .arg("migrate")
            .arg("deploy")
            .arg("--schema")
            .arg(&schema_path)
            .env("DATABASE_URL", &database_url)
            .env("PRISMA_QUERY_ENGINE_LIBRARY", &query_engine)
            .current_dir(&sidecars_dir);

        let output = cmd.output().context("Failed to run prisma migrate deploy via backend")?;
        
        if !output.status.success() {
            let stderr = String::from_utf8_lossy(&output.stderr);
            let stdout = String::from_utf8_lossy(&output.stdout);
            log::error!("Migration failed: stderr={}, stdout={}", stderr, stdout);
            bail!("Database migration failed: stderr={}, stdout={}", stderr, stdout);
        }

        log::info!("Database migrations completed successfully");
        Ok(())
    }

    /// Start Express backend sidecar (bundled-runtime layout)
    pub async fn start_backend(&mut self, secrets: BackendSecrets) -> Result<BackendConfig> {
        log::info!("Starting Express backend on port {}", self.config.api_port);

        // Build DATABASE_URL
        let database_url = format!(
            "postgresql://postgres:{}@127.0.0.1:{}/{}?schema=public",
            secrets.postgres_password,
            self.config.postgres_port,
            self.config.database_name
        );

        let public_api_url = format!("http://127.0.0.1:{}", self.config.api_port);
        let ws_url = format!("ws://127.0.0.1:{}", self.config.api_port);

        let backend_config = BackendConfig {
            port: self.config.api_port,
            host: "127.0.0.1".to_string(),
            public_api_url: public_api_url.clone(),
            ws_url: ws_url.clone(),
            frontend_url: "tauri://localhost".to_string(),
            node_env: "production".to_string(),
        };

        // Find backend components (bundled-runtime layout)
        let sidecars_dir = self.config.sidecars_dir()?;
        let node_exe = Self::resolve_node_exe(&sidecars_dir)?;
        let bundled_script = sidecars_dir.join("innowit-backend-bundled.js");
        let query_engine = sidecars_dir.join("query_engine-windows.dll.node");
        
        if !bundled_script.exists() {
            bail!("Bundled backend script not found at {:?}. Ensure backend is built.", bundled_script);
        }

        let mut cmd = Command::new(&node_exe);
        cmd.arg(&bundled_script)
            .current_dir(&sidecars_dir)
            .env("PORT", backend_config.port.to_string())
            .env("HOST", &backend_config.host)
            .env("DATABASE_URL", &database_url)
            .env("JWT_SECRET", &secrets.jwt_secret)
            .env("ENCRYPTION_KEY", &secrets.encryption_key)
            .env("FRONTEND_URL", &backend_config.frontend_url)
            .env("PUBLIC_API_URL", &backend_config.public_api_url)
            .env("NODE_ENV", &backend_config.node_env)
            .env("PRISMA_QUERY_ENGINE_LIBRARY", &query_engine)
            // Additional required env vars
            .env("JWT_EXPIRES_IN", "15m")
            .env("REFRESH_TOKEN_EXPIRES_IN", "7d")
            .env("RATE_LIMIT_WINDOW_MS", "900000")
            .env("RATE_LIMIT_MAX_REQUESTS", "100")
            .env("LOG_LEVEL", "info");

        let pid = self.backend.spawn(cmd).await?;
        log::info!("Express backend started with PID {}", pid);

        // Wait for backend to be ready
        self.wait_for_backend_ready().await?;

        log::info!("Express backend is ready on port {}", self.config.api_port);
        Ok(backend_config)
    }

    /// Resolve the bundled Node.js executable from sidecars or install root
    fn resolve_node_exe(sidecars_dir: &PathBuf) -> Result<PathBuf> {
        let candidates = [
            sidecars_dir.join("innowit-backend-x86_64-pc-windows-msvc.exe"),
            sidecars_dir.join("innowit-backend.exe"),
            std::env::current_exe()
                .ok()
                .and_then(|p| p.parent().map(|d| d.join("innowit-backend.exe")))
                .unwrap_or_default(),
        ];
        for candidate in candidates {
            if !candidate.as_os_str().is_empty() && candidate.exists() {
                return Ok(candidate);
            }
        }
        bail!("Node.js executable not found in {:?} or install root. Ensure backend sidecar is bundled.", sidecars_dir);
    }

    /// Wait for backend /ready endpoint
    async fn wait_for_backend_ready(&self) -> Result<()> {
        let url = format!("http://127.0.0.1:{}/ready", self.config.api_port);
        let mut attempts = 0;
        let max_attempts = 60; // 30 seconds max (500ms intervals)

        loop {
            match self.http_client.get(&url).send().await {
                Ok(response) if response.status().is_success() => {
                    if let Ok(json) = response.json::<serde_json::Value>().await {
                        if json.get("database").and_then(|v| v.as_str()) == Some("connected") {
                            return Ok(());
                        }
                    }
                }
                _ => {}
            }

            attempts += 1;
            if attempts >= max_attempts {
                bail!("Backend /ready endpoint did not return healthy within {} seconds", max_attempts / 2);
            }
            sleep(Duration::from_millis(500)).await;
        }
    }

    /// Check backend health
    pub async fn check_backend_health(&self) -> Result<BackendHealth> {
        let url = format!("http://127.0.0.1:{}/health", self.config.api_port);
        
        match self.http_client.get(&url).send().await {
            Ok(response) if response.status().is_success() => {
                let _json: serde_json::Value = response.json().await.unwrap_or_default();
                Ok(BackendHealth {
                    status: "ok".to_string(),
                    database: "connected".to_string(),
                    timestamp: chrono::Utc::now().to_rfc3339(),
                })
            }
            Ok(response) => {
                Ok(BackendHealth {
                    status: format!("http_{}", response.status()),
                    database: "unknown".to_string(),
                    timestamp: chrono::Utc::now().to_rfc3339(),
                })
            }
            Err(_e) => {
                Ok(BackendHealth {
                    status: "error".to_string(),
                    database: "disconnected".to_string(),
                    timestamp: chrono::Utc::now().to_rfc3339(),
                })
            }
        }
    }

    /// Get backend configuration for frontend (NO SECRETS)
    pub fn get_backend_config(&self) -> BackendConfig {
        BackendConfig {
            port: self.config.api_port,
            host: "127.0.0.1".to_string(),
            public_api_url: format!("http://127.0.0.1:{}", self.config.api_port),
            ws_url: format!("ws://127.0.0.1:{}", self.config.api_port),
            frontend_url: "tauri://localhost".to_string(),
            node_env: "production".to_string(),
        }
    }

    /// Stop all managed processes
    pub async fn stop_all(&mut self) -> Result<()> {
        log::info!("Stopping all sidecar processes...");

        // Stop backend first (so it can close DB connections gracefully)
        if self.backend.is_running() {
            log::info!("Stopping Express backend...");
            self.backend.kill().await?;
        }

        // Then stop PostgreSQL
        if self.postgres.is_running() {
            log::info!("Stopping PostgreSQL...");
            self.postgres.kill().await?;
        }

        log::info!("All sidecar processes stopped");
        Ok(())
    }

    /// Check if processes are running (for crash recovery)
    pub fn check_processes(&self) -> (bool, bool) {
        (self.postgres.is_running(), self.backend.is_running())
    }
}