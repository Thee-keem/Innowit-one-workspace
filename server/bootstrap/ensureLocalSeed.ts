import bcrypt from 'bcryptjs';
import { UserRole } from '@prisma/client';
import { prisma } from '../prisma';

const DEMO_PASSWORD = 'DemoUser#2026';

const ORG = {
  legalName: 'Innowit One Demo Ltd',
  tradeName: 'Innowit One',
  kraPin: 'P051234567X',
  vatNumber: 'VAT-DEMO-001',
};

const BRANCHES = [
  { branchCode: '00', name: 'Headquarters - Nairobi', isHq: true, address: 'Riverside Drive, Nairobi' },
  { branchCode: '01', name: 'Mombasa Branch', isHq: false, address: 'Nyali Road, Mombasa' },
];

const USERS: Array<{ email: string; fullName: string; role: UserRole; branchCode: string }> = [
  { email: 'super@innowit.ke', fullName: 'System Super Admin', role: 'SUPER_ADMIN', branchCode: '00' },
  { email: 'admin@innowit.ke', fullName: 'Wanjiku Kamau', role: 'ADMIN', branchCode: '00' },
  { email: 'executive@innowit.ke', fullName: 'Peter Njoroge', role: 'EXECUTIVE', branchCode: '00' },
  { email: 'finance@innowit.ke', fullName: 'Mary Wambui', role: 'FINANCE_MANAGER', branchCode: '00' },
  { email: 'accountant@innowit.ke', fullName: 'John Mwangi', role: 'ACCOUNTANT', branchCode: '00' },
  { email: 'sales.dir@innowit.ke', fullName: 'David Ochieng', role: 'SALES_MANAGER', branchCode: '00' },
  { email: 'sales@innowit.ke', fullName: 'Kevin Mutiso', role: 'SALES_REP', branchCode: '01' },
  { email: 'procure@innowit.ke', fullName: 'Grace Mutua', role: 'PROCUREMENT_OFFICER', branchCode: '00' },
  { email: 'inventory@innowit.ke', fullName: 'Hassan Abdi', role: 'INVENTORY_MANAGER', branchCode: '01' },
  { email: 'hr@innowit.ke', fullName: 'Lilian Ndinda', role: 'HR_MANAGER', branchCode: '00' },
  { email: 'pm@innowit.ke', fullName: 'Brian Kiprono', role: 'PROJECT_MANAGER', branchCode: '00' },
  { email: 'staff@innowit.ke', fullName: 'Mercy Achieng', role: 'EMPLOYEE', branchCode: '01' },
];

const CHART_OF_ACCOUNTS = [
  { accountNumber: '1000', name: 'Cash and Bank', type: 'ASSET' as const, currentBalance: 0 },
  { accountNumber: '1100', name: 'Accounts Receivable', type: 'ASSET' as const, currentBalance: 0 },
  { accountNumber: '1200', name: 'Inventory', type: 'ASSET' as const, currentBalance: 0 },
  { accountNumber: '1400', name: 'VAT Receivable', type: 'ASSET' as const, currentBalance: 0 },
  { accountNumber: '2000', name: 'Accounts Payable', type: 'LIABILITY' as const, currentBalance: 0 },
  { accountNumber: '2200', name: 'VAT Payable', type: 'LIABILITY' as const, currentBalance: 0 },
  { accountNumber: '2300', name: 'PAYE Payable', type: 'LIABILITY' as const, currentBalance: 0 },
  { accountNumber: '3000', name: 'Share Capital', type: 'EQUITY' as const, currentBalance: 0 },
  { accountNumber: '3100', name: 'Retained Earnings', type: 'EQUITY' as const, currentBalance: 0 },
  { accountNumber: '4000', name: 'Sales Revenue', type: 'REVENUE' as const, currentBalance: 0 },
  { accountNumber: '5000', name: 'Cost of Goods Sold', type: 'EXPENSE' as const, currentBalance: 0 },
  { accountNumber: '6000', name: 'Operating Expenses', type: 'EXPENSE' as const, currentBalance: 0 },
];

/**
 * Ensures a freshly initialized local database has the baseline organization,
 * branches, 12-role RBAC accounts (including super@innowit.ke), and chart of
 * accounts so first-run sign-in works out of the box (DEF-005).
 * No-ops immediately if any user already exists.
 */
export async function ensureLocalSeed(): Promise<void> {
  if (process.env.AUTO_SEED_EMPTY_DB === 'false') {
    return;
  }

  const userCount = await prisma.user.count();
  if (userCount > 0) {
    return;
  }

  console.log('[Bootstrap] Empty database detected; provisioning initial local organization, users, and chart of accounts...');
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 12);

  const organization = await prisma.organization.upsert({
    where: { kraPin: ORG.kraPin },
    update: {},
    create: ORG,
  });

  const branchByCode = new Map<string, string>();
  for (const b of BRANCHES) {
    const branch = await prisma.branch.upsert({
      where: { organizationId_branchCode: { organizationId: organization.id, branchCode: b.branchCode } },
      update: {},
      create: { ...b, organizationId: organization.id },
    });
    branchByCode.set(b.branchCode, branch.id);
  }

  for (const u of USERS) {
    const existing = await prisma.user.findUnique({ where: { email: u.email } });
    if (!existing) {
      await prisma.user.create({
        data: {
          email: u.email,
          passwordHash,
          fullName: u.fullName,
          role: u.role,
          organizationId: organization.id,
          branchId: branchByCode.get(u.branchCode) ?? null,
          isActive: true,
        },
      });
    }
  }

  for (const a of CHART_OF_ACCOUNTS) {
    const existing = await prisma.account.findFirst({
      where: { organizationId: organization.id, accountNumber: a.accountNumber },
    });
    if (!existing) {
      await prisma.account.create({
        data: {
          ...a,
          organizationId: organization.id,
          currency: 'KES',
        },
      });
    }
  }

  console.log(`[Bootstrap] Initial local seed complete (${USERS.length} users, ${CHART_OF_ACCOUNTS.length} accounts).`);
}
