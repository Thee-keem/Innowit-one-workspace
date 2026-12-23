import React, { useState, useMemo } from 'react';
import {
  Search,
  Download,
  Eye,
  Code,
  ShieldCheck,
  Database,
  Send,
  Users,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Modal } from '@/components/ui/Modal';
import { PageHeader } from '@/components/ui/PageHeader';
import { KpiCard } from '@/components/ui/KpiCard';
import { Surface } from '@/components/ui/Surface';
import { AuditLogRecord, UserRole } from '@/types';
import { exportAuditLogsToCsv } from '@/modules/audit/store';

interface AuditLogsViewProps {
  logs: AuditLogRecord[];
  userRole: UserRole;
  userFullName: string;
}

export function AuditLogsView({ logs }: AuditLogsViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [entityFilter, setEntityFilter] = useState<string>('ALL');
  const [actionFilter, setActionFilter] = useState<string>('ALL');
  const [selectedLog, setSelectedLog] = useState<AuditLogRecord | null>(null);

  const filteredLogs = useMemo(() => {
    return logs.filter((log) => {
      const matchesEntity = entityFilter === 'ALL' || log.entityType === entityFilter;
      const matchesAction = actionFilter === 'ALL' || log.action === actionFilter;
      const q = searchQuery.toLowerCase();
      const matchesSearch =
        !q ||
        log.entityId.toLowerCase().includes(q) ||
        (log.entityName && log.entityName.toLowerCase().includes(q)) ||
        log.userFullName.toLowerCase().includes(q) ||
        log.action.toLowerCase().includes(q) ||
        log.entityType.toLowerCase().includes(q);

      return matchesEntity && matchesAction && matchesSearch;
    });
  }, [logs, entityFilter, actionFilter, searchQuery]);

  const stats = useMemo(() => {
    const glPostings = logs.filter((l) => l.action === 'POST_GL').length;
    const taxTransmissions = logs.filter((l) => l.action === 'TRANSMIT_TAX').length;
    const uniqueUsers = new Set(logs.map((l) => l.userId)).size;
    return {
      totalRecords: logs.length,
      glPostings,
      taxTransmissions,
      uniqueUsers,
    };
  }, [logs]);

  const handleExportCsv = () => {
    const csv = exportAuditLogsToCsv(filteredLogs);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `Innowit_Audit_Trail_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const getActionBadgeVariant = (action: AuditLogRecord['action']) => {
    switch (action) {
      case 'POST_GL':
        return 'success';
      case 'TRANSMIT_TAX':
        return 'sandbox';
      case 'APPROVE':
        return 'slateBlue';
      case 'CREATE':
        return 'bloodOrange';
      case 'UPDATE':
        return 'warning';
      case 'DELETE':
        return 'danger';
      default:
        return 'neutral';
    }
  };

  const parsedChanges = useMemo(() => {
    if (!selectedLog || !selectedLog.changesJson) return null;
    try {
      return JSON.parse(selectedLog.changesJson);
    } catch {
      return null;
    }
  }, [selectedLog]);

  return (
    <div className="space-y-6">
      <PageHeader
        kicker="System Governance & Audit"
        meta={`${stats.totalRecords} append-only records`}
        title="Immutable Audit Trail"
        description="Tamper-resistant event ledger capturing user identities, state mutations, balanced GL postings, and fiscal compliance transmissions."
        actions={
          <Button
            variant="outline"
            size="sm"
            onClick={handleExportCsv}
            className="flex items-center gap-1.5"
          >
            <Download size={14} className="text-[#E03616]" />
            <span>Export CSV</span>
          </Button>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard
          emphasis="slate"
          label="Total audit events"
          value={stats.totalRecords}
          context="Immutable append-only rows"
          icon={<Database size={16} />}
        />
        <KpiCard
          label="General ledger postings"
          value={stats.glPostings}
          context="Balanced double-entry events"
          icon={<ShieldCheck size={16} className="text-emerald-600" />}
        />
        <KpiCard
          label="Tax transmissions"
          value={stats.taxTransmissions}
          context="KRA eTIMS submissions logged"
          icon={<Send size={16} className="text-[#E03616]" />}
        />
        <KpiCard
          label="Active operators"
          value={stats.uniqueUsers}
          context="Distinct RBAC identities"
          icon={<Users size={16} />}
        />
      </div>

      <Surface>
        <div className="p-4 sm:px-5 border-b border-[#EEF2F6] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="relative w-full lg:w-80">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#94A3B8]" />
            <input
              type="text"
              placeholder="Search by entity, ID, user, or action..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3 py-2 bg-[#F8FAFC] border border-[#DCE4EE] rounded-lg text-[12.5px] text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#E03616] focus:bg-white"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <select
              value={entityFilter}
              onChange={(e) => setEntityFilter(e.target.value)}
              aria-label="Filter by entity"
              className="rounded-lg border border-[#DCE4EE] bg-[#F8FAFC] px-3 py-2 text-[12.5px] text-[#0F172A] focus:outline-none focus:border-[#E03616] focus:bg-white"
            >
              <option value="ALL">All Entities</option>
              <option value="SalesInvoice">Sales Invoice</option>
              <option value="JournalEntry">Journal Entry</option>
              <option value="StockMovement">Stock Movement</option>
              <option value="PurchaseOrder">Purchase Order</option>
              <option value="GoodsReceipt">Goods Receipt</option>
              <option value="PayrollRun">Payroll Run</option>
              <option value="Customer">Customer</option>
              <option value="AutomationRule">Automation Rule</option>
              <option value="EtimsConfiguration">eTIMS Setup</option>
            </select>

            <select
              value={actionFilter}
              onChange={(e) => setActionFilter(e.target.value)}
              aria-label="Filter by action"
              className="rounded-lg border border-[#DCE4EE] bg-[#F8FAFC] px-3 py-2 text-[12.5px] text-[#0F172A] focus:outline-none focus:border-[#E03616] focus:bg-white"
            >
              <option value="ALL">All Actions</option>
              <option value="POST_GL">POST_GL</option>
              <option value="TRANSMIT_TAX">TRANSMIT_TAX</option>
              <option value="APPROVE">APPROVE</option>
              <option value="CREATE">CREATE</option>
              <option value="UPDATE">UPDATE</option>
              <option value="TRIGGER_AUTOMATION">TRIGGER_AUTOMATION</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="enterprise-table">
            <thead>
              <tr>
                <th>Timestamp</th>
                <th>Action</th>
                <th>Entity Type</th>
                <th>Record</th>
                <th>Operator</th>
                <th>IP Address</th>
                <th className="text-center">Diff</th>
              </tr>
            </thead>
            <tbody>
              {filteredLogs.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-[#64748B]">
                    No audit records match your filters.
                  </td>
                </tr>
              ) : (
                filteredLogs.map((log) => (
                  <tr key={log.id}>
                    <td className="font-mono text-[11.5px] text-[#64748B] whitespace-nowrap">
                      {log.timestamp}
                    </td>
                    <td className="whitespace-nowrap">
                      <Badge variant={getActionBadgeVariant(log.action)}>{log.action}</Badge>
                    </td>
                    <td className="font-mono font-medium text-[#141D2E] whitespace-nowrap">
                      {log.entityType}
                    </td>
                    <td>
                      <div className="font-semibold text-[#0F172A] truncate max-w-xs">
                        {log.entityName || log.entityId}
                      </div>
                      <div className="text-[11px] font-mono text-[#64748B]">ID: {log.entityId}</div>
                    </td>
                    <td className="whitespace-nowrap">
                      <div className="font-medium text-[#0F172A]">{log.userFullName}</div>
                      <div className="text-[11px] font-mono text-[#64748B]">{log.userRole}</div>
                    </td>
                    <td className="font-mono text-[#64748B] text-[11.5px] whitespace-nowrap">
                      {log.ipAddress || '192.168.1.10'}
                    </td>
                    <td className="text-center whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => setSelectedLog(log)}
                        className="p-1.5 rounded-lg text-[#64748B] hover:text-white hover:bg-[#141D2E] transition-colors cursor-pointer"
                        title="View Detailed State Diff"
                      >
                        <Eye size={14} />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Surface>

      {selectedLog && (
        <Modal
          isOpen={true}
          onClose={() => setSelectedLog(null)}
          title={`Audit State Inspection: ${selectedLog.entityType}`}
          description={`Record identifier: ${selectedLog.entityId}`}
          maxWidth="lg"
        >
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-3.5 rounded-xl border border-[#EEF2F6] bg-[#F8FAFC]">
              <div>
                <span className="text-[#64748B] block text-[11px]">Action</span>
                <span className="font-semibold text-[#0F172A]">{selectedLog.action}</span>
              </div>
              <div>
                <span className="text-[#64748B] block text-[11px]">Operator</span>
                <span className="font-semibold text-[#0F172A]">{selectedLog.userFullName}</span>
              </div>
              <div>
                <span className="text-[#64748B] block text-[11px]">Role</span>
                <span className="font-mono text-[#0F172A]">{selectedLog.userRole}</span>
              </div>
              <div>
                <span className="text-[#64748B] block text-[11px]">Timestamp</span>
                <span className="font-mono text-[#0F172A]">{selectedLog.timestamp}</span>
              </div>
            </div>

            {parsedChanges && (parsedChanges.before || parsedChanges.after) ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="rounded-xl border border-rose-200/80 bg-rose-50/40 p-3.5">
                  <div className="font-semibold text-rose-900 pb-2 border-b border-rose-200/70 text-[11.5px] flex items-center justify-between">
                    <span>Previous State</span>
                    <span className="text-[10px] font-mono">BEFORE</span>
                  </div>
                  <pre className="mt-2 text-[11px] font-mono text-rose-950 overflow-x-auto whitespace-pre-wrap">
                    {parsedChanges.before
                      ? JSON.stringify(parsedChanges.before, null, 2)
                      : 'None (Initial Creation)'}
                  </pre>
                </div>

                <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/40 p-3.5">
                  <div className="font-semibold text-emerald-900 pb-2 border-b border-emerald-200/70 text-[11.5px] flex items-center justify-between">
                    <span>Mutated State</span>
                    <span className="text-[10px] font-mono">AFTER</span>
                  </div>
                  <pre className="mt-2 text-[11px] font-mono text-emerald-950 overflow-x-auto whitespace-pre-wrap">
                    {parsedChanges.after
                      ? JSON.stringify(parsedChanges.after, null, 2)
                      : JSON.stringify(parsedChanges, null, 2)}
                  </pre>
                </div>
              </div>
            ) : null}

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-[#334155] flex items-center gap-1.5">
                  <Code size={13} className="text-[#E03616]" /> Raw Mutation Payload
                </span>
                <span className="text-[11px] font-mono text-[#64748B]">JSON</span>
              </div>
              <div className="rounded-xl border border-[#1E293B] bg-[#111827] p-4 text-slate-200 font-mono text-[11px] max-h-56 overflow-y-auto">
                <pre className="whitespace-pre-wrap text-slate-100">
                  {selectedLog.changesJson || JSON.stringify(selectedLog, null, 2)}
                </pre>
              </div>
            </div>

            <div className="flex justify-end pt-3 border-t border-[#EEF2F6]">
              <Button variant="outline" size="sm" onClick={() => setSelectedLog(null)}>
                Close Inspector
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
