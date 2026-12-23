import { useState, useEffect, useCallback } from 'react';
import type { ChangeEvent } from 'react';
import {
  Landmark,
  RefreshCw,
  AlertTriangle,
  CheckCircle2,
  Upload,
  FileText,
  Plus,
  Smartphone,
  Wallet,
  Link2,
  Unlink,
  ShieldCheck,
  Scale,
  X,
  ListChecks,
  CircleDollarSign,
  Info,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Modal } from '@/components/ui/Modal';
import { Table, Column } from '@/components/ui/Table';
import { KPICard, KPICardGrid } from '@/components/ui/KPICard';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Alert } from '@/components/ui/Alert';
import { EmptyState } from '@/components/ui/EmptyState';
import { Skeleton } from '@/components/ui/Skeleton';
import { Spinner } from '@/components/ui/Spinner';
import { apiClient, ApiError, getApiBaseUrl } from '@/services/api/apiClient';
import { getAccessToken } from '@/utils/auth';
import { UserRole } from '@/types';
import { colors } from '@/design-tokens';

/**
 * Bank Reconciliation & M-Pesa workspace.
 *
 * IMPORTANT CONTRACT NOTE
 * -----------------------
 * `apiClient` exposes getBankAccounts/createBankAccount correctly, but its
 * getBankStatements/importBankStatement/matchStatementLine/unmatchStatementLine
 * and getMpesaTransactions/initiateMpesaStk methods target routes that do not
 * exist on the server. To keep this view functional without touching shared
 * files, genuine calls are made through the local `apiRequest` helper below
 * against the real `/api/accounting/*` routes.
 *
 * This view never fabricates data. Every rendered record is the result of a
 * resolved API call. No success state is shown before the server responds.
 */

// Base URL resolved dynamically via getApiBaseUrl() at request time.

// Server `authorize(...)` role lists, mirrored in the UI.
const VIEW_ROLES: readonly UserRole[] = ['SUPER_ADMIN', 'ADMIN', 'FINANCE_MANAGER', 'ACCOUNTANT'];
const MANAGE_ROLES: readonly UserRole[] = ['SUPER_ADMIN', 'ADMIN', 'FINANCE_MANAGER'];

// ---------------------------------------------------------------------------
// Types (shapes returned by the accounting routes)
// ---------------------------------------------------------------------------

interface BankAccountDto {
  id: string;
  name: string;
  type: string;
  accountNumber: string | null;
  currency: string;
  provider: string | null;
  mpesaShortcode: string | null;
  openingBalance: string;
  openingDate: string | null;
  isActive: boolean;
  glAccount?: {
    id: string;
    accountNumber: string;
    name: string;
    currentBalance: string;
  };
  _count?: { statements: number; reconciliations: number };
}

interface StatementLineDto {
  id: string;
  lineNumber: number;
  valueDate: string;
  description: string;
  reference: string | null;
  debit: string;
  credit: string;
  balanceAfter: string | null;
  status: string;
  matchedTargetType: string | null;
  matchedTargetId: string | null;
}

interface BankStatementDto {
  id: string;
  bankAccountId: string;
  fileName: string | null;
  fileHash: string;
  format: string;
  statementFrom: string;
  statementTo: string;
  openingBalance: string;
  closingBalance: string;
  lineCount: number;
  importedAt: string;
  lines?: StatementLineDto[];
}

interface ReconciliationDto {
  id: string;
  bankAccountId: string;
  periodStart: string;
  periodEnd: string;
  statementClosingBalance: string;
  glClosingBalance: string;
  difference: string;
  status: string;
  preparedBy: string | null;
  finalizedBy: string | null;
  finalizedAt: string | null;
  createdAt: string;
  bankAccount?: { id: string; name: string };
}

interface MpesaTxnDto {
  id: string;
  transactionType: string;
  mpesaReceiptNumber: string | null;
  phoneNumber: string | null;
  amount: string;
  currency: string;
  status: string;
  resultCode: string | null;
  resultDesc: string | null;
  accountReference: string | null;
  checkoutRequestId: string | null;
  customerPaymentId: string | null;
  createdAt: string;
}

