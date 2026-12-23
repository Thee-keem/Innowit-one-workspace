import React, { useState, useCallback, useEffect, FormEvent, ChangeEvent } from 'react';
import {
  Package,
  Plus,
  Eye,
  RotateCcw,
  AlertCircle,
  CheckCircle2,
  Loader2,
  ChevronLeft,
  XCircle,
  Search,
  FileText,
  Truck,
  CreditCard,
  AlertTriangle,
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
import { apiClient, ApiError } from '@/services/api/apiClient';
import { UserRole } from '@/types';
import { formatKES } from '@/lib/utils';
import { hasPermission } from '@/modules/auth/rbac';

type ReturnStatus =
  | 'DRAFT'
  | 'PENDING_INSPECTION'
  | 'INSPECTED'
  | 'APPROVED'
  | 'REJECTED'
  | 'RESTOCKED'
  | 'QUARANTINED'
  | 'CANCELLED';

const STATUS_LABELS: Record<ReturnStatus, string> = {
  DRAFT: 'Draft',
  PENDING_INSPECTION: 'Pending Inspection',
  INSPECTED: 'Inspected',
  APPROVED: 'Approved',
  REJECTED: 'Rejected',
  RESTOCKED: 'Restocked',
  QUARANTINED: 'Quarantined',
  CANCELLED: 'Cancelled',
};

const STATUS_BADGE_VARIANT: Record<ReturnStatus, 'default' | 'primary' | 'secondary' | 'success' | 'warning' | 'danger' | 'info' | 'outline'> = {
  DRAFT: 'default',
  PENDING_INSPECTION: 'warning',
  INSPECTED: 'info',
  APPROVED: 'success',
  REJECTED: 'danger',
  RESTOCKED: 'success',
  QUARANTINED: 'warning',
  CANCELLED: 'danger',
};

interface SalesReturnLine {
  id: string;
  salesOrderLineId: string | null;
  salesInvoiceLineId: string | null;
  productId: string;
  quantity: string;
  unitPrice: string;
  taxRate: string;
  condition: string;
  disposition: string;
  batchId: string | null;
  serialNumbers: string[];
  notes: string | null;
  restockQuantity: string;
  quarantineQuantity: string;
  scrapQuantity: string;
  product: {
    id: string;
    sku: string;
    name: string;
    isBatchTracked: boolean;
    isSerialTracked: boolean;
  };
}

interface SalesReturn {
  id: string;
  organizationId: string;
  returnNumber: string;
  salesOrderId: string | null;
  salesInvoiceId: string | null;
  shipmentId: string | null;
  customerId: string;
  warehouseId: string;
  reason: string;
  status: ReturnStatus;
  totalAmount: string;
  taxAmount: string;
  creditNoteId: string | null;
  receivedAt: string | null;
  inspectedAt: string | null;
  inspectedBy: string | null;
  notes: string | null;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
  customer: { id: string; name: string; customerCode: string };
  warehouse: { id: string; name: string; code: string };
  salesOrder: { id: string; orderNumber: string } | null;
  salesInvoice: { id: string; invoiceNumber: string } | null;
  shipment: { id: string; shipmentNumber: string } | null;
  creditNote: { id: string; creditNoteNumber: string; status: string } | null;
  lines?: SalesReturnLine[];
  _count?: { lines: number };
}

interface SalesReturnsResponse {
  data: SalesReturn[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

interface CreateSalesReturnData {
  salesOrderId?: string;
  salesInvoiceId?: string;
  shipmentId?: string;
  customerId: string;
  warehouseId: string;
  reason: string;
  lines: Array<{
    salesOrderLineId?: string;
    salesInvoiceLineId?: string;
    productId: string;
    quantity: number;
    unitPrice: number;
    taxRate?: number;
    condition: 'ACCEPTABLE' | 'DAMAGED' | 'EXPIRED' | 'WRONG_ITEM' | 'MISSING_COMPONENTS';
    disposition: 'RESTOCK' | 'QUARANTINE' | 'SCRAP' | 'RETURN_TO_SUPPLIER';
    batchId?: string;
    serialNumbers?: string[];
    notes?: string;
  }>;
  notes?: string;
}

interface NewReturnLine {
  salesOrderLineId?: string;
  salesInvoiceLineId?: string;
  productId: string;
  quantity: number;
  unitPrice: number;
  taxRate: number;
  condition: 'ACCEPTABLE' | 'DAMAGED' | 'EXPIRED' | 'WRONG_ITEM' | 'MISSING_COMPONENTS';
  disposition: 'RESTOCK' | 'QUARANTINE' | 'SCRAP' | 'RETURN_TO_SUPPLIER';
  batchId?: string;
  serialNumbers: string[];
  notes?: string;
}

export function SalesReturnsView({ userRole }: { userRole: string }) {
  const role = userRole as UserRole;

  const [returns, setReturns] = useState<SalesReturn[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pagination, setPagination] = useState({ page: 1, limit: 50, total: 0, totalPages: 0 });

  const [statusFilter, setStatusFilter] = useState<ReturnStatus | 'ALL'>('ALL');
  const [searchTerm, setSearchTerm] = useState('');
  const [customerIdFilter, setCustomerIdFilter] = useState('');

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showDetailModal, setShowDetailModal] = useState<SalesReturn | null>(null);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const [newReturn, setNewReturn] = useState<Partial<CreateSalesReturnData>>({
    customerId: '',
    warehouseId: '',
    reason: '',
    notes: '',
    lines: [],
  });

  const [customers, setCustomers] = useState<Array<{ id: string; name: string; customerCode: string }>>([]);
  const [warehouses, setWarehouses] = useState<Array<{ id: string; name: string; code: string }>>([]);
  const [products, setProducts] = useState<Array<{ id: string; sku: string; name: string }>>([]);
  const [salesOrders, setSalesOrders] = useState<Array<{ id: string; orderNumber: string; customerId: string; warehouseId: string }>>([]);

  const canCreate = hasPermission(role, 'SALES', 'CREATE') || hasPermission(role, 'INVENTORY', 'CREATE');
  const canApprove = hasPermission(role, 'SALES', 'APPROVE') || hasPermission(role, 'ACCOUNTING', 'APPROVE');
  const canInspect = hasPermission(role, 'SALES', 'APPROVE') || hasPermission(role, 'INVENTORY', 'APPROVE') || hasPermission(role, 'ACCOUNTING', 'APPROVE');
  const canLinkCN = hasPermission(role, 'ACCOUNTING', 'APPROVE');

  const fetchReturns = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params: any = { page: pagination.page, limit: pagination.limit };
      if (statusFilter !== 'ALL') params.status = statusFilter;
      if (searchTerm) params.search = searchTerm;
      if (customerIdFilter) params.customerId = customerIdFilter;

      const result = await apiClient.getSalesReturns(params);
      setReturns(result.data);
      setPagination(result.pagination);
    } catch (e) {
      const msg = e instanceof ApiError ? e.message : 'Failed to fetch sales returns';
      setError(msg);
    } finally {
      setLoading(false);
    }
  }, [pagination.page, pagination.limit, statusFilter, searchTerm, customerIdFilter]);

  const fetchReferenceData = useCallback(async () => {
    try {
      const [custRes, whRes, prodRes, soRes] = await Promise.all([
        apiClient.getCustomers({ limit: 100 }),
        apiClient.getWarehouses({ limit: 100 }),
        apiClient.getProducts({ limit: 100 }),
        apiClient.getSalesOrders({ limit: 100 }),
      ]);
      setCustomers(custRes.data || []);
      setWarehouses(whRes.data || []);
      setProducts(prodRes.data || []);
      setSalesOrders(soRes.data || []);
    } catch (e) {
      console.error('Failed to fetch reference data', e);
    }
  }, []);

  useEffect(() => {
    fetchReferenceData();
  }, [fetchReferenceData]);

  useEffect(() => {
    fetchReturns();
  }, [fetchReturns]);

  const handlePageChange = (page: number) => {
    setPagination((prev) => ({ ...prev, page }));
  };

  const handleCreateReturn = async (e: FormEvent) => {
    e.preventDefault();
    if (!newReturn.customerId || !newReturn.warehouseId || !newReturn.reason || !newReturn.lines || newReturn.lines.length === 0) {
      setCreateError('All required fields must be filled and at least one line is required');
      return;
    }
    if (!newReturn.salesOrderId && !newReturn.salesInvoiceId && !newReturn.shipmentId) {
      setCreateError('Please select a referenced Sales Order');
      return;
    }
    for (const line of newReturn.lines) {
      if (!line.productId || line.quantity <= 0 || !line.condition || !line.disposition) {
        setCreateError('Each line must have product, quantity > 0, condition, and disposition');
        return;
      }
    }

    setCreating(true);
    setCreateError(null);
    try {
      await apiClient.createSalesReturn(newReturn as CreateSalesReturnData);
      setShowCreateModal(false);
      setNewReturn({ customerId: '', warehouseId: '', reason: '', notes: '', lines: [] });
      fetchReturns();
    } catch (e) {
      setCreateError(e instanceof ApiError ? e.message : 'Failed to create sales return');
    } finally {
      setCreating(false);
    }
  };

  const handleAddLine = () => {
    const newLine: NewReturnLine = {
      productId: '',
      quantity: 1,
      unitPrice: 0,
      taxRate: 16,
      condition: 'ACCEPTABLE',
      disposition: 'RESTOCK',
      serialNumbers: [],
      notes: '',
    };
    setNewReturn((prev) => ({
      ...prev,
      lines: [...(prev.lines || []), newLine],
    }));
  };

  const handleRemoveLine = (index: number) => {
    setNewReturn((prev) => ({
      ...prev,
      lines: (prev.lines || []).filter((_, i) => i !== index),
    }));
  };

  const handleLineChange = (index: number, field: string, value: any) => {
    setNewReturn((prev) => ({
      ...prev,
      lines: (prev.lines || []).map((line, i) => (i === index ? { ...line, [field]: value } : line)),
    }));
  };

  const handleOpenDetail = async (ret: SalesReturn) => {
    setShowDetailModal(ret);
    try {
      const full = await apiClient.getSalesReturn(ret.id);
      setShowDetailModal(full.data);
    } catch (e) {
      console.error('Failed to load return details', e);
    }
  };

  const handleSubmitReturn = async (id: string) => {
    if (!window.confirm('Submit this return for inspection?')) return;
    try {
      await apiClient.submitSalesReturn(id);
      fetchReturns();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to submit return');
    }
  };

  const handleApproveReturn = async (id: string) => {
    if (!window.confirm('Approve this return and create inventory movements?')) return;
    try {
      await apiClient.approveSalesReturn(id);
      fetchReturns();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to approve return');
    }
  };

  const handleCancelReturn = async (id: string) => {
    if (!window.confirm('Cancel this return? This cannot be undone.')) return;
    try {
      await apiClient.cancelSalesReturn(id);
      fetchReturns();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to cancel return');
    }
  };

  const formatDate = (dateStr: string | null) => {
    if (!dateStr) return '—';
    const d = new Date(dateStr);
    return Number.isNaN(d.getTime()) ? '—' : d.toLocaleString();
  };

  const filteredReturns = returns.filter((ret) => {
    const matchesStatus = statusFilter === 'ALL' || ret.status === statusFilter;
    const matchesSearch =
      ret.returnNumber.toLowerCase().includes(searchTerm.toLowerCase()) ||
      ret.customer.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      ret.reason.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesCustomer = customerIdFilter === '' || ret.customerId === customerIdFilter;
    return matchesStatus && matchesSearch && matchesCustomer;
  });

  const totalValue = filteredReturns.reduce((sum, r) => sum + Number(r.totalAmount || 0), 0);
  const pendingCount = filteredReturns.filter((r) => r.status === 'PENDING_INSPECTION' || r.status === 'DRAFT').length;
  const approvedCount = filteredReturns.filter((r) => r.status === 'APPROVED' || r.status === 'RESTOCKED').length;

  // ============================================================
  // Table Columns
  // ============================================================

  const returnColumns: Column<SalesReturn>[] = [
    {
      key: 'returnNumber',
      header: 'Return #',
      width: '110px',
      accessor: (r) => r.returnNumber,
      className: 'font-mono font-bold text-[#0F172A]',
    },
    {
      key: 'customer',
      header: 'Customer',
      width: '150px',
      accessor: (r) => (
        <div className="min-w-0">
          <div className="font-semibold text-[#0F172A]">{r.customer.name}</div>
          <div className="text-[10px] text-[#64748B] font-mono">({r.customer.customerCode})</div>
        </div>
      ),
      className: 'min-w-0',
    },
    {
      key: 'status',
      header: 'Status',
      width: '110px',
      align: 'center',
      accessor: (r) => (
        <Badge variant={STATUS_BADGE_VARIANT[r.status]} className="text-[10px]">
          {STATUS_LABELS[r.status]}
        </Badge>
      ),
    },
    {
      key: 'warehouse',
      header: 'Warehouse',
      width: '110px',
      accessor: (r) => (
        <span className="text-sm text-[#334155]">{r.warehouse.name} ({r.warehouse.code})</span>
      ),
    },
    {
      key: 'lines',
      header: 'Lines',
      width: '80px',
      align: 'center',
      accessor: (r) => (
        <span className="font-mono tabular-nums text-[#334155]">{r._count?.lines ?? r.lines?.length ?? 0}</span>
      ),
    },
    {
      key: 'total',
      header: 'Total',
      width: '110px',
      align: 'right',
      accessor: (r) => (
        <span className="font-mono tabular-nums text-[#0F172A]">{formatKES(Number(r.totalAmount || 0))}</span>
      ),
    },
    {
      key: 'created',
      header: 'Created',
      width: '110px',
      accessor: (r) => (
        <span className="font-mono text-[11px] text-[#54657E]">{formatDate(r.createdAt)}</span>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      width: '140px',
      align: 'center',
      accessor: (r) => {
        return (
          <div className="flex items-center justify-center gap-1">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => handleOpenDetail(r)}
              title="View Details"
            >
              <Eye size={14} />
            </Button>
            {r.status === 'DRAFT' && canCreate && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => handleSubmitReturn(r.id)}
                title="Submit for Inspection"
                disabled={r.status !== 'DRAFT'}
              >
                <RotateCcw size={14} />
              </Button>
            )}
            {r.status === 'INSPECTED' && canApprove && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => handleApproveReturn(r.id)}
                title="Approve Return"
              >
                <CheckCircle2 size={14} />
              </Button>
            )}
            {(r.status === 'DRAFT' || r.status === 'PENDING_INSPECTION') && canCreate && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => handleCancelReturn(r.id)}
                title="Cancel Return"
              >
                <XCircle size={14} />
              </Button>
            )}
          </div>
        );
      },
    },
  ];

  return (
    <div className="space-y-6">
      {/* Loading State */}
      {loading && (
        <div className="rounded-xl border border-[#D8E2EC] bg-white p-6 shadow-xs">
          <div className="h-8 w-3/4 animate-pulse rounded-full bg-[#E8EEF5]" />
          <div className="h-6 w-1/2 mt-2 animate-pulse rounded-full bg-[#E8EEF5]" />
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mt-6">
            {[1, 2, 3].map((i) => (
              <div key={i} className="rounded-xl border border-[#D8E2EC] bg-white p-4 shadow-xs">
                <div className="h-4 w-2/3 mb-2 animate-pulse rounded-full bg-[#E8EEF5]" />
                <div className="h-6 w-full animate-pulse rounded-full bg-[#E8EEF5]" />
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Error State */}
      {!loading && error && (
        <Alert
          variant="danger"
          title="Failed to load sales returns"
          description={error}
          dismissible
          onDismiss={() => {
            error;
          }}
          action={
            <Button variant="outline" size="sm" onClick={fetchReturns}>
              Retry
            </Button>
          }
        />
      )}

      {/* Header */}
      {!loading && !error && (
        <>
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-[#D8E2EC] pb-5">
            <div>
              <h1 className="text-xl font-bold tracking-tight text-[#0F172A] flex items-center gap-2.5">
                <Package className="text-[#E03616]" size={22} />
                Sales Returns & RMA
              </h1>
              <p className="mt-1 text-xs text-[#54657E]">
                Manage customer returns, inspections, restocking, and credit note linkage
              </p>
            </div>
            {canCreate && (
              <Button
                onClick={() => setShowCreateModal(true)}
                disabled={creating}
                className="flex items-center gap-1.5"
              >
                <Plus size={14} /> New Return
              </Button>
            )}
          </div>

          {/* KPI Cards Strip */}
          <KPICardGrid
            cards={[
              {
                label: 'Total Returns Value',
                value: formatKES(totalValue),
                subtitle: `${filteredReturns.length} return(s)`,
                icon: <Truck size={14} />,
                iconColor: '#E03616',
              },
              {
                label: 'Pending Inspection',
                value: pendingCount,
                subtitle: 'Awaiting quality check',
                icon: <AlertTriangle size={14} />,
                iconColor: pendingCount > 0 ? '#E03616' : '#047857',
              },
              {
                label: 'Approved / Restocked',
                value: approvedCount,
                subtitle: 'Processed returns',
                icon: <CheckCircle2 size={14} />,
                iconColor: '#047857',
              },
            ]}
            columns={3}
            gap={4}
          />

          {/* Filters */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2 flex-wrap">
              <div className="relative w-72">
                <Search
                  size={14}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-[#64748B]"
                />
                <Input
                  type="text"
                  placeholder="Return number, reason, customer..."
                  value={searchTerm}
                  onChange={(e: ChangeEvent<HTMLInputElement>) => setSearchTerm(e.target.value)}
                  className="w-full"
                />
              </div>
              <Select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as ReturnStatus | 'ALL')}
                options={[
                  { value: 'ALL', label: 'All Statuses' },
                  { value: 'DRAFT', label: 'Draft' },
                  { value: 'PENDING_INSPECTION', label: 'Pending Inspection' },
                  { value: 'INSPECTED', label: 'Inspected' },
                  { value: 'APPROVED', label: 'Approved' },
                  { value: 'REJECTED', label: 'Rejected' },
                  { value: 'RESTOCKED', label: 'Restocked' },
                  { value: 'QUARANTINED', label: 'Quarantined' },
                  { value: 'CANCELLED', label: 'Cancelled' },
                ]}
                className="w-48"
              />
              <Select
                value={customerIdFilter}
                onChange={(e) => setCustomerIdFilter(e.target.value)}
                options={[
                  { value: '', label: 'All Customers' },
                  ...customers.map((c) => ({ value: c.id, label: `${c.name} (${c.customerCode})` })),
                ]}
                className="w-56"
              />
            </div>
            <span className="text-xs text-[#54657E]">
              Showing {filteredReturns.length} of {returns.length} returns
            </span>
          </div>

          {/* Returns Table */}
          <div className="rounded-xl border border-[#D8E2EC] bg-white overflow-hidden shadow-xs">
            <Table
              columns={returnColumns}
              data={filteredReturns}
              keyAccessor={(r) => r.id}
              isLoading={false}
              emptyMessage="No sales returns found"
              showBorders={true}
              stickyHeader={true}
            />
          </div>

          {/* Pagination */}
          {!loading && pagination.totalPages > 1 && (
            <div className="flex items-center justify-between px-4 py-3 border-t border-[#D8E2EC] bg-[#F8FAFC]">
              <span className="text-xs text-[#54657E]">
                Page {pagination.page} of {pagination.totalPages} — {pagination.total} returns
              </span>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => handlePageChange(pagination.page - 1)}
                  disabled={pagination.page === 1}
                >
                  Previous
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => handlePageChange(pagination.page + 1)}
                  disabled={pagination.page === pagination.totalPages}
                >
                  Next
                </Button>
              </div>
            </div>
          )}
        </>
      )}

      {/* Create Return Modal */}
      <Modal
        isOpen={showCreateModal}
        onClose={() => setShowCreateModal(false)}
        title="Create Sales Return"
        description="Record a customer return with items, condition, and disposition."
        maxWidth="xl"
      >
        <form onSubmit={handleCreateReturn} className="space-y-6">
          {createError && (
            <Alert variant="danger" title="Create Error" description={createError} dismissible onDismiss={() => setCreateError(null)} />
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#0F172A] mb-1">
                Customer <span className="text-[#E03616]">*</span>
              </label>
              <Select
                required
                value={newReturn.customerId || ''}
                onChange={(e) => setNewReturn({ ...newReturn, customerId: e.target.value })}
                options={[
                  { value: '', label: 'Select customer' },
                  ...customers.map((c) => ({ value: c.id, label: `${c.name} (${c.customerCode})` })),
                ]}
                className="w-full"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#0F172A] mb-1">
                Warehouse <span className="text-[#E03616]">*</span>
              </label>
              <Select
                required
                value={newReturn.warehouseId || ''}
                onChange={(e) => setNewReturn({ ...newReturn, warehouseId: e.target.value })}
                options={[
                  { value: '', label: 'Select warehouse' },
                  ...warehouses.map((w) => ({ value: w.id, label: `${w.name} (${w.code})` })),
                ]}
                className="w-full"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#0F172A] mb-1">
              Sales Order <span className="text-[#E03616]">*</span>
            </label>
            <Select
              required
              value={newReturn.salesOrderId || ''}
              onChange={(e) => {
                const so = salesOrders.find((o) => o.id === e.target.value);
                setNewReturn({
                  ...newReturn,
                  salesOrderId: e.target.value || undefined,
                  customerId: so ? so.customerId : newReturn.customerId,
                  warehouseId: so && so.warehouseId ? so.warehouseId : newReturn.warehouseId,
                });
              }}
              options={[
                { value: '', label: 'Select sales order' },
                ...salesOrders
                  .filter((o) => !newReturn.customerId || o.customerId === newReturn.customerId)
                  .map((o) => ({ value: o.id, label: o.orderNumber })),
              ]}
              className="w-full"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#0F172A] mb-1">
              Reason for Return <span className="text-[#E03616]">*</span>
            </label>
            <Select
              required
              value={newReturn.reason || ''}
              onChange={(e) => setNewReturn({ ...newReturn, reason: e.target.value })}
              options={[
                { value: '', label: 'Select reason' },
                { value: 'Damaged in transit', label: 'Damaged in transit' },
                { value: 'Wrong item shipped', label: 'Wrong item shipped' },
                { value: 'Customer ordered incorrectly', label: 'Customer ordered incorrectly' },
                { value: 'Product defective', label: 'Product defective' },
                { value: 'Expired / near expiry', label: 'Expired / near expiry' },
                { value: 'Missing components', label: 'Missing components' },
                { value: 'Quality complaint', label: 'Quality complaint' },
                { value: 'Other', label: 'Other' },
              ]}
              className="w-full"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#0F172A] mb-1">
              Notes
            </label>
            <Input
              type="text"
              placeholder="Additional notes..."
              value={newReturn.notes || ''}
              onChange={(e) => setNewReturn({ ...newReturn, notes: e.target.value })}
              className="w-full"
            />
          </div>

          <div className="border-t border-[#D8E2EC] pt-4">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-semibold text-[#0F172A]">Return Lines</h3>
              <Button type="button" variant="outline" size="sm" onClick={handleAddLine}>
                <Plus size={14} className="mr-1" /> Add Line
              </Button>
            </div>

            {(!newReturn.lines || newReturn.lines.length === 0) ? (
              <EmptyState
                icon={<FileText className="w-12 h-12 text-[#CBD5E1]" />}
                title="No lines added yet"
                description="Click 'Add Line' to start."
              />
            ) : (
              <div className="space-y-3">
                {(newReturn.lines || []).map((line, idx) => (
                  <div key={idx} className="rounded-xl border border-[#D8E2EC] bg-[#F8FAFC] p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="font-medium text-[#0F172A]">Line {idx + 1}</span>
                      {(newReturn.lines || []).length > 1 && (
                        <Button type="button" variant="ghost" size="sm" className="text-[#E03616]" onClick={() => handleRemoveLine(idx)}>
                          <XCircle size={16} />
                        </Button>
                      )}
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-[#0F172A] mb-1">
                          Product <span className="text-[#E03616]">*</span>
                        </label>
                        <Select
                          required
                          value={line.productId || ''}
                          onChange={(e) => handleLineChange(idx, 'productId', e.target.value)}
                          options={[
                            { value: '', label: 'Select product' },
                            ...products.map((p) => ({ value: p.id, label: `${p.name} (${p.sku})` })),
                          ]}
                          className="w-full"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-[#0F172A] mb-1">
                          Quantity <span className="text-[#E03616]">*</span>
                        </label>
                        <Input
                          required
                          type="number"
                          min="1"
                          step="1"
                          value={line.quantity}
                          onChange={(e) => handleLineChange(idx, 'quantity', Number(e.target.value))}
                          className="w-full font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-[#0F172A] mb-1">
                          Unit Price <span className="text-[#E03616]">*</span>
                        </label>
                        <Input
                          required
                          type="number"
                          min="0"
                          step="0.01"
                          value={line.unitPrice}
                          onChange={(e) => handleLineChange(idx, 'unitPrice', Number(e.target.value))}
                          className="w-full font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-[#0F172A] mb-1">
                          Tax Rate %
                        </label>
                        <Input
                          type="number"
                          min="0"
                          step="0.01"
                          value={line.taxRate || 16}
                          onChange={(e) => handleLineChange(idx, 'taxRate', Number(e.target.value))}
                          className="w-full font-mono"
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-[#0F172A] mb-1">
                          Condition <span className="text-[#E03616]">*</span>
                        </label>
                        <Select
                          required
                          value={line.condition || ''}
                          onChange={(e) => handleLineChange(idx, 'condition', e.target.value)}
                          options={[
                            { value: '', label: 'Select condition' },
                            { value: 'ACCEPTABLE', label: 'Acceptable' },
                            { value: 'DAMAGED', label: 'Damaged' },
                            { value: 'EXPIRED', label: 'Expired' },
                            { value: 'WRONG_ITEM', label: 'Wrong Item' },
                            { value: 'MISSING_COMPONENTS', label: 'Missing Components' },
                          ]}
                          className="w-full"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-[#0F172A] mb-1">
                          Disposition <span className="text-[#E03616]">*</span>
                        </label>
                        <Select
                          required
                          value={line.disposition || ''}
                          onChange={(e) => handleLineChange(idx, 'disposition', e.target.value)}
                          options={[
                            { value: '', label: 'Select disposition' },
                            { value: 'RESTOCK', label: 'Restock' },
                            { value: 'QUARANTINE', label: 'Quarantine' },
                            { value: 'SCRAP', label: 'Scrap' },
                            { value: 'RETURN_TO_SUPPLIER', label: 'Return to Supplier' },
                          ]}
                          className="w-full"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#0F172A] mb-1">
                        Notes
                      </label>
                      <Input
                        type="text"
                        placeholder="Line notes..."
                        value={line.notes || ''}
                        onChange={(e) => handleLineChange(idx, 'notes', e.target.value)}
                        className="w-full"
                      />
                    </div>
                  </div>
                ))}
              </div>
              )}</div>

            <div className="flex justify-end gap-3 border-t border-[#D8E2EC] pt-4">
              <Button
                type="button"
                variant="outline"
                onClick={() => setShowCreateModal(false)}
                disabled={creating}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={creating}>
                {creating ? <Loader2 size={16} className="animate-spin mr-1" /> : ''} Create Return
              </Button>
            </div>
          </form>
        </Modal>
      )

      {/* Detail Modal */}
      <Modal
        isOpen={!!showDetailModal}
        onClose={() => setShowDetailModal(null)}
        title={showDetailModal?.returnNumber || ''}
        description={`${showDetailModal?.customer?.name || ''} · ${showDetailModal?.warehouse?.name || ''}`}
        maxWidth="xl"
      >
        {showDetailModal && (
          <div className="space-y-6">
            {/* Header Info */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 text-sm">
              <div>
                <span className="block text-[10px] font-semibold text-[#64748B] uppercase">Return Date</span>
                <p className="font-medium">{formatDate(showDetailModal.createdAt)}</p>
              </div>
              <div>
                <span className="block text-[10px] font-semibold text-[#64748B] uppercase">Status</span>
                <p className="font-medium">
                  <Badge variant={STATUS_BADGE_VARIANT[showDetailModal.status]} className="text-[10px]">
                    {STATUS_LABELS[showDetailModal.status]}
                  </Badge>
                </p>
              </div>
              <div>
                <span className="block text-[10px] font-semibold text-[#64748B] uppercase">Total Amount</span>
                <p className="font-medium font-mono">{formatKES(Number(showDetailModal.totalAmount || 0))}</p>
              </div>
              <div>
                <span className="block text-[10px] font-semibold text-[#64748B] uppercase">Tax Amount</span>
                <p className="font-medium font-mono">{formatKES(Number(showDetailModal.taxAmount || 0))}</p>
              </div>
              {showDetailModal.salesOrder && (
                <div className="md:col-span-2">
                  <span className="block text-[10px] font-semibold text-[#64748B] uppercase">Sales Order</span>
                  <p className="font-medium">{showDetailModal.salesOrder.orderNumber}</p>
                </div>
              )}
              {showDetailModal.salesInvoice && (
                <div className="md:col-span-2">
                  <span className="block text-[10px] font-semibold text-[#64748B] uppercase">Sales Invoice</span>
                  <p className="font-medium">{showDetailModal.salesInvoice.invoiceNumber}</p>
                </div>
              )}
              {showDetailModal.shipment && (
                <div className="md:col-span-2">
                  <span className="block text-[10px] font-semibold text-[#64748B] uppercase">Shipment</span>
                  <p className="font-medium">{showDetailModal.shipment.shipmentNumber}</p>
                </div>
              )}
              {showDetailModal.creditNote && (
                <div className="md:col-span-2">
                  <span className="block text-[10px] font-semibold text-[#64748B] uppercase">Credit Note</span>
                  <p className="font-medium">{showDetailModal.creditNote.creditNoteNumber}</p>
                </div>
              )}
            </div>

            {/* Lines Table */}
            <div>
              <h3 className="text-xs font-bold text-[#0F172A] uppercase tracking-wider">Return Lines</h3>
              <div className="overflow-x-auto">
                <Table
                  columns={[
                    {
                      key: 'product',
                      header: 'Product',
                      width: '200px',
                      accessor: (l) => (
                        <div className="min-w-0">
                          <div className="font-medium text-[#0F172A]">{l.product.name}</div>
                          <div className="text-[10px] text-[#64748B] font-mono">({l.product.sku})</div>
                        </div>
                      ),
                    },
                    {
                      key: 'qty',
                      header: 'Qty',
                      width: '80px',
                      align: 'right',
                      accessor: (l) => (
                        <span className="font-mono tabular-nums">{Number(l.quantity).toLocaleString()}</span>
                      ),
                    },
                    {
                      key: 'unitPrice',
                      header: 'Unit Price',
                      width: '110px',
                      align: 'right',
                      accessor: (l) => (
                        <span className="font-mono tabular-nums text-[#334155]">{formatKES(Number(l.unitPrice || 0))}</span>
                      ),
                    },
                    {
                      key: 'condition',
                      header: 'Condition',
                      width: '120px',
                      accessor: (l) => (
                        <Badge variant="secondary" className="text-[10px]">{l.condition}</Badge>
                      ),
                    },
                    {
                      key: 'disposition',
                      header: 'Disposition',
                      width: '120px',
                      accessor: (l) => (
                        <Badge variant="secondary" className="text-[10px]">{l.disposition}</Badge>
                      ),
                    },
                    {
                      key: 'restock',
                      header: 'Restock',
                      width: '90px',
                      align: 'right',
                      accessor: (l) => (
                        <span className="font-mono tabular-nums text-[#047857]">{Number(l.restockQuantity || 0).toLocaleString()}</span>
                      ),
                    },
                    {
                      key: 'quarantine',
                      header: 'Quarantine',
                      width: '100px',
                      align: 'right',
                      accessor: (l) => (
                        <span className="font-mono tabular-nums text-[#B45309]">{Number(l.quarantineQuantity || 0).toLocaleString()}</span>
                      ),
                    },
                    {
                      key: 'scrap',
                      header: 'Scrap',
                      width: '80px',
                      align: 'right',
                      accessor: (l) => (
                        <span className="font-mono tabular-nums text-[#E03616]">{Number(l.scrapQuantity || 0).toLocaleString()}</span>
                      ),
                    },
                  ]}
                  data={showDetailModal.lines || []}
                  keyAccessor={(l) => l.id}
                  isLoading={false}
                  showBorders={true}
                  stickyHeader={true}
                />
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex justify-end gap-3 border-t border-[#D8E2EC] pt-4">
              {showDetailModal.status === 'DRAFT' && canCreate && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => handleSubmitReturn(showDetailModal.id)}
                  title="Submit for Inspection"
                >
                  <RotateCcw size={14} /> Submit for Inspection
                </Button>
              )}
              {showDetailModal.status === 'INSPECTED' && canApprove && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => handleApproveReturn(showDetailModal.id)}
                  title="Approve Return"
                >
                  <CheckCircle2 size={14} /> Approve Return
                </Button>
              )}
              {(showDetailModal.status === 'DRAFT' || showDetailModal.status === 'PENDING_INSPECTION') && canCreate && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => handleCancelReturn(showDetailModal.id)}
                  title="Cancel Return"
                >
                  <XCircle size={14} /> Cancel Return
                </Button>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
