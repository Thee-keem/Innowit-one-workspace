/**
 * Innowit One Workspace — Executive report model
 *
 * Single normalized representation of the Executive BI dashboard data that both
 * the PDF renderer (`pdf.ts`) and the CSV renderer (`csv.ts`) consume. Keeping one
 * model guarantees the two artefacts can never disagree about figures, labels or
 * the active period filter.
 *
 * Nothing in this module invents data: every value is passed in from the live view.
 */

import type { BiDateRange } from '@/types';

// ============================================================================
// Structural types
// ============================================================================

export type ReportAlign = 'left' | 'center' | 'right';

export type ReportBarColor = 'teal' | 'orange' | 'green' | 'dark' | 'amber' | 'red' | 'slate';

export interface ReportColumn {
  key: string;
  label: string;
  align: ReportAlign;
  /** Relative width weight; absolute widths are derived from the printable width. */
  width: number;
}

export interface ReportRow {
  cells: string[];
  isTotal?: boolean;
}

export interface ReportTable {
  id: string;
  /** Human label such as "Table 1". */
  label: string;
  title: string;
  subtitle?: string;
  columns: ReportColumn[];
  rows: ReportRow[];
  totalsRow?: ReportRow;
  emptyMessage: string;
}

export interface ReportBar {
  label: string;
  /** Raw numeric value, used for bar scaling only. */
  value: number;
  /** Pre-formatted value text rendered next to the bar and reused by consumers. */
  display: string;
  color: ReportBarColor;
}

export interface ReportChartGroup {
  label: string;
  bars: ReportBar[];
}

export interface ReportChart {
  id: string;
  /** Human label such as "Figure 1". */
  label: string;
  title: string;
  subtitle?: string;
  groups: ReportChartGroup[];
  footnote?: string;
  emptyMessage: string;
}

export type ReportBlock =
  | { kind: 'table'; table: ReportTable }
  | { kind: 'chart'; chart: ReportChart };

export interface ExecutiveReportModel {
  title: string;
  subtitle: string;
  organizationName: string;
  organizationPin: string;
  currency: string;
  periodKey: BiDateRange;
  /** "This Quarter" */
  periodLabel: string;
  /** "01 Oct 2026 to 10 Dec 2026" */
  periodWindowLabel: string;
  periodFromIso: string;
  periodToIso: string;
  generatedAtIso: string;
  generatedAtDisplay: string;
  preparedFor: string;
  preparedRole: string;
  dataScope: string[];
  note?: string;
  blocks: ReportBlock[];
  /** True when there is enough live data for a meaningful export. */
  hasData: boolean;
  /** Reason shown to the operator when `hasData` is false. */
  emptyReason?: string;
}

// ============================================================================
// Deterministic formatting helpers (no locale dependence, stable across runtimes)
// ============================================================================

const MONTH_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

function isFiniteNumber(value: number): boolean {
  return typeof value === 'number' && Number.isFinite(value);
}

/** `1234567.891` -> `1234567.89`.
 *
 * Amounts are stored ungrouped in the model so the CSV stays machine-numeric
 * (`1234567.89`, not the text `1,234,567.89`). The PDF renderer adds thousands
 * grouping at draw time as a pure presentation transform.
 */
export function formatAmount(value: number): string {
  if (!isFiniteNumber(value)) return '0.00';
  return value.toFixed(2);
}

/** `12345` -> `12345` (ungrouped, so CSV cells stay numeric). */
export function formatQuantity(value: number): string {
  if (!isFiniteNumber(value)) return '0';
  return String(Math.round(value));
}

/** `12.3456` -> `12.3%`. */
export function formatPercent(value: number, digits = 1): string {
  if (!isFiniteNumber(value)) return '0.0%';
  return `${value.toFixed(digits)}%`;
}

/** Safe percentage-of-base helper. Returns `null` when the base is not usable. */
export function percentOf(value: number, base: number): number | null {
  if (!isFiniteNumber(value) || !isFiniteNumber(base) || base === 0) return null;
  return (value / base) * 100;
}

