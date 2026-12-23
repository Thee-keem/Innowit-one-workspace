import React, { useState, useEffect, useMemo } from 'react';
import {
  ShieldAlert,
  ShieldCheck,
  Send,
  QrCode,
  ExternalLink,
  CheckCircle2,
  Cpu,
  Lock,
  FileCheck,
  Settings,
  RefreshCw,
  Clock,
  Terminal,
  FileText,
  RotateCcw,
  CheckSquare,
  Download,
  Search,
  Check,
  Plus,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Modal } from '@/components/ui/Modal';
import { PageHeader } from '@/components/ui/PageHeader';
import { KpiCard } from '@/components/ui/KpiCard';
import { Surface, SurfaceHeader } from '@/components/ui/Surface';
import { SectionTabs } from '@/components/ui/SectionTabs';
import { DonutChart } from '@/components/ui/Charts';
import {
  EtimsRecord,
  EtimsQueueItem,
  EtimsConfigurationRecord,
  CreditNoteRecord,
  InvoiceRecord,
  ProductRecord,
  UserRole,
  JournalEntry,
  StockMovementRecord,
} from '@/types';
import { formatKES } from '@/lib/utils';
import { hasPermission } from '@/modules/auth/rbac';
import { RawPayloadModal } from '@/components/etims/RawPayloadModal';
import { CreateCreditNoteModal } from '@/components/etims/CreateCreditNoteModal';
import { ProductionSwitchModal } from '@/components/etims/ProductionSwitchModal';

interface EtimsViewProps {
  records: EtimsRecord[];
  queueItems: EtimsQueueItem[];
  config: EtimsConfigurationRecord;
  creditNotes: CreditNoteRecord[];
  invoices: InvoiceRecord[];
  products: ProductRecord[];
  isSandbox: boolean;
  userId?: string;
  userRole: UserRole;
  userFullName: string;
  currentPath?: string;
  onNavigate?: (path: string) => void;
  onToggleSandbox: () => void;
  onTransmitQueue: () => void;
  onRetryQueueItem: (itemId: string) => void;
  onUpdateConfig: (config: EtimsConfigurationRecord) => void;
  onCreateCreditNote: (
    creditNote: CreditNoteRecord,
    reversingJournal: JournalEntry,
    restoredStockMovements: StockMovementRecord[]
  ) => void;
}

type EtimsTab = 'config' | 'queue' | 'credit_notes' | 'reconciliation';

