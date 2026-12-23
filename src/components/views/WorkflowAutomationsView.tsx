import React, { useState } from 'react';
import {
  Zap,
  Play,
  CheckCircle2,
  AlertTriangle,
  Plus,
  Shield,
  Search,
  Eye,
  RefreshCw,
  Bell,
  Mail,
  FileText,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Modal } from '@/components/ui/Modal';
import { PageHeader } from '@/components/ui/PageHeader';
import { KpiCard } from '@/components/ui/KpiCard';
import { Surface } from '@/components/ui/Surface';
import { SectionTabs } from '@/components/ui/SectionTabs';
import {
  AutomationRule,
  AutomationExecutionLog,
  AutomationTrigger,
  AutomationActionType,
  UserRole,
} from '@/types';

interface WorkflowAutomationsViewProps {
  rules: AutomationRule[];
  logs: AutomationExecutionLog[];
  onToggleRule: (ruleId: string) => void;
  onRunEngine: () => void;
  onCreateRule: (newRule: AutomationRule) => void;
  onRunSingleRule?: (rule: AutomationRule) => void;
  userRole: UserRole;
  userFullName: string;
}

export function WorkflowAutomationsView({
  rules,
  logs,
  onToggleRule,
  onRunEngine,
  onCreateRule,
  onRunSingleRule,
  userFullName,
}: WorkflowAutomationsViewProps) {
  const [activeTab, setActiveTab] = useState<'RULES' | 'LOGS'>('RULES');
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [selectedLog, setSelectedLog] = useState<AutomationExecutionLog | null>(null);
  const [logFilter, setLogFilter] = useState<'ALL' | 'SUCCESS' | 'WARNING' | 'SKIPPED'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [isScanning, setIsScanning] = useState(false);

  const [ruleName, setRuleName] = useState('');
  const [ruleDesc, setRuleDesc] = useState('');
  const [ruleTrigger, setRuleTrigger] = useState<AutomationTrigger>('STOCK_BELOW_REORDER');
  const [conditionField] = useState('quantityOnHand');
  const [conditionOp] = useState<'EQUALS' | 'LESS_EQUAL' | 'GREATER_THAN'>('LESS_EQUAL');
  const [conditionVal] = useState('reorderLevel');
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
      actionLabel: `${ruleAction.replace(/_/g, ' ')} -> ${targetRole}`,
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

  const filteredLogs = logs.filter((log) => {
    const matchesFilter = logFilter === 'ALL' || log.status === logFilter;
    const matchesSearch =
      log.ruleName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      log.details.toLowerCase().includes(searchQuery.toLowerCase()) ||
      log.actionSummary.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesFilter && matchesSearch;
  });

  const activeRulesCount = rules.filter((r) => r.isActive).length;
  const totalExecutions = rules.reduce((sum, r) => sum + r.executionCount, 0);

  return (
    <div className="space-y-6">
      <PageHeader
        kicker="Business Intelligence"
        meta={`${activeRulesCount} active rules`}
        title="Workflow Automations"
        description="Trigger-condition-action rules orchestrating inventory replenishment, debt escalation, and executive approvals."
        actions={
          <>
            <Button variant="outline" size="sm" onClick={() => setIsCreateModalOpen(true)}>
              <Plus size={14} />
              <span>Create Rule</span>
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={handleManualScan}
              disabled={isScanning}
            >
              <RefreshCw size={13} className={isScanning ? 'animate-spin' : ''} />
              <span>{isScanning ? 'Evaluating...' : 'Run All Rules'}</span>
            </Button>
          </>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard
          emphasis="slate"
          label="Active rules"
          value={activeRulesCount}
          context={`of ${rules.length} configured`}
          icon={<Zap size={16} />}
        />
        <KpiCard
          label="Total rule executions"
          value={totalExecutions}
          context="Evaluated across modules"
          icon={<Play size={16} />}
        />
        <KpiCard
          label="Execution logs"
          value={logs.length}
          context="Recorded audit entries"
          icon={<FileText size={16} />}
        />
        <KpiCard
          label="Runner status"
          value="Ready"
          delta="Local event engine"
          deltaTone="positive"
          icon={<CheckCircle2 size={16} />}
        />
      </div>

      <SectionTabs
        variant="underline"
        activeId={activeTab}
        onChange={setActiveTab}
        items={[
          { id: 'RULES', label: 'Automation Rules', count: rules.length },
          { id: 'LOGS', label: 'Execution History', count: logs.length },
        ]}
      />

      {activeTab === 'RULES' && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {rules.map((rule) => (
            <Surface
              key={rule.id}
              padded
              className={`flex flex-col justify-between transition-all ${
                rule.isActive ? '' : 'opacity-65 bg-[#F8FAFC]'
              }`}
            >
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <span className="text-[11px] font-mono text-[#64748B]">
                      {rule.trigger.replace(/_/g, ' ')}
                    </span>
                    <h3 className="mt-1 text-[15px] font-semibold text-[#0F172A] leading-snug">
                      {rule.name}
                    </h3>
                  </div>

                  <button
                    type="button"
                    onClick={() => onToggleRule(rule.id)}
                    aria-label={rule.isActive ? `Pause ${rule.name}` : `Activate ${rule.name}`}
                    className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ${
                      rule.isActive ? 'bg-[#1B2436]' : 'bg-slate-300'
                    }`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition duration-200 ${
                        rule.isActive ? 'translate-x-4' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

                <p className="text-[12.5px] text-[#64748B] leading-relaxed">
                  {rule.description}
                </p>

                <div className="space-y-2.5 pt-3 border-t border-[#F1F5F9]">
                  <div>
                    <div className="text-[11px] text-[#8393A7] mb-1">Condition</div>
                    <div className="font-mono text-[11.5px] text-[#1E293B] bg-[#F8FAFC] rounded-lg px-2.5 py-1.5 border border-[#EEF2F6]">
                      {rule.triggerLabel}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-[11.5px] text-[#475569]">
                    <span className="inline-flex items-center gap-1.5 font-medium text-[#C42B0F]">
                      {rule.actionType === 'DRAFT_PURCHASE_REQUISITION' && <FileText size={12} />}
                      {rule.actionType === 'IN_APP_NOTIFICATION' && <Bell size={12} />}
                      {rule.actionType === 'EMAIL_DISPATCH' && <Mail size={12} />}
                      {rule.actionType === 'ESCALATE_TO_EXECUTIVE' && <Shield size={12} />}
                      {rule.actionType === 'FLAG_HIGH_PRIORITY_TASK' && <AlertTriangle size={12} />}
                      {rule.actionType.replace(/_/g, ' ')}
                    </span>
                    <span aria-hidden="true" className="text-[#CBD5E1]">
                      →
                    </span>
                    <span className="font-mono text-[11px] text-[#64748B]">{rule.targetRole}</span>
                  </div>
                </div>
              </div>

              <div className="mt-5 pt-3 border-t border-[#F1F5F9] flex items-center justify-between gap-2 text-[12px]">
                <span className="text-[#64748B] tabular-nums">
                  {rule.executionCount} runs
                  {rule.lastExecutedAt ? ` · Last ${rule.lastExecutedAt.slice(11, 16)}` : ''}
                </span>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => (onRunSingleRule ? onRunSingleRule(rule) : onRunEngine())}
                >
                  <Play size={12} className="text-[#E03616]" />
                  <span>Test Trigger</span>
                </Button>
              </div>
            </Surface>
          ))}
        </div>
      )}

      {activeTab === 'LOGS' && (
        <Surface>
          <div className="px-5 py-4 border-b border-[#EEF2F6] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative w-full sm:w-80">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#8393A7]" />
              <input
                type="text"
                placeholder="Search log entries, triggers, outputs..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full h-9 pl-9 pr-3 bg-[#F8FAFC] border border-[#E6ECF2] rounded-lg text-[12.5px] text-[#0F172A] placeholder-[#8393A7] focus:outline-none focus:border-[#1B2436] focus:bg-white"
              />
            </div>

            <SectionTabs
              variant="segmented"
              activeId={logFilter}
              onChange={setLogFilter}
              items={[
                { id: 'ALL', label: 'All' },
                { id: 'SUCCESS', label: 'Success' },
                { id: 'WARNING', label: 'Warning' },
                { id: 'SKIPPED', label: 'Skipped' },
              ]}
            />
          </div>

          <div className="overflow-x-auto">
            <table className="enterprise-table">
              <thead>
                <tr>
                  <th>Status</th>
                  <th>Rule / Event</th>
                  <th>Trigger</th>
                  <th>Execution Summary</th>
                  <th>Initiator</th>
                  <th className="text-right">Timestamp</th>
                  <th className="text-center">Inspect</th>
                </tr>
              </thead>
              <tbody>
                {filteredLogs.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-[#64748B]">
                      No automation logs match your filter criteria.
                    </td>
                  </tr>
                ) : (
                  filteredLogs.map((log) => (
                    <tr key={log.id}>
                      <td>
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
                        >
                          {log.status}
                        </Badge>
                      </td>
                      <td className="font-semibold text-[#0F172A]">{log.ruleName}</td>
                      <td className="font-mono text-[11.5px] text-[#475569]">{log.trigger}</td>
                      <td
                        className="text-[#475569] max-w-xs truncate"
                        title={log.details}
                      >
                        {log.actionSummary}
                      </td>
                      <td className="text-[#64748B]">{log.executedBy}</td>
                      <td className="font-mono text-[11.5px] text-[#64748B] text-right whitespace-nowrap">
                        {log.executedAt}
                      </td>
                      <td className="text-center">
                        <button
                          type="button"
                          onClick={() => setSelectedLog(log)}
                          aria-label={`Inspect ${log.ruleName}`}
                          className="p-1.5 rounded-lg text-[#64748B] hover:text-[#0F172A] hover:bg-[#EDF2F7] transition-colors cursor-pointer"
                        >
                          <Eye size={15} />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Surface>
      )}

      <Modal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        title="Create New Automation Rule"
        description="Configure a trigger event, target action, and recipient role."
      >
        <form onSubmit={handleCreateSubmit} className="space-y-4">
          <div>
            <label className="block text-[12px] font-medium text-[#334155]">Rule name</label>
            <input
              type="text"
              required
              placeholder="e.g. VIP Client High-Balance Warning"
              value={ruleName}
              onChange={(e) => setRuleName(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-[#D8E2EC] px-3 py-2 text-[13px] focus:outline-none focus:border-[#1B2436]"
            />
          </div>

          <div>
            <label className="block text-[12px] font-medium text-[#334155]">Description</label>
            <textarea
              rows={2}
              placeholder="Brief explanation of when this rule fires and what action it takes..."
              value={ruleDesc}
              onChange={(e) => setRuleDesc(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-[#D8E2EC] px-3 py-2 text-[13px] focus:outline-none focus:border-[#1B2436]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-[12px] font-medium text-[#334155]">Trigger event</label>
              <select
                value={ruleTrigger}
                onChange={(e) => setRuleTrigger(e.target.value as AutomationTrigger)}
                className="mt-1.5 w-full rounded-lg border border-[#D8E2EC] px-3 py-2 text-[12.5px] bg-white focus:outline-none focus:border-[#1B2436]"
              >
                <option value="STOCK_BELOW_REORDER">Inventory Stock &lt;= Reorder Level</option>
                <option value="INVOICE_OVERDUE_15D">Invoice Overdue &gt; 15 Days</option>
                <option value="DEAL_MOVED_NEGOTIATION">Deal Moves to Negotiation</option>
                <option value="PO_AWAITING_APPROVAL">PO Total &gt; KES 250,000</option>
                <option value="ETIMS_TRANSMISSION_FAILED">eTIMS Queue Transmission Failed</option>
                <option value="PAYROLL_PENDING_APPROVAL">Payroll Run in Draft Status</option>
              </select>
            </div>

            <div>
              <label className="block text-[12px] font-medium text-[#334155]">Action type</label>
              <select
                value={ruleAction}
                onChange={(e) => setRuleAction(e.target.value as AutomationActionType)}
                className="mt-1.5 w-full rounded-lg border border-[#D8E2EC] px-3 py-2 text-[12.5px] bg-white focus:outline-none focus:border-[#1B2436]"
              >
                <option value="IN_APP_NOTIFICATION">In-App Banner Notification</option>
                <option value="EMAIL_DISPATCH">Email Notification Dispatch</option>
                <option value="DRAFT_PURCHASE_REQUISITION">Auto-Draft Purchase Requisition</option>
                <option value="FLAG_HIGH_PRIORITY_TASK">Create Priority Follow-up Task</option>
                <option value="ESCALATE_TO_EXECUTIVE">Escalate to Executive Team</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-[12px] font-medium text-[#334155]">Target role</label>
            <select
              value={targetRole}
              onChange={(e) => setTargetRole(e.target.value as UserRole | 'ALL')}
              className="mt-1.5 w-full rounded-lg border border-[#D8E2EC] px-3 py-2 text-[12.5px] bg-white focus:outline-none focus:border-[#1B2436]"
            >
              <option value="ALL">All Authorized Users</option>
              <option value="SUPER_ADMIN">SUPER_ADMIN (CEO / Director)</option>
              <option value="FINANCE_MANAGER">FINANCE_MANAGER</option>
              <option value="PROCUREMENT_OFFICER">PROCUREMENT_OFFICER</option>
              <option value="SALES_MANAGER">SALES_MANAGER</option>
              <option value="HR_MANAGER">HR_MANAGER</option>
              <option value="EXECUTIVE">EXECUTIVE</option>
            </select>
          </div>

          <div className="flex justify-end gap-2 pt-4 border-t border-[#EEF2F6]">
            <Button type="button" variant="outline" size="sm" onClick={() => setIsCreateModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm">
              Save &amp; Activate Rule
            </Button>
          </div>
        </form>
      </Modal>

      {selectedLog && (
        <Modal
          isOpen={true}
          onClose={() => setSelectedLog(null)}
          title={`Execution Details: ${selectedLog.ruleName}`}
        >
          <div className="space-y-3.5 text-[12.5px]">
            <div className="flex items-center justify-between pb-2.5 border-b border-[#F1F5F9]">
              <span className="text-[#64748B]">Status</span>
              <Badge
                variant={
                  selectedLog.status === 'SUCCESS'
                    ? 'success'
                    : selectedLog.status === 'WARNING'
                    ? 'warning'
                    : 'neutral'
                }
              >
                {selectedLog.status}
              </Badge>
            </div>
            <div className="flex items-center justify-between pb-2.5 border-b border-[#F1F5F9]">
              <span className="text-[#64748B]">Trigger</span>
              <span className="font-mono font-semibold text-[#0F172A]">{selectedLog.trigger}</span>
            </div>
            <div className="flex items-center justify-between pb-2.5 border-b border-[#F1F5F9]">
              <span className="text-[#64748B]">Executed at</span>
              <span className="font-mono text-[#334155]">{selectedLog.executedAt}</span>
            </div>
            <div className="flex items-center justify-between pb-2.5 border-b border-[#F1F5F9]">
              <span className="text-[#64748B]">Initiator</span>
              <span className="text-[#334155]">{selectedLog.executedBy}</span>
            </div>
            <div className="space-y-1.5 pt-1">
              <span className="font-medium text-[#334155]">Findings</span>
              <div className="rounded-xl border border-[#E6ECF2] bg-[#F8FAFC] p-3.5 text-[#334155] leading-relaxed">
                {selectedLog.details}
              </div>
            </div>
            <div className="space-y-1.5 pt-1">
              <span className="font-medium text-[#334155]">Action dispatched</span>
              <div className="rounded-xl border border-[#E03616]/20 bg-[#E03616]/[0.05] p-3 text-[#7C2D12] font-medium">
                {selectedLog.actionSummary}
              </div>
            </div>
            <div className="flex justify-end pt-3">
              <Button variant="outline" size="sm" onClick={() => setSelectedLog(null)}>
                Close
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
