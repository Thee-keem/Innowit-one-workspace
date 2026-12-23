import React, { useState, useMemo } from 'react';
import {
  Zap,
  Play,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Plus,
  Shield,
  Search,
  Filter,
  Eye,
  RefreshCw,
  Bell,
  Mail,
  FileText,
  Sliders,
  Check,
  X,
  ChevronDown,
  ChevronUp,
  Trash2,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Modal } from '@/components/ui/Modal';
import { Table, Column } from '@/components/ui/Table';
import { KPICard, KPICardGrid } from '@/components/ui/KPICard';
import { Tabs, TabPanel } from '@/components/ui/Tabs';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Alert } from '@/components/ui/Alert';
import { EmptyState } from '@/components/ui/EmptyState';
import { Skeleton } from '@/components/ui/Skeleton';
import { Progress } from '@/components/ui/Progress';
import {
  AutomationRule,
  AutomationExecutionLog,
  AutomationTrigger,
  AutomationActionType,
  UserRole,
} from '@/types';
import { classifyAutomationHealth } from '@/modules/automation/health';

interface WorkflowAutomationsViewProps {
  rules: AutomationRule[];
  logs: AutomationExecutionLog[];
  onToggleRule: (ruleId: string) => void;
  onRunEngine: () => void;
  onCreateRule: (newRule: AutomationRule) => void;
  onRunSingleRule?: (rule: AutomationRule) => void;
  onDeleteRule?: (rule: AutomationRule) => void;
  userRole: UserRole;
  userFullName: string;
}

const TRIGGER_LABELS: Record<AutomationTrigger, string> = {
  STOCK_BELOW_REORDER: 'Stock Below Reorder',
  INVOICE_OVERDUE_15D: 'Invoice Overdue 15 Days',
  DEAL_MOVED_NEGOTIATION: 'Deal Moved to Negotiation',
  PO_AWAITING_APPROVAL: 'PO Awaiting Approval',
  ETIMS_TRANSMISSION_FAILED: 'eTIMS Transmission Failed',
  PAYROLL_PENDING_APPROVAL: 'Payroll Pending Approval',
};

const ACTION_LABELS: Record<AutomationActionType, string> = {
  IN_APP_NOTIFICATION: 'In-App Notification',
  EMAIL_DISPATCH: 'Email Dispatch',
  DRAFT_PURCHASE_REQUISITION: 'Draft Purchase Requisition',
  FLAG_HIGH_PRIORITY_TASK: 'Flag High Priority Task',
  ESCALATE_TO_EXECUTIVE: 'Escalate to Executive',
};

const ACTION_ICONS: Record<AutomationActionType, React.ReactNode> = {
  IN_APP_NOTIFICATION: <Bell size={10} />,
  EMAIL_DISPATCH: <Mail size={10} />,
  DRAFT_PURCHASE_REQUISITION: <FileText size={10} />,
  FLAG_HIGH_PRIORITY_TASK: <AlertTriangle size={10} />,
  ESCALATE_TO_EXECUTIVE: <Shield size={10} />,
};

