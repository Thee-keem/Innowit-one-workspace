//! Sidecar process management for PostgreSQL and the Express backend.
//!
//! IOU-STARTUP-003 DEF-012 requirements implemented here:
//!  * every child is spawned with `CREATE_NO_WINDOW`, so no console flashes;
//!  * all child output is redirected to app-owned log files under `logs_dir()`;
//!  * children are assigned to a kill-on-close Windows Job Object, so a crash
//!    cannot leave orphaned `postgres.exe` / `node.exe`;
//!  * shutdown is graceful (authenticated backend endpoint, then `pg_ctl stop`)
//!    with bounded waits and `taskkill` only as a last-resort fallback;
//!  * stale clusters / occupied ports from a previous run are reclaimed;
//!  * readiness failures include the tail of the child log so errors are
//!    actionable instead of "did not become ready".

use anyhow::{bail, Context, Result};
use reqwest::Client;
use serde::{Deserialize, Serialize};
use std::ffi::OsString;
use std::fs::OpenOptions;
use std::io::{Read, Seek, SeekFrom, Write};
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::sync::Arc;
use tokio::sync::Mutex;
use tokio::time::{sleep, Duration};

use crate::config::AppConfig;
use crate::secrets::BackendSecrets;

#[cfg(windows)]
use std::os::windows::process::CommandExt;
#[cfg(windows)]
use crate::process_guard::ProcessTreeGuard;

#[cfg(windows)]
const CREATE_NO_WINDOW: u32 = 0x0800_0000;

/// Rotate a child log once it grows past this size.
const MAX_LOG_BYTES: u64 = 5 * 1024 * 1024;

/// Stop a process from ever allocating a console window (DEF-012).
fn hide_console(cmd: &mut Command) {
    #[cfg(windows)]
    {
        cmd.creation_flags(CREATE_NO_WINDOW);
    }
    #[cfg(not(windows))]
    {
        let _ = cmd;
    }
}

fn open_log_file(path: &Path) -> Result<std::fs::File> {
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent)
            .with_context(|| format!("Failed to create log directory {:?}", parent))?;
    }
    if let Ok(meta) = std::fs::metadata(path) {
        if meta.len() > MAX_LOG_BYTES {
            let rotated = path.with_extension("log.1");
            let _ = std::fs::remove_file(&rotated);
            let _ = std::fs::rename(path, rotated);
        }
    }
    OpenOptions::new()
        .create(true)
        .append(true)
        .open(path)
        .with_context(|| format!("Failed to open log file {:?}", path))
}

fn tail_file(path: &Path, max_lines: usize) -> String {
    let Ok(mut file) = std::fs::File::open(path) else {
        return String::new();
    };
    let len = file.metadata().map(|m| m.len()).unwrap_or(0);
    let start = len.saturating_sub(16 * 1024);
    let _ = file.seek(SeekFrom::Start(start));
    let mut buf = String::new();
    let _ = file.read_to_string(&mut buf);
    let lines: Vec<&str> = buf.lines().collect();
    lines[lines.len().saturating_sub(max_lines)..].join("\n")
}

/// Terminate a process tree. `force = false` asks politely first.
fn terminate_tree(pid: u32, force: bool) {
    #[cfg(windows)]
    {
        let mut cmd = Command::new("taskkill");
        cmd.args(["/PID", &pid.to_string(), "/T"]);
        if force {
            cmd.arg("/F");
        }
        cmd.stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::null());
        hide_console(&mut cmd);
        let _ = cmd.status();
    }
    #[cfg(not(windows))]
    {
        let _ = (pid, force);
    }
}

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

/// A single managed child process with redirected, app-owned logs.
struct ManagedProcess {
    name: String,
    child: Arc<Mutex<Option<std::process::Child>>>,
    pid: Option<u32>,
    log_path: PathBuf,
}

