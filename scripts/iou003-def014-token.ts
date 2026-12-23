/**
 * IOU-STARTUP-003 DEF-014 — mint a bearer token for an EXISTING seeded user.
 *
 * Used after `npm run db:seed` so the route matrix is exercised against a
 * populated tenant instead of an empty one.
 *
 * SAFETY: same disposable-target guard as the fixture.
 */
import { writeFileSync } from 'fs';
import { prisma } from '../server/prisma';
import { generateAccessToken, JWTPayload } from '../server/utils/auth';

const URL_ENV = process.env.DATABASE_URL ?? '';
const EXPECTED_DB = 'innowit_one_iou003_def014';
const EMAIL = process.env.TOKEN_EMAIL ?? 'admin@innowit.ke';

function assertDisposableTarget(): void {
  const m = /^postgres(?:ql)?:\/\/[^@]*@([^:/]+):(\d+)\/([^?]+)/.exec(URL_ENV);
  if (!m) throw new Error(`FATAL: cannot parse DATABASE_URL: ${URL_ENV}`);
  const [, host, port, db] = m;
  console.log(`[guard] target host=${host} port=${port} database=${db}`);
  if (host !== '127.0.0.1' || port !== '55432' || db !== EXPECTED_DB) {
    throw new Error(`FATAL: refusing host=${host} port=${port} db=${db}`);
  }
}

async function main(): Promise<void> {
  assertDisposableTarget();

  const user = await prisma.user.findFirst({
    where: { email: EMAIL },
    include: { branch: true },
  });
  if (!user) throw new Error(`No seeded user with email ${EMAIL}`);

  const token = generateAccessToken({
    userId: user.id,
    organizationId: user.organizationId,
    branchId: user.branchId ?? null,
    email: user.email,
    role: user.role,
    fullName: user.fullName,
  } as JWTPayload);

  const counts = {
    organizations: await prisma.organization.count(),
    products: await prisma.product.count(),
    warehouses: await prisma.warehouse.count(),
    suppliers: await prisma.supplier.count(),
    purchaseOrders: await prisma.purchaseOrder.count(),
    salesOrders: await prisma.salesOrder.count(),
    stockMovements: await prisma.stockMovement.count(),
    employees: await prisma.employee.count(),
    attendanceRecords: await prisma.attendanceRecord.count(),
  };

  writeFileSync(
    process.env.FIXTURE_OUT!,
    JSON.stringify({ token, email: user.email, role: user.role, orgId: user.organizationId, counts }, null, 2),
    'utf8'
  );

  console.log('[token] user   =', user.email, `(${user.role})`);
  console.log('[token] counts =', JSON.stringify(counts));
}

main()
  .then(async () => {
    await prisma.$disconnect();
    process.exit(0);
  })
  .catch(async (err) => {
    console.error('[token] FAILED:', err);
    await prisma.$disconnect().catch(() => undefined);
    process.exit(1);
  });