interface ApiList<T> {
  data: T[];
  pagination?: unknown;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function fmtNum(value: string | number | null | undefined): string {
  const n = Number(value ?? 0);
  const safe = Number.isFinite(n) ? n : 0;
  return safe.toLocaleString('en-KE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function fmtMoney(value: string | number | null | undefined, currency = 'KES'): string {
  return `${currency} ${fmtNum(value)}`;
}

function fmtDate(value: string | null | undefined): string {
  if (!value) return '—';
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleDateString();
}

function fmtDateTime(value: string | null | undefined): string {
  if (!value) return '—';
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleString();
}

/**
 * Genuine HTTP request against the accounting API. Mirrors the error envelope
 * used by the server (`{ error, code, details }`) and throws `ApiError` so the
 * UI can surface `.message`/`.code` uniformly.
 */
async function apiRequest<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
  const token = getAccessToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const response = await fetch(`${getApiBaseUrl()}${endpoint}`, { ...options, headers });

  if (!response.ok) {
    const body = await response
      .json()
      .catch(() => ({ error: `Request failed (${response.status})`, code: 'REQUEST_FAILED' }));
    throw new ApiError(
      response.status,
      body.code ?? 'REQUEST_FAILED',
      body.error ?? `HTTP ${response.status}`,
      body.details
    );
  }

  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

function errMessage(err: unknown, fallback: string): string {
  return err instanceof ApiError ? err.message : err instanceof Error ? err.message : fallback;
}

/**
 * The server does not implement manual statement-line match/unmatch routes yet
 * (`POST /accounting/bank-statements/:id/match|unmatch`). A 404 here means the
 * route is absent, not that the line is invalid. Detect it so the UI can say so
 * plainly instead of implying a business-rule failure.
 */
function isMissingRoute(err: unknown): boolean {
  return err instanceof ApiError && err.status === 404;
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

interface BankReconciliationViewProps {
  userRole: UserRole;
}

type Tab = 'reconciliation' | 'mpesa';

interface Notice {
  type: 'success' | 'error';
  text: string;
}

export function BankReconciliationView({ userRole }: BankReconciliationViewProps) {
  const canView = VIEW_ROLES.includes(userRole);
  const canManage = MANAGE_ROLES.includes(userRole);

  const [activeTab, setActiveTab] = useState<Tab>('reconciliation');
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Accounts
  const [accounts, setAccounts] = useState<BankAccountDto[]>([]);
  const [accountsLoading, setAccountsLoading] = useState(true);
  const [selectedAccountId, setSelectedAccountId] = useState<string | null>(null);

  // Statements
  const [statements, setStatements] = useState<BankStatementDto[]>([]);
  const [statementsLoading, setStatementsLoading] = useState(false);
  const [importResult, setImportResult] = useState<BankStatementDto | null>(null);

  // Reconciliations
  const [reconciliations, setReconciliations] = useState<ReconciliationDto[]>([]);
  const [reconciliationsLoading, setReconciliationsLoading] = useState(false);
  const [autoMatchResult, setAutoMatchResult] = useState<{ matched: number; unmatched: number } | null>(null);

  // M-Pesa
  const [mpesaTxns, setMpesaTxns] = useState<MpesaTxnDto[]>([]);
  const [mpesaLoading, setMpesaLoading] = useState(false);

  // Modals / forms
  const [importOpen, setImportOpen] = useState(false);
  const [importForm, setImportForm] = useState({
    fileName: '',
    statementFrom: '',
    statementTo: '',
    openingBalance: '',
    closingBalance: '',
    content: '',
  });

  const [reconOpen, setReconOpen] = useState(false);
  const [reconForm, setReconForm] = useState({
    periodStart: '',
    periodEnd: '',
    statementClosingBalance: '',
  });

  const [finalizeModal, setFinalizeModal] = useState<ReconciliationDto | null>(null);

  const [matchModal, setMatchModal] = useState<StatementLineDto | null>(null);
  const [matchTarget, setMatchTarget] = useState({ paymentId: '', journalId: '' });

  const [stkForm, setStkForm] = useState({ phone: '', amount: '', invoiceId: '', accountRef: '' });
  const [stkResult, setStkResult] = useState<unknown>(null);

  const [linkModal, setLinkModal] = useState<MpesaTxnDto | null>(null);
  const [linkPaymentId, setLinkPaymentId] = useState('');

  const selectedAccount = accounts.find((a) => a.id === selectedAccountId) || null;
  const currency = selectedAccount?.currency || 'KES';

  // -------------------------------------------------------------------------
  // Fetchers
  // -------------------------------------------------------------------------

  const fetchAccounts = useCallback(async () => {
    setAccountsLoading(true);
    setLoadError(null);
    try {
      const res = await apiClient.getBankAccounts({ limit: 200 });
      const list: BankAccountDto[] = res.data || [];
      setAccounts(list);
      setSelectedAccountId((prev) => prev ?? (list.length > 0 ? list[0].id : null));
    } catch (err) {
      setLoadError(errMessage(err, 'Failed to load bank accounts'));
    } finally {
      setAccountsLoading(false);
    }
  }, []);

  const fetchStatements = useCallback(async (bankAccountId: string) => {
    setStatementsLoading(true);
    try {
      const res = await apiRequest<ApiList<BankStatementDto>>(
        `/accounting/bank-statements?bankAccountId=${encodeURIComponent(bankAccountId)}&limit=100`
      );
      setStatements(res.data || []);
    } catch (err) {
      setNotice({ type: 'error', text: errMessage(err, 'Failed to load statements') });
    } finally {
      setStatementsLoading(false);
    }
  }, []);

  const fetchReconciliations = useCallback(async (bankAccountId: string) => {
    setReconciliationsLoading(true);
    try {
      const res = await apiRequest<ApiList<ReconciliationDto>>(
        `/accounting/bank-reconciliation?bankAccountId=${encodeURIComponent(bankAccountId)}&limit=100`
      );
      setReconciliations(res.data || []);
    } catch (err) {
      setNotice({ type: 'error', text: errMessage(err, 'Failed to load reconciliations') });
    } finally {
      setReconciliationsLoading(false);
    }
  }, []);

  const fetchMpesa = useCallback(async () => {
    setMpesaLoading(true);
    try {
      const res = await apiRequest<ApiList<MpesaTxnDto>>('/accounting/mpesa?limit=100');
      setMpesaTxns(res.data || []);
    } catch (err) {
      setNotice({ type: 'error', text: errMessage(err, 'Failed to load M-Pesa transactions') });
    } finally {
      setMpesaLoading(false);
    }
  }, []);

  // -------------------------------------------------------------------------
  // Effects
  // -------------------------------------------------------------------------

  useEffect(() => {
    if (!canView) return;
    fetchAccounts();
    fetchMpesa();
  }, [canView, fetchAccounts, fetchMpesa]);

  useEffect(() => {
    if (!selectedAccountId) {
      setStatements([]);
      setReconciliations([]);
      setImportResult(null);
      setAutoMatchResult(null);
      return;
    }
    fetchStatements(selectedAccountId);
    fetchReconciliations(selectedAccountId);
    setImportResult(null);
    setAutoMatchResult(null);
  }, [selectedAccountId, fetchStatements, fetchReconciliations]);

  const refreshAll = useCallback(() => {
    fetchAccounts();
    fetchMpesa();
    if (selectedAccountId) {
      fetchStatements(selectedAccountId);
      fetchReconciliations(selectedAccountId);
    }
  }, [fetchAccounts, fetchMpesa, fetchStatements, fetchReconciliations, selectedAccountId]);

  // -------------------------------------------------------------------------
  // Actions
  // -------------------------------------------------------------------------

  const openImport = () => {
    setImportForm({
      fileName: '',
      statementFrom: '',
      statementTo: '',
      openingBalance: '',
      closingBalance: '',
      content: '',
    });
    setNotice(null);
    setImportOpen(true);
  };

  const handleImportFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      setImportForm((f) => ({ ...f, fileName: file.name, content: text }));
    } catch {
      setNotice({ type: 'error', text: 'Could not read the selected file' });
    }
  };

  const submitImport = async () => {
    if (!selectedAccountId) {
      setNotice({ type: 'error', text: 'Select a bank account first' });
      return;
    }
    setBusy('import');
    setNotice(null);
    try {
      const res = await apiRequest<{ data: BankStatementDto; message?: string }>(
        '/accounting/bank-statements/import',
        {
          method: 'POST',
          body: JSON.stringify({
            bankAccountId: selectedAccountId,
            fileName: importForm.fileName || null,
            format: 'CSV',
            statementFrom: importForm.statementFrom,
            statementTo: importForm.statementTo,
            openingBalance: importForm.openingBalance || '0',
            closingBalance: importForm.closingBalance || '0',
            content: importForm.content,
          }),
        }
      );
      setImportResult(res.data);
      setImportOpen(false);
      setNotice({ type: 'success', text: res.message || `Imported ${res.data.lineCount} statement lines` });
      await fetchStatements(selectedAccountId);
    } catch (err) {
      if (err instanceof ApiError && err.code === 'DUPLICATE_STATEMENT') {
        setNotice({
          type: 'error',
          text: `Duplicate statement rejected: ${err.message}`,
        });
      } else {
        setNotice({ type: 'error', text: errMessage(err, 'Statement import failed') });
      }
    } finally {
      setBusy(null);
    }
  };

  const submitReconciliation = async () => {
    if (!selectedAccountId) return;
    setBusy('recon-create');
    setNotice(null);
    try {
      const payload: Record<string, string> = {
        bankAccountId: selectedAccountId,
        periodStart: reconForm.periodStart,
        periodEnd: reconForm.periodEnd,
        statementClosingBalance: reconForm.statementClosingBalance || '0',
      };

      await apiRequest<{ data: ReconciliationDto }>('/accounting/bank-reconciliation', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setReconOpen(false);
      setNotice({ type: 'success', text: 'Reconciliation draft created' });
      await fetchReconciliations(selectedAccountId);
    } catch (err) {
      setNotice({ type: 'error', text: errMessage(err, 'Failed to create reconciliation') });
    } finally {
      setBusy(null);
    }
  };

  const runAutoMatch = async (reconId: string) => {
    setBusy(`auto-${reconId}`);
    setNotice(null);
    try {
      const res = await apiRequest<{ data: { matched: number; unmatched: number }; message?: string }>(
        `/accounting/bank-reconciliation/${encodeURIComponent(reconId)}/auto-match`,
        { method: 'POST' }
      );
      setAutoMatchResult(res.data);
      setNotice({
        type: 'success',
        text: res.message || `Auto-matched ${res.data.matched}; ${res.data.unmatched} remain unmatched`,
      });
      if (selectedAccountId) {
        await fetchReconciliations(selectedAccountId);
        await fetchStatements(selectedAccountId);
      }
    } catch (err) {
      setNotice({ type: 'error', text: errMessage(err, 'Auto-match failed') });
    } finally {
      setBusy(null);
    }
  };

  const confirmFinalize = async () => {
    if (!finalizeModal) return;
    const reconId = finalizeModal.id;
    setBusy(`finalize-${reconId}`);
    setNotice(null);
    try {
      await apiRequest<{ data: ReconciliationDto; message?: string }>(
        `/accounting/bank-reconciliation/${encodeURIComponent(reconId)}/finalize`,
        { method: 'POST' }
      );
      setFinalizeModal(null);
      setNotice({ type: 'success', text: 'Reconciliation finalized' });
      if (selectedAccountId) await fetchReconciliations(selectedAccountId);
    } catch (err) {
      setNotice({ type: 'error', text: errMessage(err, 'Failed to finalize reconciliation') });
    } finally {
      setBusy(null);
    }
  };

  const openMatch = (line: StatementLineDto) => {
    setMatchTarget({ paymentId: '', journalId: '' });
    setMatchModal(line);
    setNotice(null);
  };

  const submitMatch = async () => {
    if (!matchModal) return;
    if (!matchTarget.paymentId && !matchTarget.journalId) {
      setNotice({ type: 'error', text: 'Provide a payment ID or a journal ID to match against' });
      return;
    }
    const lineId = matchModal.id;
    setBusy(`match-${lineId}`);
    setNotice(null);
    try {
      const body: Record<string, string> = {};
      if (matchTarget.paymentId) body.paymentId = matchTarget.paymentId;
      if (matchTarget.journalId) body.journalId = matchTarget.journalId;

      await apiRequest<{ data: unknown }>(
        `/accounting/bank-statements/${encodeURIComponent(lineId)}/match`,
        { method: 'POST', body: JSON.stringify(body) }
      );
      setImportResult((prev) =>
        prev
          ? {
              ...prev,
              lines: (prev.lines || []).map((l) =>
                l.id === lineId ? { ...l, status: 'MATCHED' } : l
              ),
            }
          : prev
      );
      setMatchModal(null);
      setNotice({ type: 'success', text: 'Statement line matched' });
    } catch (err) {
      if (isMissingRoute(err)) {
        setNotice({
          type: 'error',
          text: 'Manual line matching is not yet deployed on the server (POST /accounting/bank-statements/:id/match returns 404). Use reconciliation auto-match instead.',
        });
      } else {
        setNotice({ type: 'error', text: errMessage(err, 'Match failed') });
      }
    } finally {
      setBusy(null);
    }
  };

  const unmatchLine = async (lineId: string) => {
    setBusy(`unmatch-${lineId}`);
    setNotice(null);
    try {
      await apiRequest<{ data: unknown }>(
        `/accounting/bank-statements/${encodeURIComponent(lineId)}/unmatch`,
        { method: 'POST' }
      );
      setImportResult((prev) =>
        prev
          ? {
              ...prev,
              lines: (prev.lines || []).map((l) =>
                l.id === lineId ? { ...l, status: 'UNMATCHED', matchedTargetType: null, matchedTargetId: null } : l
              ),
            }
          : prev
      );
      setNotice({ type: 'success', text: 'Statement line unmatched' });
    } catch (err) {
      if (isMissingRoute(err)) {
        setNotice({
          type: 'error',
          text: 'Manual unmatching is not yet deployed on the server (POST /accounting/bank-statements/:id/unmatch returns 404).',
        });
      } else {
        setNotice({ type: 'error', text: errMessage(err, 'Unmatch failed') });
      }
    } finally {
      setBusy(null);
    }
  };

  const submitStk = async () => {
    setBusy('stk');
    setNotice(null);
    setStkResult(null);
    try {
      const res = await apiRequest<{ data: unknown }>('/accounting/mpesa/stk-push', {
        method: 'POST',
        body: JSON.stringify({
          phone: stkForm.phone,
          amount: stkForm.amount,
          ...(stkForm.invoiceId ? { invoiceId: stkForm.invoiceId } : {}),
          ...(stkForm.accountRef ? { accountRef: stkForm.accountRef } : {}),
        }),
      });
      setStkResult(res.data);
      await fetchMpesa();
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) {
        setNotice({
          type: 'error',
          text: 'STK push endpoint is not configured on the server (sandbox). No request was sent to Safaricom.',
        });
      } else {
        setNotice({ type: 'error', text: errMessage(err, 'STK push request failed') });
      }
    } finally {
      setBusy(null);
    }
  };

  const submitLink = async () => {
    if (!linkModal || !linkPaymentId) return;
    const txnId = linkModal.id;
    setBusy(`link-${txnId}`);
    setNotice(null);
    try {
      await apiRequest<{ data: unknown }>(
        `/accounting/mpesa/${encodeURIComponent(txnId)}/link-payment`,
        { method: 'POST', body: JSON.stringify({ paymentId: linkPaymentId }) }
      );
      setLinkModal(null);
      setLinkPaymentId('');
      setNotice({ type: 'success', text: 'M-Pesa transaction linked to payment' });
      await fetchMpesa();
    } catch (err) {
      setNotice({ type: 'error', text: errMessage(err, 'Failed to link payment') });
    } finally {
      setBusy(null);
    }
  };

  // -------------------------------------------------------------------------
  // Badges
  // -------------------------------------------------------------------------

  const reconStatusBadge = (status: string) => {
    switch (status) {
      case 'FINALIZED': return <Badge variant="success">Finalized</Badge>;
      case 'REVERSED': return <Badge variant="danger">Reversed</Badge>;
      case 'DRAFT': return <Badge variant="warning">Draft</Badge>;
      default: return <Badge variant="neutral">{status}</Badge>;
    }
  };

  const lineStatusBadge = (status: string) => {
    switch (status) {
      case 'MATCHED': return <Badge variant="success">Matched</Badge>;
      case 'EXCLUDED': return <Badge variant="frost">Excluded</Badge>;
      case 'UNMATCHED': return <Badge variant="warning">Unmatched</Badge>;
      default: return <Badge variant="neutral">{status}</Badge>;
    }
  };

  const mpesaStatusBadge = (status: string) => {
    switch (status) {
      case 'CONFIRMED': return <Badge variant="success">Confirmed</Badge>;
      case 'ACKNOWLEDGED': return <Badge variant="slateBlue">Acknowledged</Badge>;
      case 'REQUESTED': return <Badge variant="neutral">Requested</Badge>;
      case 'FAILED': return <Badge variant="danger">Failed</Badge>;
      case 'CANCELLED': return <Badge variant="danger">Cancelled</Badge>;
      case 'QUARANTINED': return <Badge variant="warning">Quarantined</Badge>;
      default: return <Badge variant="neutral">{status || 'UNKNOWN'}</Badge>;
    }
  };

  const accountTypeBadge = (type: string) => {
    switch (type) {
      case 'BANK': return <Badge variant="slateBlue">Bank</Badge>;
      case 'CASH': return <Badge variant="frost">Cash</Badge>;
      case 'MPESA': return <Badge variant="slateBlue">M-Pesa</Badge>;
      default: return <Badge variant="neutral">{type}</Badge>;
    }
  };

  // -------------------------------------------------------------------------
  // Derived statement invariant
  // -------------------------------------------------------------------------

  const statementInvariant = (stmt: BankStatementDto) => {
    const opening = Number(stmt.openingBalance ?? 0);
    const closing = Number(stmt.closingBalance ?? 0);
    if (!stmt.lines || stmt.lines.length === 0) {
      return { available: false, opening, closing, movement: closing - opening, computed: closing, balanced: true };
    }
    const movement = stmt.lines.reduce((sum, l) => sum + Number(l.credit ?? 0) - Number(l.debit ?? 0), 0);
    const computed = opening + movement;
    const balanced = Math.abs(computed - closing) < 0.005;
    return { available: true, opening, closing, movement, computed, balanced };
  };

  // -------------------------------------------------------------------------
  // Guard
  // -------------------------------------------------------------------------

  if (!canView) {
    return (
      <div className="p-8 flex flex-col items-center justify-center gap-3 text-center">
        <div className="w-14 h-14 rounded-full bg-slateBlue-50 flex items-center justify-center">
          <ShieldCheck size={26} className="text-slateBlue-700" />
        </div>
        <h2 className="text-lg font-semibold text-[#0F172A]">Banking access restricted</h2>
        <p className="text-sm text-[#54657E] max-w-sm">
          Bank reconciliation and the M-Pesa ledger are limited to Super Admin, Admin, Finance Manager and
          Accountant roles.
        </p>
      </div>
    );
  }

  // -------------------------------------------------------------------------
  // Render
  // -------------------------------------------------------------------------

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-alpineFrost-300 pb-5">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-xl font-bold tracking-tight text-[#0F172A] flex items-center gap-2.5">
              <Landmark className="text-[#00B3C8]" size={22} />
              Bank Reconciliation &amp; M-Pesa
            </h1>
            <Badge variant="slateBlue">Phase 5</Badge>
          </div>
          <p className="mt-1 text-xs text-[#54657E]">
            Reconcile bank statements to the ledger and track the M-Pesa transaction ledger.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <div className="inline-flex rounded-lg border border-alpineFrost-300 bg-white p-0.5">
            <div
              role="tablist"
              className="flex"
            >
              <button
                role="tab"
                aria-selected={activeTab === 'reconciliation'}
                onClick={() => setActiveTab('reconciliation')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                  activeTab === 'reconciliation' ? 'bg-[#00B3C8] text-white' : 'text-[#54657E] hover:bg-[#E8EEF5]'
                }`}
              >
                Bank Reconciliation
              </button>
              <button
                role="tab"
                aria-selected={activeTab === 'mpesa'}
                onClick={() => setActiveTab('mpesa')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                  activeTab === 'mpesa' ? 'bg-[#00B3C8] text-white' : 'text-[#54657E] hover:bg-[#E8EEF5]'
                }`}
              >
                M-Pesa
              </button>
            </div>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={refreshAll}
            disabled={busy !== null}
            className="flex items-center gap-1.5 text-xs"
          >
            <RefreshCw size={14} /> Refresh
          </Button>
        </div>
      </div>

