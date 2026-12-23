import React, { useState, useEffect, useCallback } from 'react';
import { Calendar, Lock, Unlock, RefreshCw, AlertTriangle, ChevronDown, ChevronRight } from 'lucide-react';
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
import { Spinner } from '@/components/ui/Spinner';
import { apiClient, ApiError } from '@/services/api/apiClient';
import { UserRole } from '@/types';
import { hasPermission } from '@/modules/auth/rbac';
import { colors } from '@/design-tokens';

interface FiscalPeriodsViewProps {
  userRole: UserRole;
}

export function FiscalPeriodsView({ userRole }: FiscalPeriodsViewProps) {
  const [fiscalYears, setFiscalYears] = useState<any[]>([]);
  const [periods, setPeriods] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reopenModal, setReopenModal] = useState<{ period: any } | null>(null);
  const [reopenReason, setReopenReason] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const canManage = hasPermission(userRole, 'ACCOUNTING', 'UPDATE');

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [fyRes, perRes] = await Promise.all([
        apiClient.getFiscalYears(),
        apiClient.getPeriods(),
      ]);
      setFiscalYears(fyRes.data || []);
      setPeriods(perRes.data || []);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load fiscal data');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);

  const handleSoftClose = async (periodId: string) => {
    setSubmitting(true);
    try {
      await apiClient.softClosePeriod(periodId);
      await fetchData();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to soft close period');
    } finally {
      setSubmitting(false);
    }
  };

  const handleClose = async (periodId: string) => {
    setSubmitting(true);
    try {
      await apiClient.closePeriod(periodId);
      await fetchData();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to close period');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReopen = async () => {
    if (!reopenModal || !reopenReason.trim()) return;
    setSubmitting(true);
    try {
      await apiClient.reopenPeriod(reopenModal.period.id, { reason: reopenReason.trim() });
      setReopenModal(null);
      setReopenReason('');
      await fetchData();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to reopen period');
    } finally {
      setSubmitting(false);
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'OPEN': return <Badge variant="success">Open</Badge>;
      case 'SOFT_CLOSED': return <Badge variant="slateBlue">Soft Closed</Badge>;
      case 'CLOSED': return <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800"><Lock size={9} /> Closed</span>;
      default: return <Badge variant="neutral">{status}</Badge>;
    }
  };

  if (loading) {
    return (
      <div className="rounded-xl border border-alpineFrost-300 bg-white p-6 shadow-xs">
        <div className="h-8 w-3/4 animate-pulse rounded-full bg-alpineFrost-200" />
        <div className="h-6 w-1/2 mt-2 animate-pulse rounded-full bg-alpineFrost-200" />
      </div>
    );
  }

  if (error) {
    return (
      <Alert variant="danger" title="Failed to load fiscal data" description={error} dismissible onDismiss={() => setError(null)} />
    );
  }

  const columns: Column<any>[] = [
    { key: 'name', header: 'Period', width: '200px', accessor: (p) => p.name, className: 'font-semibold text-[#0F172A]' },
    { key: 'dates', header: 'Dates', width: '220px', accessor: (p) => `${new Date(p.startDate).toLocaleDateString()} — ${new Date(p.endDate).toLocaleDateString()}`, className: 'font-mono text-[11px] text-[#54657E]' },
    { key: 'status', header: 'Status', width: '100px', align: 'center', accessor: (p) => getStatusBadge(p.status) },
    { key: 'actions', header: 'Actions', width: '140px', align: 'right', accessor: (p) => (
      <div className="flex items-end justify-end gap-1">
        {p.status === 'OPEN' && canManage && (
          <>
            <Button variant="ghost" size="sm" onClick={() => handleSoftClose(p.id)} disabled={submitting} className="text-[10px] h-5 px-2 bg-[#F59E0B]/10 text-[#92400E] hover:bg-[#F59E0B]/20 disabled:opacity-40">
              Soft Close
            </Button>
            <Button variant="ghost" size="sm" onClick={() => handleClose(p.id)} disabled={submitting} className="text-[10px] h-5 px-2 bg-[#FECACA]/10 text-[#991B1B] hover:bg-[#FECACA]/20 disabled:opacity-40">
              Hard Close
            </Button>
          </>
        )}
        {(p.status === 'SOFT_CLOSED' || p.status === 'CLOSED') && canManage && (
          <Button variant="ghost" size="sm" onClick={() => setReopenModal({ period: p })} className="text-[10px] h-5 px-2 bg-[#E8EEF5] text-[#1B2436] hover:bg-[#D8E2EC] disabled:opacity-40">
            Reopen
          </Button>
        )}
      </div>
    )},
  ];

  const fyCards = fiscalYears.map(fy => {
    const fyPeriods = periods.filter(p => p.fiscalYearId === fy.id);
    const openPeriods = fyPeriods.filter(p => p.status === 'OPEN').length;
    const closedPeriods = fyPeriods.filter(p => p.status === 'CLOSED').length;
    return {
      label: fy.name,
      value: `${openPeriods} open · ${closedPeriods} closed`,
      subtitle: `${new Date(fy.startDate).toLocaleDateString()} — ${new Date(fy.endDate).toLocaleDateString()}`,
      iconColor: fy.isActive ? colors.bloodOrange[500] : colors.slateBlue[500],
    };
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-alpineFrost-300 pb-5">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-xl font-bold tracking-tight text-[#0F172A] flex items-center gap-2.5">
              <Calendar className="text-[#E03616]" size={22} />
              Fiscal Years &amp; Accounting Periods
            </h1>
            <Badge variant="slateBlue">Period Control</Badge>
          </div>
          <p className="mt-1 text-xs text-[#54657E]">Manage accounting periods, soft/hard close, and reopen controls.</p>
        </div>
        <div className="flex items-center gap-2.5">
          <Button variant="outline" size="sm" onClick={fetchData} className="flex items-center gap-1.5 text-xs">
            <RefreshCw size={14} /> Refresh
          </Button>
        </div>
      </div>

      {error && (
        <Alert variant="danger" title="Error" description={error} dismissible onDismiss={() => setError(null)} />
      )}

      {/* KPI Summary */}
      <KPICardGrid cards={fyCards} columns={3} gap={3} />

      {/* Fiscal Years */}
      <div className="space-y-3">
        {fiscalYears.length === 0 ? (
          <EmptyState icon={<Calendar size={28} className="text-[#94A3B8]" />} title="No fiscal years configured" description="Create fiscal years via the API to begin period management." />
        ) : (
          <>
            {fiscalYears.map((fy) => {
              const fyPeriods = periods.filter(p => p.fiscalYearId === fy.id);
              return (
                <div key={fy.id} className="rounded-xl border border-alpineFrost-300 bg-white overflow-hidden shadow-xs">
                  <div className="bg-[#E8EEF5] px-4 py-3 flex items-center justify-between">
                    <div>
                      <span className="font-bold text-[#0F172A] text-sm">{fy.name}</span>
                      <span className="ml-3 text-xs text-[#54657E] font-mono">
                        {new Date(fy.startDate).toLocaleDateString()} — {new Date(fy.endDate).toLocaleDateString()}
                      </span>
                    </div>
                    <Badge variant={fy.isActive ? 'success' : 'neutral'}>{fy.isActive ? 'Current' : 'Inactive'}</Badge>
                  </div>
                  <div className="overflow-x-auto">
                    <Table columns={columns} data={fyPeriods} keyAccessor={(p) => p.id} isLoading={false} emptyMessage="No periods in this year" showBorders={true} stickyHeader={true} />
                  </div>
                </div>
              );
            })}
          </>
        )}
      </div>

      {/* Reopen Modal */}
      <Modal isOpen={!!reopenModal} onClose={() => setReopenModal(null)} title="Reopen Fiscal Period" description="Provide a reason for reopening this period." maxWidth="lg">
        <form onSubmit={(e) => { e.preventDefault(); handleReopen(); }} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[#0F172A] mb-1">Period</label>
            <Input value={reopenModal?.period.name || ''} disabled className="w-full font-mono" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#0F172A] mb-1">Reason <span className="text-[#E03616]">*</span></label>
            <Input required type="text" placeholder="Reason for reopening..." value={reopenReason} onChange={(e) => setReopenReason(e.target.value)} className="w-full" />
          </div>
          <div className="flex items-end gap-2 pt-3 border-t border-alpineFrost-300">
            <Button type="button" variant="outline" size="sm" onClick={() => setReopenModal(null)}>Cancel</Button>
            <Button type="submit" variant="primary" size="sm" disabled={submitting || !reopenReason.trim()}>
              {submitting ? <Spinner className="h-4 w-4" /> : <Unlock size={14} />} Reopen
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
