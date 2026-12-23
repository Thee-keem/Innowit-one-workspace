; Innowit One - NSIS Installer & Uninstaller Hooks
; Included by Tauri's generated installer.nsi via bundle.windows.nsis.installerHooks.
;
; Goals (DEF-012):
;  1. Stop the main executable first (triggers ProcessTreeGuard job cleanup if
;     alive), then check app-scoped sidecars (innowit-backend, pg_ctl.exe,
;     postgres.exe) running from $INSTDIR via Windows Restart Manager.
;  2. Clear stale read-only/hidden/system attributes on an existing postgres.exe
;     from an interrupted or partial install without touching user database data.
;  3. Preflight write access to postgres.exe (with a brief retry after process
;     shutdown) or the existing postgresql\bin directory, surfacing the exact path
;     and Win32 error code (e.g. 5 = Access Denied / AV block, 32 = File in use).

!macro NSIS_HOOK_PREINSTALL
  DetailPrint "Innowit One: Checking for running app-scoped processes..."
  !ifmacrodef CheckIfAppIsRunning
    ${If} ${FileExists} "$INSTDIR\${MAINBINARYNAME}.exe"
      !insertmacro CheckIfAppIsRunning "$INSTDIR\${MAINBINARYNAME}.exe" "${PRODUCTNAME}"
    ${EndIf}
    ${If} ${FileExists} "$INSTDIR\sidecars\innowit-backend-x86_64-pc-windows-msvc.exe"
      !insertmacro CheckIfAppIsRunning "$INSTDIR\sidecars\innowit-backend-x86_64-pc-windows-msvc.exe" "${PRODUCTNAME} Backend"
    ${EndIf}
    ${If} ${FileExists} "$INSTDIR\sidecars\innowit-backend.exe"
      !insertmacro CheckIfAppIsRunning "$INSTDIR\sidecars\innowit-backend.exe" "${PRODUCTNAME} Backend"
    ${EndIf}
    ${If} ${FileExists} "$INSTDIR\postgresql\bin\pg_ctl.exe"
      !insertmacro CheckIfAppIsRunning "$INSTDIR\postgresql\bin\pg_ctl.exe" "${PRODUCTNAME} Database"
    ${EndIf}
    ${If} ${FileExists} "$INSTDIR\postgresql\bin\postgres.exe"
      !insertmacro CheckIfAppIsRunning "$INSTDIR\postgresql\bin\postgres.exe" "${PRODUCTNAME} Database"
    ${EndIf}
  !endif

  ; If an earlier or partial install left postgres.exe on disk, clear any
  ; restrictive attributes and verify write access before extraction begins.
  ${If} ${FileExists} "$INSTDIR\postgresql\bin\postgres.exe"
    SetFileAttributes "$INSTDIR\postgresql\bin\postgres.exe" NORMAL
    System::Call 'kernel32::CreateFileW(w "$INSTDIR\postgresql\bin\postgres.exe", i 0x40000000, i 7, p 0, i 3, i 0x80, p 0) p .r0 ? e'
    Pop $1
    ${If} $0 P= -1
      ; Allow brief time for Windows to release executable image mapping after RmShutdown.
      Sleep 350
      System::Call 'kernel32::CreateFileW(w "$INSTDIR\postgresql\bin\postgres.exe", i 0x40000000, i 7, p 0, i 3, i 0x80, p 0) p .r0 ? e'
      Pop $1
    ${EndIf}
    ${If} $0 P= -1
      DetailPrint "ERROR: Cannot open $INSTDIR\postgresql\bin\postgres.exe for writing (Win32 error $1)."
      ${IfNot} ${Silent}
        MessageBox MB_ICONSTOP|MB_OK "Cannot write to:$\r$\n$INSTDIR\postgresql\bin\postgres.exe$\r$\n$\r$\nWindows error code: $1 (5 = Access Denied / security block, 32 = File in use).$\r$\n$\r$\nClose any running Innowit One or postgres.exe processes, check Windows Security Protection History, and retry."
      ${EndIf}
      Abort "Cannot open $INSTDIR\postgresql\bin\postgres.exe for writing (Win32 error $1)."
    ${Else}
      System::Call 'kernel32::CloseHandle(p r0)'
    ${EndIf}
  ${ElseIf} ${FileExists} "$INSTDIR\postgresql\bin\*.*"
    System::Call 'kernel32::CreateFileW(w "$INSTDIR\postgresql\bin\.innowit-write-test.tmp", i 0x40000000, i 7, p 0, i 2, i 0x80, p 0) p .r0 ? e'
    Pop $1
    ${If} $0 P= -1
      DetailPrint "ERROR: Directory $INSTDIR\postgresql\bin is not writable (Win32 error $1)."
      ${IfNot} ${Silent}
        MessageBox MB_ICONSTOP|MB_OK "Cannot create files in:$\r$\n$INSTDIR\postgresql\bin$\r$\n$\r$\nWindows error code: $1 (5 = Access Denied / folder protection).$\r$\n$\r$\nCheck folder permissions or Windows Security Protection History, and retry."
      ${EndIf}
      Abort "Directory $INSTDIR\postgresql\bin is not writable (Win32 error $1)."
    ${Else}
      System::Call 'kernel32::CloseHandle(p r0)'
      Delete "$INSTDIR\postgresql\bin\.innowit-write-test.tmp"
    ${EndIf}
  ${EndIf}
!macroend

!macro NSIS_HOOK_PREUNINSTALL
  DetailPrint "Innowit One: Checking for running app-scoped processes before uninstall..."
  !ifmacrodef CheckIfAppIsRunning
    ${If} ${FileExists} "$INSTDIR\${MAINBINARYNAME}.exe"
      !insertmacro CheckIfAppIsRunning "$INSTDIR\${MAINBINARYNAME}.exe" "${PRODUCTNAME}"
    ${EndIf}
    ${If} ${FileExists} "$INSTDIR\sidecars\innowit-backend-x86_64-pc-windows-msvc.exe"
      !insertmacro CheckIfAppIsRunning "$INSTDIR\sidecars\innowit-backend-x86_64-pc-windows-msvc.exe" "${PRODUCTNAME} Backend"
    ${EndIf}
    ${If} ${FileExists} "$INSTDIR\sidecars\innowit-backend.exe"
      !insertmacro CheckIfAppIsRunning "$INSTDIR\sidecars\innowit-backend.exe" "${PRODUCTNAME} Backend"
    ${EndIf}
    ${If} ${FileExists} "$INSTDIR\postgresql\bin\pg_ctl.exe"
      !insertmacro CheckIfAppIsRunning "$INSTDIR\postgresql\bin\pg_ctl.exe" "${PRODUCTNAME} Database"
    ${EndIf}
    ${If} ${FileExists} "$INSTDIR\postgresql\bin\postgres.exe"
      !insertmacro CheckIfAppIsRunning "$INSTDIR\postgresql\bin\postgres.exe" "${PRODUCTNAME} Database"
    ${EndIf}
  !endif
!macroend
