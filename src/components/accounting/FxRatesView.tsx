import React, { useState, useEffect, useCallback } from 'react';
import { TrendingUp, Plus, RefreshCw, AlertTriangle } from 'lucide-react';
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
import { apiClient, ApiError } from '@/services/api/apiClient';
import { UserRole } from '@/types';
import { hasPermission } from '@/modules/auth/rbac';
import { colors } from '@/design-tokens';

interface FxRatesViewProps {
  userRole: UserRole;
}

export function FxRatesView({ userRole }: FxRatesViewProps) {
  const [rates, setRates] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [addModal, setAddModal] = useState(false);
  const [form, setForm] = useState({ currency: '', rateValue: '', rateDate: new Date().toISOString().slice(0, 10), rateType: 'CBK' });
  const [submitting, setSubmitting] = useState(false);

  const canCreate = hasPermission(userRole, 'ACCOUNTING', 'CREATE');

  const fetchRates = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiClient.getFxRates();
      setRates(res.data || []);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load FX rates');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchRates(); }, [fetchRates]);

  const handleCapture = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.currency || !form.rateValue || !form.rateDate) return;
    setSubmitting(true);
    try {
      await apiClient.captureRate({ currency: form.currency, rateValue: form.rateValue, rateDate: form.rateDate, rateType: form.rateType });
      setAddModal(false);
      setForm({ currency: '', rateValue: '', rateDate: new Date().toISOString().slice(0, 10), rateType: 'CBK' });
      await fetchRates();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to capture rate');
    } finally {
      setSubmitting(false);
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
      <Alert variant="danger" title="Failed to load FX rates" description={error} dismissible onDismiss={() => setError(null)} />
    );
  }

  const columns: Column<any>[] = [
    { key: 'currencyPair', header: 'Currency Pair', width: '140px', accessor: (r) => `${r.baseCurrency || 'KES'}/${r.currency || r.currencyPair}`, className: 'font-mono font-bold text-[#0F172A]' },
    { key: 'rate', header: 'Rate', width: '120px', align: 'right', accessor: (r) => <span className="font-mono tabular-nums text-[#0F172A]">{Number(r.rateValue || r.rate || 0).toFixed(6)}</span> },
    { key: 'rateType', header: 'Source', width: '100px', align: 'center', accessor: (r) => <Badge variant="slateBlue" className="text-[10px]">{r.rateType || 'CBK'}</Badge> },
    { key: 'date', header: 'Effective Date', width: '120px', accessor: (r) => <span className="font-mono text-[11px] text-[#54657E]">{r.rateDate || r.effectiveDate || r.date}</span> },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-alpineFrost-300 pb-5">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-xl font-bold tracking-tight text-[#0F172A] flex items-center gap-2.5">
              <TrendingUp className="text-[#E03616]" size={22} />
              FX Exchange Rates
            </h1>
            <Badge variant="slateBlue">Multi-Currency</Badge>
          </div>
          <p className="mt-1 text-xs text-[#54657E]">Capture and manage exchange rates for multi-currency transactions.</p>
        </div>
        <div className="flex items-center gap-2.5">
          <Button variant="outline" size="sm" onClick={fetchRates} className="flex items-center gap-1.5 text-xs">
            <RefreshCw size={14} /> Refresh
          </Button>
          {canCreate && (
            <Button variant="primary" size="sm" onClick={() => setAddModal(true)} className="flex items-center gap-1.5 text-xs">
              <Plus size={14} /> Capture Rate
            </Button>
          )}
        </div>
      </div>

      {error && (
        <Alert variant="danger" title="Error" description={error} dismissible onDismiss={() => setError(null)} />
      )}

      {/* KPI Summary */}
      <KPICardGrid
        cards={[
          {
            label: 'Active Rates',
            value: rates.length,
            subtitle: 'Currency pairs tracked',
            icon: <TrendingUp size={14} />,
            iconColor: colors.slateBlue[500],
          },
        ]}
        columns={1}
        gap={3}
      />

      {/* Rates Table */}
      <div className="rounded-xl border border-alpineFrost-300 bg-white overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          {rates.length === 0 ? (
            <EmptyState icon={<TrendingUp size={32} className="text-[#64748B]" />} title="No exchange rates configured" description="Capture your first FX rate to enable multi-currency postings." />
          ) : (
            <Table columns={columns} data={rates} keyAccessor={(r) => r.id} isLoading={false} emptyMessage="No FX rates found" showBorders={true} stickyHeader={true} />
          )}
        </div>
      </div>

      {/* Capture Rate Modal */}
      <Modal
        isOpen={addModal}
        onClose={() => setAddModal(false)}
        title="Capture Exchange Rate"
        description="Record a new exchange rate from CBK or your banking provider."
        maxWidth="lg"
      >
        <form onSubmit={handleCapture} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#0F172A] mb-1">Currency <span className="text-[#E03616]">*</span></label>
              <Input
                required
                type="text"
                placeholder="e.g. USD, EUR, GBP"
                value={form.currency}
                onChange={(e) => setForm({ ...form, currency: e.target.value.toUpperCase() })}
                className="w-full font-mono uppercase"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#0F172A] mb-1">Rate Value <span className="text-[#E03616]">*</span></label>
              <Input
                required
                type="number"
                placeholder="e.g. 129.500000"
                value={form.rateValue}
                onChange={(e) => setForm({ ...form, rateValue: e.target.value })}
                className="w-full font-mono"
                step="0.000001"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#0F172A] mb-1">Effective Date <span className="text-[#E03616]">*</span></label>
              <Input
                required
                type="date"
                value={form.rateDate}
                onChange={(e) => setForm({ ...form, rateDate: e.target.value })}
                className="w-full font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#0F172A] mb-1">Rate Type</label>
              <Select
                value={form.rateType}
                onChange={(e) => setForm({ ...form, rateType: e.target.value })}
                options={[
                  { value: 'CBK', label: 'CBK' },
                  { value: 'COMMERCIAL', label: 'Commercial Bank' },
                  { value: 'MID', label: 'Mid-Market' },
                ]}
                className="w-full"
              />
            </div>
          </div>
          <div className="flex items-center justify-end gap-3 pt-3 border-t border-alpineFrost-300">
            <Button type="button" variant="outline" size="sm" onClick={() => setAddModal(false)}>Cancel</Button>
            <Button type="submit" variant="primary" size="sm" disabled={submitting}>
              {submitting ? 'Capturing...' : 'Capture Rate'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
