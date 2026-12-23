import React, { useState, useEffect, useCallback } from 'react';
import {
  FileText, Plus, Search, RefreshCw, AlertTriangle, CheckCircle2, Clock,
  ChevronRight, Download, Wallet,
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
import { apiClient, ApiError } from '@/services/api/apiClient';
import { UserRole } from '@/types';
import { hasPermission } from '@/modules/auth/rbac';
import { colors } from '@/design-tokens';

interface SupplierBillsViewProps {
  userRole: UserRole;
}

export function SupplierBillsView({ userRole }: SupplierBillsViewProps) {
  const [bills, setBills] = useState<any[]>([]);
  const [pagination, setPagination] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [selectedBill, setSelectedBill] = useState<any | null>(null);

  const canCreate = hasPermission(userRole, 'ACCOUNTING', 'CREATE');

  const fetchBills = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params: any = {};
      if (statusFilter !== 'ALL') params.status = statusFilter;
      const result = await apiClient.getSupplierBills(params);
      setBills(result.data || []);
      setPagination(result.pagination);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load supplier bills');
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => { fetchBills(); }, [fetchBills]);

  const handlePost = async (billId: string) => {
    try {
      await apiClient.postSupplierBill(billId);
      await fetchBills();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to post bill');
    }
  };

  const filteredBills = bills.filter(b => {
    if (!searchQuery) return true;
    const q = searchQuery.toLowerCase();
    return (
      (b.billNumber || '').toLowerCase().includes(q) ||
      (b.supplier?.name || '').toLowerCase().includes(q) ||
      (b.supplierRef || '').toLowerCase().includes(q)
    );
  });

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'POSTED': return <Badge variant="slateBlue">Posted</Badge>;
      case 'APPROVED': return <Badge variant="success">Approved</Badge>;
      case 'DRAFT': return <Badge variant="neutral">Draft</Badge>;
      case 'CANCELLED': return <span className="text-[11px] text-red-600 font-semibold">Cancelled</span>;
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
      <Alert variant="danger" title="Failed to load supplier bills" description={error} dismissible onDismiss={() => setError(null)} />
    );
  }

  const columns: Column<any>[] = [
    { key: 'billNumber', header: 'Bill #', width: '120px', accessor: (b) => b.billNumber, className: 'font-mono font-bold text-[#0F172A]' },
    { key: 'supplier', header: 'Supplier', width: '160px', accessor: (b) => (b.supplier?.name || '—'), className: 'text-[#0F172A]' },
    { key: 'amount', header: 'Amount (KES)', width: '110px', align: 'right', accessor: (b) => <span className="font-mono tabular-nums text-[#0F172A]">{b.amount || 0}</span> },
    { key: 'status', header: 'Status', width: '80px', align: 'center', accessor: (b) => getStatusBadge(b.status) },
    { key: 'actions', header: '', width: '60px', align: 'center', accessor: (b) => (
      <div className="flex items-center justify-center gap-1">
        <Button variant="ghost" size="sm" onClick={(e) => { e.stopPropagation(); handlePost(b.billNumber); }} className="text-xs h-6 px-2 text-[#E03616] hover:bg-[#E03616]/5">Post</Button>
      </div>
    )},
  ];

  const totalOutstanding = bills.reduce((sum, b) => sum + Number(b.balanceDue || 0), 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-alpineFrost-300 pb-5">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-xl font-bold tracking-tight text-[#0F172A] flex items-center gap-2.5">
              <FileText className="text-[#E03616]" size={22} />
              Supplier Bills & Payables
            </h1>
            <Badge variant="slateBlue">Accounts Payable</Badge>
          </div>
          <p className="mt-1 text-xs text-[#54657E]">Supplier invoices, credit notes, and payment tracking with three-way match.</p>
        </div>
        <div className="flex items-center gap-2.5">
          <Button variant="outline" size="sm" onClick={fetchBills} className="flex items-center gap-1.5 text-xs">
            <RefreshCw size={14} /> Refresh
          </Button>
          {canCreate && (
            <Button variant="primary" size="sm" className="flex items-center gap-1.5 text-xs">
              <Plus size={14} /> New Bill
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
            label: 'Outstanding Bills',
            value: filteredBills.length,
            subtitle: 'Unposted + Posted',
            icon: <FileText size={14} />,
            iconColor: colors.bloodOrange[500],
          },
          {
            label: 'Total Outstanding',
            value: totalOutstanding.toLocaleString('en-KE', { minimumFractionDigits: 2 }),
            subtitle: 'Balance Due (KES)',
            icon: <Wallet size={14} />,
            iconColor: colors.slateBlue[500],
          },
        ]}
        columns={2}
        gap={3}
      />

      {/* Search + Status Filters */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-white p-3 rounded-xl border border-alpineFrost-300 shadow-xs">
        <div className="relative flex-1 max-w-md">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#64748B]" />
          <Input
            type="text"
            placeholder="Search bill number, supplier, or reference..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full"
          />
        </div>
        <div className="flex items-center gap-1 overflow-x-auto text-[10px]">
          {(['ALL', 'POSTED', 'APPROVED', 'DRAFT', 'CANCELLED'] as const).map((st) => (
            <Tabs key={st} tabs={[{ id: st, label: st }]} activeTab={statusFilter} onChange={(tabId: string) => setStatusFilter(tabId as 'ALL' | 'POSTED' | 'APPROVED' | 'DRAFT' | 'CANCELLED')} variant="pills" className="whitespace-nowrap" />
          ))}
        </div>
      </div>

      {/* Bills Table */}
      <div className="rounded-xl border border-alpineFrost-300 bg-white overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          {filteredBills.length === 0 ? (
            <EmptyState icon={<FileText size={32} className="text-[#64748B]" />} title="No supplier bills found" description="No bills match your current filter criteria." />
          ) : (
            <Table columns={columns} data={filteredBills} keyAccessor={(b) => b.id} isLoading={false} emptyMessage="No supplier bills found" showBorders={true} stickyHeader={true} />
          )}
        </div>
      </div>
    </div>
  );
}

// Tabs import for pill-style segments
import { Tabs } from '@/components/ui/Tabs';
