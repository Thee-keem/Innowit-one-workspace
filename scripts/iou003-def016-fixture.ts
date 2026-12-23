/**
 * IOU-STARTUP-003 DEF-016 — fixture builder for automation backend evidence.
 *
 * Creates two tenants (for cross-tenant isolation tests), two admin users,
 * and one *due* user-managed automation rule so the scheduler has a real
 * subject to execute during this run.
 *
 * Writes the resulting ids and bearer tokens to a temp JSON file consumed by
 * iou003-def016-http-evidence.ts.
 *
 * SAFETY: refuses to run against anything other than the disposable
 * innowit_one_iou003_def016 database on 127.0.0.1:55432.
 */
import { writeFileSync } from 'fs';
import bcrypt from 'bcryptjs';
import { prisma } from '../server/prisma';
import { generateAccessToken, JWTPayload } from '../server/utils/auth';

const URL_ENV = process.env.DATABASE_URL ?? '';
const EXPECTED_DB = 'innowit_one_iou003_def016';

function assertDisposableTarget(): void {
  const m = /^postgres(?:ql)?:\/\/[^@]*@([^:/]+):(\d+)\/([^?]+)/.exec(URL_ENV);
  if (!m) {
    throw new Error(`FATAL: cannot parse DATABASE_URL: ${URL_ENV}`);
  }
  const [, host, port, db] = m;
  console.log(`[guard] target host=${host} port=${port} database=${db}`);
  if (host !== '127.0.0.1' || port !== '55432' || db !== EXPECTED_DB) {
    throw new Error(
      `FATAL: refusing to seed host=${host} port=${port} db=${db}. ` +
        `Expected 127.0.0.1:55432/${EXPECTED_DB}`
    );
  }
  if (db === 'innowit_one') {
    throw new Error('FATAL: refusing to seed the production database.');
  }
}

async function main(): Promise<void> {
  assertDisposableTarget();

  const password = 'Iou003-Dev-Only!2026';
  const passwordHash = bcrypt.hashSync(password, 10);

  // --- Tenant A ---
  const orgA = await prisma.organization.create({
    data: { legalName: 'IOU003 Automation Tenant A', kraPin: 'IOU003A-PIN' },
  });
  const branchA = await prisma.branch.create({
    data: {
      organizationId: orgA.id,
      branchCode: '00',
      name: 'Tenant A HQ',
      isHq: true,
    },
  });
  const userA = await prisma.user.create({
    data: {
      organizationId: orgA.id,
      branchId: branchA.id,
      email: 'iou003.admin.a@example.test',
      passwordHash,
      fullName: 'IOU003 Admin A',
      role: 'ADMIN',
      isActive: true,
    },
  });

  // --- Tenant B (isolation probe only) ---
  const orgB = await prisma.organization.create({
    data: { legalName: 'IOU003 Automation Tenant B', kraPin: 'IOU003B-PIN' },
  });
  const branchB = await prisma.branch.create({
    data: {
      organizationId: orgB.id,
      branchCode: '00',
      name: 'Tenant B HQ',
      isHq: true,
    },
  });
  const userB = await prisma.user.create({
    data: {
      organizationId: orgB.id,
      branchId: branchB.id,
      email: 'iou003.admin.b@example.test',
      passwordHash,
      fullName: 'IOU003 Admin B',
      role: 'ADMIN',
      isActive: true,
    },
  });

  const tokenA = generateAccessToken({
    userId: userA.id,
    organizationId: orgA.id,
    branchId: branchA.id,
    email: userA.email,
    role: userA.role,
    fullName: userA.fullName,
  } as JWTPayload);

  const tokenB = generateAccessToken({
    userId: userB.id,
    organizationId: orgB.id,
    branchId: branchB.id,
    email: userB.email,
    role: userB.role,
    fullName: userB.fullName,
  } as JWTPayload);

  // --- One user-managed rule that is already due (deletable, runnable) ---
  const dueRule = await prisma.automationRule.create({
    data: {
      organizationId: orgA.id,
      name: 'IOU003 Due Manual Rule',
      description: 'User-managed rule created by the DEF-016 evidence fixture',
      trigger: 'SCHEDULER',
      conditionsJson: '{}',
      actionType: 'NOTIFICATION',
      actionConfigJson: JSON.stringify({ message: 'evidence run' }),
      targetRole: 'ALL',
      isActive: true,
      scheduleCron: '* * * * *',
      timezone: 'Africa/Nairobi',
      ownerUserId: userA.id,
      systemKey: null,
      // Already due so the very next scheduler tick must execute it.
      nextRunAt: new Date(Date.now() - 60_000),
    },
  });

  const payload = {
    generatedAt: new Date().toISOString(),
    database: EXPECTED_DB,
    port: 55432,
    orgA: { id: orgA.id, branchId: branchA.id, userId: userA.id },
    orgB: { id: orgB.id, branchId: branchB.id, userId: userB.id },
    password,
    tokenA,
    tokenB,
    dueRuleId: dueRule.id,
  };

  const outPath = process.env.FIXTURE_OUT!;
  writeFileSync(outPath, JSON.stringify(payload, null, 2), 'utf8');

  console.log('[fixture] org A      =', orgA.id);
  console.log('[fixture] due rule   =', dueRule.id);
  console.log('[fixture] written to =', outPath);
}

main()
  .then(async () => {
    await prisma.$disconnect();
    process.exit(0);
  })
  .catch(async (err) => {
    console.error('[fixture] FAILED:', err);
    await prisma.$disconnect().catch(() => undefined);
    process.exit(1);
  });
