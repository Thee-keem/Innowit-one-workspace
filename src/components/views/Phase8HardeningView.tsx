import React, { useState, useMemo } from 'react';
import {
  ShieldCheck,
  Play,
  Download,
  RotateCcw,
  Lock,
  CheckCircle2,
  XCircle,
  Users,
  Database,
  ChevronDown,
  ChevronRight,
  KeyRound,
  Activity,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { PageHeader } from '@/components/ui/PageHeader';
import { KpiCard } from '@/components/ui/KpiCard';
import { Surface, SurfaceHeader } from '@/components/ui/Surface';
import { SectionTabs } from '@/components/ui/SectionTabs';
import {
  Account,
  JournalEntry,
  ProductRecord,
  InvoiceRecord,
  CustomerRecord,
  PurchaseOrderRecord,
  StockMovementRecord,
  WarehouseStockRecord,
  EtimsQueueItem,
  CreditNoteRecord,
  UserSessionPayload,
} from '@/types';
import { runAllAcceptanceGates, TestSuiteSummary } from '@/tests/acceptanceGates';
import {
  loadAirGapStatus,
  validateOutboundTransmission,
  KRA_ENDPOINTS,
} from '@/modules/etims/airgap';
import { getSeedManifest } from '@/modules/seed/reset';
import { ROLE_METADATA } from '@/modules/auth/rbac';
import { ProductionSwitchModal } from '@/components/etims/ProductionSwitchModal';

interface Phase8HardeningViewProps {
  accounts: Account[];
  journalEntries: JournalEntry[];
  products: ProductRecord[];
  invoices: InvoiceRecord[];
  customers: CustomerRecord[];
  purchaseOrders: PurchaseOrderRecord[];
  stockMovements: StockMovementRecord[];
  warehouseStocks: WarehouseStockRecord[];
  queueItems: EtimsQueueItem[];
  creditNotes: CreditNoteRecord[];
  allUsers: UserSessionPayload[];
  currentUser: UserSessionPayload;
  isSandbox: boolean;
  taxpayerPin: string;
  onLockSandbox: () => void;
  onActivateProduction: () => void;
  onResetDemoData: () => void;
  onSwitchUser: (user: UserSessionPayload) => void;
}

type HardeningTab = 'gates' | 'airgap' | 'seeding';

export function Phase8HardeningView({
  accounts,
  journalEntries,
  products,
  invoices,
  customers,
  purchaseOrders,
  stockMovements,
  warehouseStocks,
  queueItems,
  creditNotes,
  allUsers,
  currentUser,
  isSandbox,
  taxpayerPin,
  onLockSandbox,
  onActivateProduction,
  onResetDemoData,
  onSwitchUser,
}: Phase8HardeningViewProps) {
  const [activeTab, setActiveTab] = useState<HardeningTab>('gates');
  const [expandedGates, setExpandedGates] = useState<Record<string, boolean>>({
    gate_1_accounting: true,
    gate_2_inventory: false,
    gate_3_integration: false,
    gate_4_etims: true,
    gate_5_rbac: false,
  });
  const [suiteResult, setSuiteResult] = useState<TestSuiteSummary>(() =>
    runAllAcceptanceGates({
      accounts,
      journalEntries,
      products,
      invoices,
      customers,
      purchaseOrders,
      stockMovements,
      warehouseStocks,
      queueItems,
      creditNotes,
    })
  );
  const [probeResults, setProbeResults] = useState<
    { label: string; endpoint: string; allowed: boolean; reason: string }[] | null
  >(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [resetNotice, setResetNotice] = useState<string | null>(null);
  const [isProductionModalOpen, setIsProductionModalOpen] = useState(false);

  const airGapStatus = useMemo(() => loadAirGapStatus(), [isSandbox]);
  const seedManifest = useMemo(() => getSeedManifest(), []);

  const handleRunGates = () => {
    const result = runAllAcceptanceGates({
      accounts,
      journalEntries,
      products,
      invoices,
      customers,
      purchaseOrders,
      stockMovements,
      warehouseStocks,
      queueItems,
      creditNotes,
    });
    setSuiteResult(result);
    const expanded: Record<string, boolean> = {};
    for (const g of result.gates) {
      expanded[g.id] = !g.passed || expandedGates[g.id] || false;
    }
    setExpandedGates(expanded);
  };

  const handleExportReport = () => {
    const payload = {
      generatedAt: new Date().toISOString(),
      executedBy: `${currentUser.fullName} (${currentUser.role})`,
      environment: isSandbox ? 'SANDBOX' : 'PRODUCTION',
      airGapStatus,
      suiteResult,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `Innowit_Acceptance_Gates_${Date.now()}.json`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleRunAirGapProbe = () => {
    const prodInSandbox = validateOutboundTransmission(KRA_ENDPOINTS.PRODUCTION, true);
    const prodNonProdEnv = validateOutboundTransmission(KRA_ENDPOINTS.PRODUCTION, false, 'staging');
    const prodCurrentState = validateOutboundTransmission(KRA_ENDPOINTS.PRODUCTION, isSandbox);
    const sandboxCurrentState = validateOutboundTransmission(KRA_ENDPOINTS.SANDBOX, isSandbox);

    setProbeResults([
      {
        label: 'Probe 1: Production KRA Endpoint in Sandbox Mode',
        endpoint: KRA_ENDPOINTS.PRODUCTION,
        allowed: prodInSandbox.allowed,
        reason: prodInSandbox.reason,
      },
      {
        label: 'Probe 2: Production KRA Endpoint with APP_ENV=staging',
        endpoint: KRA_ENDPOINTS.PRODUCTION,
        allowed: prodNonProdEnv.allowed,
        reason: prodNonProdEnv.reason,
      },
      {
        label: 'Probe 3: Production KRA Endpoint under Current Session State',
        endpoint: KRA_ENDPOINTS.PRODUCTION,
        allowed: prodCurrentState.allowed,
        reason: prodCurrentState.reason,
      },
      {
        label: 'Probe 4: Sandbox KRA Test Endpoint under Current Session State',
        endpoint: KRA_ENDPOINTS.SANDBOX,
        allowed: sandboxCurrentState.allowed,
        reason: sandboxCurrentState.reason,
      },
    ]);
  };

  const handleExecuteReset = () => {
    onResetDemoData();
    setConfirmReset(false);
    setResetNotice('Workspace restored to verified baseline seed state.');
    setTimeout(() => setResetNotice(null), 4000);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        kicker="System Governance & Audit"
        meta={
          suiteResult.allPassed
            ? `${suiteResult.passedGates}/${suiteResult.totalGates} gates passing`
            : `${suiteResult.failedGates} gate(s) failed`
        }
        title="Hardening & Acceptance Gates"
        description="Live verification of the 5 mandatory acceptance gates, Kenya eTIMS air-gap isolation, and 12-role demo provisioning."
        actions={
          <>
            <Button
              variant="outline"
              size="sm"
              onClick={handleExportReport}
              className="flex items-center gap-1.5"
            >
              <Download size={14} /> Export JSON
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={handleRunGates}
              className="flex items-center gap-1.5"
            >
              <Play size={14} /> Run All 5 Gates
            </Button>
          </>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard
          emphasis="slate"
          label="Acceptance gates"
          value={`${suiteResult.passedGates} / ${suiteResult.totalGates}`}
          delta={`${suiteResult.passedAssertions}/${suiteResult.totalAssertions} checks`}
          deltaTone={suiteResult.allPassed ? 'positive' : 'negative'}
          context="Automated integrity suite"
          icon={<ShieldCheck size={16} />}
        />
        <KpiCard
          label="Execution latency"
          value={`${suiteResult.totalDurationMs} ms`}
          context={`Last run ${suiteResult.timestamp}`}
          icon={<Activity size={16} />}
        />
        <KpiCard
          label="eTIMS air-gap status"
          value={isSandbox ? 'Sandbox Locked' : 'Production Active'}
          context={
            isSandbox
              ? 'Production KRA traffic blocked'
              : `Certified by ${airGapStatus.certifiedBy || 'Super Admin'}`
          }
          icon={<Lock size={16} className="text-[#E03616]" />}
        />
        <KpiCard
          label="RBAC demo identities"
          value={`${allUsers.length} Roles`}
          context={`Active · ${ROLE_METADATA[currentUser.role]?.label || currentUser.role}`}
          icon={<Users size={16} />}
        />
      </div>

      <SectionTabs<HardeningTab>
        variant="underline"
        activeId={activeTab}
        onChange={setActiveTab}
        items={[
          { id: 'gates', label: 'Acceptance Gates', count: suiteResult.totalGates, icon: <ShieldCheck size={15} /> },
          { id: 'airgap', label: 'Air-Gap Probes', icon: <Lock size={15} /> },
          { id: 'seeding', label: 'Seeding & Accounts', count: allUsers.length, icon: <Database size={15} /> },
        ]}
      />

      {activeTab === 'gates' && (
        <div className="space-y-3">
          {suiteResult.gates.map((gate) => {
            const isExpanded = Boolean(expandedGates[gate.id]);
            return (
              <Surface key={gate.id}>
                <button
                  type="button"
                  onClick={() =>
                    setExpandedGates((prev) => ({ ...prev, [gate.id]: !prev[gate.id] }))
                  }
                  className="w-full px-5 py-4 flex items-center justify-between text-left hover:bg-[#FAFBFD] transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {gate.passed ? (
                      <CheckCircle2 size={18} className="text-emerald-600 shrink-0" />
                    ) : (
                      <XCircle size={18} className="text-[#E03616] shrink-0" />
                    )}
                    <div className="min-w-0">
                      <div className="text-[14px] font-semibold text-[#0F172A] truncate">
                        {gate.name}
                      </div>
                      <div className="text-[12px] text-[#64748B] mt-0.5 flex items-center gap-2 flex-wrap">
                        <span>{gate.category}</span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {gate.assertions.filter((a) => a.passed).length}/{gate.assertions.length} assertions passed
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">{gate.durationMs} ms</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 shrink-0 ml-4">
                    <Badge variant={gate.passed ? 'success' : 'danger'}>
                      {gate.passed ? 'PASSED' : 'FAILED'}
                    </Badge>
                    {isExpanded ? (
                      <ChevronDown size={16} className="text-[#64748B]" />
                    ) : (
                      <ChevronRight size={16} className="text-[#64748B]" />
                    )}
                  </div>
                </button>

                {isExpanded && (
                  <div className="border-t border-[#EEF2F6] divide-y divide-[#EEF2F6] bg-[#FAFBFD]">
                    {gate.assertions.map((assertion, idx) => (
                      <div
                        key={idx}
                        className="px-5 py-3.5 flex items-start justify-between gap-4 text-[12.5px]"
                      >
                        <div className="flex items-start gap-2.5 min-w-0">
                          {assertion.passed ? (
                            <CheckCircle2 size={15} className="text-emerald-600 shrink-0 mt-0.5" />
                          ) : (
                            <XCircle size={15} className="text-[#E03616] shrink-0 mt-0.5" />
                          )}
                          <div className="min-w-0">
                            <div className="font-semibold text-[#0F172A]">{assertion.check}</div>
                            <div className="text-[#64748B] mt-0.5">{assertion.message}</div>
                          </div>
                        </div>
                        <span
                          className={`font-mono text-[11px] font-bold shrink-0 ${
                            assertion.passed ? 'text-emerald-700' : 'text-[#C42B0F]'
                          }`}
                        >
                          {assertion.passed ? 'PASS' : 'FAIL'}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </Surface>
            );
          })}
        </div>
      )}

      {activeTab === 'airgap' && (
        <Surface padded className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#EEF2F6] pb-4">
            <div>
              <h2 className="text-[15px] font-semibold text-[#0F172A] flex items-center gap-2">
                <Lock size={16} className="text-[#E03616]" />
                eTIMS Air-Gap Environment &amp; Certification Control
              </h2>
              <p className="text-[12.5px] text-[#64748B] mt-1">
                Verifies that Sandbox mode and non-production deployments cannot dispatch traffic to{' '}
                <span className="font-mono text-[#0F172A]">{KRA_ENDPOINTS.PRODUCTION}</span>.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <Button variant="outline" size="sm" onClick={handleRunAirGapProbe}>
                Run Network Probes
              </Button>
              {isSandbox ? (
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => setIsProductionModalOpen(true)}
                  className="flex items-center gap-1.5"
                >
                  <KeyRound size={14} /> Dual-Step Unlock...
                </Button>
              ) : (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={onLockSandbox}
                  className="flex items-center gap-1.5"
                >
                  <ShieldCheck size={14} className="text-emerald-700" /> Re-Engage Lock
                </Button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-[12.5px]">
            <div className="p-4 rounded-xl border border-[#EEF2F6] bg-[#F8FAFC]">
              <div className="text-[#64748B]">Current Mode</div>
              <div className="mt-1 font-mono font-semibold text-[#0F172A]">
                {isSandbox ? 'SANDBOX (ISOLATED)' : 'PRODUCTION (LIVE)'}
              </div>
            </div>
            <div className="p-4 rounded-xl border border-[#EEF2F6] bg-[#F8FAFC]">
              <div className="text-[#64748B]">Super Admin Certified</div>
              <div className="mt-1 font-mono font-semibold text-[#0F172A]">
                {airGapStatus.superAdminCertified ? 'TRUE (VERIFIED)' : 'FALSE (LOCKED)'}
              </div>
            </div>
            <div className="p-4 rounded-xl border border-[#EEF2F6] bg-[#F8FAFC]">
              <div className="text-[#64748B]">Active Endpoint Target</div>
              <div className="mt-1 font-mono text-[11.5px] text-[#0F172A] truncate">
                {isSandbox ? KRA_ENDPOINTS.SANDBOX : airGapStatus.activeEndpointUrl}
              </div>
            </div>
          </div>

          {probeResults && (
            <div className="border-t border-[#EEF2F6] pt-4 space-y-2.5">
              <div className="text-[13px] font-semibold text-[#0F172A]">
                Outbound endpoint validation probe results
              </div>
              <div className="divide-y divide-[#EEF2F6] rounded-xl border border-[#EEF2F6] overflow-hidden">
                {probeResults.map((probe, idx) => (
                  <div
                    key={idx}
                    className="p-3.5 bg-white flex flex-wrap items-start justify-between gap-3 text-[12.5px]"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-[#0F172A]">{probe.label}</div>
                      <div className="text-[12px] text-[#64748B] mt-0.5">{probe.reason}</div>
                    </div>
                    <Badge variant={probe.allowed ? 'success' : 'sandbox'} className="shrink-0">
                      {probe.allowed ? 'PERMITTED' : 'BLOCKED'}
                    </Badge>
                  </div>
                ))}
              </div>
            </div>
          )}
        </Surface>
      )}

      {activeTab === 'seeding' && (
        <div className="space-y-5">
          <Surface padded className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#EEF2F6] pb-4">
              <div>
                <h2 className="text-[15px] font-semibold text-[#0F172A] flex items-center gap-2">
                  <Database size={16} className="text-[#E03616]" />
                  Workspace Seed Manifest &amp; Clean Reset
                </h2>
                <p className="text-[12.5px] text-[#64748B] mt-1">
                  {seedManifest.organization} · KRA PIN {seedManifest.kraPin} · CLI:{' '}
                  <span className="font-mono font-medium text-[#0F172A]">npm run db:seed</span>
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {!confirmReset ? (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setConfirmReset(true)}
                    className="flex items-center gap-1.5"
                  >
                    <RotateCcw size={14} /> Reset Demo Workspace
                  </Button>
                ) : (
                  <>
                    <Button variant="primary" size="sm" onClick={handleExecuteReset}>
                      Confirm Reset
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => setConfirmReset(false)}>
                      Cancel
                    </Button>
                  </>
                )}
              </div>
            </div>

            {resetNotice && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-[12.5px] text-emerald-900 font-medium">
                {resetNotice}
              </div>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              {[
                { label: 'Branches', val: seedManifest.counts.branches },
                { label: 'RBAC Users', val: seedManifest.counts.users },
                { label: 'GL Accounts', val: seedManifest.counts.accounts },
                { label: 'Journal Entries', val: seedManifest.counts.journalEntries },
                { label: 'Invoices', val: seedManifest.counts.invoices },
                { label: 'CRM Customers', val: seedManifest.counts.customers },
                { label: 'Deals', val: seedManifest.counts.deals },
                { label: 'Products', val: seedManifest.counts.products },
                { label: 'Warehouses', val: seedManifest.counts.warehouses },
                { label: 'Employees', val: seedManifest.counts.employees },
                { label: 'eTIMS Queue', val: seedManifest.counts.etimsQueueItems },
                { label: 'Automation Rules', val: seedManifest.counts.automationRules },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="p-3.5 rounded-xl border border-[#EEF2F6] bg-[#F8FAFC]"
                >
                  <div className="text-[11.5px] text-[#64748B]">{stat.label}</div>
                  <div className="mt-0.5 text-[18px] font-bold font-mono tabular-nums text-[#0F172A]">
                    {stat.val}
                  </div>
                </div>
              ))}
            </div>
          </Surface>

          <Surface>
            <SurfaceHeader
              title="12 provisioned RBAC demo personas"
              description="Select Simulate Role to switch the active session perspective."
            />
            <div className="overflow-x-auto">
              <table className="enterprise-table">
                <thead>
                  <tr>
                    <th>Role</th>
                    <th>Full Name</th>
                    <th>Email</th>
                    <th>Title</th>
                    <th className="text-right">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {allUsers.map((u) => {
                    const isCurrent = u.userId === currentUser.userId;
                    return (
                      <tr key={u.userId}>
                        <td className="font-mono font-semibold text-[#0F172A] whitespace-nowrap">
                          {u.role}
                        </td>
                        <td className="font-semibold text-[#0F172A] whitespace-nowrap">
                          {u.fullName}
                        </td>
                        <td className="font-mono text-[#64748B] whitespace-nowrap">{u.email}</td>
                        <td className="text-[#475569]">{u.title}</td>
                        <td className="text-right whitespace-nowrap">
                          {isCurrent ? (
                            <Badge variant="bloodOrange">Active Session</Badge>
                          ) : (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => onSwitchUser(u)}
                              className="h-7 px-2.5 text-[11.5px]"
                            >
                              Simulate Role
                            </Button>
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

      <ProductionSwitchModal
        isOpen={isProductionModalOpen}
        onClose={() => setIsProductionModalOpen(false)}
        onConfirmSwitch={onActivateProduction}
        userId={currentUser.userId}
        userFullName={currentUser.fullName}
        userRole={currentUser.role}
        taxpayerPin={taxpayerPin}
      />
    </div>
  );
}
