/**
 * IOU-STARTUP-003 DEF-016 — automation database safety guard.
 *
 * The repository `.env` points DATABASE_URL at the production database
 * `innowit_one` on 127.0.0.1:5432. The automation scheduler and the system-rule
 * seeder write rows (execution logs, rule state), so they must never start
 * against production by accident.
 *
 * Defence in depth:
 *   1. An explicit denylist for the production database name.
 *   2. A production-mode opt-in requirement.
 *   3. An audit line naming the resolved database so every run is traceable.
 */

function resolveDatabaseName(url: string): string | null {
  try {
    const withoutQuery = url.split('?')[0];
    const slash = withoutQuery.lastIndexOf('/');
    if (slash === -1) return null;
    const name = withoutQuery.slice(slash + 1).trim();
    return name.length > 0 ? name : null;
  } catch {
    return null;
  }
}

/** Database names that must never receive scheduler or seeder writes. */
const PROTECTED_DATABASES = new Set(['innowit_one']);

export class AutomationDatabaseForbiddenError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AutomationDatabaseForbiddenError';
  }
}

/**
 * Throws when the resolved database is not permitted to run the automation
 * scheduler or seeder. Returns the resolved descriptor when allowed.
 */
export function assertAutomationDatabaseAllowed(context: string): {
  database: string | null;
  production: boolean;
} {
  const url = process.env.DATABASE_URL ?? '';
  const database = resolveDatabaseName(url);
  const production = process.env.NODE_ENV === 'production';
  const optIn = process.env.AUTOMATION_ALLOW_PRODUCTION === '1';

  console.log(
    `[Automation] ${context}: database=${database ?? '(unresolved)'} ` +
      `nodeEnv=${process.env.NODE_ENV ?? '(unset)'} productionOptIn=${optIn}`
  );

  if (database && PROTECTED_DATABASES.has(database)) {
    if (!optIn) {
      const message =
        `[Automation] Refusing to run ${context} against protected database ` +
        `"${database}". Set AUTOMATION_ALLOW_PRODUCTION=1 only if this is deliberate.`;
      console.error(message);
      throw new AutomationDatabaseForbiddenError(message);
    }
    console.warn(
      `[Automation] ${context} is running against protected database "${database}" ` +
        `because AUTOMATION_ALLOW_PRODUCTION=1 was set explicitly.`
    );
  }

  if (production && !optIn) {
    const message =
      `[Automation] Refusing to run ${context} with NODE_ENV=production and no ` +
      `AUTOMATION_ALLOW_PRODUCTION=1 opt-in.`;
    console.error(message);
    throw new AutomationDatabaseForbiddenError(message);
  }

  return { database, production };
}
