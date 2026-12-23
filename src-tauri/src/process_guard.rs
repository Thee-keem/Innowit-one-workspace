//! Windows Job Object process containment (IOU-STARTUP-003 DEF-012).
//!
//! Every PostgreSQL/backend child is assigned to a single job object created
//! with `JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE`. If the application crashes or is
//! terminated from Task Manager, Windows closes the job handle and the whole
//! child tree is killed, so no `postgres.exe` / `node.exe` orphans keep ports
//! or data files locked.

#![cfg(windows)]

use windows::core::PCWSTR;
use windows::Win32::Foundation::{CloseHandle, HANDLE};
use windows::Win32::System::JobObjects::{
    AssignProcessToJobObject, CreateJobObjectW, JobObjectExtendedLimitInformation,
    SetInformationJobObject, JOBOBJECT_EXTENDED_LIMIT_INFORMATION,
    JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE,
};
use windows::Win32::System::Threading::{OpenProcess, PROCESS_SET_QUOTA, PROCESS_TERMINATE};

pub struct ProcessTreeGuard {
    job: HANDLE,
}

// HANDLE is a plain kernel handle; the guard is only used through the
// SidecarManager which already serialises access.
unsafe impl Send for ProcessTreeGuard {}
unsafe impl Sync for ProcessTreeGuard {}

impl ProcessTreeGuard {
    /// Create a kill-on-close job object. Returns None (and logs) when the
    /// host refuses, in which case normal graceful shutdown still works; only
    /// crash containment is lost.
    pub fn new(name: &str) -> Option<Self> {
        unsafe {
            let job = match CreateJobObjectW(None, PCWSTR::null()) {
                Ok(handle) => handle,
                Err(err) => {
                    log::warn!("Could not create process job object '{}': {}", name, err);
                    return None;
                }
            };

            let mut info = JOBOBJECT_EXTENDED_LIMIT_INFORMATION::default();
            info.BasicLimitInformation.LimitFlags = JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE;

            let set = SetInformationJobObject(
                job,
                JobObjectExtendedLimitInformation,
                &info as *const _ as *const core::ffi::c_void,
                std::mem::size_of::<JOBOBJECT_EXTENDED_LIMIT_INFORMATION>() as u32,
            );

            if let Err(err) = set {
                log::warn!("Could not configure process job object '{}': {}", name, err);
                let _ = CloseHandle(job);
                return None;
            }

            log::info!("Process containment job '{}' ready", name);
            Some(Self { job })
        }
    }

    /// Assign an already-spawned child to the job. Best effort: log and carry
    /// on if the host forbids it (for example when this app runs inside
    /// another non-breakaway job).
    pub fn assign(&self, pid: u32) -> bool {
        unsafe {
            match OpenProcess(PROCESS_SET_QUOTA | PROCESS_TERMINATE, false, pid) {
                Ok(process) => {
                    let assigned = AssignProcessToJobObject(self.job, process);
                    let _ = CloseHandle(process);
                    match assigned {
                        Ok(()) => true,
                        Err(err) => {
                            log::warn!("Could not assign PID {} to the process job: {}", pid, err);
                            false
                        }
                    }
                }
                Err(err) => {
                    log::warn!("OpenProcess failed for PID {}: {}", pid, err);
                    false
                }
            }
        }
    }
}

impl Drop for ProcessTreeGuard {
    fn drop(&mut self) {
        unsafe {
            // Closing the last job handle kills every still-running member
            // because of JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE.
            let _ = CloseHandle(self.job);
        }
    }
}