      {loadError && (
        <Alert variant="danger" title="Load error" description={loadError} dismissible onDismiss={() => setLoadError(null)} />
      )}

      {notice && (
        <Alert
          variant={notice.type === 'success' ? 'success' : 'danger'}
          title={notice.type === 'success' ? 'Success' : 'Error'}
          description={notice.text}
          dismissible
          onDismiss={() => setNotice(null)}
        />
      )}

      {activeTab === 'reconciliation' ? (
        <div className="grid grid-cols-1 lg:grid-cols-[300px_1fr] gap-5">
          {/* Accounts column */}
          <div className="rounded-xl border border-alpineFrost-300 bg-white overflow-hidden shadow-xs self-start">
            <div className="bg-[#1B2436] px-4 py-3 flex items-center gap-2">
              <Wallet size={15} className="text-[#00B3C8]" />
              <span className="text-xs font-semibold text-white uppercase tracking-wide">Bank / Cash Accounts</span>
            </div>
            {accountsLoading ? (
              <div className="p-6">
                <Skeleton height={100} className="w-full" />
                <Skeleton height={14} className="w-3/4 mt-4" />
              </div>
            ) : accounts.length === 0 ? (
              <EmptyState
                icon={<Wallet size={26} className="text-[#94A3B8]" />}
                title="No bank accounts configured"
                description="No bank accounts found for this organization."
              />
            ) : (
              <div className="divide-y divide-alpineFrost-300">
                {accounts.map((acc) => {
                  const active = acc.id === selectedAccountId;
                  return (
                    <button
                      key={acc.id}
                      onClick={() => setSelectedAccountId(acc.id)}
                      className={`w-full text-left px-4 py-3 transition-colors cursor-pointer ${
                        active ? 'bg-[#00B3C8]/8 border-l-2 border-[#00B3C8]' : 'hover:bg-[#F8FAFC] border-l-2 border-transparent'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-[#0F172A] truncate">{acc.name}</span>
                        {accountTypeBadge(acc.type)}
                      </div>
                      <div className="mt-1 text-[11px] text-[#54657E] font-mono">
                        {acc.accountNumber || '—'}{' '}
                        {acc.provider ? `· ${acc.provider}` : ''}
                      </div>
                      <div className="mt-1.5 flex items-center justify-between text-[11px]">
                        <span className="text-[#54657E]">GL balance</span>
                        <span className="font-mono font-bold text-[#0F172A]">
                          {fmtMoney(acc.glAccount?.currentBalance, acc.currency)}
                        </span>
                      </div>
                      {acc._count && (
                        <div className="mt-1 text-[10px] text-[#94A3B8]">
                          {acc._count.statements} statements · {acc._count.reconciliations} reconciliations
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Main column */}
          <div className="space-y-5">
            {!selectedAccount ? (
              <EmptyState
                icon={<Landmark size={30} className="text-[#94A3B8]" />}
                title="Select a bank account"
                description="Choose a bank account to view statements and reconciliations."
              />
            ) : (
              <>
                {/* Statements */}
                <div className="rounded-xl border border-alpineFrost-300 bg-white overflow-hidden shadow-xs">
                  <div className="px-4 py-3 flex items-center justify-between border-b border-alpineFrost-300 bg-[#F8FAFC]">
                    <div className="flex items-center gap-2">
                      <FileText size={15} className="text-[#00B3C8]" />
                      <span className="text-xs font-bold uppercase tracking-wide text-[#334155]">
                        Statements — {selectedAccount.name}
                      </span>
                    </div>
                    {canManage && (
                      <Button variant="primary" size="sm" onClick={openImport} disabled={busy !== null} className="flex items-center gap-1.5 text-xs">
                        <Upload size={13} /> Import Statement
                      </Button>
                    )}
                  </div>

                  <div className="overflow-x-auto">
                    <Table
                      columns={[
                        { key: 'period', header: 'Period', width: '200px', accessor: (s) => `${fmtDate(s.statementFrom)} → ${fmtDate(s.statementTo)}`, className: 'font-mono text-[11px] text-[#54657E]' },
                        { key: 'fileName', header: 'File', width: '220px', accessor: (s) => s.fileName || '—', className: 'text-[#0F172A] truncate max-w-[160px]' },
                        { key: 'opening', header: 'Opening', width: '120px', align: 'right', accessor: (s) => fmtNum(s.openingBalance), className: 'font-mono text-[#54657E]' },
                        { key: 'closing', header: 'Closing', width: '120px', align: 'right', accessor: (s) => fmtNum(s.closingBalance), className: 'font-mono font-semibold text-[#0F172A]' },
                        { key: 'lines', header: 'Lines', width: '80px', align: 'center', accessor: (s) => String(s.lineCount), className: 'font-mono text-[#54657E]' },
                        { key: 'imported', header: 'Imported', width: '140px', accessor: (s) => fmtDate(s.importedAt), className: 'font-mono text-[11px] text-[#54657E]' },
                      ]}
                      data={statements}
                      keyAccessor={(s) => s.id}
                      isLoading={false}
                      emptyMessage="No statements imported yet"
                      showBorders={true}
                      stickyHeader={true}
                    />
                  </div>
                </div>

                {/* Import result + invariant + line matching */}
                {importResult && (
                  <div className="rounded-xl border border-[#00B3C8]/40 bg-white overflow-hidden shadow-xs">
                    <div className="px-4 py-3 flex items-center justify-between border-b border-alpineFrost-300 bg-[#00B3C8]/8">
                      <div className="flex items-center gap-2">
                        <CheckCircle2 size={15} className="text-[#00B3C8]" />
                        <span className="text-xs font-bold uppercase tracking-wide text-[#0F172A]">
                          Imported statement lines ({importResult.lines?.length ?? 0})
                        </span>
                      </div>
                      <button
                        onClick={() => setImportResult(null)}
                        className="text-[#54657E] hover:text-[#0F172A] cursor-pointer"
                        title="Dismiss"
                      >
                        <X size={14} />
                      </button>
                    </div>

                    {(() => {
                      const inv = statementInvariant(importResult);
                      return (
                        <div className="px-4 py-3 border-b border-alpineFrost-300 bg-[#F8FAFC] flex flex-wrap items-center gap-x-5 gap-y-1 text-[11px] font-mono">
                          <span className="text-[#54657E]">
                            Opening <span className="font-bold text-[#0F172A]">{fmtNum(inv.opening)}</span>
                          </span>
                          <span className="text-[#94A3B8]">+</span>
                          <span className="text-[#54657E]">
                            Movement <span className="font-bold text-[#0F172A]">{fmtNum(inv.movement)}</span>
                          </span>
                          <span className="text-[#94A3B8]">=</span>
                          <span className="text-[#54657E]">
                            Closing <span className="font-bold text-[#0F172A]">{fmtNum(inv.closing)}</span>
                          </span>
                          {inv.available && (
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                inv.balanced ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-800'
                              }`}
                            >
                              {inv.balanced ? <CheckCircle2 size={10} /> : <AlertTriangle size={10} />}
                              {inv.balanced ? 'Balanced' : `Computed ${fmtNum(inv.computed)}`}
                            </span>
                          )}
                        </div>
                      );
                    })()}

                    <div className="overflow-x-auto">
                      <Table
                        columns={[
                          { key: 'lineNumber', header: '#', width: '40px', align: 'center', accessor: (l) => String(l.lineNumber), className: 'font-mono text-[#54657E]' },
                          { key: 'valueDate', header: 'Date', width: '100px', accessor: (l) => fmtDate(l.valueDate), className: 'font-mono text-[11px] text-[#54657E]' },
                          { key: 'description', header: 'Description', width: '260px', accessor: (l) => l.description, className: 'text-[#0F172A] truncate max-w-[220px]' },
                          { key: 'reference', header: 'Reference', width: '120px', accessor: (l) => l.reference || '—', className: 'font-mono text-[#54657E]' },
                          { key: 'debit', header: 'Debit', width: '110px', align: 'right', accessor: (l) => Number(l.debit) > 0 ? fmtNum(l.debit) : '—', className: 'font-mono text-[#54657E]' },
                          { key: 'credit', header: 'Credit', width: '110px', align: 'right', accessor: (l) => Number(l.credit) > 0 ? fmtNum(l.credit) : '—', className: 'font-mono text-[#E03616]' },
                          { key: 'status', header: 'Status', width: '90px', align: 'center', accessor: (l) => lineStatusBadge(l.status) },
                          { key: 'actions', header: 'Actions', width: '100px', align: 'right', accessor: (l) => (
                            <div className="flex items-end justify-end gap-1">
                              {l.status === 'MATCHED' ? (
                                <Button variant="ghost" size="sm" onClick={() => unmatchLine(l.id)} disabled={busy !== null} className="text-[10px] h-5 px-2 bg-[#E8EEF5] text-[#1B2436] hover:bg-[#D8E2EC] disabled:opacity-40">
                                  <Unlink size={11} /> Unmatch
                                </Button>
                              ) : (
                                <Button variant="ghost" size="sm" onClick={() => openMatch(l)} disabled={busy !== null} className="text-[10px] h-5 px-2 bg-[#00B3C8] text-white hover:bg-[#009DB0] disabled:opacity-40">
                                  <Link2 size={11} /> Match
                                </Button>
                              )}
                            </div>
                          ) },
                        ]}
                        data={importResult.lines || []}
                        keyAccessor={(l) => l.id}
                        isLoading={false}
                        emptyMessage="No statement lines"
                        showBorders={true}
                        stickyHeader={true}
                      />
                    </div>
                    <div className="px-4 py-2.5 border-t border-alpineFrost-300 bg-[#F8FAFC] text-[10px] text-[#54657E] flex items-center gap-1.5">
                      <Info size={11} />
                      <span>Statement lines are returned only by the import response (there is no line-listing endpoint). Manual match/unmatch is not yet deployed on the server; reconciliation auto-match is the supported path.</span>
                    </div>
                  </div>
                )}

