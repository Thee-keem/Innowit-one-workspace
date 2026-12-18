import fs from 'fs';
import path from 'path';
import { describe, expect, it } from 'vitest';
import {
  buildExecutiveReportModel,
  renderExecutiveReportCsv,
  renderExecutiveReportPdf,
  parseCsv,
  type ExecutiveReportInput,
} from '@/modules/reporting';

const SAMPLE_DIR = path.resolve(
  process.cwd(),
  'docs/qa-evidence/install-open-use/IOU-STARTUP-003/samples'
);

const REALISTIC_INPUT: ExecutiveReportInput = {
  organizationName: 'Innowit One Demo Ltd',
  organizationPin: 'P051234567X',
  currency: 'KES',
  periodKey: 'THIS_MONTH',
  generatedAt: new Date('2026-12-10T10:00:00Z'),
  preparedFor: 'System Super Admin',
  preparedRole: 'SUPER_ADMIN',
  metrics: {
    periodRevenue: 2800000,
    periodCogs: 1450000,
    periodGrossProfit: 1350000,
    periodOpex: 420000,
    periodNetIncome: 930000,
    grossMarginPct: 48.21,
    netMarginPct: 33.21,
    liquidCash: 1250000,
    totalAr: 420000,
    totalAp: 310000,
    totalInventoryValuation: 680000,
    currentAssets: 2350000,
    currentLiabilities: 310000,
    workingCapital: 2040000,
    cashRunwayMonths: 29.7,
    monthlyBurn: 42000,
  },
  monthlyTrend: [
    { month: 'Oct 2026', revenue: 2100000, expenses: 1200000, netIncome: 900000 },
    { month: 'Nov 2026', revenue: 2450000, expenses: 1350000, netIncome: 1100000 },
    { month: 'Dec 2026', revenue: 2800000, expenses: 1450000, netIncome: 1350000 },
  ],
  topProducts: [
    {
      sku: 'SKU-001',
      name: 'Maize Flour 2kg — "Premium"',
      category: 'Staples, Bulk',
      unitsSold: 180,
      revenue: 41400,
      profit: 9000,
      margin: 21.7,
      stockOnHand: 42,
    },
    {
      sku: 'SKU-002',
      name: 'Cooking Oil 5L\nRefined',
      category: 'Oils & Fats',
      unitsSold: 95,
      revenue: 142500,
      profit: 32500,
      margin: 22.8,
      stockOnHand: 120,
    },
  ],
  salesLeaderboard: [
    { name: 'David Ochieng', dealsWon: 6, totalWonKes: 1850000, quotaKes: 2000000, attainment: 92.5 },
    { name: 'Kevin Mutiso', dealsWon: 3, totalWonKes: 950000, quotaKes: 1200000, attainment: 79.2 },
  ],
  arAging: {
    current0to30: 260000,
    days31to60: 110000,
    days61to90: 35000,
    daysOver90: 15000,
  },
  customerConcentration: [
    { name: 'Nairobi Traders, Ltd.', totalRevenueKes: 1400000, outstandingBalanceKes: 250000, revenueSharePct: 59.5 },
    { name: 'Mombasa Wholesale "Hub"', totalRevenueKes: 950000, outstandingBalanceKes: 170000, revenueSharePct: 40.5 },
  ],
  dataCounts: {
    accounts: 12,
    journalEntries: 8,
    invoices: 14,
    products: 2,
    customers: 2,
    deals: 4,
    employees: 12,
  },
};

describe('Executive BI PDF and CSV exports (DEF-015)', () => {
  it('generates a valid multi-object PDF 1.7 document and writes sample artifact', () => {
    const model = buildExecutiveReportModel(REALISTIC_INPUT);
    const pdfBytes = renderExecutiveReportPdf(model);
    const pdfText = new TextDecoder('ascii').decode(pdfBytes);

    expect(pdfBytes.length).toBeGreaterThan(2000);
    expect(pdfText.startsWith('%PDF-1.7')).toBe(true);
    expect(pdfText.trimEnd().endsWith('%%EOF')).toBe(true);
    expect(pdfText).toContain('xref');
    expect(pdfText).toContain('startxref');
    expect(pdfText).toContain('Innowit One Demo Ltd');
    expect(pdfText).toContain('Page 1 of ');

    fs.mkdirSync(SAMPLE_DIR, { recursive: true });
    fs.writeFileSync(path.join(SAMPLE_DIR, 'executive-bi-sample.pdf'), pdfBytes);
  });

  it('generates RFC 4180 CSV with UTF-8 BOM, proper escaping, Unicode, and writes sample artifact', () => {
    const model = buildExecutiveReportModel(REALISTIC_INPUT);
    const csvString = renderExecutiveReportCsv(model);

    expect(csvString.startsWith('\uFEFF')).toBe(true);
    expect(csvString).toContain('"Maize Flour 2kg — ""Premium"" (Staples, Bulk)"');
    expect(csvString).toContain('"Nairobi Traders, Ltd."');
    expect(csvString).toContain('"Mombasa Wholesale ""Hub"""');

    const parsed = parseCsv(csvString.slice(1));
    expect(parsed.length).toBeGreaterThan(5);

    fs.mkdirSync(SAMPLE_DIR, { recursive: true });
    fs.writeFileSync(path.join(SAMPLE_DIR, 'executive-bi-sample.csv'), csvString, 'utf8');
  });

  it('handles empty datasets cleanly without crashing', () => {
    const emptyModel = buildExecutiveReportModel({
      organizationName: 'Empty Org',
      organizationPin: 'P000000000A',
      currency: 'KES',
      periodKey: 'THIS_MONTH',
      generatedAt: new Date('2026-12-10T10:00:00Z'),
      preparedFor: 'Tester',
      preparedRole: 'ADMIN',
      metrics: {
        periodRevenue: 0,
        periodCogs: 0,
        periodGrossProfit: 0,
        periodOpex: 0,
        periodNetIncome: 0,
        grossMarginPct: 0,
        netMarginPct: 0,
        liquidCash: 0,
        totalAr: 0,
        totalAp: 0,
        totalInventoryValuation: 0,
        currentAssets: 0,
        currentLiabilities: 0,
        workingCapital: 0,
        cashRunwayMonths: 0,
        monthlyBurn: 0,
      },
      monthlyTrend: [],
      topProducts: [],
      salesLeaderboard: [],
      arAging: { current0to30: 0, days31to60: 0, days61to90: 0, daysOver90: 0 },
      customerConcentration: [],
      dataCounts: {
        accounts: 0,
        journalEntries: 0,
        invoices: 0,
        products: 0,
        customers: 0,
        deals: 0,
        employees: 0,
      },
    });
    const pdf = renderExecutiveReportPdf(emptyModel);
    const csv = renderExecutiveReportCsv(emptyModel);
    expect(new TextDecoder('ascii').decode(pdf).startsWith('%PDF-1.7')).toBe(true);
    expect(csv.length).toBeGreaterThan(10);
  });
});
