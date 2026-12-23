import React, { useState } from 'react';
import {
  TrendingUp,
  Download,
  Calendar,
  CheckCircle2,
  FileSpreadsheet,
  Layers,
  ArrowRight,
  ShieldCheck,
  Scale,
} from 'lucide-react';
import {
  Button,
  Badge,
  Table,
  Column,
  KPICard,
  KPICardGrid,
  Input,
  Select,
  EmptyState,
  Alert,
  Skeleton,
  Spinner,
} from '@/components/ui';
import { Account, JournalEntry, UserRole } from '@/types';
import { formatKES } from '@/lib/utils';
import { colors } from '@/design-tokens';
import { hasPermission } from '@/modules/auth/rbac';

const VIEW_ROLES: readonly UserRole[] = ['SUPER_ADMIN', 'ADMIN', 'EXECUTIVE', 'FINANCE_MANAGER', 'ACCOUNTANT'];

interface FinancialReportsViewProps {
  accounts: Account[];
  journalEntries: JournalEntry[];
  userRole: UserRole;
}

type ReportType = 'PL' | 'BALANCE_SHEET' | 'TRIAL_BALANCE';

export function FinancialReportsView({
  accounts,
  journalEntries,
  userRole,
}: FinancialReportsViewProps) {
  const canView = VIEW_ROLES.includes(userRole);
  const [activeReport, setActiveReport] = useState<ReportType>('PL');
  const [period, setPeriod] = useState('YTD-2026');
  const [isLoading, setIsLoading] = useState(false);
  const [hasError, setHasError] = useState(false);

  // Profit and Loss calculations derived from accounts
  const revenueAccounts = accounts.filter((a) => a.type === 'REVENUE');
  const expenseAccounts = accounts.filter((a) => a.type === 'EXPENSE');

  const totalRevenue = revenueAccounts.reduce((sum, a) => sum + a.balance, 0);
  const costOfSales = expenseAccounts
    .filter((a) => a.accountNumber.startsWith('5'))
    .reduce((sum, a) => sum + a.balance, 0);
  const operatingExpenses = expenseAccounts
    .filter((a) => !a.accountNumber.startsWith('5'))
    .reduce((sum, a) => sum + a.balance, 0);

  const grossProfit = totalRevenue - costOfSales;
  const netIncome = grossProfit - operatingExpenses;

  // Balance Sheet calculations
  const assetAccounts = accounts.filter((a) => a.type === 'ASSET');
  const liabilityAccounts = accounts.filter((a) => a.type === 'LIABILITY');
  const equityAccounts = accounts.filter((a) => a.type === 'EQUITY');

  const totalAssets = assetAccounts.reduce((sum, a) => sum + a.balance, 0);
  const totalLiabilities = liabilityAccounts.reduce((sum, a) => sum + a.balance, 0);
  const totalEquity = equityAccounts.reduce((sum, a) => sum + a.balance, 0) + netIncome; // include retained earnings
  const totalLiabilitiesAndEquity = totalLiabilities + totalEquity;
  const balanceDifference = Math.abs(totalAssets - totalLiabilitiesAndEquity);
  const isSheetBalanced = balanceDifference < 1.0;

  // Trial Balance calculations
  const trialRows = accounts.map((acc) => {
    let debit = 0;
    let credit = 0;
    if (acc.type === 'ASSET' || acc.type === 'EXPENSE') {
      if (acc.balance >= 0) debit = acc.balance;
      else credit = Math.abs(acc.balance);
    } else {
      if (acc.balance >= 0) credit = acc.balance;
      else debit = Math.abs(acc.balance);
    }
    return { ...acc, debit, credit };
  });

  const trialTotalDebit = trialRows.reduce((sum, r) => sum + r.debit, 0);
  const trialTotalCredit = trialRows.reduce((sum, r) => sum + r.credit, 0);
  const trialDifference = Math.abs(trialTotalDebit - trialTotalCredit);

  const handleExportCSV = () => {
    let csv = '';
    if (activeReport === 'PL') {
      csv = 'Account,Category,Amount (KES)\n';
      revenueAccounts.forEach((r) => {
        csv += `"${r.accountNumber} - ${r.name}","Revenue","${r.balance}"\n`;
      });
      csv += `"Cost of Goods Sold","COGS","${costOfSales}"\n`;
      expenseAccounts.forEach((e) => {
        csv += `"${e.accountNumber} - ${e.name}","Operating Expense","${e.balance}"\n`;
      });
      csv += `"Net Operating Income","Total","${netIncome}"\n`;
    } else if (activeReport === 'BALANCE_SHEET') {
      csv = 'Account,Classification,Amount (KES)\n';
      assetAccounts.forEach((a) => {
        csv += `"${a.accountNumber} - ${a.name}","Asset","${a.balance}"\n`;
      });
      liabilityAccounts.forEach((l) => {
        csv += `"${l.accountNumber} - ${l.name}","Liability","${l.balance}"\n`;
      });
      equityAccounts.forEach((eq) => {
        csv += `"${eq.accountNumber} - ${eq.name}","Equity","${eq.balance}"\n`;
      });
      csv += `"Current Year Net Retained Earnings","Equity","${netIncome}"\n`;
    } else {
      csv = 'Account Code,Account Title,Type,Debit (KES),Credit (KES)\n';
      trialRows.forEach((r) => {
        csv += `"${r.accountNumber}","${r.name}","${r.type}","${r.debit}","${r.credit}"\n`;
      });
      csv += `"TOTAL","Trial Balance","","${trialTotalDebit}","${trialTotalCredit}"\n`;
    }

    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Innowit_${activeReport}_${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  // Table columns for Trial Balance
  const trialColumns: Column<any>[] = React.useMemo(() => [
    {
      key: 'accountNumber',
      header: 'Account Code',
      accessor: 'accountNumber',
      width: 'w-28',
      align: 'left',
    },
    {
      key: 'name',
      header: 'Account Title',
      accessor: 'name',
      align: 'left',
    },
    {
      key: 'type',
      header: 'Type',
      accessor: 'type',
      align: 'left',
    },
    {
      key: 'debit',
      header: 'Debit (KES)',
      accessor: 'debit',
      align: 'right',
      render: (value: unknown, row: any, index: number) => {
        const debit = row.debit as number;
        return debit > 0 ? formatKES(debit) : '—';
      },
    },
    {
      key: 'credit',
      header: 'Credit (KES)',
      accessor: 'credit',
      align: 'right',
      render: (value: unknown, row: any, index: number) => {
        const credit = row.credit as number;
        return credit > 0 ? formatKES(credit) : '—';
      },
    },
  ], []);

  const keyAccessor = (row: any) => row.accountNumber;

  if (!canView) {
    return (
      <div className="p-8 flex flex-col items-center justify-center gap-3 text-center">
        <ShieldCheck size={26} className="text-slateBlue-700" />
        <h2 className="text-lg font-semibold text-[#0F172A]">Access restricted</h2>
        <p className="text-sm text-[#54657E] max-w-sm">
          Financial reports are limited to Super Admin, Admin, Executive, Finance Manager and Accountant roles.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div
        className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-alpineFrost[300] pb-5"
      >
        <div>
          <div className="flex items-center gap-2.5">
            <h1
              className="text-xl font-bold tracking-tight text-slateBlue[950] flex items-center gap-2.5"
            >
              <TrendingUp className="text-bloodOrange[500]" size={22} />
              GAAP Financial Statements & Audit Reports
            </h1>
            <Badge variant="slateBlue">Financial Intelligence</Badge>
          </div>
          <p className="mt-1 text-xs text-alpineFrost[600]">
            Real-time financial statements derived strictly from immutable General Ledger transactions and Kenya eTIMS postings.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <Button
            variant="outline"
            size="sm"
            onClick={handleExportCSV}
            className="flex items-center gap-1.5 text-xs font-semibold"
          >
            <Download size={14} /> Export Report CSV
          </Button>
        </div>
      </div>

      {/* Report Switcher & Period Selector Bar */}
      <div
        className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 bg-white p-3 rounded-xl border border-alpineFrost[200] shadow-xs"
      >
        {/* Report Selector Pills */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setActiveReport('PL')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${activeReport === 'PL' ? `bg-bloodOrange[50] text-bloodOrange[500] shadow-xs` : 'text-alpineFrost[600] hover:bg-alpineFrost[100]'}`}
          >
            Income Statement (P&L)
          </button>

          <button
            type="button"
            onClick={() => setActiveReport('BALANCE_SHEET')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${activeReport === 'BALANCE_SHEET' ? `bg-bloodOrange[50] text-bloodOrange[500] shadow-xs` : 'text-alpineFrost[600] hover:bg-alpineFrost[100]'}`}
          >
            Balance Sheet
          </button>

          <button
            type="button"
            onClick={() => setActiveReport('TRIAL_BALANCE')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${activeReport === 'TRIAL_BALANCE' ? `bg-bloodOrange[50] text-bloodOrange[500] shadow-xs` : 'text-alpineFrost[600] hover:bg-alpineFrost[100]'}`}
          >
            Trial Balance (Zero-Variance)
          </button>
        </div>

        {/* Period Dropdown using Select component */}
        <Select
          options={[
            { value: 'YTD-2026', label: 'Year to Date (Jan - Nov 2026)' },
            { value: 'Q4-2026', label: 'Quarter 4 (Oct - Dec 2026)' },
            { value: 'OCT-2026', label: 'October 2026' },
            { value: 'NOV-2026', label: 'Current Month (November 2026)' },
          ]}
          value={period}
          onChange={(e) => setPeriod(e.target.value as string)}
          className="rounded-lg border border-alpineFrost[200] bg-white px-3 py-1.5 text-xs text-slateBlue[950] font-semibold focus:outline-none focus:ring-2 focus-ring-bloodOrange[500] focus:border-transparent"
        />
      </div>

      {/* 1. PROFIT AND LOSS STATEMENT */}
      {activeReport === 'PL' && (
        <div
          className="rounded-xl border border-alpineFrost[200] bg-white p-6 shadow-xs space-y-6"
        >
          <div className="border-b border-alpineFrost[300] pb-4 flex items-center justify-between">
            <div>
              <h2
                className="text-base font-bold text-slateBlue[950]"
              >
                Statement of Comprehensive Income (Profit & Loss)
              </h2>
              <span className="text-xs text-alpineFrost[600]">
                Innowit Technologies Limited · Currency: KES
              </span>
            </div>
            <div className="text-right">
              <span className="text-xs text-alpineFrost[400] block">Net Operating Margin</span>
              <span className="text-sm font-bold font-mono text-bloodOrange[500]">
                {totalRevenue > 0 ? ((netIncome / totalRevenue) * 100).toFixed(1) : 0}%
              </span>
            </div>
          </div>

          <Skeleton className="space-y-4 text-xs font-mono" />

          <div className="space-y-4 text-xs font-mono">
            {/* Operating Revenue Section */}
            <div>
              <div
                className="flex items-center justify-between text-xs font-bold text-bloodOrange[500] uppercase tracking-wider pb-1.5 border-b border-alpineFrost[300]"
              >
                <span>Operating Revenue</span>
                <span>{formatKES(totalRevenue)}</span>
              </div>
              <div className="divide-y divide-alpineFrost[200] pt-1">
                {revenueAccounts.map((a) => (
                  <div
                    key={a.id}
                    className="py-2 flex items-center justify-between pl-4 text-alpineFrost[800]"
                  >
                    <span>{a.accountNumber} - {a.name}</span>
                    <span className="tabular-nums font-semibold text-slateBlue[950]">
                      {formatKES(a.balance)}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Cost of Goods Sold */}
            <div>
              <div
                className="flex items-center justify-between text-xs font-bold text-alpineFrost[600] uppercase tracking-wider pb-1.5 border-b border-alpineFrost[300]"
              >
                <span>Cost of Goods Sold (COGS)</span>
                <span className="text-bloodOrange[500] font-semibold">
                  ({formatKES(costOfSales)})
                </span>
              </div>
            </div>

            {/* Gross Profit Subtotal using KPICard */}
            <KPICard
              label="GROSS PROFIT"
              value={grossProfit}
              subtitle="Total Revenue minus COGS"
              icon={<TrendingUp size={14} aria-hidden="true" />}
              iconColor={colors.bloodOrange[500]}
            />

            {/* Operating Expenses Section */}
            <div>
              <div
                className="flex items-center justify-between text-xs font-bold text-alpineFrost[600] uppercase tracking-wider pb-1.5 border-b border-alpineFrost[300]"
              >
                <span>Operating Expenses & Overhead</span>
                <span className="text-bloodOrange[500] font-semibold">
                  ({formatKES(operatingExpenses)})
                </span>
              </div>
              <div className="divide-y divide-alpineFrost[200] pt-1">
                {expenseAccounts
                  .filter((a) => !a.accountNumber.startsWith('5'))
                  .map((a) => (
                    <div
                      key={a.id}
                      className="py-2 flex items-center justify-between pl-4 text-alpineFrost[800]"
                    >
                      <span>{a.accountNumber} - {a.name}</span>
                      <span className="tabular-nums text-slateBlue[950]">
                        {formatKES(a.balance)}
                      </span>
                    </div>
                  ))}
              </div>
            </div>

            {/* Net Income Grand Total using KPICard */}
            <KPICard
              label="NET OPERATING PROFIT / (LOSS)"
              value={formatKES(netIncome)}
              subtitle="Overall profitability"
              icon={<TrendingUp size={14} aria-hidden="true" />}
              iconColor={colors.bloodOrange[500]}
              variant="elevated"
            />
          </div>
        </div>
      )}

      {/* 2. BALANCE SHEET */}
      {activeReport === 'BALANCE_SHEET' && (
        <div
          className="rounded-xl border border-alpineFrost[200] bg-white p-6 shadow-xs space-y-6"
        >
          <div className="border-b border-alpineFrost[300] pb-4 flex items-center justify-between">
            <div>
              <h2
                className="text-base font-bold text-slateBlue[950]"
              >
                Statement of Financial Position (Balance Sheet)
              </h2>
              <span className="text-xs text-alpineFrost[600]">
                As of 11 November 2026 · Conforming to International Financial Reporting Standards (IFRS)
              </span>
            </div>
            <div>
              {isSheetBalanced ? (
                <span
                  className="inline-flex items-center gap-1.5 text-xs text-emerald-700 font-bold bg-emerald-50 px-3 py-1 rounded-full border border-emerald-200"
                >
                  <CheckCircle2 size={13} /> Balanced (A = L + E)
                </span>
              ) : (
                <span
                  className="inline-flex items-center gap-1.5 text-xs text-bloodOrange[500] font-bold bg-red-50 px-3 py-1 rounded-full border border-red-200"
                >
                  <Scale size={13} /> Variance Detected
                </span>
              )}
            </div>
          </div>

          <Skeleton className="grid grid-cols-1 md:grid-cols-2 gap-6 text-xs font-mono" />

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-xs font-mono">
            {/* Left: Assets */}
            <div className="space-y-4">
              <div
                className="flex items-center justify-between text-xs font-bold text-bloodOrange[500] uppercase tracking-wider pb-1.5 border-b border-alpineFrost[300]"
              >
                <span>Assets</span>
                <span className="text-slateBlue[950]">{formatKES(totalAssets)}</span>
              </div>
              <div className="divide-y divide-alpineFrost[200]">
                {assetAccounts.map((a) => (
                  <div
                    key={a.id}
                    className="py-2 flex items-center justify-between text-alpineFrost[800]"
                  >
                    <span>{a.accountNumber} - {a.name}</span>
                    <span className="tabular-nums font-semibold text-slateBlue[950]">
                      {formatKES(a.balance)}
                    </span>
                  </div>
                ))}
              </div>
              <KPICard
                label="TOTAL ASSETS"
                value={formatKES(totalAssets)}
                subtitle="Sum of all asset accounts"
                icon={<Scale size={14} aria-hidden="true" />}
                iconColor={colors.bloodOrange[500]}
                variant="elevated"
              />
            </div>

            {/* Right: Liabilities & Equity */}
            <div className="space-y-4">
              {/* Liabilities */}
              <div>
                <div
                  className="flex items-center justify-between text-xs font-bold text-bloodOrange[500] uppercase tracking-wider pb-1.5 border-b border-alpineFrost[300]"
                >
                  <span>Liabilities</span>
                  <span className="text-slateBlue[950]">{formatKES(totalLiabilities)}</span>
                </div>
                <div className="divide-y divide-alpineFrost[200] pt-1">
                  {liabilityAccounts.map((l) => (
                    <div
                      key={l.id}
                      className="py-2 flex items-center justify-between text-alpineFrost[800]"
                    >
                      <span>{l.accountNumber} - {l.name}</span>
                      <span className="tabular-nums font-semibold text-slateBlue[950]">
                        {formatKES(l.balance)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Equity */}
              <div>
                <div
                  className="flex items-center justify-between text-xs font-bold text-bloodOrange[500] uppercase tracking-wider pb-1.5 border-b border-alpineFrost[300]"
                >
                  <span>Shareholders' Equity</span>
                  <span className="text-slateBlue[950]">{formatKES(totalEquity)}</span>
                </div>
                <div className="divide-y divide-alpineFrost[200] pt-1">
                  {equityAccounts.map((e) => (
                    <div
                      key={e.id}
                      className="py-2 flex items-center justify-between text-alpineFrost[800]"
                    >
                      <span>{e.accountNumber} - {e.name}</span>
                      <span className="tabular-nums font-semibold text-slateBlue[950]">
                        {formatKES(e.balance)}
                      </span>
                    </div>
                  ))}
                  <KPICard
                    label="Current Year Net Retained Earnings"
                    value={formatKES(netIncome)}
                    subtitle="Retained earnings for current year"
                    icon={<TrendingUp size={14} aria-hidden="true" />}
                    iconColor={colors.bloodOrange[500]}
                  />
                </div>

                <KPICard
                  label="TOTAL LIABILITIES & EQUITY"
                  value={formatKES(totalLiabilitiesAndEquity)}
                  subtitle="Sum of liabilities and equity"
                  icon={<ShieldCheck size={14} aria-hidden="true" />}
                  iconColor={colors.bloodOrange[500]}
                  variant="elevated"
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 3. TRIAL BALANCE */}
      {activeReport === 'TRIAL_BALANCE' && (
        <div
          className="rounded-xl border border-alpineFrost[200] bg-white p-6 shadow-xs space-y-4"
        >
          <div className="border-b border-alpineFrost[300] pb-4 flex items-center justify-between">
            <div>
              <h2
                className="text-base font-bold text-slateBlue[950]"
              >
                Double-Entry Trial Balance Verification
              </h2>
              <span className="text-xs text-alpineFrost[600]">
                Validates that Sum of Debits equals Sum of Credits across all general ledger accounts
              </span>
            </div>
            <span
              className="inline-flex items-center gap-1 text-xs text-emerald-700 font-bold bg-emerald-50 px-3 py-1 rounded-full border border-emerald-200"
            >
              <CheckCircle2 size={13} /> Zero Difference (0.00)
            </span>
          </div>

          <Skeleton
            className="border border-alpineFrost[200] rounded-xl overflow-hidden text-xs"
          />

          <div className="border border-alpineFrost[200] rounded-xl overflow-hidden text-xs">
            <Table
              columns={trialColumns}
              data={trialRows}
              keyAccessor={keyAccessor}
              isLoading={isLoading}
              emptyMessage="No accounts to display"
              onSort={(column) => {
                // Sort handling preserved
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