                {/* Reconciliations */}
                <div className="rounded-xl border border-alpineFrost-300 bg-white overflow-hidden shadow-xs">
                  <div className="px-4 py-3 flex items-center justify-between border-b border-alpineFrost-300 bg-[#F8FAFC]">
                    <div className="flex items-center gap-2">
                      <Scale size={15} className="text-[#00B3C8]" />
                      <span className="text-xs font-bold uppercase tracking-wide text-[#334155]">Reconciliations</span>
                    </div>
                    {canManage && (
                      <Button variant="primary" size="sm" onClick={() => { setReconForm({ periodStart: '', periodEnd: '', statementClosingBalance: '' }); setNotice(null); setReconOpen(true); }} disabled={busy !== null} className="flex items-center gap-1.5 text-xs">
                        <Plus size={13} /> New Reconciliation
                      </Button>
                    )}
                  </div>

                  {autoMatchResult && (
                    <div className="px-4 py-2.5 border-b border-alpineFrost-300 bg-[#F8FAFC] flex items-center gap-3 text-[11px]">
                      <ListChecks size={13} className="text-[#00B3C8]" />
                      <span className="text-[#54657E]">Auto-match result:</span>
                      <span className="font-bold text-emerald-700">{autoMatchResult.matched} matched</span>
                      <span className="text-[#94A3B8]">·</span>
                      <span className="font-bold text-[#D97706]">{autoMatchResult.unmatched} unmatched</span>
                    </div>
                  )}

