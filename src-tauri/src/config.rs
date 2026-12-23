//! Application configuration management

use serde::{Deserialize, Serialize};
use std::path::PathBuf;
use std::time::Duration;
use directories::ProjectDirs;
use anyhow::{Result, Context};

/// Runtime configuration persisted to disk
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AppConfig {
    pub version: String,
    pub postgres_port: u16,
    pub api_port: u16,
    pub database_name: String,
    pub update_channel: String,
    pub first_run_completed: bool,
    pub created_at: String,
    pub last_startup_at: Option<String>,
}

impl Default for AppConfig {
    fn default() -> Self {
        Self {
            version: env!("CARGO_PKG_VERSION").to_string(),
            postgres_port: 0,  // 0 = dynamic allocation
            api_port: 0,       // 0 = dynamic allocation
            database_name: "innowit_one_local".to_string(),
            update_channel: "stable".to_string(),
            first_run_completed: false,
            created_at: chrono::Utc::now().to_rfc3339(),
            last_startup_at: None,
        }
    }
}

impl AppConfig {
    /// Get the configuration directory path
    fn config_dir() -> Result<PathBuf> {
        let proj_dirs = ProjectDirs::from("com", "innowit", "Innowit One")
            .context("Failed to determine project directories")?;
        Ok(proj_dirs.data_dir().to_path_buf())
    }

    /// Get the full path to the config file
    fn config_path() -> Result<PathBuf> {
        Ok(Self::config_dir()?.join("config.json"))
    }

    /// Load configuration from disk, or create default if not exists
    pub fn load_or_default() -> Result<Self> {
        let path = Self::config_path()?;
        if path.exists() {
            let content = std::fs::read_to_string(&path)
                .with_context(|| format!("Failed to read config from {:?}", path))?;
            let config: AppConfig = serde_json::from_str(&content)
                .with_context(|| format!("Failed to parse config from {:?}", path))?;
            Ok(config)
        } else {
            Ok(Self::default())
        }
    }

    /// Save configuration to disk
    pub fn save(&self) -> Result<()> {
        let path = Self::config_path()?;
        let dir = Self::config_dir()?;
        std::fs::create_dir_all(&dir)
            .with_context(|| format!("Failed to create config directory {:?}", dir))?;
        let content = serde_json::to_string_pretty(self)
            .context("Failed to serialize config")?;
        std::fs::write(&path, content)
            .with_context(|| format!("Failed to write config to {:?}", path))?;
        Ok(())
    }

    /// Get the PostgreSQL data directory
    pub fn postgres_data_dir(&self) -> Result<PathBuf> {
        let proj_dirs = ProjectDirs::from("com", "innowit", "Innowit One")
            .context("Failed to determine project directories")?;
        Ok(proj_dirs.data_dir().join("database"))
    }

    /// Get the logs directory
    pub fn logs_dir(&self) -> Result<PathBuf> {
        let proj_dirs = ProjectDirs::from("com", "innowit", "Innowit One")
            .context("Failed to determine project directories")?;
        Ok(proj_dirs.data_dir().join("logs"))
    }

    /// Get the sidecars directory (where bundled backend runtime assets are installed)
    /// In production, Tauri bundles `sidecars/**/*` alongside the main executable.
    pub fn sidecars_dir(&self) -> Result<PathBuf> {
        if cfg!(debug_assertions) {
            Ok(PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("sidecars"))
        } else {
            let exe_path = std::env::current_exe()
                .context("Failed to get current executable path")?;
            Ok(exe_path.parent().unwrap().join("sidecars"))
        }
    }

    /// Get the PostgreSQL binaries directory
    /// In production, PostgreSQL binaries are installed alongside the main executable
    pub fn postgres_bin_dir(&self) -> Result<PathBuf> {
        if cfg!(debug_assertions) {
            Ok(PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("postgresql").join("bin"))
        } else {
            let exe_path = std::env::current_exe()
                .context("Failed to get current executable path")?;
            Ok(exe_path.parent().unwrap().join("postgresql").join("bin"))
        }
    }

    /// Update last startup timestamp
    pub fn update_last_startup(&mut self) {
        self.last_startup_at = Some(chrono::Utc::now().to_rfc3339());
    }

    /// Mark first run as completed
    pub fn complete_first_run(&mut self) {
        self.first_run_completed = true;
    }
}

/// Port allocation utility
pub struct PortAllocator;

impl PortAllocator {
    /// Find a free port in the given range with collision retry
    pub fn find_free_port(start: u16, end: u16) -> Result<u16> {
        use std::net::TcpListener;
        
        // Try each port in range with a few retries to handle race conditions
        for port in start..=end {
            for _attempt in 0..3 {
                if TcpListener::bind(("127.0.0.1", port)).is_ok() {
                    return Ok(port);
                }
                // Small delay before retry
                std::thread::sleep(Duration::from_millis(10));
            }
        }
        anyhow::bail!("No free ports available in range {}-{} after retries", start, end)
    }

    /// Check if a port is free
    pub fn is_port_free(port: u16) -> bool {
        std::net::TcpListener::bind(("127.0.0.1", port)).is_ok()
    }
}