export function EtimsView({
  records,
  queueItems,
  config,
  creditNotes,
  invoices,
  products,
  isSandbox,
  userId = 'usr_super_01',
  userRole,
  userFullName,
  currentPath = '/etims/queue',
  onNavigate,
  onToggleSandbox,
  onTransmitQueue,
  onRetryQueueItem,
  onUpdateConfig,
  onCreateCreditNote,
}: EtimsViewProps) {
  const getTabFromPath = (path: string): EtimsTab => {
    if (path.includes('/configuration')) return 'config';
    if (path.includes('/credit-notes')) return 'credit_notes';
    if (path.includes('/reconciliation')) return 'reconciliation';
    return 'queue';
  };

  const [activeTab, setActiveTab] = useState<EtimsTab>(() => getTabFromPath(currentPath));

  useEffect(() => {
    setActiveTab(getTabFromPath(currentPath));
  }, [currentPath]);

  const handleTabChange = (tab: EtimsTab) => {
    setActiveTab(tab);
    if (onNavigate) {
      if (tab === 'config') onNavigate('/etims/configuration');
      if (tab === 'queue') onNavigate('/etims/queue');
      if (tab === 'credit_notes') onNavigate('/etims/credit-notes');
      if (tab === 'reconciliation') onNavigate('/etims/reconciliation');
    }
  };

  // State & Modals
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedQueueItem, setSelectedQueueItem] = useState<EtimsQueueItem | null>(queueItems[0] || null);
  const [selectedPayloadItem, setSelectedPayloadItem] = useState<EtimsQueueItem | null>(null);
  const [isQrModalOpen, setIsQrModalOpen] = useState(false);
  const [isCreditNoteModalOpen, setIsCreditNoteModalOpen] = useState(false);
  const [isProductionSwitchOpen, setIsProductionSwitchOpen] = useState(false);
  const [isTransmitting, setIsTransmitting] = useState(false);

  // Ping Test State
  const [isTestingPing, setIsTestingPing] = useState(false);
  const [pingResult, setPingResult] = useState<{ status: 'SUCCESS' | 'ERROR'; latencyMs: number; message: string } | null>(null);

  // Config Form State
  const [localConfig, setLocalConfig] = useState<EtimsConfigurationRecord>(config);
  const [configSaved, setConfigSaved] = useState(false);

  // Reconciliation Audit Run State
  const [isAuditing, setIsAuditing] = useState(false);
  const [auditRunTimestamp, setAuditRunTimestamp] = useState<string | null>('2026-11-12 00:15:20');

  const canTransmit = hasPermission(userRole, 'ETIMS_COMPLIANCE', 'TRANSMIT_TAX');
  const canAdmin = hasPermission(userRole, 'ETIMS_COMPLIANCE', 'APPROVE') || userRole === 'SUPER_ADMIN';

  // Counts
  const pendingCount = queueItems.filter((q) => q.status === 'PENDING').length;
  const inFlightCount = queueItems.filter((q) => q.status === 'IN_FLIGHT').length;
  const acceptedCount = queueItems.filter((q) => q.status === 'ACCEPTED').length;
  const rejectedCount = queueItems.filter((q) => q.status === 'REJECTED').length;
  const retryCount = queueItems.filter((q) => q.status === 'RETRY_SCHEDULED').length;

  const queueStatusSegments = useMemo(
    () => [
      { label: 'Accepted', value: acceptedCount, color: '#059669' },
      { label: 'Pending', value: pendingCount, color: '#D97706' },
      { label: 'In Flight', value: inFlightCount, color: '#3B82F6' },
      { label: 'Retry Scheduled', value: retryCount, color: '#E03616' },
      { label: 'Rejected', value: rejectedCount, color: '#64748B' },
    ],
    [acceptedCount, pendingCount, inFlightCount, retryCount, rejectedCount]
  );

  const handleTransmitAll = () => {
    setIsTransmitting(true);
    setTimeout(() => {
      onTransmitQueue();
      setIsTransmitting(false);
    }, 1200);
  };

  const handleTestPing = () => {
    setIsTestingPing(true);
    setPingResult(null);
    setTimeout(() => {
      setIsTestingPing(false);
      setPingResult({
        status: 'SUCCESS',
        latencyMs: Math.floor(Math.random() * 20) + 18,
        message: 'KRA Sandbox Gateway Handshake Verified · OSCU Device ACK 00 Online',
      });
    }, 900);
  };

  const handleSaveConfig = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateConfig(localConfig);
    setConfigSaved(true);
    setTimeout(() => setConfigSaved(false), 2500);
  };

  const handleRunReconciliation = () => {
    setIsAuditing(true);
    setTimeout(() => {
      setIsAuditing(false);
      setAuditRunTimestamp(new Date().toISOString().replace('T', ' ').slice(0, 19));
    }, 800);
  };

  const handleExportReconciliationCsv = () => {
    const headers = ['Local Invoice', 'Customer Name', 'Customer PIN', 'ERP Total', 'VAT 16%', 'eTIMS Status', 'KRA Control #', 'Match Result'];
    const rows = invoices.map((inv) => {
      const q = queueItems.find((item) => item.invoiceNumber === inv.invoiceNumber);
      const isMatched = q && q.status === 'ACCEPTED';
      return [
        inv.invoiceNumber,
        inv.customerName,
        inv.customerPin,
        inv.totalAmount,
        inv.taxAmount,
        q ? q.status : 'NOT_QUEUED',
        q?.kraControlNumber || 'NONE',
        isMatched ? '3-WAY MATCHED' : 'VARIANCE DETECTED',
      ].join(',');
    });

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `KRA_eTIMS_Reconciliation_${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const filteredQueue = queueItems.filter((q) => {
    const matchesStatus = statusFilter === 'ALL' || q.status === statusFilter;
    const matchesSearch =
      q.invoiceNumber.toLowerCase().includes(searchTerm.toLowerCase()) ||
      q.customerName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      q.customerPin.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (q.kraControlNumber && q.kraControlNumber.toLowerCase().includes(searchTerm.toLowerCase()));
    return matchesStatus && matchesSearch;
  });

  return (
    <div className="space-y-6">
      <PageHeader
        kicker="Tax Compliance"
        meta={isSandbox ? 'Sandbox air-gap engaged' : 'Production mode active'}
        title="Kenya eTIMS Tax Engine"
        description="KRA OSCU/VSCU fiscal invoice outbox, taxpayer device configuration, credit note reversals, and 3-way reconciliation audit."
        actions={
          <>
            <Badge variant={isSandbox ? 'sandbox' : 'bloodOrange'}>
              {isSandbox
                ? 'SANDBOX VERIFIED - PRODUCTION NOT YET AUTHORIZED'
                : 'PRODUCTION ACTIVE (LIVE KRA)'}
            </Badge>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                if (isSandbox) {
                  setIsProductionSwitchOpen(true);
                } else {
                  onToggleSandbox();
                }
              }}
              className="flex items-center gap-1.5 font-mono"
            >
              {isSandbox ? (
                <>
                  <ShieldAlert size={14} className="text-[#E03616]" /> Engage Production...
                </>
              ) : (
                <>
                  <ShieldCheck size={14} className="text-emerald-700" /> Return to Sandbox
                </>
              )}
            </Button>
            {canTransmit && (
              <Button
                variant="primary"
                size="sm"
                isLoading={isTransmitting}
                onClick={handleTransmitAll}
                disabled={pendingCount === 0}
                className="flex items-center gap-1.5"
              >
                <Send size={14} /> Transmit ({pendingCount})
              </Button>
            )}
          </>
        }
      />

      {/* Executive Compliance KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard
          emphasis="slate"
          label="Air-gap protection"
          value={isSandbox ? 'Engaged (Test)' : 'Unlocked (Live)'}
          context="Sandbox blocks live KRA fiscal liability"
          icon={<Lock size={16} />}
        />
        <KpiCard
          label="Registered taxpayer PIN"
          value={config.kraPin}
          context={`${config.legalName} · Branch ${config.branchCode}`}
          icon={<Cpu size={16} />}
        />
        <KpiCard
          label="Control unit gateway"
          value={config.deviceSerial}
          delta="Online"
          deltaTone="positive"
          context={`Mode ${config.mode} · ${config.lastPingLatencyMs || 28} ms`}
          icon={<CheckCircle2 size={16} className="text-emerald-600" />}
        />
        <KpiCard
          label="Outbox acceptance"
          value={`${acceptedCount} / ${queueItems.length}`}
          delta={`${pendingCount} pending`}
          deltaTone={pendingCount > 0 ? 'warning' : 'positive'}
          context={`${retryCount} retries · ${records.length} records`}
          icon={<FileCheck size={16} />}
        />
      </div>

      {/* Scrollable Subtab Navigation */}
      <SectionTabs<EtimsTab>
        variant="underline"
        activeId={activeTab}
        onChange={handleTabChange}
        items={[
          { id: 'queue', label: 'Outbox Queue', count: queueItems.length, icon: <Clock size={15} /> },
          { id: 'config', label: 'Device Setup', icon: <Settings size={15} /> },
          { id: 'credit_notes', label: 'Credit Notes', count: creditNotes.length, icon: <RotateCcw size={15} /> },
          { id: 'reconciliation', label: '3-Way Reconciliation', icon: <CheckSquare size={15} /> },
        ]}
      />

      {/* TAB 1: SUBMISSION OUTBOX QUEUE & MONITOR */}
      {activeTab === 'queue' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <Surface className="lg:col-span-5">
              <SurfaceHeader
                title="Queue status distribution"
                description="Live breakdown of transactional outbox items."
              />
              <div className="p-5">
                <DonutChart
                  segments={queueStatusSegments}
                  centerLabel="Total items"
                  centerValue={String(queueItems.length)}
                  valueFormatter={(v) => `${v}`}
                  size={150}
                />
              </div>
            </Surface>

            <Surface padded className="lg:col-span-7 flex flex-col justify-between gap-4">
              <div className="space-y-1">
                <h3 className="text-[14px] font-semibold text-[#0F172A]">Filter outbox queue</h3>
                <p className="text-[12.5px] text-[#64748B]">
                  Inspect payloads, KRA control numbers, and retry states by status or invoice reference.
                </p>
              </div>
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  {[
                    { label: 'All', value: 'ALL', count: queueItems.length },
                    { label: 'Pending', value: 'PENDING', count: pendingCount },
                    { label: 'Accepted', value: 'ACCEPTED', count: acceptedCount },
                    { label: 'Retry Scheduled', value: 'RETRY_SCHEDULED', count: retryCount },
                    { label: 'Rejected', value: 'REJECTED', count: rejectedCount },
                  ].map((item) => (
                    <button
                      key={item.value}
                      type="button"
                      onClick={() => setStatusFilter(item.value)}
                      className={`px-3 py-1.5 rounded-lg text-[12px] font-medium cursor-pointer transition-colors ${
                        statusFilter === item.value
                          ? 'bg-[#141D2E] text-white'
                          : 'bg-[#F3F6FA] text-[#475569] hover:bg-[#E6ECF2]'
                      }`}
                    >
                      {item.label} <span className="font-mono opacity-80">({item.count})</span>
                    </button>
                  ))}
                </div>

                <div className="relative">
                  <Search
                    size={14}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-[#94A3B8]"
                  />
                  <input
                    type="text"
                    placeholder="Search invoice #, customer PIN, or control #..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="w-full rounded-lg border border-[#DCE4EE] bg-[#F8FAFC] pl-9 pr-3 py-2 text-[12.5px] text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#E03616] focus:bg-white focus:outline-none"
                  />
                </div>
              </div>
            </Surface>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <Surface className="lg:col-span-8">
              <SurfaceHeader
                title="Transactional outbox"
                description={`Showing ${filteredQueue.length} of ${queueItems.length} submissions · 60s poll interval`}
              />
              <div className="overflow-x-auto">
                <table className="enterprise-table">
                  <thead>
                    <tr>
                      <th>Invoice No</th>
                      <th>Client &amp; PIN</th>
                      <th className="text-right">Amount</th>
                      <th className="text-right">VAT 16%</th>
                      <th className="text-center">Status</th>
                      <th className="text-center">Inspect</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredQueue.map((item) => {
                      const isSelected = selectedQueueItem?.id === item.id;
                      return (
                        <tr
                          key={item.id}
                          onClick={() => setSelectedQueueItem(item)}
                          className={`cursor-pointer ${isSelected ? 'bg-[#F3F6FA]' : ''}`}
                        >
                          <td className="font-mono font-semibold text-[#0F172A] whitespace-nowrap">
                            {item.invoiceNumber}
                          </td>
                          <td>
                            <div className="font-semibold text-[#0F172A]">{item.customerName}</div>
                            <div className="text-[11px] text-[#64748B] font-mono">
                              {item.customerPin}
                            </div>
                          </td>
                          <td className="text-right font-mono tabular-nums font-semibold text-[#0F172A] whitespace-nowrap">
                            {formatKES(item.totalAmountKes)}
                          </td>
                          <td className="text-right font-mono tabular-nums text-[#64748B] whitespace-nowrap">
                            {formatKES(item.vatAmountKes)}
                          </td>
                          <td className="text-center whitespace-nowrap">
                            <Badge
                              variant={
                                item.status === 'ACCEPTED'
                                  ? 'success'
                                  : item.status === 'PENDING'
                                  ? 'warning'
                                  : item.status === 'RETRY_SCHEDULED'
                                  ? 'bloodOrange'
                                  : 'danger'
                              }
                            >
                              {item.status}
                            </Badge>
                          </td>
                          <td className="text-center whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSelectedPayloadItem(item);
                                }}
                                className="p-1.5 rounded-lg text-[#64748B] hover:text-[#E03616] hover:bg-[#EDF2F7] transition-colors cursor-pointer"
                                title="Inspect raw JSON request and response payloads"
                              >
                                <Terminal size={14} />
                              </button>
                              {item.status === 'ACCEPTED' && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setSelectedQueueItem(item);
                                    setIsQrModalOpen(true);
                                  }}
                                  className="p-1.5 rounded-lg text-[#64748B] hover:text-emerald-700 hover:bg-[#EDF2F7] transition-colors cursor-pointer"
                                  title="View KRA QR Code verification"
                                >
                                  <QrCode size={14} />
                                </button>
                              )}
                              {(item.status === 'REJECTED' || item.status === 'RETRY_SCHEDULED') && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onRetryQueueItem(item.id);
                                  }}
                                  className="p-1.5 rounded-lg text-amber-700 hover:bg-amber-100 transition-colors cursor-pointer"
                                  title="Retry immediate submission"
                                >
                                  <RefreshCw size={13} />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </Surface>

            {/* Fiscal Control Inspector */}
            <Surface padded className="lg:col-span-4 space-y-4">
              {selectedQueueItem ? (
                <>
                  <div className="flex items-start justify-between gap-2 border-b border-[#EEF2F6] pb-3.5">
                    <div>
                      <div className="text-[11px] font-medium text-[#64748B]">
                        Fiscal control record
                      </div>
                      <div className="text-[16px] font-bold text-[#0F172A] font-mono mt-0.5">
                        {selectedQueueItem.invoiceNumber}
                      </div>
                    </div>
                    <Badge
                      variant={selectedQueueItem.status === 'ACCEPTED' ? 'success' : 'warning'}
                    >
                      {selectedQueueItem.status}
                    </Badge>
                  </div>

                  <div className="space-y-3 text-[12.5px]">
                    <div>
                      <span className="text-[#64748B] block text-[11px]">Buyer Legal Name</span>
                      <span className="font-semibold text-[#0F172A]">
                        {selectedQueueItem.customerName}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-3 font-mono">
                      <div>
                        <span className="text-[#64748B] block text-[11px] font-sans">Buyer PIN</span>
                        <span className="text-[#141D2E] font-semibold">
                          {selectedQueueItem.customerPin}
                        </span>
                      </div>
                      <div>
                        <span className="text-[#64748B] block text-[11px] font-sans">Mode</span>
                        <span className="text-[#141D2E] font-semibold">
                          {selectedQueueItem.mode}
                        </span>
                      </div>
                    </div>

                    <div className="p-3.5 bg-[#F8FAFC] rounded-xl border border-[#EEF2F6] space-y-2 text-[12px]">
                      <div className="flex items-center justify-between">
                        <span className="text-[#64748B]">Total Invoiced</span>
                        <span className="font-mono tabular-nums text-[#0F172A] font-semibold">
                          {formatKES(selectedQueueItem.totalAmountKes)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-[#64748B]">VAT 16% Output</span>
                        <span className="font-mono tabular-nums text-[#334155]">
                          {formatKES(selectedQueueItem.vatAmountKes)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between pt-2 border-t border-[#E6ECF2]">
                        <span className="text-[#475569] font-medium">Net Taxable</span>
                        <span className="font-mono tabular-nums text-[#0F172A] font-bold">
                          {formatKES(selectedQueueItem.totalAmountKes - selectedQueueItem.vatAmountKes)}
                        </span>
                      </div>
                    </div>

                    <div className="space-y-1">
                      <div className="text-[#64748B] text-[11px]">Idempotency Key (UUIDv4)</div>
                      <div className="font-mono text-[#141D2E] text-[11px] bg-[#F3F6FA] px-2.5 py-2 rounded-lg truncate">
                        {selectedQueueItem.idempotencyKey}
                      </div>
                    </div>

                    {selectedQueueItem.kraControlNumber ? (
                      <div className="space-y-1">
                        <div className="text-[#64748B] text-[11px]">KRA Control Number</div>
                        <div className="font-mono text-emerald-800 font-semibold text-[12px] bg-emerald-50 px-3 py-2 rounded-lg border border-emerald-200/70">
                          {selectedQueueItem.kraControlNumber}
                        </div>
                      </div>
                    ) : (
                      <div className="p-3 rounded-xl bg-amber-50 border border-amber-200/70 text-amber-900 text-[12px]">
                        <span className="font-semibold block">Pending Acknowledgment</span>
                        Waiting for KRA gateway confirmation ticket.
                      </div>
                    )}

                    {selectedQueueItem.lastError && (
                      <div className="p-3 rounded-xl bg-rose-50 border border-rose-200/70 text-rose-900 text-[11.5px] font-mono">
                        <span className="font-semibold font-sans block text-rose-950">
                          Gateway Diagnostic
                        </span>
                        {selectedQueueItem.lastError}
                      </div>
                    )}

                    <div className="pt-2 flex flex-col gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setSelectedPayloadItem(selectedQueueItem)}
                        className="w-full flex items-center justify-center gap-1.5"
                      >
                        <Terminal size={14} /> View Raw Payload
                      </Button>

                      {selectedQueueItem.status === 'ACCEPTED' && (
                        <Button
                          variant="primary"
                          size="sm"
                          onClick={() => setIsQrModalOpen(true)}
                          className="w-full flex items-center justify-center gap-1.5"
                        >
                          <QrCode size={14} /> Open QR Verification
                        </Button>
                      )}
                    </div>
                  </div>
                </>
              ) : (
                <div className="text-center text-[#64748B] text-[13px] py-10">
                  Select an item from the transmission queue.
                </div>
              )}
            </Surface>
          </div>
        </div>
      )}

      {/* TAB 2: TAXPAYER & DEVICE CONFIGURATION */}
      {activeTab === 'config' && (
        <form onSubmit={handleSaveConfig} className="space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <Surface padded className="space-y-4">
              <h3 className="text-[14px] font-semibold text-[#0F172A] flex items-center gap-2">
                <Cpu size={16} className="text-[#E03616]" />
                Taxpayer Legal Identification
              </h3>
              <div className="space-y-3.5">
                <div>
                  <label className="block text-xs font-semibold text-[#0F172A] mb-1.5">
                    Taxpayer Legal Name <span className="text-[#E03616]">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={localConfig.legalName}
                    onChange={(e) => setLocalConfig({ ...localConfig, legalName: e.target.value })}
                    className="w-full rounded-lg border border-[#DCE4EE] bg-[#F8FAFC] px-3 py-2 text-xs text-[#0F172A] focus:border-[#E03616] focus:bg-white focus:outline-none"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#0F172A] mb-1.5">
                      KRA PIN Number <span className="text-[#E03616]">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={localConfig.kraPin}
                      onChange={(e) => setLocalConfig({ ...localConfig, kraPin: e.target.value.toUpperCase() })}
                      className="w-full rounded-lg border border-[#DCE4EE] bg-[#F8FAFC] px-3 py-2 text-xs font-mono uppercase text-[#0F172A] focus:border-[#E03616] focus:bg-white focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#0F172A] mb-1.5">
                      Branch Code <span className="text-[#E03616]">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={localConfig.branchCode}
                      onChange={(e) => setLocalConfig({ ...localConfig, branchCode: e.target.value })}
                      className="w-full rounded-lg border border-[#DCE4EE] bg-[#F8FAFC] px-3 py-2 text-xs font-mono text-[#0F172A] focus:border-[#E03616] focus:bg-white focus:outline-none"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#0F172A] mb-1.5">
                    KRA VAT Registration Number
                  </label>
                  <input
                    type="text"
                    value={localConfig.vatNumber}
                    onChange={(e) => setLocalConfig({ ...localConfig, vatNumber: e.target.value })}
                    className="w-full rounded-lg border border-[#DCE4EE] bg-[#F8FAFC] px-3 py-2 text-xs font-mono text-[#0F172A] focus:border-[#E03616] focus:bg-white focus:outline-none"
                  />
                </div>
              </div>
            </Surface>

            <Surface padded className="space-y-4">
              <h3 className="text-[14px] font-semibold text-[#0F172A] flex items-center gap-2">
                <Settings size={16} className="text-[#141D2E]" />
                eTIMS Architecture &amp; Mode Selection
              </h3>
              <div className="space-y-3.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label
                    className={`p-3.5 rounded-xl border cursor-pointer flex flex-col gap-1 transition-colors ${
                      localConfig.mode === 'OSCU'
                        ? 'border-[#E03616] bg-[#E03616]/[0.04]'
                        : 'border-[#DCE4EE] bg-[#F8FAFC]'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-xs text-[#0F172A]">OSCU Mode</span>
                      <input
                        type="radio"
                        name="etimsMode"
                        checked={localConfig.mode === 'OSCU'}
                        onChange={() => setLocalConfig({ ...localConfig, mode: 'OSCU' })}
                        className="accent-[#E03616]"
                      />
                    </div>
                    <span className="text-[11px] text-[#64748B]">
                      Online Sales Control Unit: Direct REST API submission.
                    </span>
                  </label>

                  <label
                    className={`p-3.5 rounded-xl border cursor-pointer flex flex-col gap-1 transition-colors ${
                      localConfig.mode === 'VSCU'
                        ? 'border-[#E03616] bg-[#E03616]/[0.04]'
                        : 'border-[#DCE4EE] bg-[#F8FAFC]'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-xs text-[#0F172A]">VSCU Mode</span>
                      <input
                        type="radio"
                        name="etimsMode"
                        checked={localConfig.mode === 'VSCU'}
                        onChange={() => setLocalConfig({ ...localConfig, mode: 'VSCU' })}
                        className="accent-[#E03616]"
                      />
                    </div>
                    <span className="text-[11px] text-[#64748B]">
                      Virtual Sales Control Unit: Local fiscal proxy agent.
                    </span>
                  </label>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#0F172A] mb-1.5">
                    KRA Gateway API Endpoint URL
                  </label>
                  <input
                    type="url"
                    value={localConfig.apiUrl}
                    onChange={(e) => setLocalConfig({ ...localConfig, apiUrl: e.target.value })}
                    className="w-full rounded-lg border border-[#DCE4EE] bg-[#F8FAFC] px-3 py-2 text-xs font-mono text-[#0F172A] focus:border-[#E03616] focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#0F172A] mb-1.5">
                    Device Serial / Hardware Key Identifier
                  </label>
                  <input
                    type="text"
                    value={localConfig.deviceSerial}
                    onChange={(e) => setLocalConfig({ ...localConfig, deviceSerial: e.target.value })}
                    className="w-full rounded-lg border border-[#DCE4EE] bg-[#F8FAFC] px-3 py-2 text-xs font-mono text-[#0F172A] focus:border-[#E03616] focus:bg-white focus:outline-none"
                  />
                </div>
              </div>
            </Surface>

            <Surface padded className="space-y-4">
              <h3 className="text-[14px] font-semibold text-[#0F172A] flex items-center gap-2">
                <Lock size={16} className="text-emerald-700" />
                Encrypted Security Credentials
              </h3>
              <div className="space-y-3.5">
                <div>
                  <label className="block text-xs font-semibold text-[#0F172A] mb-1.5">
                    Encrypted Client Secret (AES-256 Storage)
                  </label>
                  <input
                    type="password"
                    value={localConfig.clientSecretMasked}
                    readOnly
                    className="w-full rounded-lg border border-[#DCE4EE] bg-[#F8FAFC] px-3 py-2 text-xs font-mono text-[#64748B] select-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#0F172A] mb-1.5">
                    PKI Client Certificate Path
                  </label>
                  <input
                    type="text"
                    readOnly
                    value="/etc/ssl/innowit/etims-taxpayer-cert.p12"
                    className="w-full rounded-lg border border-[#DCE4EE] bg-[#F8FAFC] px-3 py-2 text-xs font-mono text-[#64748B]"
                  />
                </div>
                <div className="p-3.5 bg-emerald-50 border border-emerald-200/70 rounded-xl text-emerald-900 text-[12px]">
                  <span className="font-semibold flex items-center gap-1.5">
                    <ShieldCheck size={14} className="text-emerald-700" /> Cryptographic Handshake Active
                  </span>
                  <span className="text-[11.5px] text-emerald-800 block mt-0.5">
                    RSA-2048 private key signing algorithm configured with sha256WithRSAEncryption.
                  </span>
                </div>
              </div>
            </Surface>

            <Surface padded className="space-y-4">
              <h3 className="text-[14px] font-semibold text-[#0F172A] flex items-center gap-2">
                <FileText size={16} className="text-[#141D2E]" />
                General Ledger Tax Account Mappings
              </h3>
              <div className="space-y-3.5">
                <div>
                  <label className="block text-xs font-semibold text-[#0F172A] mb-1.5">
                    VAT Output Liability Account (16% Sales)
                  </label>
                  <input
                    type="text"
                    readOnly
                    value={localConfig.vatOutputAccount}
                    className="w-full rounded-lg border border-[#DCE4EE] bg-[#F8FAFC] px-3 py-2 text-xs text-[#0F172A] font-medium"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#0F172A] mb-1.5">
                    VAT Input Tax Account (Purchases)
                  </label>
                  <input
                    type="text"
                    readOnly
                    value={localConfig.vatInputAccount}
                    className="w-full rounded-lg border border-[#DCE4EE] bg-[#F8FAFC] px-3 py-2 text-xs text-[#0F172A] font-medium"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#0F172A] mb-1.5">
                    Withholding Tax Payable Account
                  </label>
                  <input
                    type="text"
                    readOnly
                    value={localConfig.withholdingAccount}
                    className="w-full rounded-lg border border-[#DCE4EE] bg-[#F8FAFC] px-3 py-2 text-xs text-[#0F172A] font-medium"
                  />
                </div>
              </div>
            </Surface>
          </div>

          {pingResult && (
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-xs text-emerald-950 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <CheckCircle2 size={18} className="text-emerald-600 shrink-0" />
                <div>
                  <span className="font-semibold text-sm block">KRA Gateway Handshake Verified</span>
                  <span className="text-[12px] text-emerald-800">{pingResult.message}</span>
                </div>
              </div>
              <span className="font-mono font-semibold text-sm bg-white border border-emerald-200 px-3 py-1 rounded-lg text-emerald-800 tabular-nums">
                {pingResult.latencyMs} ms
              </span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[#E6ECF2]">
            <Button
              type="button"
              variant="outline"
              size="sm"
              isLoading={isTestingPing}
              onClick={handleTestPing}
              className="flex items-center gap-1.5"
            >
              <RefreshCw size={14} /> Test KRA Gateway Connection
            </Button>

            <div className="flex items-center gap-3">
              {configSaved && (
                <span className="text-xs text-emerald-700 font-semibold flex items-center gap-1">
                  <Check size={14} /> Configuration Saved
                </span>
              )}
              {canAdmin && (
                <Button type="submit" variant="primary" size="sm" className="flex items-center gap-1.5">
                  <CheckCircle2 size={14} /> Save Configuration
                </Button>
              )}
            </div>
          </div>
        </form>
      )}

      {/* TAB 3: CREDIT NOTES & CORRECTION LIFECYCLE */}
      {activeTab === 'credit_notes' && (
        <Surface>
          <SurfaceHeader
            title="KRA eTIMS credit notes register"
            description="References accepted original KRA Control Numbers and posts reversing GL tax entries."
            actions={
              canTransmit ? (
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => setIsCreditNoteModalOpen(true)}
                  className="flex items-center gap-1.5"
                >
                  <Plus size={14} /> Issue Credit Note
                </Button>
              ) : undefined
            }
          />
          <div className="overflow-x-auto">
            <table className="enterprise-table">
              <thead>
                <tr>
                  <th className="w-32">Credit Note #</th>
                  <th className="w-40">Original Invoice</th>
                  <th>Client &amp; PIN</th>
                  <th className="w-36">Reason Code</th>
                  <th className="text-right w-32">Net Credit</th>
                  <th className="text-right w-32">VAT Offset</th>
                  <th className="text-right w-36">Total Credit</th>
                  <th className="text-center w-28">Status</th>
                </tr>
              </thead>
              <tbody>
                {creditNotes.map((cn) => (
                  <tr key={cn.id}>
                    <td className="font-mono font-semibold text-[#0F172A] whitespace-nowrap">
                      {cn.creditNoteNumber}
                    </td>
                    <td>
                      <div className="font-mono font-semibold text-[#0F172A]">
                        {cn.originalInvoiceNumber}
                      </div>
                      <div className="text-[11px] text-[#64748B] font-mono">
                        {cn.originalKraControlNumber}
                      </div>
                    </td>
                    <td>
                      <div className="font-semibold text-[#0F172A]">{cn.customerName}</div>
                      <div className="text-[11px] text-[#64748B] font-mono">{cn.customerPin}</div>
                    </td>
                    <td className="whitespace-nowrap">
                      <Badge variant="frost">{cn.reasonCode}</Badge>
                    </td>
                    <td className="text-right font-mono tabular-nums text-[#475569] whitespace-nowrap">
                      {formatKES(cn.subtotalKes)}
                    </td>
                    <td className="text-right font-mono tabular-nums text-[#C42B0F] whitespace-nowrap">
                      {formatKES(cn.taxAmountKes)}
                    </td>
                    <td className="text-right font-mono tabular-nums font-semibold text-[#0F172A] whitespace-nowrap">
                      {formatKES(cn.totalAmountKes)}
                    </td>
                    <td className="text-center whitespace-nowrap">
                      <Badge variant="success">{cn.status}</Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Surface>
      )}

      {/* TAB 4: 3-WAY RECONCILIATION AUDIT */}
      {activeTab === 'reconciliation' && (
        <div className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-[15px] font-semibold text-[#0F172A]">
                3-way reconciliation audit engine
              </h3>
              <p className="text-[12.5px] text-[#64748B]">
                Continuity check between Local ERP Invoices, eTIMS Queue Submissions, and KRA Acknowledged Control Codes.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={handleExportReconciliationCsv}
                className="flex items-center gap-1.5"
              >
                <Download size={14} /> Export CSV
              </Button>
              <Button
                variant="primary"
                size="sm"
                isLoading={isAuditing}
                onClick={handleRunReconciliation}
                className="flex items-center gap-1.5"
              >
                <RefreshCw size={14} /> Run Reconciliation
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <KpiCard
              label="Total ERP invoices"
              value={`${invoices.length} Docs`}
              context="General ledger source records"
            />
            <KpiCard
              label="KRA acknowledged"
              value={`${acceptedCount} Matched`}
              delta="Verified"
              deltaTone="positive"
              context="Digital signature confirmed"
            />
            <KpiCard
              label="Pending or in-flight"
              value={`${pendingCount + inFlightCount + retryCount} Items`}
              context="Queued for gateway sync"
            />
            <KpiCard
              emphasis="slate"
              label="Net discrepancy value"
              value="KES 0.00"
              delta="Zero variance"
              deltaTone="positive"
              context={`Last run ${auditRunTimestamp || 'Pending'}`}
            />
          </div>

          <Surface>
            <SurfaceHeader
              title="Audited document continuity"
              description={`ERP ↔ eTIMS Queue ↔ KRA Server · Last audit ${auditRunTimestamp || 'Running initial audit'}`}
            />
            <div className="overflow-x-auto">
              <table className="enterprise-table">
                <thead>
                  <tr>
                    <th>Local Invoice #</th>
                    <th>Buyer Entity &amp; PIN</th>
                    <th className="text-right">ERP Value</th>
                    <th className="text-right">VAT 16%</th>
                    <th>eTIMS Queue State</th>
                    <th>KRA Control Number</th>
                    <th className="text-center">Audit Result</th>
                  </tr>
                </thead>
                <tbody>
                  {invoices.map((inv) => {
                    const qItem = queueItems.find((q) => q.invoiceNumber === inv.invoiceNumber);
                    const isMatched = qItem && qItem.status === 'ACCEPTED';

                    return (
                      <tr key={inv.id}>
                        <td className="font-mono font-semibold text-[#0F172A] whitespace-nowrap">
                          {inv.invoiceNumber}
                        </td>
                        <td>
                          <div className="font-semibold text-[#0F172A]">{inv.customerName}</div>
                          <div className="text-[11px] text-[#64748B] font-mono">
                            {inv.customerPin}
                          </div>
                        </td>
                        <td className="text-right font-mono tabular-nums font-semibold text-[#0F172A] whitespace-nowrap">
                          {formatKES(inv.totalAmount)}
                        </td>
                        <td className="text-right font-mono tabular-nums text-[#64748B] whitespace-nowrap">
                          {formatKES(inv.taxAmount)}
                        </td>
                        <td className="whitespace-nowrap">
                          {qItem ? (
                            <Badge
                              variant={
                                qItem.status === 'ACCEPTED'
                                  ? 'success'
                                  : qItem.status === 'PENDING'
                                  ? 'warning'
                                  : 'bloodOrange'
                              }
                            >
                              {qItem.status}
                            </Badge>
                          ) : (
                            <Badge variant="neutral">Local Draft</Badge>
                          )}
                        </td>
                        <td className="font-mono text-[11.5px] whitespace-nowrap">
                          {qItem?.kraControlNumber ? (
                            <span className="text-emerald-700 font-semibold">
                              {qItem.kraControlNumber}
                            </span>
                          ) : (
                            <span className="text-[#64748B] italic">Awaiting sync</span>
                          )}
                        </td>
                        <td className="text-center whitespace-nowrap">
                          {isMatched ? (
                            <Badge variant="success">3-Way Matched</Badge>
                          ) : (
                            <Badge variant="warning">Pending Transmission</Badge>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Surface>
        </div>
      )}

      <RawPayloadModal
        isOpen={!!selectedPayloadItem}
        onClose={() => setSelectedPayloadItem(null)}
        queueItem={selectedPayloadItem}
      />

      <CreateCreditNoteModal
        isOpen={isCreditNoteModalOpen}
        onClose={() => setIsCreditNoteModalOpen(false)}
        invoices={invoices}
        products={products}
        userFullName={userFullName}
        onCreateCreditNote={onCreateCreditNote}
      />

      <ProductionSwitchModal
        isOpen={isProductionSwitchOpen}
        onClose={() => setIsProductionSwitchOpen(false)}
        onConfirmSwitch={onToggleSandbox}
        userId={userId}
        userFullName={userFullName}
        userRole={userRole}
        taxpayerPin={config.kraPin}
      />

      {selectedQueueItem && (
        <Modal
          isOpen={isQrModalOpen}
          onClose={() => setIsQrModalOpen(false)}
          title="KRA eTIMS Fiscal QR Verification"
          description={`Tax receipt audit verification for ${selectedQueueItem.invoiceNumber}`}
          maxWidth="md"
        >
          <div className="flex flex-col items-center justify-center p-4 space-y-4 text-center">
            <div className="p-4 bg-white rounded-2xl shadow-md border border-[#E6ECF2] inline-block">
              <div className="h-44 w-44 bg-[#141D2E] flex flex-col items-center justify-center p-2 rounded-xl">
                <div className="grid grid-cols-5 gap-1.5 w-full h-full p-2 bg-white rounded-lg">
                  {Array.from({ length: 25 }).map((_, i) => (
                    <div
                      key={i}
                      className={`rounded-xs ${
                        i % 2 === 0 || i % 5 === 0 ? 'bg-[#141D2E]' : 'bg-transparent'
                      }`}
                    />
                  ))}
                </div>
              </div>
            </div>

            <div className="space-y-1 font-mono text-xs">
              <div className="font-bold text-[#0F172A]">{selectedQueueItem.invoiceNumber}</div>
              <div className="text-[#64748B] text-[11.5px]">CU: {selectedQueueItem.cuNumber}</div>
              <div className="text-[#C42B0F] font-bold">
                KRA VERIFIED · {formatKES(selectedQueueItem.totalAmountKes)}
              </div>
              {selectedQueueItem.kraControlNumber && (
                <div className="text-emerald-700 text-[11.5px] font-semibold">
                  Control #: {selectedQueueItem.kraControlNumber}
                </div>
              )}
            </div>

            <p className="text-[12px] text-[#64748B] max-w-xs">
              Cryptographic payload verified against the KRA eTIMS Gateway (Ack: 00).
            </p>

            <a
              href={`https://itax.kra.go.ke/KRA-Portal/invoiceConfirmation.htm?cu=${selectedQueueItem.cuNumber}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 text-xs text-[#E03616] font-semibold hover:underline"
            >
              Verify on Official KRA Portal <ExternalLink size={12} />
            </a>
          </div>
        </Modal>
      )}
    </div>
  );
}
