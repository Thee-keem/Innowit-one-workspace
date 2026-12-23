import React, { useState, useEffect, useCallback } from 'react';
import {
  PieChart, Plus, RefreshCw, AlertTriangle, CheckCircle2, Trash2,
  TrendingUp, Wallet,
} from 'lucide-react';
import {
  Button,
  Badge,
  Modal,
  Table,
  KPICard,
  KPICardGrid,
  Tabs,
  Input,
  Select,
  Alert,
  EmptyState,
  Skeleton,
} from '@/components/ui';
import { apiClient, ApiError } from '@/services/api/apiClient';

interface BudgetsViewProps {
  userRole: string;
}

interface FiscalYearOption {
  id: string;
  name: string;
  startDate?: string;
  endDate?: string;
}

interface BudgetLine {
  id?: string;
  accountId: string;
  periodNumber: number;
  amount: string | number;
  costCentreId?: string | null;
}

interface BudgetRow {
  id: string;
  fiscalYearId: string;
  name: string;
  version?: number;
  status: string;
  costCentreId?: string | null;
  notes?: string | null;
  createdBy?: string | null;
  approvedBy?: string | null;
  approvedAt?: string | null;
  createdAt?: string;
  fiscalYear?: { id: string; name: string } | null;
  _count?: { lines: number };
  lines?: BudgetLine[];
}

interface AccountOption {
  id: string;
  accountNumber?: string;
  name: string;
  type?: string;
  isActive?: boolean;
}

interface VarianceRow {
  accountId: string;
  accountNumber: string;
  name: string;
  type: string;
  budget: string;
  actual: string;
  variance: string;
  utilisationPercent: string | null;
}

interface FormLine {
  key: string;
  accountId: string;
  periodNumber: number;
  amount: string;
}

// Mirrors server authorize() for budget create/approve mutations.
const MUTATION_ROLES = ['SUPER_ADMIN', 'ADMIN', 'FINANCE_MANAGER'];

const MONTH_LABELS = [
  'M1 · Jul', 'M2 · Aug', 'M3 · Sep', 'M4 · Oct', 'M5 · Nov', 'M6 · Dec',
  'M7 · Jan', 'M8 · Feb', 'M9 · Mar', 'M10 · Apr', 'M11 · May', 'M12 · Jun',
];

