// Application bootstrap - initializes Tauri integration and API client

import { setApiBaseUrl, getApiBaseUrl } from './services/api/apiClient';
import { listen } from '@tauri-apps/api/event';
import { invoke } from '@tauri-apps/api/core';

/**
 * Initialize the application - sets up Tauri event listeners
 * Call this once at application startup (in main.tsx)
 */
export async function bootstrap(): Promise<void> {
  console.log('[Bootstrap] Starting Innowit One bootstrap...');

  // Listen for backend-ready event from Tauri (production mode)
  try {
    const unlisten = await listen<{ apiUrl: string; wsUrl: string }>('backend-ready', (event) => {
      console.log('[Bootstrap] Received backend-ready event:', event.payload);
      setApiBaseUrl(event.payload.apiUrl);
    });
    console.log('[Bootstrap] Registered backend-ready listener');
    // Store unlisten function if needed for cleanup
    (window as any).__tauri_unlisten_backend_ready = unlisten;

    // Pull fallback in case backend-ready already emitted before listener registered
    try {
      const cfg = await invoke<{ public_api_url?: string }>('get_backend_config');
      if (cfg?.public_api_url) {
        setApiBaseUrl(cfg.public_api_url);
      }
    } catch {
      // Backend may still be starting up; backend-ready event will set it
    }
  } catch (error) {
    console.warn('[Bootstrap] Failed to register backend-ready listener (likely not in Tauri):', error);
  }

  // In development, the API base URL is already set via VITE_API_URL
  if (import.meta.env.DEV) {
    console.log('[Bootstrap] Development mode - using VITE_API_URL:', import.meta.env.VITE_API_URL);
  }

  console.log('[Bootstrap] Bootstrap complete');
}

/**
 * Check if we're running inside Tauri
 */
export function isTauri(): boolean {
  return !!(window as any).__TAURI__;
}

/**
 * Get the current API base URL
 */
export function getCurrentApiBaseUrl(): string {
  return getApiBaseUrl();
}