impl ManagedProcess {
    fn new(name: String, log_path: PathBuf) -> Self {
        Self {
            name,
            child: Arc::new(Mutex::new(None)),
            pid: None,
            log_path,
        }
    }

    async fn spawn(&mut self, mut cmd: Command) -> Result<u32> {
        let log = open_log_file(&self.log_path)?;
        let err_log = log
            .try_clone()
            .with_context(|| format!("Failed to duplicate log handle for {}", self.name))?;

        writeln!(
            log_hint(&self.log_path),
            "[{}] ---- starting {} ----",
            chrono::Utc::now().to_rfc3339(),
            self.name
        )
        .ok();

        hide_console(&mut cmd);
        cmd.stdin(Stdio::null())
            .stdout(Stdio::from(log))
            .stderr(Stdio::from(err_log));

        let child = cmd
            .spawn()
            .with_context(|| format!("Failed to spawn {}", self.name))?;

        let pid = child.id();
        self.pid = Some(pid);
        *self.child.lock().await = Some(child);
        log::info!("{} started with PID {} (log: {:?})", self.name, pid, self.log_path);
        Ok(pid)
    }

    async fn is_running(&self) -> bool {
        let mut guard = self.child.lock().await;
        match guard.as_mut() {
            None => false,
            Some(child) => matches!(child.try_wait(), Ok(None)),
        }
    }

    /// Wait up to `timeout` for the child to exit. Returns true if it exited.
    async fn wait_for_exit(&mut self, timeout: Duration) -> bool {
        let deadline = std::time::Instant::now() + timeout;
        loop {
            let exited = {
                let mut guard = self.child.lock().await;
                match guard.as_mut() {
                    None => true,
                    Some(child) => !matches!(child.try_wait(), Ok(None)),
                }
            };
            if exited {
                self.pid = None;
                return true;
            }
            if std::time::Instant::now() >= deadline {
                return false;
            }
            sleep(Duration::from_millis(200)).await;
        }
    }

    /// Drop state once the process is confirmed stopped.
    async fn forget(&mut self) {
        self.pid = None;
        let mut guard = self.child.lock().await;
        if let Some(mut child) = guard.take() {
            let _ = child.try_wait();
        }
    }

    fn tail(&self, lines: usize) -> String {
        tail_file(&self.log_path, lines)
    }
}

/// Sidecar manager for all background processes
pub struct SidecarManager {
    postgres: ManagedProcess,
    backend: ManagedProcess,
    config: AppConfig,
    http_client: Client,
    /// Per-launch token required by the backend `/internal/shutdown` endpoint.
    shutdown_token: String,
    #[cfg(windows)]
    process_job: Option<ProcessTreeGuard>,
}

impl SidecarManager {
    pub fn new(config: AppConfig) -> Self {
        let http_client = Client::builder()
            .timeout(Duration::from_secs(5))
            .build()
            .expect("Failed to create HTTP client");

        let postgres_log = config
            .logs_dir()
            .map(|d| d.join("postgres.log"))
            .unwrap_or_else(|_| PathBuf::from("postgres.log"));
        let backend_log = config
            .logs_dir()
            .map(|d| d.join("backend.log"))
            .unwrap_or_else(|_| PathBuf::from("backend.log"));

        #[cfg(windows)]
        let process_job = ProcessTreeGuard::new("innowit-one-sidecars");

        Self {
            postgres: ManagedProcess::new("PostgreSQL".to_string(), postgres_log),
            backend: ManagedProcess::new("Express Backend".to_string(), backend_log),
            config,
            http_client,
            shutdown_token: uuid::Uuid::new_v4().to_string(),
            #[cfg(windows)]
            process_job,
        }
    }

    fn log_path(&self, name: &str) -> Result<PathBuf> {
        let dir = self.config.logs_dir()?;
        std::fs::create_dir_all(&dir)
            .with_context(|| format!("Failed to create log directory {:?}", dir))?;
        Ok(dir.join(name))
    }

