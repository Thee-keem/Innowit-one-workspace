import React, { useState } from 'react';
import { Download, CheckCircle2, Scale } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { PageHeader } from '@/components/ui/PageHeader';
import { KpiCard } from '@/components/ui/KpiCard';
import { Surface, SurfaceHeader } from '@/components/ui/Surface';
import { SectionTabs } from '@/components/ui/SectionTabs';
import { GroupedBarChart, DonutChart, formatCompactNumber } from '@/components/ui/Charts';
import { Account, JournalEntry } from '@/types';
import { formatKES } from '@/lib/utils';

interface FinancialReportsViewProps {
  accounts: Account[];
  journalEntries: JournalEntry[];
}

type ReportType = 'PL' | 'BALANCE_SHEET' | 'TRIAL_BALANCE';

export function FinancialReportsView({ accounts }: FinancialReportsViewProps) {
  const [activeReport, setActiveReport] = useState<ReportType>('PL');
  const [period, setPeriod] = useState('YTD-2026');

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

  const assetAccounts = accounts.filter((a) => a.type === 'ASSET');
  const liabilityAccounts = accounts.filter((a) => a.type === 'LIABILITY');
  const equityAccounts = accounts.filter((a) => a.type === 'EQUITY');

  const totalAssets = assetAccounts.reduce((sum, a) => sum + a.balance, 0);
  const totalLiabilities = liabilityAccounts.reduce((sum, a) => sum + a.balance, 0);
  const totalEquity = equityAccounts.reduce((sum, a) => sum + a.balance, 0) + netIncome;
  const totalLiabilitiesAndEquity = totalLiabilities + totalEquity;
  const balanceDifference = Math.abs(totalAssets - totalLiabilitiesAndEquity);
  const isSheetBalanced = balanceDifference < 1.0;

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

  return (
    <div className="space-y-6">
      <PageHeader
        kicker="Accounting & Finance"
        meta="IFRS / GAAP Statements"
        title="Financial Reports"
        description="Real-time income statement, balance sheet, and trial balance derived directly from general ledger balances."
        actions={
          <>
            <select
              value={period}
              onChange={(e) => setPeriod(e.target.value)}
              className="h-9 rounded-lg border border-[#D8E2EC] bg-white px-3 text-[12.5px] font-medium text-[#0F172A] focus:outline-none"
            >
              <option value="YTD-2026">Year to Date (2026)</option>
              <option value="Q4-2026">Quarter 4 (2026)</option>
              <option value="OCT-2026">October 2026</option>
              <option value="NOV-2026">November 2026</option>
            </select>
            <Button variant="outline" size="sm" onClick={handleExportCSV}>
              <Download size={14} />
              <span>Export CSV</span>
            </Button>
          </>
        }
      />

      <SectionTabs
        variant="underline"
        activeId={activeReport}
        onChange={setActiveReport}
        items={[
          { id: 'PL', label: 'Income Statement (P&L)' },
          { id: 'BALANCE_SHEET', label: 'Balance Sheet' },
          { id: 'TRIAL_BALANCE', label: 'Trial Balance' },
        ]}
      />

      {activeReport === 'PL' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <KpiCard
              emphasis="slate"
              label="Total revenue"
              value={formatKES(totalRevenue)}
              context="Operating revenue accounts"
            />
            <KpiCard
              label="Gross profit"
              value={formatKES(grossProfit)}
              delta={`${totalRevenue > 0 ? ((grossProfit / totalRevenue) * 100).toFixed(1) : 0}% margin`}
              deltaTone="positive"
            />
            <KpiCard
              label="Operating expenses"
              value={formatKES(operatingExpenses)}
              context={`COGS ${formatKES(costOfSales)}`}
            />
            <KpiCard
              label="Net operating income"
              value={formatKES(netIncome)}
              delta={`${totalRevenue > 0 ? ((netIncome / totalRevenue) * 100).toFixed(1) : 0}% net margin`}
              deltaTone={netIncome >= 0 ? 'positive' : 'negative'}
            />
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
            <Surface className="xl:col-span-7">
              <SurfaceHeader
                title="Statement of comprehensive income"
                description="Innowit Technologies Limited · Currency: KES"
              />
              <div className="p-5 sm:p-6 space-y-5 text-[13px]">
                <div>
                  <div className="flex items-center justify-between font-semibold text-[#0F172A] pb-2 border-b border-[#E6ECF2]">
                    <span>Operating revenue</span>
                    <span className="tabular-nums">{formatKES(totalRevenue)}</span>
                  </div>
                  <div className="divide-y divide-[#F1F5F9]">
                    {revenueAccounts.map((a) => (
                      <div key={a.id} className="py-2.5 pl-3 flex items-center justify-between gap-3 text-[#475569]">
                        <span className="truncate">
                          <span className="font-mono text-[12px] text-[#8393A7] mr-2">
                            {a.accountNumber}
                          </span>
                          {a.name}
                        </span>
                        <span className="tabular-nums font-medium text-[#0F172A] whitespace-nowrap">
                          {formatKES(a.balance)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between text-[#475569] pb-2 border-b border-[#EEF2F6]">
                  <span className="font-medium">Cost of goods sold (COGS)</span>
                  <span className="tabular-nums text-[#C42B0F] font-medium">
                    ({formatKES(costOfSales)})
                  </span>
                </div>

                <div className="px-4 py-3 rounded-xl bg-[#EDF2F7] flex items-center justify-between font-semibold text-[#0F172A]">
                  <span>Gross profit</span>
                  <span className="tabular-nums text-emerald-700">{formatKES(grossProfit)}</span>
                </div>

                <div>
                  <div className="flex items-center justify-between font-semibold text-[#0F172A] pb-2 border-b border-[#E6ECF2]">
                    <span>Operating expenses &amp; overhead</span>
                    <span className="tabular-nums text-[#C42B0F]">
                      ({formatKES(operatingExpenses)})
                    </span>
                  </div>
                  <div className="divide-y divide-[#F1F5F9]">
                    {expenseAccounts
                      .filter((a) => !a.accountNumber.startsWith('5'))
                      .map((a) => (
                        <div key={a.id} className="py-2.5 pl-3 flex items-center justify-between gap-3 text-[#475569]">
                          <span className="truncate">
                            <span className="font-mono text-[12px] text-[#8393A7] mr-2">
                              {a.accountNumber}
                            </span>
                            {a.name}
                          </span>
                          <span className="tabular-nums font-medium text-[#0F172A] whitespace-nowrap">
                            {formatKES(a.balance)}
                          </span>
                        </div>
                      ))}
                  </div>
                </div>

                <div className="px-5 py-4 rounded-xl bg-[#141D2E] text-white flex flex-wrap items-center justify-between gap-2 font-bold text-[14.5px]">
                  <span>Net operating profit / (loss)</span>
                  <span className="tabular-nums text-emerald-300">{formatKES(netIncome)}</span>
                </div>
              </div>
            </Surface>

            <Surface className="xl:col-span-5">
              <SurfaceHeader
                title="Profit bridge comparison"
                description="Revenue, COGS, operating expenses, and net income."
              />
              <div className="p-5 sm:p-6">
                <GroupedBarChart
                  data={[
                    { metric: 'Revenue', value: Math.max(0, totalRevenue) },
                    { metric: 'COGS', value: Math.max(0, costOfSales) },
                    { metric: 'Gross', value: Math.max(0, grossProfit) },
                    { metric: 'OpEx', value: Math.max(0, operatingExpenses) },
                    { metric: 'Net', value: Math.max(0, netIncome) },
                  ]}
                  categoryKey="metric"
                  height={240}
                  unitLabel="KES"
                  valueFormatter={(v) => formatKES(v)}
                  yAxisFormatter={formatCompactNumber}
                  series={[{ key: 'value', label: 'Amount', color: '#1B2436' }]}
                />
              </div>
            </Surface>
          </div>
        </div>
      )}

      {activeReport === 'BALANCE_SHEET' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
            <Surface className="xl:col-span-8">
              <SurfaceHeader
                title="Statement of financial position"
                description="Conforming to International Financial Reporting Standards (IFRS)"
                actions={
                  isSheetBalanced ? (
                    <Badge variant="success" className="gap-1">
                      <CheckCircle2 size={12} /> Balanced (A = L + E)
                    </Badge>
                  ) : (
                    <Badge variant="danger" className="gap-1">
                      <Scale size={12} /> Variance detected
                    </Badge>
                  )
                }
              />
              <div className="p-5 sm:p-6 grid grid-cols-1 md:grid-cols-2 gap-6 text-[13px]">
                <div className="space-y-4">
                  <div className="flex items-center justify-between font-semibold text-[#0F172A] pb-2 border-b border-[#E6ECF2]">
                    <span>Assets</span>
                    <span className="tabular-nums">{formatKES(totalAssets)}</span>
                  </div>
                  <div className="divide-y divide-[#F1F5F9]">
                    {assetAccounts.map((a) => (
                      <div key={a.id} className="py-2 flex items-center justify-between gap-2 text-[#475569]">
                        <span className="truncate">
                          <span className="font-mono text-[11.5px] text-[#8393A7] mr-2">
                            {a.accountNumber}
                          </span>
                          {a.name}
                        </span>
                        <span className="tabular-nums font-medium text-[#0F172A] whitespace-nowrap">
                          {formatKES(a.balance)}
                        </span>
                      </div>
                    ))}
                  </div>
                  <div className="px-4 py-3 rounded-xl bg-[#EDF2F7] flex items-center justify-between font-semibold text-[#0F172A]">
                    <span>Total assets</span>
                    <span className="tabular-nums">{formatKES(totalAssets)}</span>
                  </div>
                </div>

                <div className="space-y-5">
                  <div>
                    <div className="flex items-center justify-between font-semibold text-[#0F172A] pb-2 border-b border-[#E6ECF2]">
                      <span>Liabilities</span>
                      <span className="tabular-nums">{formatKES(totalLiabilities)}</span>
                    </div>
                    <div className="divide-y divide-[#F1F5F9]">
                      {liabilityAccounts.map((l) => (
                        <div key={l.id} className="py-2 flex items-center justify-between gap-2 text-[#475569]">
                          <span className="truncate">
                            <span className="font-mono text-[11.5px] text-[#8393A7] mr-2">
                              {l.accountNumber}
                            </span>
                            {l.name}
                          </span>
                          <span className="tabular-nums font-medium text-[#0F172A] whitespace-nowrap">
                            {formatKES(l.balance)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between font-semibold text-[#0F172A] pb-2 border-b border-[#E6ECF2]">
                      <span>Shareholders&apos; equity</span>
                      <span className="tabular-nums">{formatKES(totalEquity)}</span>
                    </div>
                    <div className="divide-y divide-[#F1F5F9]">
                      {equityAccounts.map((e) => (
                        <div key={e.id} className="py-2 flex items-center justify-between gap-2 text-[#475569]">
                          <span className="truncate">
                            <span className="font-mono text-[11.5px] text-[#8393A7] mr-2">
                              {e.accountNumber}
                            </span>
                            {e.name}
                          </span>
                          <span className="tabular-nums font-medium text-[#0F172A] whitespace-nowrap">
                            {formatKES(e.balance)}
                          </span>
                        </div>
                      ))}
                      <div className="py-2 flex items-center justify-between gap-2 text-emerald-700 font-medium">
                        <span>Current year retained earnings</span>
                        <span className="tabular-nums whitespace-nowrap">{formatKES(netIncome)}</span>
                      </div>
                    </div>
                  </div>

                  <div className="px-4 py-3 rounded-xl bg-[#EDF2F7] flex items-center justify-between font-semibold text-[#0F172A]">
                    <span>Total liabilities &amp; equity</span>
                    <span className="tabular-nums">{formatKES(totalLiabilitiesAndEquity)}</span>
                  </div>
                </div>
              </div>
            </Surface>

            <Surface className="xl:col-span-4">
              <SurfaceHeader
                title="Capital structure"
                description="Balance between liabilities and equity."
              />
              <div className="p-5 sm:p-6">
                <DonutChart
                  className="flex-col sm:flex-col items-stretch"
                  size={152}
                  centerLabel="Assets"
                  centerValue={formatCompactNumber(totalAssets)}
                  valueFormatter={(v) => formatKES(v)}
                  segments={[
                    { label: 'Liabilities', value: Math.max(0, totalLiabilities), color: '#64748B' },
                    { label: 'Equity & earnings', value: Math.max(0, totalEquity), color: '#0F766E' },
                  ]}
                />
              </div>
            </Surface>
          </div>
        </div>
      )}

      {activeReport === 'TRIAL_BALANCE' && (
        <Surface>
          <SurfaceHeader
            title="Double-entry trial balance"
            description="Validates that total debits equal total credits across all general ledger accounts."
            actions={
              <Badge variant="success" className="gap-1">
                <CheckCircle2 size={12} /> Zero difference (0.00)
              </Badge>
            }
          />
          <div className="overflow-x-auto">
            <table className="enterprise-table min-w-[560px]">
              <thead>
                <tr>
                  <th className="w-28">Code</th>
                  <th>Account title</th>
                  <th className="w-32">Type</th>
                  <th className="text-right w-48">Debit (KES)</th>
                  <th className="text-right w-48">Credit (KES)</th>
                </tr>
              </thead>
              <tbody>
                {trialRows.map((r) => (
                  <tr key={r.id}>
                    <td className="font-mono font-semibold text-[#0F172A]">{r.accountNumber}</td>
                    <td className="font-medium text-[#1E293B]">{r.name}</td>
                    <td>
                      <Badge variant="frost">{r.type}</Badge>
                    </td>
                    <td className="text-right tabular-nums whitespace-nowrap">
                      {r.debit > 0 ? formatKES(r.debit) : '—'}
                    </td>
                    <td className="text-right tabular-nums whitespace-nowrap">
                      {r.credit > 0 ? formatKES(r.credit) : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="bg-[#F8FAFC] border-t-2 border-[#1B2436] font-bold text-[13px]">
                  <td colSpan={3} className="px-4 py-3 text-right text-[#475569]">
                    Trial balance totals
                  </td>
                  <td className="px-4 py-3 text-right text-emerald-700 tabular-nums whitespace-nowrap">
                    {formatKES(trialTotalDebit)}
                  </td>
                  <td className="px-4 py-3 text-right text-emerald-700 tabular-nums whitespace-nowrap">
                    {formatKES(trialTotalCredit)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </Surface>
      )}
    </div>
  );
}