export function WorkflowAutomationsView({
  rules,
  logs,
  onToggleRule,
  onRunEngine,
  onCreateRule,
  onRunSingleRule,
  onDeleteRule,
  userRole,
  userFullName,
}: WorkflowAutomationsViewProps) {
  const [activeTab, setActiveTab] = useState<'RULES' | 'LOGS'>('RULES');
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [selectedLog, setSelectedLog] = useState<AutomationExecutionLog | null>(null);
  const [logFilter, setLogFilter] = useState<'ALL' | 'SUCCESS' | 'WARNING' | 'SKIPPED'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [isScanning, setIsScanning] = useState(false);

  // Form State for New Rule
  const [ruleName, setRuleName] = useState('');
  const [ruleDesc, setRuleDesc] = useState('');
  const [ruleTrigger, setRuleTrigger] = useState<AutomationTrigger>('STOCK_BELOW_REORDER');
  const [conditionField, setConditionField] = useState('quantityOnHand');
  const [conditionOp, setConditionOp] = useState<'EQUALS' | 'LESS_EQUAL' | 'GREATER_THAN'>('LESS_EQUAL');
  const [conditionVal, setConditionVal] = useState('reorderLevel');
  const [ruleAction, setRuleAction] = useState<AutomationActionType>('IN_APP_NOTIFICATION');
  const [targetRole, setTargetRole] = useState<UserRole | 'ALL'>('ALL');

  const handleManualScan = () => {
    setIsScanning(true);
    setTimeout(() => {
      onRunEngine();
      setIsScanning(false);
    }, 600);
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!ruleName.trim()) return;

    const newRule: AutomationRule = {
      id: `rule_custom_${Date.now().toString(36)}`,
      name: ruleName,
      description: ruleDesc || 'Custom automation rule created by ' + userFullName,
      trigger: ruleTrigger,
      triggerLabel: `${ruleTrigger.replace(/_/g, ' ')} (${conditionField} ${conditionOp} ${conditionVal})`,
      conditions: [
        {
          field: conditionField,
          operator: conditionOp,
          value: conditionVal,
        },
      ],
      actionType: ruleAction,
      actionLabel: `${ruleAction.replace(/_/g, ' ')} &rarr; ${targetRole}`,
      targetRole,
      isActive: true,
      executionCount: 0,
      lastExecutedAt: undefined,
    };

    onCreateRule(newRule);
    setIsCreateModalOpen(false);
    setRuleName('');
    setRuleDesc('');
  };

  // Computed values
  const filteredLogs = useMemo(() =>
    logs.filter((log) => {
      const matchesFilter = logFilter === 'ALL' || log.status === logFilter;
      const matchesSearch =
        log.ruleName.toLowerCase().includes(searchQuery.toLowerCase()) ||
        log.details.toLowerCase().includes(searchQuery.toLowerCase()) ||
        log.actionSummary.toLowerCase().includes(searchQuery.toLowerCase());
      return matchesFilter && matchesSearch;
    })
  , [logs, logFilter, searchQuery]);

  const activeRulesCount = useMemo(() => rules.filter((r) => r.isActive).length, [rules]);
  const totalExecutions = useMemo(() => rules.reduce((sum, r) => sum + r.executionCount, 0), [rules]);
  const ruleHealthList = useMemo(() => rules.map((r) => ({ rule: r, health: classifyAutomationHealth(r, logs) })), [rules, logs]);
  const failedHealthCount = useMemo(() => ruleHealthList.filter((x) => x.health.tone === 'RED').length, [ruleHealthList]);
  const amberHealthCount = useMemo(() => ruleHealthList.filter((x) => x.health.tone === 'AMBER').length, [ruleHealthList]);
  const greenHealthCount = useMemo(() => ruleHealthList.filter((x) => x.health.tone === 'GREEN').length, [ruleHealthList]);
  const overallTone = useMemo(() =>
    failedHealthCount > 0 ? 'RED' : amberHealthCount > 0 ? 'AMBER' : greenHealthCount > 0 ? 'GREEN' : 'UNKNOWN'
  , [failedHealthCount, amberHealthCount, greenHealthCount]);

  // Table columns for execution logs
  const logColumns: Column<AutomationExecutionLog>[] = useMemo(() => [
    {
      key: 'status',
      header: 'Status',
      width: '80px',
      align: 'center',
      accessor: (log) => (
        <Badge
          variant={
            log.status === 'SUCCESS'
              ? 'success'
              : log.status === 'WARNING'
              ? 'warning'
              : log.status === 'SKIPPED'
              ? 'neutral'
              : 'danger'
          }
          className="text-[10px]"
        >
          {log.status}
        </Badge>
      ),
    },
    {
      key: 'rule',
      header: 'Rule / Event',
      width: '200px',
      accessor: (log) => (
        <div className="min-w-0">
          <div className="font-semibold text-[#0F172A]">{log.ruleName}</div>
          <div className="text-[10px] text-[#64748B] font-mono mt-0.5">
            {log.trigger}
          </div>
        </div>
      ),
    },
    {
      key: 'trigger',
      header: 'Trigger Evaluated',
      width: '140px',
      accessor: (log) => (
        <span className="font-mono text-[11px] text-[#54657E]">{log.trigger}</span>
      ),
    },
    {
      key: 'summary',
      header: 'Execution Summary',
      width: '250px',
      accessor: (log) => (
        <div className="min-w-0 text-[#334155] line-clamp-2">
          {log.actionSummary}
        </div>
      ),
    },
    {
      key: 'triggeredBy',
      header: 'Triggered By',
      width: '120px',
      accessor: (log) => (
        <span className="text-xs text-[#54657E]">{log.executedBy}</span>
      ),
    },
    {
      key: 'timestamp',
      header: 'Timestamp',
      width: '140px',
      align: 'right',
      accessor: (log) => (
        <span className="font-mono text-[11px] text-[#54657E]">{log.executedAt}</span>
      ),
    },
    {
      key: 'inspect',
      header: 'Inspect',
      width: '60px',
      align: 'center',
      accessor: () => '',
      render: (_, row) => (
        <Button
          variant="ghost"
          size="sm"
          onClick={(e) => {
            e.stopPropagation();
            setSelectedLog(row);
          }}
          className="text-xs h-7 px-2 flex items-center gap-1"
        >
          <Eye size={12} />
        </Button>
      ),
    },
  ], []);

  const handleDeleteRule = (rule: AutomationRule) => {
    if (!onDeleteRule) return;
    if (rule.systemKey != null) return;
    onDeleteRule(rule);
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Header & Global Action Trigger */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b border-[#D8E2EC] pb-4">
        <div>
          <div className="flex items-center space-x-2">
            <span className="h-2 w-2 rounded-full bg-[#E03616]" />
            <h1 className="text-xl font-bold tracking-tight text-[#0F172A] sm:text-2xl">
              Event-Driven Workflow Automation
            </h1>
            <Badge
              variant={overallTone === 'RED' ? 'danger' : overallTone === 'GREEN' ? 'success' : 'neutral'}
              className="text-[10px]"
            >
              {overallTone === 'RED'
                ? `${failedHealthCount} FAILED`
                : overallTone === 'AMBER'
                ? `${amberHealthCount} ATTENTION`
                : overallTone === 'GREEN'
                ? 'HEALTHY'
                : 'LOCAL EVALUATION'}
            </Badge>
          </div>
          <p className="text-xs text-[#64748B] mt-1">
            Trigger-condition-action workflow engine continuously orchestrating inventory replenishment, debt escalation, and executive gatekeeping.
          </p>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center space-x-2.5">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setIsCreateModalOpen(true)}
            className="flex items-center space-x-1.5 text-xs text-[#1B2436] border-[#D8E2EC] hover:bg-[#F0F4F8]"
          >
            <Plus size={14} className="text-[#E03616]" />
            <span>Create Rule</span>
          </Button>

          <Button
            variant="primary"
            size="sm"
            onClick={handleManualScan}
            disabled={isScanning}
            className="flex items-center space-x-1.5 text-xs bg-[#1B2436] text-white hover:bg-[#243048]"
          >
            <RefreshCw size={13} className={`text-[#E03616] ${isScanning ? 'animate-spin' : ''}`} />
            <span>{isScanning ? 'Evaluating Rules...' : 'Run All Rules Now'}</span>
          </Button>
        </div>
      </div>

      {/* Metric Strip */}
      <KPICardGrid
        cards={[
          {
            label: 'Active Rules',
            value: activeRulesCount,
            subtitle: `of ${rules.length} total`,
            icon: <Zap size={14} />,
            iconColor: '#E03616',
          },
          {
            label: 'Total Rule Executions',
            value: totalExecutions,
            subtitle: 'Live Event Bus',
            icon: <Play size={14} />,
            iconColor: '#10B981',
          },
          {
            label: 'Execution Logs Captured',
            value: logs.length,
            subtitle: 'events logged',
            icon: <FileText size={14} />,
            iconColor: '#1B2436',
          },
          {
            label: 'Evidence Health',
            value: `${greenHealthCount} OK / ${amberHealthCount} Warn / ${failedHealthCount} Fail`,
            subtitle: 'Local evaluation only (no backend cron)',
            icon: <Shield size={14} />,
            iconColor: overallTone === 'RED' ? '#EF4444' : overallTone === 'GREEN' ? '#10B981' : '#F59E0B',
          },
        ]}
        columns={4}
        gap={4}
      />

      {/* Tabs */}
      <Tabs
        tabs={[
          { id: 'RULES', label: 'Active Automation Rules', icon: <Zap size={14} />, badge: rules.length },
          { id: 'LOGS', label: 'Execution History & Logs', icon: <FileText size={14} />, badge: logs.length },
        ]}
        activeTab={activeTab}
        onChange={(tabId: string) => setActiveTab(tabId as 'RULES' | 'LOGS')}
        variant="underline"
        fullWidth
      />

      {/* TAB 1: RULES GRID */}
      <TabPanel id="RULES" activeTab={activeTab}>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {ruleHealthList.map(({ rule, health }) => {
            const healthToneClass =
              health.tone === 'GREEN'
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                : health.tone === 'RED'
                ? 'bg-red-50 text-red-700 border-red-200'
                : health.tone === 'AMBER'
                ? 'bg-amber-50 text-amber-800 border-amber-200'
                : 'bg-slate-100 text-slate-600 border-slate-200';
            return (
              <div
                key={rule.id}
                className={`rounded-xl border p-5 bg-white shadow-xs transition-all flex flex-col justify-between ${
                  rule.isActive ? 'border-[#D8E2EC]' : 'border-[#E2E8F0] opacity-60 bg-[#FAFAFA]'
                }`}
              >
                {/* Top Bar: Trigger Badge, Health Pill & Toggle */}
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="inline-flex items-center gap-1 rounded bg-[#F0F4F8] px-2 py-0.5 text-[10px] font-mono font-bold text-[#1B2436] border border-[#D8E2EC] truncate">
                      <Zap size={11} className="text-[#E03616] shrink-0" />
                      {rule.trigger}
                    </span>
                    <span
                      title={health.reason}
                      className={`inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-semibold border shrink-0 ${health.tone === 'GREEN' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : health.tone === 'RED' ? 'bg-red-50 text-red-700 border-red-200' : health.tone === 'AMBER' ? 'bg-amber-50 text-amber-800 border-amber-200' : 'bg-slate-100 text-slate-600 border-slate-200'}`}
                    >
                      {health.label}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => handleDeleteRule(rule)}
                      disabled={!onDeleteRule || rule.systemKey != null}
                      title={
                        rule.systemKey != null
                          ? 'System-managed rules cannot be deleted'
                          : 'Delete this rule'
                      }
                      className={
                        rule.systemKey != null || !onDeleteRule
                          ? 'rounded px-1.5 py-0.5 text-[10px] font-medium text-slate-400 border border-slate-200 cursor-not-allowed opacity-60'
                          : 'rounded px-1.5 py-0.5 text-[10px] font-medium text-[#E03616] border border-[#E03616]/30 hover:bg-[#E03616]/5'
                      }
                    >
                      <Trash2 size={11} /> Delete
                    </Button>

                    {/* Active Toggle Switch */}
                    <button
                      onClick={() => onToggleRule(rule.id)}
                      className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                        rule.isActive ? 'bg-[#1B2436]' : 'bg-slate-300'
                      }`}
                      title={rule.isActive ? 'Click to Pause Rule' : 'Click to Activate Rule'}
                    >
                      <span
                        className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-sm ring-0 transition duration-200 ease-in-out ${
                          rule.isActive ? 'translate-x-4' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>
                </div>

                {/* Title & Description */}
                <h3 className="mt-3 text-sm font-bold text-[#0F172A]">
                  {rule.name}
                </h3>
                <p className="mt-1 text-xs text-[#64748B] line-clamp-2 leading-relaxed">
                  {rule.description}
                </p>

                {/* Trigger Condition Pill */}
                <div className="mt-3.5 space-y-2">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Condition Logic
                  </div>
                  <div className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-2 font-mono text-[11px] text-slate-700">
                    {rule.triggerLabel}
                  </div>

                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mt-2">
                    Target Action & Role
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="inline-flex items-center gap-1 rounded bg-orange-50 px-2 py-0.5 text-[10px] font-medium text-orange-800 border border-orange-200">
                      {ACTION_ICONS[rule.actionType]}
                      {rule.actionType === 'DRAFT_PURCHASE_REQUISITION' && <FileText size={10} />}
                      {rule.actionType === 'IN_APP_NOTIFICATION' && <Bell size={10} />}
                      {rule.actionType === 'EMAIL_DISPATCH' && <Mail size={10} />}
                      {rule.actionType === 'ESCALATE_TO_EXECUTIVE' && <Shield size={10} />}
                      {rule.actionType === 'FLAG_HIGH_PRIORITY_TASK' && <AlertTriangle size={10} />}
                      {rule.actionType}
                    </span>
                    <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-mono text-slate-600">
                      &rarr; {rule.targetRole}
                    </span>
                  </div>
                </div>

                {/* Footer Metadata & Run Button */}
                <div className="mt-5 pt-3 border-t border-[#E8EEF5] flex items-center justify-between text-xs text-[#64748B]">
                  <div className="text-[10px] font-mono">
                    <span>Executions: <strong>{rule.executionCount}</strong></span>
                    {rule.lastExecutedAt && (
                      <div className="text-slate-400 mt-0.5">Last: {rule.lastExecutedAt.slice(11, 16)}</div>
                    )}
                  </div>

                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => onRunSingleRule ? onRunSingleRule(rule) : onRunEngine()}
                    className="text-xs text-[#1B2436] hover:bg-[#F0F4F8] flex items-center gap-1 px-2 py-1"
                  >
                    <Play size={11} className="text-[#E03616]" />
                    <span>Test Trigger</span>
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      </TabPanel>

      {/* TAB 2: EXECUTION LOGS TABLE */}
      <TabPanel id="LOGS" activeTab={activeTab}>
        <div className="rounded-xl border border-[#D8E2EC] bg-white shadow-xs overflow-hidden">
          {/* Filter Bar */}
          <div className="p-4 border-b border-[#D8E2EC] bg-[#F8FAFC] flex flex-col sm:flex-row items-center justify-between gap-3">
            <div className="relative w-full sm:w-72">
              <Search size={14} className="absolute left-3 top-2.5 text-slate-400" />
              <Input
                type="text"
                placeholder="Search log entries, triggers, outputs..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full"
              />
            </div>

            <div className="flex items-center space-x-1.5 text-xs w-full sm:w-auto">
              {(['ALL', 'SUCCESS', 'WARNING', 'SKIPPED'] as const).map((st) => (
                <button
                  key={st}
                  onClick={() => setLogFilter(st)}
                  className={`px-2.5 py-1 rounded text-[11px] font-semibold transition-colors cursor-pointer ${
                    logFilter === st
                      ? 'bg-[#1B2436] text-white'
                      : 'bg-white border border-[#D8E2EC] text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>

          <Table
            columns={logColumns}
            data={filteredLogs}
            keyAccessor={(log) => log.id}
            isLoading={false}
            emptyMessage="No automation logs matching filter criteria."
            showBorders={true}
            stickyHeader={true}
          />
        </div>
      </TabPanel>

      {/* Create Rule Modal */}
      <Modal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        title="Create Automation Rule"
        description="Define a new trigger-condition-action rule for the automation engine."
        maxWidth="lg"
      >
        <form onSubmit={handleCreateSubmit} className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#0F172A] mb-1">
                Rule Name <span className="text-[#E03616]">*</span>
              </label>
              <Input
                required
                type="text"
                placeholder="e.g. Low Stock Alert - Nairobi Warehouse"
                value={ruleName}
                onChange={(e) => setRuleName(e.target.value)}
                className="w-full"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#0F172A] mb-1">
                Trigger Type <span className="text-[#E03616]">*</span>
              </label>
              <Select
                required
                value={ruleTrigger}
                onChange={(e) => setRuleTrigger(e.target.value as AutomationTrigger)}
                options={[
                  { value: 'STOCK_BELOW_REORDER', label: 'Stock Below Reorder Level' },
                  { value: 'INVOICE_OVERDUE_15D', label: 'Invoice Overdue 15+ Days' },
                  { value: 'DEAL_MOVED_NEGOTIATION', label: 'Deal Moved to Negotiation' },
                  { value: 'PO_AWAITING_APPROVAL', label: 'PO Awaiting Approval' },
                  { value: 'ETIMS_TRANSMISSION_FAILED', label: 'eTIMS Transmission Failed' },
                  { value: 'PAYROLL_PENDING_APPROVAL', label: 'Payroll Pending Approval' },
                ]}
                className="w-full"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#0F172A] mb-1">
                Condition Field
              </label>
              <Select
                value={conditionField}
                onChange={(e) => setConditionField(e.target.value)}
                options={[
                  { value: 'quantityOnHand', label: 'Quantity On Hand' },
                  { value: 'daysOverdue', label: 'Days Overdue' },
                  { value: 'dealStage', label: 'Deal Stage' },
                  { value: 'poStatus', label: 'PO Status' },
                ]}
                className="w-full"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#0F172A] mb-1">
                Operator
              </label>
              <Select
                value={conditionOp}
                onChange={(e) => setConditionOp(e.target.value as 'EQUALS' | 'LESS_EQUAL' | 'GREATER_THAN')}
                options={[
                  { value: 'EQUALS', label: 'Equals' },
                  { value: 'LESS_EQUAL', label: 'Less Than or Equal' },
                  { value: 'GREATER_THAN', label: 'Greater Than' },
                ]}
                className="w-full"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#0F172A] mb-1">
                Threshold Value
              </label>
              <Input
                type="text"
                value={conditionVal}
                onChange={(e) => setConditionVal(e.target.value)}
                placeholder="e.g. reorderLevel"
                className="w-full"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#0F172A] mb-1">
                Action Type <span className="text-[#E03616]">*</span>
              </label>
              <Select
                required
                value={ruleAction}
                onChange={(e) => setRuleAction(e.target.value as AutomationActionType)}
                options={[
                  { value: 'IN_APP_NOTIFICATION', label: 'In-App Notification' },
                  { value: 'EMAIL_DISPATCH', label: 'Email Dispatch' },
                  { value: 'DRAFT_PURCHASE_REQUISITION', label: 'Draft Purchase Requisition' },
                  { value: 'FLAG_HIGH_PRIORITY_TASK', label: 'Flag High Priority Task' },
                  { value: 'ESCALATE_TO_EXECUTIVE', label: 'Escalate to Executive' },
                ]}
                className="w-full"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#0F172A] mb-1">
                Target Role <span className="text-[#E03616]">*</span>
              </label>
              <Select
                required
                value={targetRole}
                onChange={(e) => setTargetRole(e.target.value as UserRole | 'ALL')}
                options={[
                  { value: 'ALL', label: 'All Roles' },
                  { value: 'INVENTORY_MANAGER', label: 'Inventory Manager' },
                  { value: 'FINANCE_MANAGER', label: 'Finance Manager' },
                  { value: 'SALES_MANAGER', label: 'Sales Manager' },
                  { value: 'PROCUREMENT_OFFICER', label: 'Procurement Officer' },
                  { value: 'EXECUTIVE', label: 'Executive' },
                ]}
                className="w-full"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#0F172A] mb-1">
              Description
            </label>
            <textarea
              rows={3}
              placeholder="Optional description of what this rule does..."
              value={ruleDesc}
              onChange={(e) => setRuleDesc(e.target.value)}
              className="block w-full rounded-md border border-[#D8E2EC] bg-white text-[#0F172A] transition-all duration-150 focus:outline-none focus:ring-2 focus:ring-[#E03616] focus:border-transparent py-2.5 text-[13px] border-[#D8E2EC] hover:border-[#C4D2E0]"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-[#D8E2EC]">
            <Button type="button" variant="outline" size="sm" onClick={() => setIsCreateModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm">
              Create Rule
            </Button>
          </div>
        </form>
      </Modal>

      {/* Inspect Log Modal */}
      <Modal
        isOpen={!!selectedLog}
        onClose={() => setSelectedLog(null)}
        title="Log Details"
        description="Full execution log entry with trigger details and action summary."
        maxWidth="lg"
      >
        {selectedLog && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-[#0F172A]">{selectedLog.ruleName}</h3>
              <Badge
                variant={
                  selectedLog.status === 'SUCCESS'
                    ? 'success'
                    : selectedLog.status === 'WARNING'
                    ? 'warning'
                    : selectedLog.status === 'SKIPPED'
                    ? 'neutral'
                    : 'danger'
                }
                className="text-[10px]"
              >
                {selectedLog.status}
              </Badge>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
              <div>
                <span className="text-[10px] font-semibold text-[#64748B] block">Trigger</span>
                <span className="font-mono text-[#0F172A]">{selectedLog.trigger}</span>
              </div>
              <div>
                <span className="text-[10px] font-semibold text-[#64748B] block">Executed At</span>
                <span className="font-mono text-[#0F172A]">{selectedLog.executedAt}</span>
              </div>
              <div>
                <span className="text-[10px] font-semibold text-[#64748B] block">Executed By</span>
                <span className="text-[#0F172A]">{selectedLog.executedBy}</span>
              </div>
              <div>
                <span className="text-[10px] font-semibold text-[#64748B] block">Matched Entities</span>
                <span className="font-mono text-[#0F172A]">{selectedLog.matchedEntityCount}</span>
              </div>
            </div>

            <div>
              <span className="text-[10px] font-semibold text-[#64748B] block">Trigger Evaluated</span>
              <div className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-2 font-mono text-[11px] text-slate-700 mt-1">
                {selectedLog.trigger}
              </div>
            </div>

            <div>
              <span className="text-[10px] font-semibold text-[#64748B] block">Action Summary</span>
              <p className="text-sm text-[#334155] mt-1">{selectedLog.actionSummary}</p>
            </div>

            <div>
              <span className="text-[10px] font-semibold text-[#64748B] block">Details</span>
              <div className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-2 font-mono text-[11px] text-slate-700 mt-1">
                {selectedLog.details}
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