function newLineKey(): string {
  return `ln_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

function formatMoney(value: string | number | null | undefined): string {
  const n = Number(value ?? 0);
  if (!Number.isFinite(n)) return '0.00';
  return n.toLocaleString('en-KE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export function BudgetsView({ userRole }: BudgetsViewProps) {
  const [activeTab, setActiveTab] = useState<'budgets' | 'variance'>('budgets');

  const [fiscalYears, setFiscalYears] = useState<FiscalYearOption[]>([]);
  const [fiscalYearsLoading, setFiscalYearsLoading] = useState(true);
  const [fiscalYearsError, setFiscalYearsError] = useState<string | null>(null);
  const [selectedFiscalYearId, setSelectedFiscalYearId] = useState<string>('');

  const [budgets, setBudgets] = useState<BudgetRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [varianceRows, setVarianceRows] = useState<VarianceRow[]>([]);
  const [varianceMeta, setVarianceMeta] = useState<{ name?: string; fiscalYear?: string; status?: string } | null>(null);
  const [varianceLoading, setVarianceLoading] = useState(false);
  const [varianceError, setVarianceError] = useState<string | null>(null);

  const [selectedBudget, setSelectedBudget] = useState<BudgetRow | null>(null);
  const [approveTarget, setApproveTarget] = useState<BudgetRow | null>(null);
  const [approvingId, setApprovingId] = useState<string | null>(null);

  // Create modal state
  const [showCreate, setShowCreate] = useState(false);
  const [accounts, setAccounts] = useState<AccountOption[]>([]);
  const [accountsLoading, setAccountsLoading] = useState(false);
  const [accountsError, setAccountsError] = useState<string | null>(null);
  const [formName, setFormName] = useState('');
  const [formFiscalYearId, setFormFiscalYearId] = useState('');
  const [formCostCentreId, setFormCostCentreId] = useState('');
  const [formNotes, setFormNotes] = useState('');
  const [formLines, setFormLines] = useState<FormLine[]>([]);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const canMutate = MUTATION_ROLES.includes(userRole);

  // --- Fiscal years ---
  const fetchFiscalYears = useCallback(async () => {
    setFiscalYearsLoading(true);
    setFiscalYearsError(null);
    try {
      const result = await apiClient.getFiscalYears();
      const years: FiscalYearOption[] = result.data || [];
      setFiscalYears(years);
      setSelectedFiscalYearId(prev => prev || years[0]?.id || '');
      setFormFiscalYearId(prev => prev || years[0]?.id || '');
    } catch (err) {
      setFiscalYearsError(err instanceof ApiError ? err.message : 'Failed to load fiscal years');
    } finally {
      setFiscalYearsLoading(false);
    }
  }, []);

  useEffect(() => { fetchFiscalYears(); }, [fetchFiscalYears]);

  // --- Budget list ---
  const fetchBudgets = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = selectedFiscalYearId ? { fiscalYearId: selectedFiscalYearId } : undefined;
      const result = await apiClient.getBudgets(params);
      setBudgets(result.data || []);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load budgets');
    } finally {
      setLoading(false);
    }
  }, [selectedFiscalYearId]);

  useEffect(() => { fetchBudgets(); }, [fetchBudgets]);

  // --- Variance ---
  const fetchVariance = useCallback(async () => {
    setVarianceLoading(true);
    setVarianceError(null);
    setVarianceMeta(null);
    setVarianceRows([]);
    try {
      const params = selectedFiscalYearId ? { fiscalYearId: selectedFiscalYearId } : undefined;
      const result = await apiClient.getBudgetVariance(params);
      const payload = result.data;
      let rows: VarianceRow[] = [];
      let meta: { name?: string; fiscalYear?: string; status?: string } | null = null;
      if (Array.isArray(payload)) {
        rows = payload;
      } else if (payload && Array.isArray(payload.rows)) {
        rows = payload.rows;
        const b = payload.budget;
        if (b) meta = { name: b.name, fiscalYear: b.fiscalYear, status: b.status };
      }
      setVarianceRows(rows);
      setVarianceMeta(meta);
    } catch (err) {
      setVarianceError(err instanceof ApiError ? err.message : 'Failed to load budget variance');
    } finally {
      setVarianceLoading(false);
    }
  }, [selectedFiscalYearId]);

  useEffect(() => {
    if (activeTab === 'variance') fetchVariance();
  }, [activeTab, fetchVariance]);

  // --- Accounts for the create form ---
  const fetchAccounts = useCallback(async () => {
    setAccountsLoading(true);
    setAccountsError(null);
    try {
      const result = await apiClient.getAccounts({ limit: 500 });
      setAccounts(result.data || []);
    } catch (err) {
      setAccountsError(err instanceof ApiError ? err.message : 'Failed to load chart of accounts');
    } finally {
      setAccountsLoading(false);
    }
  }, []);

  const openCreateModal = () => {
    setFormName('');
    setFormFiscalYearId(selectedFiscalYearId || fiscalYears[0]?.id || '');
    setFormCostCentreId('');
    setFormNotes('');
    setFormLines([{ key: newLineKey(), accountId: '', periodNumber: 1, amount: '' }]);
    setFormError(null);
    setShowCreate(true);
    if (accounts.length === 0) fetchAccounts();
  };

  const addFormLine = () => {
    setFormLines(prev => [...prev, { key: newLineKey(), accountId: '', periodNumber: 1, amount: '' }]);
  };

  const updateFormLine = (key: string, patch: Partial<FormLine>) => {
    setFormLines(prev => prev.map(l => (l.key === key ? { ...l, ...patch } : l)));
  };

  const removeFormLine = (key: string) => {
    setFormLines(prev => (prev.length <= 1 ? prev : prev.filter(l => l.key !== key)));
  };

  const validateForm = (): string | null => {
    if (!formName.trim()) return 'Budget name is required.';
    if (!formFiscalYearId) return 'A fiscal year must be selected.';
    if (formLines.length === 0) return 'At least one budget line is required.';
    const seen = new Set<string>();
    for (let i = 0; i < formLines.length; i++) {
      const line = formLines[i];
      if (!line.accountId) return `Line ${i + 1}: select an account.`;
      if (!Number.isInteger(line.periodNumber) || line.periodNumber < 1 || line.periodNumber > 12) {
        return `Line ${i + 1}: period must be between 1 and 12.`;
      }
      const amountNum = Number(line.amount);
      if (!line.amount.trim() || !Number.isFinite(amountNum) || amountNum <= 0) {
        return `Line ${i + 1}: amount must be a positive number.`;
      }
      const dupeKey = `${line.accountId}::${line.periodNumber}`;
      if (seen.has(dupeKey)) {
        return `Line ${i + 1}: duplicate account/period combination.`;
      }
      seen.add(dupeKey);
    }
    return null;
  };

  const handleCreate = async () => {
    const validationError = validateForm();
    if (validationError) {
      setFormError(validationError);
      return;
    }
    setSubmitting(true);
    setFormError(null);
    setError(null);
    try {
      await apiClient.createBudget({
        fiscalYearId: formFiscalYearId,
        name: formName.trim(),
        costCentreId: formCostCentreId.trim() || undefined,
        notes: formNotes.trim() || undefined,
        lines: formLines.map(l => ({
          accountId: l.accountId,
          periodNumber: l.periodNumber,
          amount: l.amount,
        })),
      });
      setSuccessMsg('Budget created successfully.');
      setShowCreate(false);
      await fetchBudgets();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Failed to create budget');
    } finally {
      setSubmitting(false);
    }
  };

  const handleApprove = async (budget: BudgetRow) => {
    setApprovingId(budget.id);
    setError(null);
    try {
      await apiClient.approveBudget(budget.id, {});
      setSuccessMsg(`Budget "${budget.name}" approved.`);
      setApproveTarget(null);
      await fetchBudgets();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to approve budget');
    } finally {
      setApprovingId(null);
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'APPROVED': return <Badge variant="success">Approved</Badge>;
      case 'PENDING_APPROVAL': return <Badge variant="warning">Pending Approval</Badge>;
      case 'ARCHIVED': return <Badge variant="neutral">Archived</Badge>;
      case 'DRAFT': return <Badge variant="neutral">Draft</Badge>;
      default: return <Badge variant="neutral">{status}</Badge>;
    }
  };

  const totalBudgetValue = budgets.reduce((sum, b) => {
    const lineTotal = (b.lines || []).reduce((s, l) => s + Number(l.amount || 0), 0);
    return sum + lineTotal;
  }, 0);

  const variancePercent = (row: VarianceRow): string => {
    const budget = Number(row.budget);
    const variance = Number(row.variance);
    if (!Number.isFinite(budget) || budget === 0 || !Number.isFinite(variance)) return '—';
    return `${(variance / budget * 100).toFixed(1)}%`;
  };

  const varianceColor = (row: VarianceRow): string => {
    const v = Number(row.variance);
    if (!Number.isFinite(v)) return 'text-[#64748B]';
    // For expense accounts, actual > budget (positive variance) is overspend.
    if (row.type === 'REVENUE') return v >= 0 ? 'text-[#047857]' : 'text-[#B91C1C]';
    return v > 0 ? 'text-[#B91C1C]' : 'text-[#047857]';
  };

  // Budget table columns
  const budgetColumns = React.useMemo<import('@/components/ui').Column<BudgetRow>[]>(() => [
    {
      key: 'name',
      header: 'Budget Name',
      accessor: (row) => (
        <div>
          <div className="font-semibold text-[#0F172A]">{row.name}</div>
          {row.costCentreId && <div className="text-[10px] text-[#64748B] font-mono">CC: {row.costCentreId}</div>}
        </div>
      ),
      minWidth: '200px',
    },
    {
      key: 'fiscalYear',
      header: 'Fiscal Year',
      accessor: (row) => row.fiscalYear?.name || '—',
      minWidth: '150px',
    },
    {
      key: 'version',
      header: 'Version',
      accessor: (row) => `v${row.version ?? 1}`,
      align: 'center',
      className: 'font-mono text-[#64748B]',
      width: '80px',
    },
    {
      key: 'lines',
      header: 'Lines',
      accessor: (row) => String(row._count?.lines ?? (row.lines?.length ?? 0)),
      align: 'center',
      className: 'font-mono text-[#64748B]',
      width: '70px',
    },
    {
      key: 'status',
      header: 'Status',
      accessor: (row) => getStatusBadge(row.status),
      align: 'center',
      width: '140px',
    },
    {
      key: 'total',
      header: 'Total Budget',
      accessor: (row) => {
        const lineTotal = (row.lines || []).reduce((s, l) => s + Number(l.amount || 0), 0);
        return row.lines && row.lines.length > 0 ? formatMoney(lineTotal) : '—';
      },
      align: 'right',
      className: 'font-mono font-bold text-[#0F172A]',
      minWidth: '140px',
    },
    {
      key: 'actions',
      header: 'Actions',
      accessor: (row) => {
        const canApprove = canMutate && (row.status === 'DRAFT' || row.status === 'PENDING_APPROVAL');
        return (
          <div className="flex items-center justify-end gap-1">
            <Button
              variant="outline"
              size="sm"
              className="text-xs"
              onClick={() => setSelectedBudget(row)}
            >
              View
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="text-xs"
              onClick={() => setActiveTab('variance')}
            >
              Variance
            </Button>
            {canApprove && (
              <Button
                variant="primary"
                size="sm"
                className="text-xs"
                disabled={approvingId === row.id}
                onClick={() => setApproveTarget(row)}
              >
                {approvingId === row.id ? 'Approving…' : 'Approve'}
              </Button>
            )}
          </div>
        );
      },
      align: 'right',
      minWidth: '200px',
    },
  ], [canMutate, approvingId]);

  // Variance table columns
  const varianceColumns = React.useMemo<import('@/components/ui').Column<VarianceRow>[]>(() => [
    {
      key: 'account',
      header: 'Account',
      accessor: (row) => (
        <div>
          <div className="font-semibold text-[#0F172A]">{row.name}</div>
          <div className="text-[10px] text-[#64748B] font-mono">{row.accountNumber}</div>
        </div>
      ),
      minWidth: '200px',
    },
    {
      key: 'type',
      header: 'Type',
      accessor: (row) => <Badge variant="frost">{row.type}</Badge>,
      align: 'center',
      width: '100px',
    },
    {
      key: 'budget',
      header: 'Budget',
      accessor: (row) => formatMoney(row.budget),
      align: 'right',
      className: 'font-mono text-[#64748B]',
      minWidth: '120px',
    },
    {
      key: 'actual',
      header: 'Actual',
      accessor: (row) => formatMoney(row.actual),
      align: 'right',
      className: 'font-mono text-[#0F172A]',
      minWidth: '120px',
    },
    {
      key: 'variance',
      header: 'Variance',
      accessor: 'variance',
      align: 'right',
      minWidth: '120px',
      render: (value: unknown, row: VarianceRow) => (
        <span className={`font-mono font-bold tabular-nums ${varianceColor(row)}`}>{formatMoney(row.variance)}</span>
      ),
    },
    {
      key: 'variancePct',
      header: 'Variance %',
      accessor: 'variance',
      align: 'right',
      width: '100px',
      render: (value: unknown, row: VarianceRow) => (
        <span className={`font-mono tabular-nums ${varianceColor(row)}`}>{variancePercent(row)}</span>
      ),
    },
  ], []);

  // KPI Cards for summary
  const summaryCards = React.useMemo(() => [
    {
      label: 'Total Budgets',
      value: budgets.length,
      icon: <PieChart size={14} />,
      iconColor: '#00B3C8',
    },
    {
      label: 'Aggregate Total',
      value: formatMoney(totalBudgetValue),
      icon: <Wallet size={14} />,
      iconColor: '#00B3C8',
    },
    {
      label: 'Fiscal Years',
      value: fiscalYears.length,
      icon: <TrendingUp size={14} />,
      iconColor: '#00B3C8',
    },
    {
      label: 'Active Tab',
      value: activeTab === 'budgets' ? 'Budgets' : 'Variance',
      icon: <TrendingUp size={14} />,
      iconColor: '#00B3C8',
    },
  ], [budgets.length, totalBudgetValue, fiscalYears.length, activeTab]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-[#D8E2EC] pb-5">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-xl font-bold tracking-tight text-[#0F172A] flex items-center gap-2.5">
              <PieChart className="text-[#00B3C8]" size={22} />
              Budgets &amp; Variance
            </h1>
            <Badge variant="teal">Planning</Badge>
          </div>
          <p className="mt-1 text-xs text-[#64748B]">Fiscal-year budgets, approval workflow, and budget-vs-actual variance analysis.</p>
        </div>
        <div className="flex items-center gap-2.5">
          <Button variant="outline" size="sm" onClick={() => (activeTab === 'budgets' ? fetchBudgets() : fetchVariance())} className="flex items-center gap-1.5 text-xs">
            <RefreshCw size={14} /> Refresh
          </Button>
          {canMutate && (
            <Button variant="primary" size="sm" className="flex items-center gap-1.5 text-xs" onClick={openCreateModal}>
              <Plus size={14} /> New Budget
            </Button>
          )}
        </div>
      </div>

      {/* Summary KPI Cards */}
      <KPICardGrid cards={summaryCards} columns={4} gap={4} />

      {/* Alerts */}
      {error && (
        <Alert
          variant="danger"
          title="Error"
          description={error}
          dismissible
          onDismiss={() => setError(null)}
          action={
            <Button variant="outline" size="sm" onClick={() => (activeTab === 'budgets' ? fetchBudgets() : fetchVariance())}>
              Retry
            </Button>
          }
        />
      )}
      {successMsg && (
        <Alert
          variant="success"
          title="Success"
          description={successMsg}
          dismissible
          onDismiss={() => setSuccessMsg(null)}
        />
      )}
      {fiscalYearsError && (
        <Alert
          variant="danger"
          title="Fiscal Years Error"
          description={fiscalYearsError}
          dismissible
          onDismiss={() => setFiscalYearsError(null)}
          action={
            <Button variant="outline" size="sm" onClick={fetchFiscalYears}>
              Retry
            </Button>
          }
        />
      )}

      {/* Toolbar: fiscal year + tabs */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-white p-3 rounded-xl border border-[#D8E2EC] shadow-xs">
        <div className="flex items-center gap-2">
          <label className="text-[11px] font-semibold uppercase text-[#64748B]">Fiscal Year</label>
          <Select
            value={selectedFiscalYearId}
            onChange={(e) => setSelectedFiscalYearId(e.target.value as string)}
            disabled={fiscalYearsLoading || fiscalYears.length === 0}
            options={fiscalYears.map(fy => ({ value: fy.id, label: fy.name }))}
            placeholder={fiscalYears.length === 0 ? (fiscalYearsLoading ? 'Loading…' : 'No fiscal years') : 'Select fiscal year…'}
            className="min-w-[180px]"
          />
        </div>
        <Tabs
          tabs={[
            { id: 'budgets', label: 'Budgets' },
            { id: 'variance', label: 'Variance' },
          ]}
          activeTab={activeTab}
          onChange={(tabId: string) => setActiveTab(tabId as 'budgets' | 'variance')}
          variant="pills"
          className="flex gap-1"
        />
      </div>

      {/* ============ BUDGETS TAB ============ */}
      {activeTab === 'budgets' && (
        <div className="rounded-xl border border-[#D8E2EC] bg-white overflow-hidden shadow-xs">
          <Table<BudgetRow>
            columns={budgetColumns}
            data={budgets}
            keyAccessor={(row) => row.id}
            isLoading={loading}
            emptyMessage={selectedFiscalYearId ? 'No budgets found for this fiscal year' : 'No budgets found'}
            emptyIcon={<PieChart size={28} className="text-[#94A3B8]" />}
            showBorders
            stickyHeader
          />
          <div className="border-t border-[#D8E2EC] bg-[#F0F4F8] px-4 py-2.5 text-[11px] text-[#64748B] font-mono flex items-center justify-between">
            <span>Showing {budgets.length} budget{budgets.length === 1 ? '' : 's'}</span>
            {totalBudgetValue > 0 && <span>Aggregate total: {formatMoney(totalBudgetValue)}</span>}
          </div>
        </div>
      )}

      {/* ============ VARIANCE TAB ============ */}
      {activeTab === 'variance' && (
        <div className="rounded-xl border border-[#D8E2EC] bg-white overflow-hidden shadow-xs">
          {varianceMeta && (
            <div className="px-4 py-2.5 border-b border-[#D8E2EC] bg-[#F0F4F8] flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[#64748B]">
              {varianceMeta.name && <span className="font-semibold text-[#0F172A]">{varianceMeta.name}</span>}
              {varianceMeta.fiscalYear && <span>FY: {varianceMeta.fiscalYear}</span>}
              {varianceMeta.status && <span>Status: {varianceMeta.status}</span>}
            </div>
          )}
          <Table<VarianceRow>
            columns={varianceColumns}
            data={varianceRows}
            keyAccessor={(row) => row.accountId}
            isLoading={varianceLoading}
            emptyMessage="No variance data for the selected fiscal year"
            emptyIcon={<TrendingUp size={28} className="text-[#94A3B8]" />}
            showBorders
            stickyHeader
          />
          <div className="border-t border-[#D8E2EC] bg-[#F0F4F8] px-4 py-2.5 text-[11px] text-[#64748B] font-mono">
            {varianceRows.length} account{varianceRows.length === 1 ? '' : 's'} · Budget vs Actual (variance = actual − budget)
          </div>
        </div>
      )}

      {/* ============ VIEW BUDGET MODAL ============ */}
      {selectedBudget && (
        <Modal isOpen={!!selectedBudget} onClose={() => setSelectedBudget(null)}
          title={`Budget: ${selectedBudget.name}`}
          description={selectedBudget.fiscalYear?.name ? `Fiscal Year: ${selectedBudget.fiscalYear.name}` : undefined} maxWidth="xl">
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {[
                { label: 'Status', value: selectedBudget.status },
                { label: 'Version', value: `v${selectedBudget.version ?? 1}` },
                { label: 'Lines', value: String(selectedBudget._count?.lines ?? (selectedBudget.lines?.length ?? 0)) },
                { label: 'Cost Centre', value: selectedBudget.costCentreId || '—' },
                { label: 'Created', value: selectedBudget.createdAt ? new Date(selectedBudget.createdAt).toLocaleDateString() : '—' },
                { label: 'Approved At', value: selectedBudget.approvedAt ? new Date(selectedBudget.approvedAt).toLocaleDateString() : '—' },
              ].map(({ label, value }) => (
                <div key={label} className="p-2.5 rounded-lg bg-[#F0F4F8] border border-[#D8E2EC]">
                  <div className="text-[10px] font-semibold uppercase text-[#64748B]">{label}</div>
                  <div className="font-bold text-[#0F172A] mt-0.5">{value}</div>
                </div>
              ))}
            </div>
            {selectedBudget.notes && (
              <div className="p-3 rounded-lg bg-[#F0F4F8] border border-[#D8E2EC]">
                <div className="text-[10px] font-semibold uppercase text-[#64748B]">Notes</div>
                <div className="text-[#0F172A] mt-1 whitespace-pre-wrap">{selectedBudget.notes}</div>
              </div>
            )}
            <div className="flex justify-end gap-2 pt-2 border-t border-[#D8E2EC]">
              <Button variant="outline" size="sm" onClick={() => setSelectedBudget(null)}>Close</Button>
              {(selectedBudget.status === 'DRAFT' || selectedBudget.status === 'PENDING_APPROVAL') && canMutate && (
                <Button variant="primary" size="sm"
                  onClick={() => { const b = selectedBudget; setSelectedBudget(null); setApproveTarget(b); }}>
                  Approve Budget
                </Button>
              )}
            </div>
          </div>
        </Modal>
      )}

      {/* ============ APPROVE CONFIRMATION MODAL ============ */}
      {approveTarget && (
        <Modal isOpen={!!approveTarget} onClose={() => { if (!approvingId) setApproveTarget(null); }}
          title="Approve Budget"
          description="This action finalises the budget and cannot be undone." maxWidth="md">
          <div className="space-y-4 text-xs">
            <Alert
              variant="warning"
              title={`Approve ${approveTarget.name}`}
              description={`Finalize budget for ${approveTarget.fiscalYear?.name ?? 'this period'}. Segregation of duties applies: the budget creator cannot approve their own budget.`}
            />
            <div className="flex justify-end gap-2 pt-2 border-t border-[#D8E2EC]">
              <Button variant="outline" size="sm" disabled={!!approvingId} onClick={() => setApproveTarget(null)}>Cancel</Button>
              <Button variant="primary" size="sm" isLoading={!!approvingId} onClick={() => handleApprove(approveTarget)}>
                Confirm Approval
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {/* ============ NEW BUDGET MODAL ============ */}
      {showCreate && (
        <Modal isOpen={showCreate} onClose={() => { if (!submitting) setShowCreate(false); }}
          title="New Budget" description="Define a fiscal-year budget with one or more account lines." maxWidth="2xl">
          <div className="space-y-4 text-xs">
            {formError && (
              <Alert variant="danger" description={formError} />
            )}
            {accountsError && (
              <Alert
                variant="danger"
                description={accountsError}
                action={<Button variant="outline" size="sm" onClick={fetchAccounts}>Retry</Button>}
              />
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input
                label="Budget Name"
                required
                value={formName}
                onChange={(e) => setFormName(e.target.value)}
                placeholder="e.g. FY2026 Operating Budget"
              />
              <Select
                label="Fiscal Year"
                required
                value={formFiscalYearId}
                onChange={(e) => setFormFiscalYearId(e.target.value)}
                options={fiscalYears.map(fy => ({ value: fy.id, label: fy.name }))}
                placeholder="Select fiscal year…"
              />
              <Input
                label="Cost Centre (optional)"
                value={formCostCentreId}
                onChange={(e) => setFormCostCentreId(e.target.value)}
                placeholder="Cost centre UUID"
              />
              <Input
                label="Notes (optional)"
                value={formNotes}
                onChange={(e) => setFormNotes(e.target.value)}
                placeholder="Internal note"
              />
            </div>

            {/* Lines editor */}
            <div className="border border-[#D8E2EC] rounded-xl overflow-hidden">
              <div className="flex items-center justify-between bg-[#E8EEF5] px-3 py-2">
                <span className="text-[11px] font-bold uppercase text-[#334155]">Budget Lines</span>
                <Button
                  variant="primary"
                  size="sm"
                  className="text-xs"
                  onClick={addFormLine}
                >
                  <Plus size={12} className="mr-1" /> Add Line
                </Button>
              </div>
              {accountsLoading && (
                <div className="px-3 py-2 text-[11px] text-[#64748B] flex items-center gap-1.5">
                  <RefreshCw size={12} className="animate-spin" /> Loading accounts…
                </div>
              )}
              <div className="divide-y divide-[#D8E2EC]">
                {formLines.map((line, idx) => (
                  <div key={line.key} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center px-3 py-2">
                    <div className="sm:col-span-5">
                      <Select
                        value={line.accountId}
                        onChange={(e) => updateFormLine(line.key, { accountId: e.target.value })}
                        options={accounts.filter(acc => acc.isActive !== false).map(acc => ({
                          value: acc.id,
                          label: acc.accountNumber ? `${acc.accountNumber} — ${acc.name}` : acc.name,
                        }))}
                        placeholder="Select account…"
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <Select
                        value={String(line.periodNumber)}
                        onChange={(e) => updateFormLine(line.key, { periodNumber: Number(e.target.value) })}
                        options={MONTH_LABELS.map((label, i) => ({ value: String(i + 1), label }))}
                        placeholder="Select period…"
                      />
                    </div>
                    <div className="col-span-3">
                      <Input
                        type="text"
                        inputMode="decimal"
                        value={line.amount}
                        onChange={(e) => updateFormLine(line.key, { amount: e.target.value })}
                        placeholder="0.00"
                        className="font-mono text-right"
                      />
                    </div>
                    <div className="col-span-1 flex justify-end">
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={formLines.length <= 1}
                        onClick={() => removeFormLine(line.key)}
                        aria-label={`Remove line ${idx + 1}`}
                      >
                        <Trash2 size={13} />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-[#D8E2EC]">
              <span className="text-[11px] text-[#64748B] flex items-center gap-1">
                <Wallet size={12} /> {formLines.length} line{formLines.length === 1 ? '' : 's'}
              </span>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" disabled={submitting} onClick={() => setShowCreate(false)}>Cancel</Button>
                <Button variant="primary" size="sm" isLoading={submitting} onClick={handleCreate}>Create Budget</Button>
              </div>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}