function pad2(value: number): string {
  return value < 10 ? `0${value}` : String(value);
}

/** `2026-12-10` */
export function formatIsoDate(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

/** `2026-12-10 14:32:07` */
export function formatIsoDateTime(date: Date): string {
  return `${formatIsoDate(date)} ${pad2(date.getHours())}:${pad2(date.getMinutes())}:${pad2(
    date.getSeconds()
  )}`;
}

/** `10 Dec 2026 14:32` */
export function formatDateTime(date: Date): string {
  return `${pad2(date.getDate())} ${MONTH_NAMES[date.getMonth()]} ${date.getFullYear()} ${pad2(
    date.getHours()
  )}:${pad2(date.getMinutes())}`;
}

/** `10 Dec 2026` */
export function formatDateDisplay(date: Date): string {
  return `${pad2(date.getDate())} ${MONTH_NAMES[date.getMonth()]} ${date.getFullYear()}`;
}

/** Compact PDF timestamp `D:YYYYMMDDHHmmSS+HH'mm'`. */
export function toPdfDate(date: Date): string {
  const offsetMinutes = -date.getTimezoneOffset();
  const sign = offsetMinutes >= 0 ? '+' : '-';
  const abs = Math.abs(offsetMinutes);
  return `D:${date.getFullYear()}${pad2(date.getMonth() + 1)}${pad2(date.getDate())}${pad2(
    date.getHours()
  )}${pad2(date.getMinutes())}${pad2(date.getSeconds())}${sign}${pad2(
    Math.floor(abs / 60)
  )}'${pad2(abs % 60)}'`;
}

export interface PeriodDefinition {
  label: string;
  windowLabel: string;
  fromIso: string;
  toIso: string;
}

/**
 * Resolve the active period filter into a human label and a concrete date window.
 * All Time has no bounded start, so the earliest recorded period is reported honestly.
 */
export function periodDefinition(period: BiDateRange, at: Date): PeriodDefinition {
  const toIso = formatIsoDate(at);
  const year = at.getFullYear();
  switch (period) {
    case 'TODAY':
      return {
        label: 'Today',
        windowLabel: formatDateDisplay(at),
        fromIso: toIso,
        toIso,
      };
    case 'THIS_MONTH': {
      const from = new Date(year, at.getMonth(), 1);
      return {
        label: 'This Month',
        windowLabel: `${formatDateDisplay(from)} to ${formatDateDisplay(at)}`,
        fromIso: formatIsoDate(from),
        toIso,
      };
    }
    case 'THIS_QUARTER': {
      const quarterStartMonth = Math.floor(at.getMonth() / 3) * 3;
      const from = new Date(year, quarterStartMonth, 1);
      return {
        label: 'This Quarter',
        windowLabel: `${formatDateDisplay(from)} to ${formatDateDisplay(at)}`,
        fromIso: formatIsoDate(from),
        toIso,
      };
    }
    case 'THIS_YEAR': {
      const from = new Date(year, 0, 1);
      return {
        label: 'This Year',
        windowLabel: `${formatDateDisplay(from)} to ${formatDateDisplay(at)}`,
        fromIso: formatIsoDate(from),
        toIso,
      };
    }
    case 'ALL_TIME':
    default:
      return {
        label: 'All Time',
        windowLabel: `Earliest recorded period to ${formatDateDisplay(at)}`,
        fromIso: 'EARLIEST_RECORDED',
        toIso,
      };
  }
}

// ============================================================================
// Input shape (mirrors exactly what ExecutiveBiView computes)
// ============================================================================

export interface ExecutiveReportInput {
  organizationName: string;
  organizationPin: string;
  currency: string;
  periodKey: BiDateRange;
  generatedAt: Date;
  preparedFor: string;
  preparedRole: string;
  metrics: {
    periodRevenue: number;
    periodCogs: number;
    periodGrossProfit: number;
    periodOpex: number;
    periodNetIncome: number;
    grossMarginPct: number;
    netMarginPct: number;
    liquidCash: number;
    totalAr: number;
    totalAp: number;
    totalInventoryValuation: number;
    currentAssets: number;
    currentLiabilities: number;
    workingCapital: number;
    cashRunwayMonths: number;
    monthlyBurn: number;
  };
  monthlyTrend: Array<{ month: string; revenue: number; expenses: number; netIncome: number }>;
  topProducts: Array<{
    sku: string;
    name: string;
    category: string;
    unitsSold: number;
    revenue: number;
    profit: number;
    margin: number;
    stockOnHand: number;
  }>;
  salesLeaderboard: Array<{
    name: string;
    dealsWon: number;
    totalWonKes: number;
    quotaKes: number;
    attainment: number;
  }>;
  arAging: {
    current0to30: number;
    days31to60: number;
    days61to90: number;
    daysOver90: number;
  };
  customerConcentration: Array<{
    name: string;
    companyName?: string;
    totalRevenueKes: number;
    outstandingBalanceKes: number;
    revenueSharePct: number;
  }>;
  dataCounts: {
    accounts: number;
    journalEntries: number;
    invoices: number;
    products: number;
    customers: number;
    deals: number;
    employees: number;
  };
}

// ============================================================================
// Model builder
// ============================================================================

const REPORT_TITLE = 'Innowit One Business Suite';
const REPORT_SUBTITLE = 'Executive Report';

function pctCell(value: number, base: number): string {
  const pct = percentOf(value, base);
  return pct === null ? 'n/a' : formatPercent(pct);
}

function sum(values: number[]): number {
  return values.reduce((acc, value) => (isFiniteNumber(value) ? acc + value : acc), 0);
}

export function buildExecutiveReportModel(input: ExecutiveReportInput): ExecutiveReportModel {
  const { metrics, dataCounts } = input;
  const period = periodDefinition(input.periodKey, input.generatedAt);
  const currency = input.currency || 'KES';

  const arTotal = sum([
    input.arAging.current0to30,
    input.arAging.days31to60,
    input.arAging.days61to90,
    input.arAging.daysOver90,
  ]);

  const hasData =
    dataCounts.accounts > 0 ||
    dataCounts.products > 0 ||
    dataCounts.customers > 0 ||
    dataCounts.invoices > 0 ||
    dataCounts.journalEntries > 0;

  const emptyReason =
    'No ledger, catalogue or customer records are loaded in this session, so there is nothing to export. Seed or load workspace data, then export again.';

  const note =
    metrics.periodRevenue === 0 && hasData
      ? 'No revenue activity is recorded for the selected period. Monetary rows reflect zero movement for that window.'
      : undefined;

  // -------------------------------------------------------------------------
  // Table 1 — Executive KPI summary
  // -------------------------------------------------------------------------
  const kpiTable: ReportTable = {
    id: 'kpi-summary',
    label: 'Table 1',
    title: 'Executive KPI Summary',
    subtitle: `Headline indicators for the active period (${period.label}).`,
    columns: [
      { key: 'indicator', label: 'Indicator', align: 'left', width: 3 },
      { key: 'value', label: 'Value', align: 'right', width: 1.7 },
      { key: 'basis', label: 'Unit / Basis', align: 'left', width: 1.8 },
    ],
    rows: [
      {
        cells: [
          'Period Revenue',
          formatAmount(metrics.periodRevenue),
          `${currency}, active period`,
        ],
      },
      {
        cells: ['Gross Margin', formatPercent(metrics.grossMarginPct), 'Percent of revenue'],
      },
      {
        cells: [
          'Net Operating Margin',
          formatPercent(metrics.netMarginPct),
          'Percent of revenue',
        ],
      },
      {
        cells: [
          'Liquid Cash and Bank',
          formatAmount(metrics.liquidCash),
          `${currency}, balance sheet`,
        ],
      },
      {
        cells: [
          'Net Working Capital',
          formatAmount(metrics.workingCapital),
          `${currency}, assets less liabilities`,
        ],
      },
      {
        cells: [
          'Accounts Receivable',
          formatAmount(metrics.totalAr),
          `${currency}, outstanding`,
        ],
      },
      {
        cells: [
          'Accounts Payable',
          formatAmount(metrics.totalAp),
          `${currency}, outstanding`,
        ],
      },
      {
        cells: [
          'Inventory Valuation',
          formatAmount(metrics.totalInventoryValuation),
          `${currency}, cost basis`,
        ],
      },
      {
        cells: [
          'Monthly Operating Burn',
          formatAmount(metrics.monthlyBurn),
          `${currency} per month`,
        ],
      },
      {
        cells: ['Cash Runway', `${metrics.cashRunwayMonths.toFixed(1)}`, 'Months of cover'],
      },
    ],
    emptyMessage: 'No KPI data available for the selected period.',
  };

  // -------------------------------------------------------------------------
  // Table 2 — Profit and loss summary
  // -------------------------------------------------------------------------
  const plTable: ReportTable = {
    id: 'profit-and-loss',
    label: 'Table 2',
    title: 'Profit and Loss Summary',
    subtitle: `Revenue, cost of sales and operating result for ${period.label}.`,
    columns: [
      { key: 'lineItem', label: 'Line Item', align: 'left', width: 3.4 },
      { key: 'amount', label: `Amount (${currency})`, align: 'right', width: 1.8 },
      { key: 'share', label: '% of Revenue', align: 'right', width: 1.4 },
    ],
    rows: [
      {
        cells: [
          'Period Revenue',
          formatAmount(metrics.periodRevenue),
          pctCell(metrics.periodRevenue, metrics.periodRevenue),
        ],
      },
      {
        cells: [
          'Cost of Goods Sold',
          formatAmount(metrics.periodCogs),
          pctCell(metrics.periodCogs, metrics.periodRevenue),
        ],
      },
      {
        cells: [
          'Gross Profit',
          formatAmount(metrics.periodGrossProfit),
          pctCell(metrics.periodGrossProfit, metrics.periodRevenue),
        ],
      },
      {
        cells: [
          'Operating Expenses',
          formatAmount(metrics.periodOpex),
          pctCell(metrics.periodOpex, metrics.periodRevenue),
        ],
      },
    ],
    totalsRow: {
      cells: [
        'Net Operating Result',
        formatAmount(metrics.periodNetIncome),
        pctCell(metrics.periodNetIncome, metrics.periodRevenue),
      ],
      isTotal: true,
    },
    emptyMessage: 'No profit and loss activity recorded for the selected period.',
  };

  // -------------------------------------------------------------------------
  // Figure 1 — Monthly financial performance (vector bars)
  // -------------------------------------------------------------------------
  const monthlyChart: ReportChart = {
    id: 'monthly-performance-chart',
    label: 'Figure 1',
    title: 'Monthly Financial Performance',
    subtitle: 'Revenue against total costs, with the resulting net movement.',
    groups: input.monthlyTrend.map((month) => ({
      label: month.month,
      bars: [
        {
          label: 'Revenue',
          value: month.revenue,
          display: formatAmount(month.revenue),
          color: 'teal',
        },
        {
          label: 'Total Costs',
          value: month.expenses,
          display: formatAmount(month.expenses),
          color: 'orange',
        },
        {
          label: 'Net',
          value: month.netIncome,
          display: formatAmount(month.netIncome),
          color: month.netIncome < 0 ? 'red' : 'green',
        },
      ],
    })),
    footnote: 'Bars are scaled to the highest single monthly value in the series.',
    emptyMessage: 'No monthly trend data available for the selected period.',
  };

  // -------------------------------------------------------------------------
  // Table 3 — Monthly financial trend (detail)
  // -------------------------------------------------------------------------
  const monthlyTable: ReportTable = {
    id: 'monthly-trend',
    label: 'Table 3',
    title: 'Monthly Financial Trend (Detail)',
    subtitle: 'Period-weighted revenue, expenses and net movement by month.',
    columns: [
      { key: 'month', label: 'Month', align: 'left', width: 1.1 },
      { key: 'revenue', label: `Revenue (${currency})`, align: 'right', width: 2 },
      { key: 'expenses', label: `Expenses (${currency})`, align: 'right', width: 2 },
      { key: 'netIncome', label: `Net (${currency})`, align: 'right', width: 2 },
      { key: 'margin', label: 'Net %', align: 'right', width: 1.1 },
    ],
    rows: input.monthlyTrend.map((month) => ({
      cells: [
        month.month,
        formatAmount(month.revenue),
        formatAmount(month.expenses),
        formatAmount(month.netIncome),
        pctCell(month.netIncome, month.revenue),
      ],
    })),
    totalsRow: {
      cells: [
        'Total',
        formatAmount(sum(input.monthlyTrend.map((m) => m.revenue))),
        formatAmount(sum(input.monthlyTrend.map((m) => m.expenses))),
        formatAmount(sum(input.monthlyTrend.map((m) => m.netIncome))),
        pctCell(
          sum(input.monthlyTrend.map((m) => m.netIncome)),
          sum(input.monthlyTrend.map((m) => m.revenue))
        ),
      ],
      isTotal: true,
    },
    emptyMessage: 'No monthly trend data available for the selected period.',
  };

  // -------------------------------------------------------------------------
  // Table 4 — Top selling products
  // -------------------------------------------------------------------------
  const productTotals = {
    units: sum(input.topProducts.map((p) => p.unitsSold)),
    revenue: sum(input.topProducts.map((p) => p.revenue)),
    profit: sum(input.topProducts.map((p) => p.profit)),
  };

  const productsTable: ReportTable = {
    id: 'top-products',
    label: 'Table 4',
    title: 'Top Selling Products',
    subtitle: 'Highest contributing SKUs in the current operating cycle.',
    columns: [
      { key: 'sku', label: 'SKU', align: 'left', width: 1.2 },
      { key: 'product', label: 'Product', align: 'left', width: 3.1 },
      { key: 'units', label: 'Units', align: 'right', width: 0.9 },
      { key: 'revenue', label: `Revenue (${currency})`, align: 'right', width: 1.6 },
      { key: 'profit', label: `Profit (${currency})`, align: 'right', width: 1.6 },
      { key: 'margin', label: 'Margin', align: 'right', width: 0.9 },
      { key: 'stock', label: 'On Hand', align: 'right', width: 0.9 },
    ],
    rows: input.topProducts.map((product) => ({
      cells: [
        product.sku,
        product.category ? `${product.name} (${product.category})` : product.name,
        formatQuantity(product.unitsSold),
        formatAmount(product.revenue),
        formatAmount(product.profit),
        formatPercent(product.margin),
        formatQuantity(product.stockOnHand),
      ],
    })),
    totalsRow:
      input.topProducts.length > 0
        ? {
            cells: [
              'Total',
              `${input.topProducts.length} SKUs`,
              formatQuantity(productTotals.units),
              formatAmount(productTotals.revenue),
              formatAmount(productTotals.profit),
              pctCell(productTotals.profit, productTotals.revenue),
              '',
            ],
            isTotal: true,
          }
        : undefined,
    emptyMessage: 'No products are loaded in the catalogue.',
  };

  // -------------------------------------------------------------------------
  // Table 5 — Sales team leaderboard
  // -------------------------------------------------------------------------
  const leaderboardTotals = {
    deals: sum(input.salesLeaderboard.map((rep) => rep.dealsWon)),
    revenue: sum(input.salesLeaderboard.map((rep) => rep.totalWonKes)),
    quota: sum(input.salesLeaderboard.map((rep) => rep.quotaKes)),
  };

  const leaderboardTable: ReportTable = {
    id: 'sales-leaderboard',
    label: 'Table 5',
    title: 'Commercial Sales Team Leaderboard',
    subtitle: 'Quota attainment and closed revenue by sales executive.',
    columns: [
      { key: 'rep', label: 'Sales Executive', align: 'left', width: 2.6 },
      { key: 'deals', label: 'Deals Won', align: 'right', width: 1 },
      { key: 'revenue', label: `Revenue Closed (${currency})`, align: 'right', width: 2 },
      { key: 'quota', label: `Target Quota (${currency})`, align: 'right', width: 2 },
      { key: 'attainment', label: 'Attainment', align: 'right', width: 1.2 },
    ],
    rows: input.salesLeaderboard.map((rep) => ({
      cells: [
        rep.name,
        formatQuantity(rep.dealsWon),
        formatAmount(rep.totalWonKes),
        formatAmount(rep.quotaKes),
        formatPercent(rep.attainment),
      ],
    })),
    totalsRow:
      input.salesLeaderboard.length > 0
        ? {
            cells: [
              'Total',
              formatQuantity(leaderboardTotals.deals),
              formatAmount(leaderboardTotals.revenue),
              formatAmount(leaderboardTotals.quota),
              pctCell(leaderboardTotals.revenue, leaderboardTotals.quota),
            ],
            isTotal: true,
          }
        : undefined,
    emptyMessage: 'No sales executives are loaded in this session.',
  };

  // -------------------------------------------------------------------------
  // Figure 2 — Accounts receivable aging (vector bars)
  // -------------------------------------------------------------------------
  const agingChart: ReportChart = {
    id: 'ar-aging-chart',
    label: 'Figure 2',
    title: 'Accounts Receivable Aging',
    subtitle: `Outstanding debtor exposure of ${formatAmount(metrics.totalAr)} ${currency}.`,
    groups: [
      {
        label: '0-30 days',
        bars: [
          {
            label: 'Current',
            value: input.arAging.current0to30,
            display: formatAmount(input.arAging.current0to30),
            color: 'green',
          },
        ],
      },
      {
        label: '31-60 days',
        bars: [
          {
            label: 'Aging',
            value: input.arAging.days31to60,
            display: formatAmount(input.arAging.days31to60),
            color: 'teal',
          },
        ],
      },
      {
        label: '61-90 days',
        bars: [
          {
            label: 'Late',
            value: input.arAging.days61to90,
            display: formatAmount(input.arAging.days61to90),
            color: 'amber',
          },
        ],
      },
      {
        label: '90+ days',
        bars: [
          {
            label: 'High risk',
            value: input.arAging.daysOver90,
            display: formatAmount(input.arAging.daysOver90),
            color: 'red',
          },
        ],
      },
    ],
    footnote: 'Bars are scaled to the largest aging bucket.',
    emptyMessage: 'No accounts receivable balance recorded.',
  };

  // -------------------------------------------------------------------------
  // Table 6 — AR aging detail
  // -------------------------------------------------------------------------
  const agingTable: ReportTable = {
    id: 'ar-aging',
    label: 'Table 6',
    title: 'Accounts Receivable Aging (Detail)',
    subtitle: 'Bucket distribution of outstanding invoices.',
    columns: [
      { key: 'bucket', label: 'Bucket', align: 'left', width: 3 },
      { key: 'amount', label: `Amount (${currency})`, align: 'right', width: 1.8 },
      { key: 'share', label: 'Share of AR', align: 'right', width: 1.4 },
    ],
    rows: [
      {
        cells: [
          '0 - 30 Days (Current)',
          formatAmount(input.arAging.current0to30),
          pctCell(input.arAging.current0to30, arTotal),
        ],
      },
      {
        cells: [
          '31 - 60 Days',
          formatAmount(input.arAging.days31to60),
          pctCell(input.arAging.days31to60, arTotal),
        ],
      },
      {
        cells: [
          '61 - 90 Days',
          formatAmount(input.arAging.days61to90),
          pctCell(input.arAging.days61to90, arTotal),
        ],
      },
      {
        cells: [
          '90+ Days (High Risk)',
          formatAmount(input.arAging.daysOver90),
          pctCell(input.arAging.daysOver90, arTotal),
        ],
      },
    ],
    totalsRow: {
      cells: [
        'Total Outstanding',
        formatAmount(arTotal),
        pctCell(arTotal, arTotal),
      ],
      isTotal: true,
    },
    emptyMessage: 'No accounts receivable balance recorded.',
  };

  // -------------------------------------------------------------------------
  // Table 7 — Customer concentration
  // -------------------------------------------------------------------------
  const concentrationTotals = {
    revenue: sum(input.customerConcentration.map((customer) => customer.totalRevenueKes)),
    outstanding: sum(
      input.customerConcentration.map((customer) => customer.outstandingBalanceKes)
    ),
  };

  const concentrationTable: ReportTable = {
    id: 'customer-concentration',
    label: 'Table 7',
    title: 'Customer Concentration',
    subtitle: 'Top accounts by lifetime revenue contribution.',
    columns: [
      { key: 'customer', label: 'Customer', align: 'left', width: 3.2 },
      { key: 'revenue', label: `Revenue (${currency})`, align: 'right', width: 1.8 },
      { key: 'outstanding', label: `Outstanding (${currency})`, align: 'right', width: 1.8 },
      { key: 'share', label: 'Share', align: 'right', width: 1.1 },
    ],
    rows: input.customerConcentration.map((customer) => ({
      cells: [
        customer.companyName && customer.companyName !== customer.name
          ? `${customer.name} (${customer.companyName})`
          : customer.name,
        formatAmount(customer.totalRevenueKes),
        formatAmount(customer.outstandingBalanceKes),
        formatPercent(customer.revenueSharePct),
      ],
    })),
    totalsRow:
      input.customerConcentration.length > 0
        ? {
            cells: [
              'Total',
              formatAmount(concentrationTotals.revenue),
              formatAmount(concentrationTotals.outstanding),
              '',
            ],
            isTotal: true,
          }
        : undefined,
    emptyMessage: 'No customer records are loaded in this session.',
  };

  const dataScope = [
    `${formatQuantity(dataCounts.accounts)} ledger accounts`,
    `${formatQuantity(dataCounts.journalEntries)} journal entries`,
    `${formatQuantity(dataCounts.invoices)} invoices`,
    `${formatQuantity(dataCounts.products)} catalogue products`,
    `${formatQuantity(dataCounts.customers)} customers`,
    `${formatQuantity(dataCounts.deals)} CRM deals`,
    `${formatQuantity(dataCounts.employees)} employees`,
  ];

  return {
    title: `${REPORT_TITLE} - ${REPORT_SUBTITLE}`,
    subtitle:
      'Cross-functional financial position, working capital, operating performance and commercial analytics.',
    organizationName: input.organizationName,
    organizationPin: input.organizationPin,
    currency,
    periodKey: input.periodKey,
    periodLabel: period.label,
    periodWindowLabel: period.windowLabel,
    periodFromIso: period.fromIso,
    periodToIso: period.toIso,
    generatedAtIso: formatIsoDateTime(input.generatedAt),
    generatedAtDisplay: formatDateTime(input.generatedAt),
    preparedFor: input.preparedFor || 'Workspace user',
    preparedRole: input.preparedRole || 'Unknown role',
    dataScope,
    note,
    blocks: [
      { kind: 'table', table: kpiTable },
      { kind: 'table', table: plTable },
      { kind: 'chart', chart: monthlyChart },
      { kind: 'table', table: monthlyTable },
      { kind: 'table', table: productsTable },
      { kind: 'table', table: leaderboardTable },
      { kind: 'chart', chart: agingChart },
      { kind: 'table', table: agingTable },
      { kind: 'table', table: concentrationTable },
    ],
    hasData,
    emptyReason: hasData ? undefined : emptyReason,
  };
}
