; Innowit One - PostgreSQL NSIS Installer Fragment
; This file is included by the main NSIS installer script to install PostgreSQL binaries

; Define PostgreSQL installation directory
!define PG_INSTALL_DIR "$INSTDIR\postgresql"
!define PG_BIN_DIR "$PG_INSTALL_DIR\bin"
!define PG_SHARE_DIR "$PG_INSTALL_DIR\share"

; Section for PostgreSQL binaries
Section "PostgreSQL Binaries" SEC_POSTGRESQL
  SectionIn RO
  
  ; Create directories
  CreateDirectory "$PG_BIN_DIR"
  CreateDirectory "$PG_SHARE_DIR"
  
  ; Copy binaries from the installer's embedded data
  ; The files are added to the installer using File /r commands in the main script
  ; This section just ensures the directory structure exists
  
  ; Set permissions (optional, for completeness)
  AccessControl::GrantOnFile "$PG_BIN_DIR" "(BU)" "FullAccess"
  AccessControl::GrantOnFile "$PG_SHARE_DIR" "(BU)" "FullAccess"
  
SectionEnd

; Function to install PostgreSQL files (called from main install)
Function InstallPostgreSQL
  ; This function is called during installation to copy PostgreSQL files
  ; The actual file copying is handled by the File commands in the main script
  
  ; Ensure directories exist
  CreateDirectory "$PG_BIN_DIR"
  CreateDirectory "$PG_SHARE_DIR"
  
  ; Set permissions
  AccessControl::GrantOnFile "$PG_BIN_DIR" "(BU)" "FullAccess"
  AccessControl::GrantOnFile "$PG_SHARE_DIR" "(BU)" "FullAccess"
FunctionEnd

; Function to uninstall PostgreSQL files
Function UninstallPostgreSQL
  ; Remove PostgreSQL directory
  RMDir /r "$PG_INSTALL_DIR"
FunctionEnd