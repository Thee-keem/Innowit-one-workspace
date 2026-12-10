/**
 * src/services/auth/session.ts
 *
 * Authentication session model for the Innowit One desktop app.
 *
 * Responsibilities:
 *  - Map the backend `/auth/login` + `/auth/me` contract onto the frontend
 *    `UserSessionPayload` shape used by the app shell.
 *  - Persist the session so a returning, still-valid user lands on their
 *    authenticated landing route instead of the sign-in screen.
 *  - Decide the default authenticated landing route per role (never a
 *    protected accounting module as an accidental default).
 *
 * The access token itself is still held in memory (`src/utils/auth.ts`) for
 * API calls; persistence is only used to restore/refresh the session.
 */

import { UserRole, UserSessionPayload } from '@/types';
import { canViewModule } from '@/modules/auth/rbac';
import { clearAuth, setAccessToken } from '@/utils/auth';
import { NAVIGATION_SECTIONS } from '@/components/shell/Sidebar';

export const SESSION_STORAGE_KEY = 'innowit-one.auth.session.v1';

/** Authenticated user as returned by the backend. */
export interface AuthSessionUser {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  organizationId: string;
  organizationName?: string | null;
  branchId?: string | null;
  branchName?: string | null;
  avatarUrl?: string | null;
}

/** A complete client session (access token + refresh token + user). */
export interface AuthSession {
  accessToken: string;
  /** Optional: the packaged backend keeps the refresh token in an httpOnly cookie. */
  refreshToken?: string;
  user: AuthSessionUser;
  /** Epoch ms when this record was written (diagnostics only). */
  obtainedAt: number;
}

const ROLE_TITLES: Record<string, string> = {
  SUPER_ADMIN: 'Managing Director & Enterprise Architect',
  ADMIN: 'System Administrator',
  EXECUTIVE: 'Executive Leadership',
  FINANCE_MANAGER: 'Finance Manager',
  ACCOUNTANT: 'Accountant',
  SALES_MANAGER: 'Sales Manager',
  SALES_REP: 'Sales Representative',
  PROCUREMENT_OFFICER: 'Procurement Officer',
  INVENTORY_MANAGER: 'Inventory Manager',
  HR_MANAGER: 'HR Manager',
  PROJECT_MANAGER: 'Project Manager',
  EMPLOYEE: 'Employee',
};

function initialsFromName(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'IN';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

/** Convert a backend user into the shell's `UserSessionPayload`. */
export function toUserSessionPayload(user: AuthSessionUser): UserSessionPayload {
  return {
    userId: user.id,
    organizationId: user.organizationId,
    branchId: user.branchId ?? null,
    email: user.email,
    fullName: user.fullName,
    role: user.role,
    title: ROLE_TITLES[user.role] ?? user.role,
    avatarInitials: initialsFromName(user.fullName),
  };
}

/**
 * Decode the `exp` claim (seconds) from a JWT without verifying the signature.
 * Used only to decide whether to refresh before making requests.
 */
export function getTokenExpiryMs(token: string): number | null {
  try {
    const payloadPart = token.split('.')[1];
    if (!payloadPart) return null;
    const normalized = payloadPart.replace(/-/g, '+').replace(/_/g, '/');
    const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, '=');
    const json = JSON.parse(atob(padded));
    return typeof json.exp === 'number' ? json.exp * 1000 : null;
  } catch {
    return null;
  }
}

/** True when the token is missing an `exp` or is within `skewMs` of expiry. */
export function isAccessTokenExpired(token: string, now: number = Date.now(), skewMs = 30_000): boolean {
  const expiry = getTokenExpiryMs(token);
  if (expiry === null) return true;
  return expiry - skewMs <= now;
}

/**
 * Pick the authenticated landing route for a role.
 * Preference: CRM dashboard -> Executive BI dashboard -> first permitted nav item.
 * The Chart of Accounts is never a default.
 */
export function defaultLandingRoute(role: UserRole): string {
  if (canViewModule(role, 'CRM')) return '/crm/dashboard';
  if (canViewModule(role, 'BI_REPORTS')) return '/bi/executive';
  for (const section of NAVIGATION_SECTIONS) {
    for (const item of section.items) {
      if (item.href === '/accounting/chart-of-accounts') continue;
      if (canViewModule(role, item.module)) return item.href;
    }
  }
  return '/collaboration';
}

type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

function safeStorage(): StorageLike | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    return window.localStorage;
  } catch {
    return null;
  }
}

/** Validate an unknown parsed value as an `AuthSession`. */
export function parseStoredSession(raw: string | null): AuthSession | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    if (
      !parsed ||
      typeof parsed.accessToken !== 'string' ||
      !parsed.user ||
      typeof parsed.user.id !== 'string' ||
      typeof parsed.user.role !== 'string'
    ) {
      return null;
    }
    return {
      accessToken: parsed.accessToken,
      refreshToken: typeof parsed.refreshToken === 'string' ? parsed.refreshToken : undefined,
      user: parsed.user as AuthSessionUser,
      obtainedAt: typeof parsed.obtainedAt === 'number' ? parsed.obtainedAt : Date.now(),
    };
  } catch {
    return null;
  }
}

export function loadStoredSession(storage: StorageLike | null = safeStorage()): AuthSession | null {
  if (!storage) return null;
  return parseStoredSession(storage.getItem(SESSION_STORAGE_KEY));
}

export function persistSession(session: AuthSession, storage: StorageLike | null = safeStorage()): void {
  if (!storage) return;
  try {
    storage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
  } catch {
    // Storage full/unavailable: the session still works for this process.
  }
}

export function clearStoredSession(storage: StorageLike | null = safeStorage()): void {
  if (!storage) return;
  try {
    storage.removeItem(SESSION_STORAGE_KEY);
  } catch {
    // ignore
  }
}

/** Apply a session to the in-memory token holder and persist it. */
export function activateSession(session: AuthSession, storage: StorageLike | null = safeStorage()): void {
  setAccessToken(session.accessToken);
  persistSession(session, storage);
}

/** Remove all local auth state (memory + storage). */
export function deactivateSession(storage: StorageLike | null = safeStorage()): void {
  clearAuth();
  clearStoredSession(storage);
}