                  <div className="overflow-x-auto">
                    <Table
                      columns={[
                        { key: 'period', header: 'Period', width: '180px', accessor: (r) => `${fmtDate(r.periodStart)} → ${fmtDate(r.periodEnd)}`, className: 'font-mono text-[11px] text-[#54657E]' },
                        { key: 'statementClosing', header: 'Statement Closing', width: '140px', align: 'right', accessor: (r) => fmtMoney(r.statementClosingBalance, currency), className: 'font-mono text-[#0F172A]' },
                        { key: 'glClosing', header: 'GL Closing', width: '130px', align: 'right', accessor: (r) => fmtMoney(r.glClosingBalance, currency), className: 'font-mono text-[#0F172A]' },
                        { key: 'difference', header: 'Difference', width: '130px', align: 'right', accessor: (r) => (
                          <span className={`font-mono text-right ${Math.abs(Number(r.difference ?? 0)) < 0.005 ? 'text-emerald-700' : 'text-red-700 font-semibold'}`}>{fmtMoney(r.difference, currency)}</span>
                        ) },
                        { key: 'status', header: 'Status', width: '90px', align: 'center', accessor: (r) => reconStatusBadge(r.status) },
                        { key: 'actions', header: 'Actions', width: '120px', align: 'right', accessor: (r) => {
                          const diff = Number(r.difference ?? 0);
                          const balanced = Math.abs(diff) < 0.005;
                          return (
                            <div className="flex items-end justify-end gap-1">
                              {canManage && r.status === 'DRAFT' && (
                                <>
                                  <Button variant="ghost" size="sm" onClick={() => runAutoMatch(r.id)} disabled={busy !== null} className="text-[10px] h-5 px-2 bg-[#E8EEF5] text-[#1B2436] hover:bg-[#D8E2EC] disabled:opacity-40">
                                    <ListChecks size={11} /> Auto-match
                                  </Button>
                                  <Button variant="ghost" size="sm" onClick={() => setFinalizeModal(r)} disabled={busy !== null || !balanced} className="text-[10px] h-5 px-2 bg-[#00B3C8] text-white hover:bg-[#009DB0] disabled:opacity-50 disabled:pointer-events-none" title={!balanced ? 'Difference must be zero before finalizing' : undefined}>
                                    <CheckCircle2 size={11} /> Finalize
                                  </Button>
                                </>
                              )}
                              {r.status !== 'DRAFT' && (
                                <span className="text-[10px] text-[#94A3B8] font-mono">{r.finalizedAt ? `Finalized ${fmtDate(r.finalizedAt)}` : '—'}</span>
                              )}
                            </div>
                          );
                        } },
                      ]}
                      data={reconciliations}
                      keyAccessor={(r) => r.id}
                      isLoading={false}
                      emptyMessage="No reconciliations yet for this account"
                      showBorders={true}
                      stickyHeader={true}
                    />
                  </div>
                  <div className="px-4 py-2.5 border-t border-alpineFrost-300 bg-[#F8FAFC] text-[10px] text-[#54657E] flex items-center gap-1.5">
                    <Info size={11} />
                    <span>Invariant: statement closing − GL closing = difference. Finalize is only permitted when the difference is zero.</span>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-5">
          {/* Sandbox / not configured banner */}
          <Alert variant="warning" title="Sandbox / not configured" description="No live M-Pesa (Safaricom Daraja) configuration has been proven for this organization. STK push requests run in sandbox and no money moves." dismissible />

