/**
 * IOU-STARTUP-003 DEF-016 — refresh the evidence fixture.
 *
 * The bearer token minted by iou003-def016-fixture.ts expires after 15 minutes,
 * and the harness deletes the rule it exercises. This script makes the runtime
 * evidence repeatable:
 *
 *   1. looks up the existing fixture admin users (tenant A and tenant B)
 *   2. mints fresh 15-minute tokens
 *   3. creates a NEW automation rule that is already due
 *   4. rewrites the fixture JSON consumed by iou003-def016-http-evidence.ts
 *
 * SAFETY: refuses to run against anything other than
 * innowit_one_iou003_def016 on 127.0.0.1:55432.
 */
import { writeFileSync } from 'fs';
import { prisma } from '../server/prisma';
import { generateAccessToken, JWTPayload } from '../server/utils/auth';

const URL_ENV = process.env.DATABASE_URL ?? '';
const EXPECTED_DB = 'innowit_one_iou003_def016';

function assertDisposableTarget(): void {
  const m = /^postgres(?:ql)?:\/\/[^@]*@([^:/]+):(\d+)\/([^?]+)/.exec(URL_ENV);
  if (!m) throw new Error(`FATAL: cannot parse DATABASE_URL: ${URL_ENV}`);
  const [, host, port, db] = m;
  console.log(`[guard] target host=${host} port=${port} database=${db}`);
  if (host !== '127.0.0.1' || port !== '55432' || db !== EXPECTED_DB) {
    throw new Error(`FATAL: refusing host=${host} port=${port} db=${db}`);
  }
}

async function tokenFor(email: string) {
  const user = await prisma.user.findFirst({ where: { email } });
  if (!user) throw new Error(`Missing fixture user ${email}`);
  const token = generateAccessToken({
    userId: user.id,
    organizationId: user.organizationId,
    branchId: user.branchId ?? null,
    email: user.email,
    role: user.role,
    fullName: user.fullName,
  } as JWTPayload);
  return { user, token };
}

async function main(): Promise<void> {
  assertDisposableTarget();

  const a = await tokenFor('iou003.admin.a@example.test');
  const b = await tokenFor('iou003.admin.b@example.test');

  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const dueRule = await prisma.automationRule.create({
    data: {
      organizationId: a.user.organizationId,
      name: `IOU003 Due Manual Rule ${stamp}`,
      description: 'User-managed rule created by the DEF-016 evidence refresh',
      trigger: 'SCHEDULER',
      conditionsJson: '{}',
      actionType: 'NOTIFICATION',
      actionConfigJson: JSON.stringify({ message: 'evidence run' }),
      targetRole: 'ALL',
      isActive: true,
      scheduleCron: '* * * * *',
      timezone: 'Africa/Nairobi',
      ownerUserId: a.user.id,
      systemKey: null,
      nextRunAt: new Date(Date.now() - 60_000),
    },
  });

  const payload = {
    generatedAt: new Date().toISOString(),
    database: EXPECTED_DB,
    port: 55432,
    orgA: { id: a.user.organizationId, branchId: a.user.branchId, userId: a.user.id },
    orgB: { id: b.user.organizationId, branchId: b.user.branchId, userId: b.user.id },
    tokenA: a.token,
    tokenB: b.token,
    dueRuleId: dueRule.id,
  };

  writeFileSync(process.env.FIXTURE_OUT!, JSON.stringify(payload, null, 2), 'utf8');
  console.log('[refresh] org A     =', a.user.organizationId);
  console.log('[refresh] due rule  =', dueRule.id);
  console.log('[refresh] written   =', process.env.FIXTURE_OUT);
}

main()
  .then(async () => {
    await prisma.$disconnect();
    process.exit(0);
  })
  .catch(async (err) => {
    console.error('[refresh] FAILED:', err);
    await prisma.$disconnect().catch(() => undefined);
    process.exit(1);
  });
