/**
 * IOU-STARTUP-003 DEF-014 — fixture for the ERP / Attendance route evidence run.
 *
 * Creates one tenant + one admin user, then writes a bearer token to disk for
 * iou003-def014-http-evidence.ts.
 *
 * SAFETY: refuses to run against anything other than the disposable
 * innowit_one_iou003_def014 database on 127.0.0.1:55432.
 */
import { writeFileSync } from 'fs';
import bcrypt from 'bcryptjs';
import { prisma } from '../server/prisma';
import { generateAccessToken, JWTPayload } from '../server/utils/auth';

const URL_ENV = process.env.DATABASE_URL ?? '';
const EXPECTED_DB = 'innowit_one_iou003_def014';

function assertDisposableTarget(): void {
  const m = /^postgres(?:ql)?:\/\/[^@]*@([^:/]+):(\d+)\/([^?]+)/.exec(URL_ENV);
  if (!m) throw new Error(`FATAL: cannot parse DATABASE_URL: ${URL_ENV}`);
  const [, host, port, db] = m;
  console.log(`[guard] target host=${host} port=${port} database=${db}`);
  if (host !== '127.0.0.1' || port !== '55432' || db !== EXPECTED_DB) {
    throw new Error(
      `FATAL: refusing to seed host=${host} port=${port} db=${db}. Expected 127.0.0.1:55432/${EXPECTED_DB}`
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

  const org = await prisma.organization.create({
    data: { legalName: 'IOU003 ERP Tenant', kraPin: 'IOU003ERP-PIN' },
  });
  const branch = await prisma.branch.create({
    data: { organizationId: org.id, branchCode: '00', name: 'ERP HQ', isHq: true },
  });
  const user = await prisma.user.create({
    data: {
      organizationId: org.id,
      branchId: branch.id,
      email: 'iou003.erp@example.test',
      passwordHash,
      fullName: 'IOU003 ERP Admin',
      role: 'ADMIN',
      isActive: true,
    },
  });

  const token = generateAccessToken({
    userId: user.id,
    organizationId: org.id,
    branchId: branch.id,
    email: user.email,
    role: user.role,
    fullName: user.fullName,
  } as JWTPayload);

  const payload = {
    generatedAt: new Date().toISOString(),
    database: EXPECTED_DB,
    port: 55432,
    orgId: org.id,
    branchId: branch.id,
    userId: user.id,
    password,
    token,
  };
  writeFileSync(process.env.FIXTURE_OUT!, JSON.stringify(payload, null, 2), 'utf8');

  console.log('[fixture] org    =', org.id);
  console.log('[fixture] branch =', branch.id);
  console.log('[fixture] user   =', user.id);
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