          <div className="rounded-xl border border-alpineFrost-300 bg-white overflow-hidden shadow-xs">
            <div className="px-4 py-3 flex items-center justify-between border-b border-alpineFrost-300 bg-[#F8FAFC]">
              <div className="flex items-center gap-2">
                <Smartphone size={15} className="text-[#00B3C8]" />
                <span className="text-xs font-bold uppercase tracking-wide text-[#334155]">M-Pesa Transactions</span>
              </div>
            </div>

            <div className="overflow-x-auto">
              <Table
                columns={[
                  { key: 'type', header: 'Type', width: '120px', accessor: (t) => t.transactionType, className: 'font-mono font-bold text-[#0F172A]' },
                  { key: 'receipt', header: 'Receipt', width: '160px', accessor: (t) => t.mpesaReceiptNumber || '—', className: 'font-mono text-[#0F172A]' },
                  { key: 'phone', header: 'Phone', width: '130px', accessor: (t) => t.phoneNumber || '—', className: 'font-mono text-[#0F172A]' },
                  { key: 'amount', header: 'Amount', width: '110px', align: 'right', accessor: (t) => fmtMoney(t.amount, t.currency), className: 'font-mono text-[#0F172A]' },
                  { key: 'status', header: 'Status', width: '100px', align: 'center', accessor: (t) => mpesaStatusBadge(t.status) },
                  { key: 'created', header: 'Created', width: '140px', accessor: (t) => fmtDateTime(t.createdAt), className: 'font-mono text-[11px] text-[#54657E]' },
                ]}
                data={mpesaTxns}
                keyAccessor={(t) => t.id}
                isLoading={mpesaLoading}
                emptyMessage="No M-Pesa transactions found"
                showBorders={true}
                stickyHeader={true}
              />
            </div>

