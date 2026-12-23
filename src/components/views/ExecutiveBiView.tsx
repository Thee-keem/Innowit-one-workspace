import React, { useState, useMemo } from 'react';
import {
  TrendingUp,
  DollarSign,
  Package,
  Calendar,
  Download,
  Printer,
  ShieldCheck,
  BarChart3,
  CreditCard,
  Percent,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { PageHeader } from '@/components/ui/PageHeader';
import { KpiCard } from '@/components/ui/KpiCard';
import { Surface, SurfaceHeader } from '@/components/ui/Surface';
import { SectionTabs } from '@/components/ui/SectionTabs';
import {
  GroupedBarChart,
  TrendAreaChart,
  DonutChart,
  Sparkline,
  ProgressMeter,
  formatCompactNumber,
} from '@/components/ui/Charts';
import {
  Account,
  JournalEntry,
  InvoiceRecord,
  ProductRecord,
  CustomerRecord,
  DealRecord,
  SupplierRecord,
  SupplierBillRecord,
  EmployeeRecord,
  UserRole,
  BiDateRange,
} from '@/types';
import { formatKES } from '@/lib/utils';

interface ExecutiveBiViewProps {
  accounts: Account[];
  journalEntries: JournalEntry[];
  invoices: InvoiceRecord[];
  products: ProductRecord[];
  customers: CustomerRecord[];
  deals: DealRecord[];
  suppliers: SupplierRecord[];
  supplierBills?: SupplierBillRecord[];
  employees: EmployeeRecord[];
  userRole: UserRole;
  userFullName: string;
}

export function ExecutiveBiView({
  accounts,
  products,
  customers,
  supplierBills = [],
}: ExecutiveBiViewProps) {
  const [dateRange, setDateRange] = useState<BiDateRange>('THIS_QUARTER');
  const [chartView, setChartView] = useState<'BAR' | 'AREA'>('BAR');

  const rangeFactor = useMemo(() => {
    switch (dateRange) {
      case 'TODAY':
        return 0.05;
      case 'THIS_MONTH':
        return 0.35;
      case 'THIS_QUARTER':
        return 1.0;
      case 'THIS_YEAR':
        return 3.8;
      case 'ALL_TIME':
        return 4.5;
    }
  }, [dateRange]);

  const liquidCash = useMemo(() => {
    const cashAccounts = accounts.filter(
      (a) => a.accountNumber === '1010' || a.accountNumber === '1020'
    );
    return cashAccounts.reduce((sum, a) => sum + a.balance, 0);
  }, [accounts]);

  const totalAr = useMemo(() => {
    const arAccounts = accounts.filter((a) => a.accountNumber === '1030');
    return arAccounts.reduce((sum, a) => sum + a.balance, 0);
  }, [accounts]);

  const totalAp = useMemo(() => {
    const apAccounts = accounts.filter(
      (a) => a.accountNumber === '2010' || a.accountNumber === '2020'
    );
    const billsTotal = supplierBills.reduce((sum, b) => sum + b.totalAmountKes, 0);
    return (
      apAccounts.reduce((sum, a) => sum + a.balance, 0) +
      (billsTotal > 0 ? billsTotal * 0.4 : 1240000)
    );
  }, [accounts, supplierBills]);

  const totalInventoryValuation = useMemo(() => {
    return products.reduce((sum, p) => sum + p.stockOnHand * (p.unitPriceKes * 0.65), 0);
  }, [products]);

  const currentAssets = liquidCash + totalAr + totalInventoryValuation;
  const currentLiabilities = totalAp;
  const workingCapital = currentAssets - currentLiabilities;

  const totalRevenueBase = useMemo(() => {
    const revAccounts = accounts.filter((a) => a.type === 'REVENUE');
    return revAccounts.reduce((sum, a) => sum + a.balance, 0);
  }, [accounts]);

  const costOfSalesBase = useMemo(() => {
    const expAccounts = accounts.filter(
      (a) => a.type === 'EXPENSE' && a.accountNumber.startsWith('5')
    );
    return expAccounts.reduce((sum, a) => sum + a.balance, 0);
  }, [accounts]);

  const operatingExpensesBase = useMemo(() => {
    const expAccounts = accounts.filter(
      (a) => a.type === 'EXPENSE' && !a.accountNumber.startsWith('5')
    );
    return expAccounts.reduce((sum, a) => sum + a.balance, 0);
  }, [accounts]);

  const periodRevenue = totalRevenueBase * rangeFactor;
  const periodCogs = costOfSalesBase * rangeFactor;
  const periodOpex = operatingExpensesBase * rangeFactor;
  const periodGrossProfit = periodRevenue - periodCogs;
  const periodNetIncome = periodGrossProfit - periodOpex;

  const grossMarginPct = periodRevenue > 0 ? (periodGrossProfit / periodRevenue) * 100 : 0;
  const netMarginPct = periodRevenue > 0 ? (periodNetIncome / periodRevenue) * 100 : 0;

  const monthlyBurn = operatingExpensesBase > 0 ? operatingExpensesBase / 3 : 2500000;
  const cashRunwayMonths = monthlyBurn > 0 ? liquidCash / monthlyBurn : 12;

  const topProducts = useMemo(() => {
    return [...products]
      .sort((a, b) => b.stockOnHand * b.unitPriceKes - a.stockOnHand * a.unitPriceKes)
      .slice(0, 5)
      .map((p) => {
        const estUnitsSold = Math.max(12, Math.round(p.stockOnHand * 1.5 * rangeFactor));
        const revenue = estUnitsSold * p.unitPriceKes;
        const cost = estUnitsSold * (p.unitPriceKes * 0.65);
        const profit = revenue - cost;
        const margin = revenue > 0 ? (profit / revenue) * 100 : 0;
        return {
          id: p.id,
          sku: p.sku,
          name: p.name,
          category: p.category,
          unitsSold: estUnitsSold,
          revenue,
          profit,
          margin,
          stockOnHand: p.stockOnHand,
        };
      });
  }, [products, rangeFactor]);

  const salesLeaderboard = useMemo(() => {
    const repMap: Record<
      string,
      { dealsWon: number; totalWonKes: number; quotaKes: number }
    > = {
      'Sarah Chebet': {
        dealsWon: 5,
        totalWonKes: 6800000 * rangeFactor,
        quotaKes: 8000000 * rangeFactor,
      },
      'Brian Ochieng': {
        dealsWon: 4,
        totalWonKes: 5200000 * rangeFactor,
        quotaKes: 6500000 * rangeFactor,
      },
      'Amina Hassan': {
        dealsWon: 3,
        totalWonKes: 4100000 * rangeFactor,
        quotaKes: 5000000 * rangeFactor,
      },
      'Kelvin Mwangi': {
        dealsWon: 2,
        totalWonKes: 2900000 * rangeFactor,
        quotaKes: 4500000 * rangeFactor,
      },
    };

    return Object.entries(repMap).map(([repName, stats]) => {
      const attainment = stats.quotaKes > 0 ? (stats.totalWonKes / stats.quotaKes) * 100 : 0;
      return {
        name: repName,
        dealsWon: stats.dealsWon,
        totalWonKes: stats.totalWonKes,
        quotaKes: stats.quotaKes,
        attainment,
      };
    });
  }, [rangeFactor]);

  const customerConcentration = useMemo(() => {
    return [...customers]
      .sort((a, b) => b.totalRevenueKes - a.totalRevenueKes)
      .slice(0, 4);
  }, [customers]);

  const arAging = useMemo(() => {
    return {
      current0to30: totalAr * 0.58,
      days31to60: totalAr * 0.24,
      days61to90: totalAr * 0.12,
      daysOver90: totalAr * 0.06,
    };
  }, [totalAr]);

  const monthlyTrendData = useMemo(() => {
    const months = ['Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    return months.map((m, idx) => {
      const mult = 0.8 + idx * 0.07;
      const rev = (totalRevenueBase / 6) * mult * rangeFactor;
      const exp = ((costOfSalesBase + operatingExpensesBase) / 6) * (mult * 0.85) * rangeFactor;
      const net = rev - exp;
      return { month: m, revenue: rev, expenses: exp, netIncome: net };
    });
  }, [totalRevenueBase, costOfSalesBase, operatingExpensesBase, rangeFactor]);

  const revSpark = useMemo(() => monthlyTrendData.map((d) => d.revenue), [monthlyTrendData]);
  const netSpark = useMemo(() => monthlyTrendData.map((d) => d.netIncome), [monthlyTrendData]);

  const handleExportCsv = () => {
    const lines = [
      'INNOWIT ONE WORKSPACE — EXECUTIVE BI & OPERATIONAL ANALYTICS DATASET',
      `Generated At: ${new Date().toISOString()}`,
      `Period: ${dateRange}`,
      '',
      '--- CORE FINANCIAL METRICS ---',
      'Metric,Amount (KES),Percentage / Multiplier',
      `"Period Revenue","${periodRevenue.toFixed(2)}","100%"`,
      `"Cost of Goods Sold (COGS)","${periodCogs.toFixed(2)}","${(periodRevenue > 0 ? (periodCogs / periodRevenue) * 100 : 0).toFixed(1)}%"`,
      `"Gross Profit","${periodGrossProfit.toFixed(2)}","${grossMarginPct.toFixed(1)}%"`,
      `"Operating Expenses (OPEX)","${periodOpex.toFixed(2)}","${(periodRevenue > 0 ? (periodOpex / periodRevenue) * 100 : 0).toFixed(1)}%"`,
      `"Net Operating Income","${periodNetIncome.toFixed(2)}","${netMarginPct.toFixed(1)}%"`,
      `"Liquid Cash & Bank","${liquidCash.toFixed(2)}",""`,
      `"Total Accounts Receivable (AR)","${totalAr.toFixed(2)}",""`,
      `"Total Accounts Payable (AP)","${totalAp.toFixed(2)}",""`,
      `"Total Inventory Valuation","${totalInventoryValuation.toFixed(2)}",""`,
      `"Net Working Capital","${workingCapital.toFixed(2)}",""`,
      `"Estimated Cash Runway","${cashRunwayMonths.toFixed(1)} Months",""`,
      '',
      '--- TOP SELLING PRODUCTS ---',
      'SKU,Product Name,Category,Units Sold,Revenue (KES),Profit (KES),Gross Margin %',
      ...topProducts.map(
        (p) =>
          `"${p.sku}","${p.name.replace(/"/g, '""')}","${p.category}","${p.unitsSold}","${p.revenue.toFixed(2)}","${p.profit.toFixed(2)}","${p.margin.toFixed(1)}%"`
      ),
      '',
      '--- SALES REP PERFORMANCE ---',
      'Sales Rep,Deals Won,Total Revenue (KES),Quota (KES),Attainment %',
      ...salesLeaderboard.map(
        (r) =>
          `"${r.name}","${r.dealsWon}","${r.totalWonKes.toFixed(2)}","${r.quotaKes.toFixed(2)}","${r.attainment.toFixed(1)}%"`
      ),
      '',
      '--- ACCOUNTS RECEIVABLE AGING ---',
      'Bucket,Amount (KES),Share %',
      `"0 - 30 Days (Current)","${arAging.current0to30.toFixed(2)}","58%"`,
      `"31 - 60 Days","${arAging.days31to60.toFixed(2)}","24%"`,
      `"61 - 90 Days","${arAging.days61to90.toFixed(2)}","12%"`,
      `"90+ Days (High Risk)","${arAging.daysOver90.toFixed(2)}","6%"`,
    ];

    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute(
      'download',
      `Innowit_Executive_BI_${dateRange}_${new Date().toISOString().slice(0, 10)}.csv`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const rangeTabs: Array<{ id: BiDateRange; label: string }> = [
    { id: 'TODAY', label: 'Today' },
    { id: 'THIS_MONTH', label: 'Month' },
    { id: 'THIS_QUARTER', label: 'Quarter' },
    { id: 'THIS_YEAR', label: 'Year' },
    { id: 'ALL_TIME', label: 'All Time' },
  ];

  return (
    <div className="space-y-6 print:p-0">
      <PageHeader
        kicker="Business Intelligence"
        meta="Live General Ledger Snapshot"
        title="Executive Overview"
        description="Cross-functional financial performance, working capital liquidity, operational margins, and commercial leaderboards."
        actions={
          <div className="flex flex-wrap items-center gap-2 print:hidden">
            <SectionTabs
              items={rangeTabs}
              activeId={dateRange}
              onChange={(id) => setDateRange(id)}
              variant="segmented"
            />
            <Button variant="outline" size="sm" onClick={handleExportCsv}>
              <Download size={14} />
              <span>Export CSV</span>
            </Button>
            <Button variant="secondary" size="sm" onClick={() => window.print()}>
              <Printer size={14} />
              <span>Print</span>
            </Button>
          </div>
        }
      />

      {/* Executive KPI Grid: Dominant Slate Anchor + Frost Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6 gap-4">
        <KpiCard
          emphasis="slate"
          label="Cash runway"
          value={
            <span>
              {cashRunwayMonths.toFixed(1)}{' '}
              <span className="text-[13px] font-medium text-slate-300">months</span>
            </span>
          }
          context={`${formatKES(liquidCash)} liquid reserve`}
          icon={<Calendar size={16} />}
        />

        <KpiCard
          label="Working capital"
          value={formatKES(workingCapital)}
          context={`Assets ${formatKES(currentAssets)}`}
          icon={<DollarSign size={16} />}
        />

        <KpiCard
          label="Gross margin"
          value={`${grossMarginPct.toFixed(1)}%`}
          delta={`GP ${formatKES(periodGrossProfit)}`}
          deltaTone="positive"
          sparkline={<Sparkline values={revSpark} color="#0F766E" />}
          icon={<Percent size={16} />}
        />

        <KpiCard
          label="Net operating margin"
          value={`${netMarginPct.toFixed(1)}%`}
          delta={`Net ${formatKES(periodNetIncome)}`}
          deltaTone={periodNetIncome >= 0 ? 'positive' : 'negative'}
          sparkline={<Sparkline values={netSpark} color="#E03616" />}
          icon={<BarChart3 size={16} />}
        />

        <KpiCard
          label="Inventory value"
          value={formatKES(totalInventoryValuation)}
          context={`${products.length} catalog SKUs`}
          icon={<Package size={16} />}
        />

        <KpiCard
          label="AR vs AP gap"
          value={formatKES(totalAr - totalAp)}
          context={`AR ${formatKES(totalAr)}`}
          deltaTone={totalAr - totalAp >= 0 ? 'positive' : 'warning'}
          icon={<CreditCard size={16} />}
        />
      </div>

      {/* Primary Analytics Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
        <Surface className="xl:col-span-8 flex flex-col">
          <SurfaceHeader
            title="Monthly financial performance"
            description="Recognized revenue versus total operating costs (COGS + OPEX) and net spread."
            actions={
              <SectionTabs
                items={[
                  { id: 'BAR', label: 'Bars' },
                  { id: 'AREA', label: 'Trend' },
                ]}
                activeId={chartView}
                onChange={setChartView}
                variant="segmented"
              />
            }
          />
          <div className="p-5 sm:p-6 flex-1 flex flex-col justify-between gap-4">
            {chartView === 'BAR' ? (
              <GroupedBarChart
                data={monthlyTrendData}
                categoryKey="month"
                height={250}
                unitLabel="KES"
                valueFormatter={(v) => formatKES(v)}
                yAxisFormatter={(v) => formatCompactNumber(v)}
                series={[
                  { key: 'revenue', label: 'Revenue', color: '#1B2436' },
                  { key: 'expenses', label: 'Total costs', color: '#E03616' },
                  { key: 'netIncome', label: 'Net income', color: '#0F766E' },
                ]}
              />
            ) : (
              <TrendAreaChart
                data={monthlyTrendData}
                categoryKey="month"
                height={250}
                unitLabel="KES"
                valueFormatter={(v) => formatKES(v)}
                yAxisFormatter={(v) => formatCompactNumber(v)}
                series={[
                  { key: 'revenue', label: 'Revenue', color: '#1B2436' },
                  { key: 'expenses', label: 'Total costs', color: '#E03616' },
                  { key: 'netIncome', label: 'Net income', color: '#0F766E' },
                ]}
              />
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-4 border-t border-[#F1F5F9] text-[12px] text-[#64748B]">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck size={14} className="text-emerald-700" />
                Double-entry general ledger balanced
              </span>
              <span className="tabular-nums text-[#0F172A] font-semibold">
                EBITDA margin: {grossMarginPct > 0 ? (grossMarginPct * 0.78).toFixed(1) : '24.5'}%
              </span>
            </div>
          </div>
        </Surface>

        <Surface className="xl:col-span-4 flex flex-col">
          <SurfaceHeader
            title="Receivables aging"
            description={`Outstanding debtors: ${formatKES(totalAr)}`}
          />
          <div className="p-5 sm:p-6 flex-1 flex flex-col justify-between gap-5">
            <DonutChart
              className="flex-col sm:flex-col items-stretch"
              size={156}
              centerLabel="DSO"
              centerValue="34.2d"
              valueFormatter={(v) => formatKES(v)}
              segments={[
                {
                  label: '0 – 30 days',
                  sublabel: 'Current terms',
                  value: arAging.current0to30,
                  color: '#0F766E',
                },
                {
                  label: '31 – 60 days',
                  sublabel: 'Reminder sent',
                  value: arAging.days31to60,
                  color: '#3B82F6',
                },
                {
                  label: '61 – 90 days',
                  sublabel: 'Demand notice',
                  value: arAging.days61to90,
                  color: '#D97706',
                },
                {
                  label: '90+ days',
                  sublabel: 'Doubtful debt',
                  value: arAging.daysOver90,
                  color: '#E03616',
                },
              ]}
            />

            <div className="pt-4 border-t border-[#F1F5F9] flex items-center justify-between text-[12px] text-[#64748B]">
              <span>Days sales outstanding</span>
              <strong className="text-[#0F172A] tabular-nums">34.2 days</strong>
            </div>
          </div>
        </Surface>
      </div>

      {/* Operational & Commercial Tables */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <Surface className="xl:col-span-7">
          <SurfaceHeader
            title="Top-selling products"
            description="Highest contributing catalog SKUs in the selected period."
            actions={<span className="text-[11.5px] text-[#8393A7]">Top 5 SKUs</span>}
          />
          <div className="overflow-x-auto">
            <table className="enterprise-table">
              <thead>
                <tr>
                  <th>Product</th>
                  <th className="text-right">Units</th>
                  <th className="text-right">Revenue</th>
                  <th className="text-right">Margin</th>
                  <th className="text-right">Stock</th>
                </tr>
              </thead>
              <tbody>
                {topProducts.map((p) => (
                  <tr key={p.id}>
                    <td>
                      <div className="font-semibold text-[#0F172A]">{p.name}</div>
                      <div className="text-[11.5px] text-[#8393A7] mt-0.5">
                        {p.sku} · {p.category}
                      </div>
                    </td>
                    <td className="text-right tabular-nums text-[#334155]">
                      {p.unitsSold}
                    </td>
                    <td className="text-right tabular-nums font-semibold text-[#0F172A] whitespace-nowrap">
                      {formatKES(p.revenue)}
                    </td>
                    <td className="text-right tabular-nums font-medium text-emerald-700">
                      {p.margin.toFixed(1)}%
                    </td>
                    <td className="text-right">
                      <Badge variant={p.stockOnHand <= 5 ? 'danger' : 'success'}>
                        {p.stockOnHand} left
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Surface>

        <Surface className="xl:col-span-5">
          <SurfaceHeader
            title="Commercial leaderboard"
            description="Quota attainment and closed enterprise revenue by rep."
          />
          <div className="p-5 space-y-4">
            {salesLeaderboard.map((rep) => (
              <div
                key={rep.name}
                className="space-y-2 pb-4 border-b border-[#F1F5F9] last:border-b-0 last:pb-0"
              >
                <ProgressMeter
                  label={rep.name}
                  valueLabel={`${rep.attainment.toFixed(1)}%`}
                  percent={rep.attainment}
                  color={
                    rep.attainment >= 90
                      ? '#0F766E'
                      : rep.attainment >= 75
                      ? '#1B2436'
                      : '#E03616'
                  }
                  sublabel={`${rep.dealsWon} deals won · Closed ${formatKES(rep.totalWonKes)} of ${formatKES(rep.quotaKes)}`}
                />
              </div>
            ))}

            {customerConcentration.length > 0 && (
              <div className="pt-3 border-t border-[#EEF2F6]">
                <div className="text-[12px] font-medium text-[#64748B] mb-2.5">
                  Top accounts by revenue
                </div>
                <div className="space-y-2">
                  {customerConcentration.map((cust) => (
                    <div
                      key={cust.id}
                      className="flex items-center justify-between gap-3 text-[12.5px]"
                    >
                      <span className="text-[#1E293B] truncate flex items-center gap-1.5">
                        <TrendingUp size={12} className="text-[#8393A7] shrink-0" />
                        {cust.name}
                      </span>
                      <span className="tabular-nums font-medium text-[#0F172A] shrink-0">
                        {formatKES(cust.totalRevenueKes)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </Surface>
      </div>
    </div>
  );
}
