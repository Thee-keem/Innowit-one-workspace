//! Secrets management using Windows Credential Manager (DPAPI)

use anyhow::{Result, Context};
use windows::Win32::Security::Credentials::{
    CredReadW, CredWriteW, CredDeleteW, CredFree, CREDENTIALW, CRED_TYPE_GENERIC,
    CRED_PERSIST_LOCAL_MACHINE,
};
use windows::core::PWSTR;
use std::ffi::OsStr;
use std::os::windows::ffi::OsStrExt;

/// Secret manager using Windows Credential Manager
pub struct SecretManager;

impl SecretManager {
    /// Convert a string to a wide string (UTF-16) for Windows APIs
    fn to_wide(s: &str) -> Vec<u16> {
        OsStr::new(s).encode_wide().chain(Some(0)).collect()
    }

    /// Store a secret in the Windows Credential Manager
    pub fn set_secret(target: &str, secret: &str) -> Result<()> {
        let target_wide = Self::to_wide(target);
        let secret_wide: Vec<u16> = OsStr::new(secret).encode_wide().collect();

        let mut cred = CREDENTIALW {
            Type: CRED_TYPE_GENERIC,
            TargetName: PWSTR(target_wide.as_ptr() as *mut u16),
            CredentialBlobSize: (secret_wide.len() * 2) as u32,
            CredentialBlob: secret_wide.as_ptr() as *mut u8,
            Persist: CRED_PERSIST_LOCAL_MACHINE,
            ..Default::default()
        };

        unsafe {
            CredWriteW(&cred, 0)
                .with_context(|| format!("Failed to write credential for target: {}", target))?;
        }
        Ok(())
    }

    /// Retrieve a secret from the Windows Credential Manager
    pub fn get_secret(target: &str) -> Result<String> {
        let target_wide = Self::to_wide(target);
        let mut cred_ptr: *mut CREDENTIALW = std::ptr::null_mut();

        unsafe {
            CredReadW(PWSTR(target_wide.as_ptr() as *mut u16), CRED_TYPE_GENERIC, 0, &mut cred_ptr)
                .with_context(|| format!("Failed to read credential for target: {}", target))?;

            if cred_ptr.is_null() {
                anyhow::bail!("Credential not found for target: {}", target);
            }

            let cred = &*cred_ptr;
            let blob_size = cred.CredentialBlobSize as usize;
            let blob_ptr = cred.CredentialBlob as *const u16;
            let secret_wide = std::slice::from_raw_parts(blob_ptr, blob_size / 2);
            let secret = String::from_utf16(secret_wide)
                .context("Failed to convert credential blob to string")?
                .trim_end_matches('\0')
                .to_string();

            CredFree(cred_ptr as *mut _);
            Ok(secret)
        }
    }

    /// Delete a secret from the Windows Credential Manager
    pub fn delete_secret(target: &str) -> Result<()> {
        let target_wide = Self::to_wide(target);

        unsafe {
            CredDeleteW(PWSTR(target_wide.as_ptr() as *mut u16), CRED_TYPE_GENERIC, 0)
                .with_context(|| format!("Failed to delete credential for target: {}", target))?;
        }
        Ok(())
    }

    /// Check if a secret exists
    pub fn has_secret(target: &str) -> bool {
        Self::get_secret(target).is_ok()
    }
}

/// Secret keys used by Innowit One
pub mod keys {
    pub const POSTGRES_PASSWORD: &str = "InnowitOne/PostgreSQL/Password";
    pub const JWT_SECRET: &str = "InnowitOne/JWT/Secret";
    pub const ENCRYPTION_KEY: &str = "InnowitOne/Encryption/Key";
    pub const ETIMS_SANDBOX_USERNAME: &str = "InnowitOne/ETIMS/SandboxUsername";
    pub const ETIMS_SANDBOX_PASSWORD: &str = "InnowitOne/ETIMS/SandboxPassword";
    pub const ETIMS_PRODUCTION_USERNAME: &str = "InnowitOne/ETIMS/ProductionUsername";
    pub const ETIMS_PRODUCTION_PASSWORD: &str = "InnowitOne/ETIMS/ProductionPassword";
}

/// Generate a cryptographically secure random string
pub fn generate_secret(length: usize) -> String {
    use rand::{RngCore, SeedableRng};
    use base64::Engine;
    let mut rng = rand::rngs::StdRng::from_entropy();
    let mut bytes = vec![0u8; length];
    rng.fill_bytes(&mut bytes);
    base64::engine::general_purpose::URL_SAFE_NO_PAD.encode(&bytes)
}

/// Initialize all required secrets on first run
pub fn initialize_secrets() -> Result<()> {
    // Generate PostgreSQL password
    if !SecretManager::has_secret(keys::POSTGRES_PASSWORD) {
        let password = generate_secret(24);
        SecretManager::set_secret(keys::POSTGRES_PASSWORD, &password)?;
    }

    // Generate JWT secret (32 chars = 256 bits)
    if !SecretManager::has_secret(keys::JWT_SECRET) {
        let secret = generate_secret(32);
        SecretManager::set_secret(keys::JWT_SECRET, &secret)?;
    }

    // Generate encryption key (32 chars = 256 bits)
    if !SecretManager::has_secret(keys::ENCRYPTION_KEY) {
        let key = generate_secret(32);
        SecretManager::set_secret(keys::ENCRYPTION_KEY, &key)?;
    }

    Ok(())
}

/// Retrieve all secrets needed for backend startup
pub fn get_backend_secrets() -> Result<BackendSecrets> {
    Ok(BackendSecrets {
        postgres_password: SecretManager::get_secret(keys::POSTGRES_PASSWORD)?,
        jwt_secret: SecretManager::get_secret(keys::JWT_SECRET)?,
        encryption_key: SecretManager::get_secret(keys::ENCRYPTION_KEY)?,
    })
}

/// Secrets bundle for backend configuration
#[derive(Debug, Clone)]
pub struct BackendSecrets {
    pub postgres_password: String,
    pub jwt_secret: String,
    pub encryption_key: String,
}