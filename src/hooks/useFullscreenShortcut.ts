/**
 * IOU-STARTUP-003 DEF-017 — Fullscreen keyboard shortcut.
 *
 * F11 toggles native window fullscreen through the supported Tauri window API
 * (`getCurrentWindow().setFullscreen`). A second F11 (or Escape while
 * fullscreen) restores the previous windowed state, including a previously
 * maximized window frame, because the OS/Tauri restores the frame it had.
 *
 * Behaviour rules:
 *  - Escape only leaves fullscreen, and never steals Escape from a text input,
 *    a select, a contenteditable surface, or an open modal dialog.
 *  - The shortcut is inert outside the desktop shell (plain browser dev), so
 *    the web build keeps normal browser behaviour.
 */

import { useEffect, useRef } from 'react';

function isEditableTarget(target: EventTarget | null): boolean {
  const element = target as HTMLElement | null;
  if (!element || typeof element.tagName !== 'string') {
    return false;
  }

  const tag = element.tagName.toLowerCase();
  if (tag === 'input' || tag === 'textarea' || tag === 'select') {
    return true;
  }

  return element.isContentEditable === true;
}

function hasOpenModal(): boolean {
  if (typeof document === 'undefined') {
    return false;
  }
  return document.querySelector('[role="dialog"][aria-modal="true"]') !== null;
}

export function useFullscreenShortcut(): void {
  // `null` means "not yet known"; we only treat a known `true` as fullscreen
  // when deciding to exit, so an unknown state can never trap the user.
  const fullscreenRef = useRef<boolean | null>(null);
  const busyRef = useRef(false);

  useEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }

    const isDesktopShell =
      '__TAURI_INTERNALS__' in window || '__TAURI__' in window;

    if (!isDesktopShell) {
      return;
    }

    let win: Awaited<ReturnType<typeof import('@tauri-apps/api/window')['getCurrentWindow']>> | null =
      null;
    let unlistenResize: (() => void) | undefined;

    const syncState = async () => {
      if (!win) return;
      try {
        fullscreenRef.current = await win.isFullscreen();
      } catch {
        // Keep the last known value; a failed probe must not invent state.
      }
    };

    const initialise = async () => {
      try {
        const { getCurrentWindow } = await import('@tauri-apps/api/window');
        win = getCurrentWindow();
        await syncState();
        try {
          unlistenResize = await win.onResized(() => {
            void syncState();
          });
        } catch {
          // onResized is best-effort; the toggle itself stays accurate.
        }
      } catch {
        win = null;
      }
    };

    void initialise();

    const applyFullscreen = async (next: boolean) => {
      if (!win || busyRef.current) return;
      busyRef.current = true;
      try {
        await win.setFullscreen(next);
        await syncState();
        if (fullscreenRef.current === null) {
          fullscreenRef.current = next;
        }
      } catch (error) {
        console.error('[fullscreen] Could not change fullscreen state:', error);
      } finally {
        busyRef.current = false;
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'F11') {
        // F11 is a shell-level shortcut: consume it so the webview/OS does not
        // also act on it. It is safe inside inputs because it is not a
        // text-producing key.
        event.preventDefault();
        const current = fullscreenRef.current === true;
        void applyFullscreen(!current);
        return;
      }

      if (event.key !== 'Escape') {
        return;
      }

      // Never take Escape away from a dialog, a form field, or a component
      // that already handled the key.
      if (event.defaultPrevented) return;
      if (hasOpenModal()) return;
      if (isEditableTarget(event.target)) return;
      if (fullscreenRef.current !== true) return;

      event.preventDefault();
      void applyFullscreen(false);
    };

    window.addEventListener('keydown', handleKeyDown);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      unlistenResize?.();
    };
  }, []);
}