    /// Run a short-lived helper (initdb, prisma, pg_ctl, pg_isready) with a
    /// hidden console and its output appended to an app-owned log file.
    async fn run_tool(
        &self,
        label: &str,
        program: &Path,
        args: Vec<OsString>,
        log_name: &str,
    ) -> Result<std::process::Output> {
        let mut cmd = Command::new(program);
        cmd.args(&args).stdin(Stdio::null());
        hide_console(&mut cmd);

        let output = cmd
            .output()
            .with_context(|| format!("Failed to run {} ({:?})", label, program))?;

        if let Ok(path) = self.log_path(log_name) {
            if let Ok(mut file) = open_log_file(&path) {
                let _ = writeln!(
                    file,
                    "\n[{}] $ {} {:?} -> exit {:?}",
                    chrono::Utc::now().to_rfc3339(),
                    program.display(),
                    args,
                    output.status.code()
                );
                let _ = file.write_all(&output.stdout);
                let _ = file.write_all(&output.stderr);
            }
        }

        if !output.status.success() {
            log::warn!("{} exited with {:?}", label, output.status.code());
        }
        Ok(output)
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

        // A previous instance may still own this data directory / port. Reclaim
        // it gracefully instead of failing with "lock file already exists".
        self.reclaim_stale_postgres().await?;

        // Start PostgreSQL server (without -k on Windows)
        let postgres_bin = self.config.postgres_bin_dir()?.join("postgres.exe");
        if !postgres_bin.exists() {
            bail!(
                "PostgreSQL binary not found at {:?}. Ensure portable PostgreSQL is bundled.",
                postgres_bin
            );
        }

        let mut cmd = Command::new(&postgres_bin);
        cmd.arg("-D")
            .arg(self.config.postgres_data_dir()?)
            .arg("-p")
            .arg(self.config.postgres_port.to_string())
            .arg("-h")
            .arg("127.0.0.1")
            .current_dir(&self.config.postgres_bin_dir()?.parent().unwrap());

        let pid = self.postgres.spawn(cmd).await?;
        #[cfg(windows)]
        if let Some(job) = self.process_job.as_ref() {
            job.assign(pid);
        }

        // Wait for PostgreSQL to be ready
        if let Err(err) = self.wait_for_postgres_ready().await {
            let tail = self.postgres.tail(25);
            bail!("{}\n\nPostgreSQL log tail:\n{}", err, tail);
        }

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

        // Run initdb (hidden console, output captured to logs/initdb.log)
        log::info!("Initializing PostgreSQL cluster...");
        let initdb_bin = self.config.postgres_bin_dir()?.join("initdb.exe");
        if !initdb_bin.exists() {
            bail!("initdb binary not found at {:?}", initdb_bin);
        }

        let output = self
            .run_tool(
                "initdb",
                &initdb_bin,
                vec![
                    OsString::from("-D"),
                    data_dir.clone().into_os_string(),
                    OsString::from("-U"),
                    OsString::from("postgres"),
                    OsString::from("--auth=trust"),
                    OsString::from("--encoding=UTF8"),
                    OsString::from("--locale=C"),
                ],
                "initdb.log",
            )
            .await?;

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

    async fn pg_ctl_status(&self, pg_ctl: &Path, data_dir: &Path) -> bool {
        let args = vec![
            OsString::from("status"),
            OsString::from("-D"),
            data_dir.to_path_buf().into_os_string(),
        ];
        matches!(
            self.run_tool("pg_ctl status", pg_ctl, args, "postgres.log").await,
            Ok(output) if output.status.success()
        )
    }

    /// Stop a cluster left behind by an interrupted previous run.
    async fn reclaim_stale_postgres(&self) -> Result<()> {
        let data_dir = self.config.postgres_data_dir()?;
        let pg_ctl = self.config.postgres_bin_dir()?.join("pg_ctl.exe");
        if !pg_ctl.exists() || !data_dir.join("postmaster.pid").exists() {
            return Ok(());
        }

        if !self.pg_ctl_status(&pg_ctl, &data_dir).await {
            // postmaster.pid exists but the server is not answering: PostgreSQL
            // treats a dead-PID pid file as stale and starts normally.
            return Ok(());
        }

        log::warn!(
            "A PostgreSQL server is already running for {:?}; stopping it before this launch",
            data_dir
        );
        let stop_args = vec![
            OsString::from("stop"),
            OsString::from("-D"),
            data_dir.clone().into_os_string(),
            OsString::from("-m"),
            OsString::from("fast"),
            OsString::from("-w"),
            OsString::from("-t"),
            OsString::from("20"),
        ];
        let _ = self
            .run_tool("pg_ctl stop (stale)", &pg_ctl, stop_args, "postgres.log")
            .await;

        // Wait for the port to be released before spawning a new postmaster.
        for _ in 0..30 {
            if tokio::net::TcpStream::connect(("127.0.0.1", self.config.postgres_port))
                .await
                .is_err()
            {
                return Ok(());
            }
            sleep(Duration::from_millis(500)).await;
        }

        bail!(
            "A PostgreSQL server is still holding port {} after a graceful stop request. \
             Close the other Innowit One instance or stop postgres.exe manually, then relaunch.",
            self.config.postgres_port
        );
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
                let mut cmd = Command::new(bin);
                cmd.args(["-h", "127.0.0.1", "-p", &port_str, "-U", "postgres"])
                    .stdin(Stdio::null())
                    .stdout(Stdio::null())
                    .stderr(Stdio::null());
                hide_console(&mut cmd);
                match cmd.status() {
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
            .current_dir(&sidecars_dir)
            .stdin(Stdio::null());
        hide_console(&mut cmd);

        let output = cmd.output().context("Failed to run prisma migrate deploy via backend")?;

        if let Ok(path) = self.log_path("migrate.log") {
            if let Ok(mut file) = open_log_file(&path) {
                let _ = file.write_all(&output.stdout);
                let _ = file.write_all(&output.stderr);
            }
        }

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
            // Authenticated, local-only graceful shutdown endpoint (DEF-012).
            .env("INNOWIT_SHUTDOWN_TOKEN", &self.shutdown_token)
            // Additional required env vars
            .env("JWT_EXPIRES_IN", "15m")
            .env("REFRESH_TOKEN_EXPIRES_IN", "7d")
            .env("RATE_LIMIT_WINDOW_MS", "900000")
            .env("RATE_LIMIT_MAX_REQUESTS", "100")
            .env("LOG_LEVEL", "info");

        let pid = self.backend.spawn(cmd).await?;
        #[cfg(windows)]
        if let Some(job) = self.process_job.as_ref() {
            job.assign(pid);
        }

        // Wait for backend to be ready
        if let Err(err) = self.wait_for_backend_ready().await {
            let tail = self.backend.tail(40);
            bail!("{}\n\nBackend log tail:\n{}", err, tail);
        }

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

    /// Graceful backend shutdown: authenticated endpoint, then bounded waits,
    /// then a polite tree kill, and only then a forced kill.
    async fn stop_backend(&mut self) -> Result<()> {
        if !self.backend.is_running().await {
            self.backend.forget().await;
            return Ok(());
        }

        let pid = match self.backend.pid {
            Some(pid) => pid,
            None => {
                self.backend.forget().await;
                return Ok(());
            }
        };

        log::info!("Stopping Express backend (PID {})...", pid);
        let url = format!("http://127.0.0.1:{}/internal/shutdown", self.config.api_port);
        let response = self
            .http_client
            .post(&url)
            .header("x-innowit-shutdown-token", &self.shutdown_token)
            .timeout(Duration::from_secs(3))
            .send()
            .await;

        match response {
            Ok(resp) => log::info!("Backend shutdown request answered with HTTP {}", resp.status()),
            Err(err) => log::warn!("Backend shutdown endpoint unreachable: {}", err),
        }

        if self.backend.wait_for_exit(Duration::from_secs(8)).await {
            log::info!("Express backend exited gracefully");
            self.backend.forget().await;
            return Ok(());
        }

        log::warn!("Backend did not exit after the graceful request; sending a close signal");
        terminate_tree(pid, false);
        if self.backend.wait_for_exit(Duration::from_secs(3)).await {
            self.backend.forget().await;
            return Ok(());
        }

        log::warn!("Backend still running after the close signal; forcing termination");
        terminate_tree(pid, true);
        if !self.backend.wait_for_exit(Duration::from_secs(5)).await {
            bail!("Express backend (PID {}) could not be stopped", pid);
        }
        self.backend.forget().await;
        Ok(())
    }

    /// Graceful PostgreSQL shutdown via `pg_ctl stop -m fast`, with a forced
    /// fallback only if the server refuses to stop.
    async fn stop_postgres(&mut self) -> Result<()> {
        if !self.postgres.is_running().await {
            self.postgres.forget().await;
            return Ok(());
        }

        let pid = self.postgres.pid.unwrap_or(0);
        let data_dir = self.config.postgres_data_dir()?;
        let pg_ctl = self.config.postgres_bin_dir()?.join("pg_ctl.exe");

        log::info!("Stopping PostgreSQL (PID {})...", pid);
        if pg_ctl.exists() {
            let args = vec![
                OsString::from("stop"),
                OsString::from("-D"),
                data_dir.into_os_string(),
                OsString::from("-m"),
                OsString::from("fast"),
                OsString::from("-w"),
                OsString::from("-t"),
                OsString::from("20"),
            ];
            match self
                .run_tool("pg_ctl stop", &pg_ctl, args, "postgres.log")
                .await
            {
                Ok(output) if output.status.success() => {
                    log::info!("pg_ctl reported a clean shutdown")
                }
                Ok(output) => log::warn!("pg_ctl stop exited with {:?}", output.status.code()),
                Err(err) => log::warn!("pg_ctl stop failed: {}", err),
            }
        }

        if self.postgres.wait_for_exit(Duration::from_secs(25)).await {
            log::info!("PostgreSQL exited gracefully");
            self.postgres.forget().await;
            return Ok(());
        }

        log::warn!("PostgreSQL did not exit gracefully; forcing termination");
        terminate_tree(pid, true);
        if !self.postgres.wait_for_exit(Duration::from_secs(5)).await {
            bail!("PostgreSQL (PID {}) could not be stopped", pid);
        }
        self.postgres.forget().await;
        Ok(())
    }

    /// Stop all managed processes. Backend first so it can close DB
    /// connections, then PostgreSQL. Errors are collected, never short-circuited.
    pub async fn stop_all(&mut self) -> Result<()> {
        log::info!("Stopping all sidecar processes...");

        let mut first_error: Option<anyhow::Error> = None;

        if let Err(err) = self.stop_backend().await {
            log::error!("Backend shutdown error: {:#}", err);
            first_error = Some(err);
        }

        if let Err(err) = self.stop_postgres().await {
            log::error!("PostgreSQL shutdown error: {:#}", err);
            if first_error.is_none() {
                first_error = Some(err);
            }
        }

        match first_error {
            Some(err) => Err(err),
            None => {
                log::info!("All sidecar processes stopped");
                Ok(())
            }
        }
    }

    /// Live liveness check (not just "we once had a pid").
    pub async fn check_processes(&self) -> (bool, bool) {
        (
            self.postgres.is_running().await,
            self.backend.is_running().await,
        )
    }
}

/// Best-effort hint handle for the start banner (ignored on failure).
fn log_hint(path: &Path) -> std::fs::File {
    open_log_file(path).unwrap_or_else(|_| {
        std::fs::OpenOptions::new()
            .create(true)
            .append(true)
            .open(std::env::temp_dir().join("innowit-sidecar.log"))
            .expect("failed to open fallback log")
    })
}