            <div className="px-4 py-4 space-y-4">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#334155] mb-2">STK Push</h3>
              <form onSubmit={(e) => { e.preventDefault(); submitStk(); }} className="grid grid-cols-2 gap-3">
                <Input label="Phone" placeholder="e.g. 2547XXXXXXXX" value={stkForm.phone} onChange={(e) => setStkForm({ ...stkForm, phone: e.target.value })} className="w-full" />
                <Input label="Amount (KES)" placeholder="0.00" type="number" value={stkForm.amount} onChange={(e) => setStkForm({ ...stkForm, amount: e.target.value })} className="w-full font-mono" />
                <Input label="Invoice ID" placeholder="optional" value={stkForm.invoiceId} onChange={(e) => setStkForm({ ...stkForm, invoiceId: e.target.value })} className="w-full" />
                <Input label="Account Ref" placeholder="optional" value={stkForm.accountRef} onChange={(e) => setStkForm({ ...stkForm, accountRef: e.target.value })} className="w-full" />
                <div className="col-span-2 flex items-end justify-end gap-2">
                  <Button type="button" variant="outline" size="sm" onClick={() => { setStkResult(null); }} disabled={busy !== null}>Clear</Button>
                  <Button type="submit" variant="primary" size="sm" disabled={busy !== null} className="flex items-center gap-1.5 text-xs">
                    {busy === 'stk' ? <Spinner className="h-4 w-4" /> : <Smartphone size={14} />} Send STK Push
                  </Button>
                </div>
              </form>
              {stkResult != null && (
                <div className="px-3 py-2 rounded bg-[#F8FAFC] border border-alpineFrost-300 text-xs text-[#54657E] break-words">
                  <span className="font-bold text-[#0F172A]">STK Result:</span> {String(stkResult)}
                </div>
              )}
            </div>
          </div>

          {/* Link M-Pesa to Payment */}
          <div className="rounded-xl border border-alpineFrost-300 bg-white overflow-hidden shadow-xs">
            <div className="px-4 py-3 flex items-center justify-between border-b border-alpineFrost-300 bg-[#F8FAFC]">
              <span className="text-xs font-bold uppercase tracking-wide text-[#334155]">Link M-Pesa Transaction to Payment</span>
            </div>
            <div className="px-4 py-4 space-y-3">
              <Input label="Payment ID" value={linkPaymentId} onChange={(e) => setLinkPaymentId(e.target.value)} className="w-full" />
              <div className="flex items-end gap-2">
                <Button variant="outline" size="sm" onClick={() => { setLinkModal(null); setLinkPaymentId(''); }}>Clear</Button>
                <Button variant="primary" size="sm" onClick={submitLink} disabled={busy !== null || !linkModal || !linkPaymentId}>Link</Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Import Modal */}
      <Modal isOpen={importOpen} onClose={() => setImportOpen(false)} title="Import Bank Statement" description="Upload a CSV bank statement for the selected account." maxWidth="lg">
        <form onSubmit={(e) => { e.preventDefault(); submitImport(); }} className="space-y-4">
          <div className="space-y-2">
            <label className="block text-xs font-semibold text-[#0F172A] mb-1">CSV File <span className="text-[#E03616]">*</span></label>
            <input type="file" accept=".csv" onChange={handleImportFile} className="block w-full text-sm text-[#54657E] file:mr-4 file:py-1 file:px-3 file:rounded-md file:border-0 file:text-sm file:font-semibold file:bg-alpineFrost-100 file:text-[#0F172A] hover:file:bg-alpineFrost-200" />
            {importForm.fileName && <p className="text-xs text-[#54657E]">{importForm.fileName}</p>}
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#0F172A] mb-1">Statement From</label>
              <Input type="date" value={importForm.statementFrom} onChange={(e) => setImportForm({ ...importForm, statementFrom: e.target.value })} className="w-full" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#0F172A] mb-1">Statement To</label>
              <Input type="date" value={importForm.statementTo} onChange={(e) => setImportForm({ ...importForm, statementTo: e.target.value })} className="w-full" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#0F172A] mb-1">Opening Balance (KES)</label>
              <Input type="number" placeholder="0" value={importForm.openingBalance} onChange={(e) => setImportForm({ ...importForm, openingBalance: e.target.value })} className="w-full font-mono" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#0F172A] mb-1">Closing Balance (KES)</label>
              <Input type="number" placeholder="0" value={importForm.closingBalance} onChange={(e) => setImportForm({ ...importForm, closingBalance: e.target.value })} className="w-full font-mono" />
            </div>
          </div>
          <div className="flex items-end gap-2 pt-2 border-t border-alpineFrost-300">
            <Button type="button" variant="outline" size="sm" onClick={() => setImportOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary" size="sm" disabled={busy === 'import' || !importForm.fileName}>
              {busy === 'import' ? <Spinner className="h-4 w-4" /> : <Upload size={14} />} Import Statement
            </Button>
          </div>
        </form>
      </Modal>

      {/* Reconciliation Modal */}
      <Modal isOpen={reconOpen} onClose={() => setReconOpen(false)} title="Create Reconciliation" description="Create a new reconciliation draft for the selected account." maxWidth="lg">
        <form onSubmit={(e) => { e.preventDefault(); submitReconciliation(); }} className="space-y-4">
          <div className="space-y-2">
            <label className="block text-xs font-semibold text-[#0F172A] mb-1">Period Start <span className="text-[#E03616]">*</span></label>
            <Input type="date" value={reconForm.periodStart} onChange={(e) => setReconForm({ ...reconForm, periodStart: e.target.value })} className="w-full" />
          </div>
          <div className="space-y-2">
            <label className="block text-xs font-semibold text-[#0F172A] mb-1">Period End <span className="text-[#E03616]">*</span></label>
            <Input type="date" value={reconForm.periodEnd} onChange={(e) => setReconForm({ ...reconForm, periodEnd: e.target.value })} className="w-full" />
          </div>
          <div className="space-y-2">
            <label className="block text-xs font-semibold text-[#0F172A] mb-1">Statement Closing Balance (KES) <span className="text-[#E03616]">*</span></label>
            <Input type="number" placeholder="0" value={reconForm.statementClosingBalance} onChange={(e) => setReconForm({ ...reconForm, statementClosingBalance: e.target.value })} className="w-full font-mono" />
          </div>
          <div className="flex items-end gap-2 pt-2 border-t border-alpineFrost-300">
            <Button type="button" variant="outline" size="sm" onClick={() => setReconOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary" size="sm" disabled={busy === 'recon-create'}>
              {busy === 'recon-create' ? <Spinner className="h-4 w-4" /> : <Plus size={14} />} Create Draft
            </Button>
          </div>
        </form>
      </Modal>

      {/* Match Modal */}
      <Modal isOpen={!!matchModal} onClose={() => setMatchModal(null)} title="Match Statement Line" description={`Match line ${matchModal?.lineNumber || ''} to a payment or journal entry.`} maxWidth="lg">
        <form onSubmit={(e) => { e.preventDefault(); submitMatch(); }} className="space-y-4">
          <div className="space-y-2">
            <label className="block text-xs font-semibold text-[#0F172A] mb-1">Payment ID</label>
            <Input placeholder="e.g. PAY-2026-..." value={matchTarget.paymentId} onChange={(e) => setMatchTarget({ ...matchTarget, paymentId: e.target.value })} className="w-full font-mono" />
          </div>
          <div className="space-y-2">
            <label className="block text-xs font-semibold text-[#0F172A] mb-1">Journal ID</label>
            <Input placeholder="e.g. JE-2026-..." value={matchTarget.journalId} onChange={(e) => setMatchTarget({ ...matchTarget, journalId: e.target.value })} className="w-full font-mono" />
          </div>
          <div className="flex items-end gap-2 pt-2 border-t border-alpineFrost-300">
            <Button type="button" variant="outline" size="sm" onClick={() => setMatchModal(null)}>Cancel</Button>
            <Button type="submit" variant="primary" size="sm" disabled={busy === `match-${matchModal?.id}` || (!matchTarget.paymentId && !matchTarget.journalId)}>
              {busy === `match-${matchModal?.id}` ? <Spinner className="h-4 w-4" /> : <Link2 size={14} />} Match
            </Button>
          </div>
        </form>
      </Modal>

      {/* Finalize Modal */}
      <Modal isOpen={!!finalizeModal} onClose={() => setFinalizeModal(null)} title="Finalize Reconciliation" description={`Finalize reconciliation for period ${finalizeModal?.periodStart || ''} to ${finalizeModal?.periodEnd || ''}.`} maxWidth="lg">
        <form onSubmit={(e) => { e.preventDefault(); confirmFinalize(); }} className="space-y-4">
          <div className="px-3 py-2 rounded bg-[#F8FAFC] border border-alpineFrost-300">
            <div className="flex justify-between text-sm mb-1">
              <span className="text-[#54657E]">Statement Closing:</span>
              <span className="font-mono text-[#0F172A]">{fmtMoney(finalizeModal?.statementClosingBalance, currency)}</span>
            </div>
            <div className="flex justify-between text-sm mb-1">
              <span className="text-[#54657E]">GL Closing:</span>
              <span className="font-mono text-[#0F172A]">{fmtMoney(finalizeModal?.glClosingBalance, currency)}</span>
            </div>
            <div className="flex justify-between text-sm font-semibold">
              <span className="text-[#54657E]">Difference:</span>
              <span className={`font-mono ${Math.abs(Number(finalizeModal?.difference ?? 0)) < 0.005 ? 'text-emerald-700' : 'text-red-700'}`}>{fmtMoney(finalizeModal?.difference, currency)}</span>
            </div>
          </div>
          <div className="flex items-end gap-2 pt-3 border-t border-alpineFrost-300">
            <Button type="button" variant="outline" size="sm" onClick={() => setFinalizeModal(null)}>Cancel</Button>
            <Button type="submit" variant="primary" size="sm" disabled={busy === `finalize-${finalizeModal?.id}` || Math.abs(Number(finalizeModal?.difference ?? 0)) >= 0.005}>
              {busy === `finalize-${finalizeModal?.id}` ? <Spinner className="h-4 w-4" /> : <CheckCircle2 size={14} />} Finalize
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
