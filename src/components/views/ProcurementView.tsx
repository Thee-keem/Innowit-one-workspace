import React, { useState } from 'react';
import {
  ShoppingCart,
  Plus,
  PackageCheck,
  CheckCircle2,
  FileCheck,
  ShoppingBag,
  Truck,
  Search,
  Filter,
  Check,
  X,
  Clock,
  ArrowRight,
  ShieldAlert,
  FileText,
  Warehouse,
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
import {
  UserRole,
  PurchaseOrderRecord,
  GoodsReceiptNoteRecord,
  SupplierRecord,
  SupplierBillRecord,
  SalesOrderRecord,
  QuotationRecord,
  ProductRecord,
  WarehouseRecord,
  Branch,
  StockMovementRecord,
  JournalEntry,
} from '@/types';
import { formatKES } from '@/lib/utils';
import { hasPermission } from '@/modules/auth/rbac';
import { CreatePurchaseOrderModal } from '@/components/erp/procurement/CreatePurchaseOrderModal';
import { GoodsReceiptModal } from '@/components/erp/procurement/GoodsReceiptModal';
import { CreateSalesOrderModal } from '@/components/erp/procurement/CreateSalesOrderModal';
import { CreateSupplierModal } from '@/components/erp/procurement/CreateSupplierModal';

interface ProcurementViewProps {
  purchaseOrders: PurchaseOrderRecord[];
  goodsReceiptNotes: GoodsReceiptNoteRecord[];
  suppliers: SupplierRecord[];
  supplierBills: SupplierBillRecord[];
  salesOrders: SalesOrderRecord[];
  quotations: QuotationRecord[];
  products: ProductRecord[];
  warehouses: WarehouseRecord[];
  branches: Branch[];
  customers: any[];
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  userRole: UserRole;
  userFullName: string;
  onApprovePO: (poId: string) => void;
  onCreatePO: (po: PurchaseOrderRecord) => void;
  onConfirmReceipt: (
    grn: GoodsReceiptNoteRecord,
    movements: StockMovementRecord[],
    updatedProducts: ProductRecord[],
    bill?: SupplierBillRecord,
    journalEntry?: JournalEntry
  ) => void;
  onCreateSalesOrder: (so: SalesOrderRecord) => void;
  onAddSupplier: (supplier: SupplierRecord) => void;
}

type ProcurementTab = 'pos' | 'grn' | 'sales_orders' | 'suppliers';

export function ProcurementView({
  purchaseOrders,
  goodsReceiptNotes,
  suppliers,
  supplierBills,
  salesOrders,
  quotations,
  products,
  warehouses,
  branches,
  customers,
  loading = false,
  error = null,
  onRetry,
  userRole,
  userFullName,
  onApprovePO,
  onCreatePO,
  onConfirmReceipt,
  onCreateSalesOrder,
  onAddSupplier,
}: ProcurementViewProps) {
  const [activeTab, setActiveTab] = useState<ProcurementTab>('pos');
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');

  // Modals
  const [isCreatePOOpen, setIsCreatePOOpen] = useState(false);
  const [isGRNModalOpen, setIsGRNModalOpen] = useState(false);
  const [selectedPOForGRN, setSelectedPOForGRN] = useState<PurchaseOrderRecord | null>(null);
  const [isCreateSalesOrderOpen, setIsCreateSalesOrderOpen] = useState(false);
  const [isCreateSupplierOpen, setIsCreateSupplierOpen] = useState(false);

  const canCreate = hasPermission(userRole, 'PROCUREMENT', 'CREATE');
  const canApprove = hasPermission(userRole, 'PROCUREMENT', 'APPROVE');

  // Metrics
  const totalPOSpend = purchaseOrders.reduce((sum, po) => sum + po.totalAmountKes, 0);
  const pendingApprovalsCount = purchaseOrders.filter((po) => po.status === 'PENDING_APPROVAL').length;
  const totalSalesOrderValue = salesOrders.reduce((sum, so) => sum + so.totalAmountKes, 0);

  const handleOpenGRN = (po: PurchaseOrderRecord) => {
    setSelectedPOForGRN(po);
    setIsGRNModalOpen(true);
  };

  const filteredPOs = purchaseOrders.filter((po) => {
    const matchesStatus = statusFilter === 'ALL' || po.status === statusFilter;
    const matchesSearch =
      po.poNumber.toLowerCase().includes(searchTerm.toLowerCase()) ||
      po.supplierName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      po.supplierPin.toLowerCase().includes(searchTerm.toLowerCase());
    return matchesStatus && matchesSearch;
  });

  const filteredSalesOrders = salesOrders.filter((so) => {
    return (
      so.orderNumber.toLowerCase().includes(searchTerm.toLowerCase()) ||
      so.customerName.toLowerCase().includes(searchTerm.toLowerCase())
    );
  });

  // ============================================================
  // Table Columns
  // ============================================================

  const poColumns: Column<PurchaseOrderRecord>[] = [
    {
      key: 'poNumber',
      header: 'PO Number',
      width: '110px',
      accessor: (po) => po.poNumber,
      className: 'font-mono font-bold text-[#0F172A]',
    },
    {
      key: 'orderDate',
      header: 'Order Date',
      width: '100px',
      accessor: (po) => (
        <span className="font-mono text-[11px] text-[#54657E]">{po.orderDate}</span>
      ),
    },
    {
      key: 'supplier',
      header: 'Supplier & KRA PIN',
      width: '160px',
      accessor: (po) => (
        <div className="min-w-0">
          <div className="font-semibold text-[#0F172A]">{po.supplierName}</div>
          <div className="text-[10px] text-[#64748B] font-mono">PIN: {po.supplierPin}</div>
        </div>
      ),
      className: 'min-w-0',
    },
    {
      key: 'branch',
      header: 'Branch',
      width: '100px',
      accessor: (po) => (
        <span className="text-xs text-[#334155]">{po.branchName.replace(' Branch', '')}</span>
      ),
    },
    {
      key: 'totalAmount',
      header: 'Total Amount (KES)',
      width: '120px',
      align: 'right',
      accessor: (po) => (
        <span className="font-mono font-bold text-[#0F172A] tabular-nums">
          {formatKES(po.totalAmountKes)}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      width: '100px',
      align: 'center',
      accessor: (po) => {
        const isReceived = po.status === 'RECEIVED';
        const isApproved = po.status === 'APPROVED';
        const isPending = po.status === 'PENDING_APPROVAL';
        return (
          <Badge
            variant={
              isReceived ? 'frost' : isApproved ? 'slateBlue' : isPending ? 'bloodOrange' : 'neutral'
            }
            className="text-[10px]"
          >
            {po.status}
          </Badge>
        );
      },
    },
    {
      key: 'actions',
      header: 'Workflow Actions',
      width: '140px',
      align: 'right',
      accessor: (po) => {
        const isPending = po.status === 'PENDING_APPROVAL';
        const isApproved = po.status === 'APPROVED';
        const isReceived = po.status === 'RECEIVED';
        return (
          <div className="flex items-center justify-end gap-1.5">
            {isPending && canApprove && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => onApprovePO(po.id)}
                className="h-7 px-2 text-[11px] border-emerald-600 text-emerald-700 hover:bg-emerald-50 flex items-center gap-1"
              >
                <Check size={12} /> Approve PO
              </Button>
            )}
            {isApproved && (
              <Button
                variant="primary"
                size="sm"
                onClick={() => handleOpenGRN(po)}
                className="h-7 px-2 text-[11px] flex items-center gap-1"
              >
                <PackageCheck size={12} /> Receive GRN
              </Button>
            )}
            {isReceived && (
              <span className="text-[11px] text-emerald-700 font-semibold flex items-center gap-1 justify-end">
                <CheckCircle2 size={13} /> Stock Received
              </span>
            )}
          </div>
        );
      },
    },
  ];

  const grnColumns: Column<GoodsReceiptNoteRecord>[] = [
    {
      key: 'grnNumber',
      header: 'GRN Number',
      width: '110px',
      accessor: (grn) => grn.grnNumber,
      className: 'font-mono font-bold text-[#0F172A]',
    },
    {
      key: 'poReference',
      header: 'PO Reference',
      width: '100px',
      accessor: (grn) => (
        <span className="font-mono text-[#54657E]">{grn.poNumber}</span>
      ),
    },
    {
      key: 'receivedDate',
      header: 'Received Date',
      width: '100px',
      accessor: (grn) => (
        <span className="font-mono text-[11px] text-[#54657E]">{grn.receivedDate}</span>
      ),
    },
    {
      key: 'vendor',
      header: 'Vendor',
      width: '140px',
      accessor: (grn) => (
        <span className="font-semibold text-[#0F172A]">{grn.supplierName}</span>
      ),
    },
    {
      key: 'warehouse',
      header: 'Warehouse Facility',
      width: '120px',
      accessor: (grn) => (
        <span className="text-[#334155]">{grn.warehouseName}</span>
      ),
    },
    {
      key: 'totalValue',
      header: 'Total Receipt Value',
      width: '120px',
      align: 'right',
      accessor: (grn) => (
        <span className="font-mono font-bold text-[#1B2436] tabular-nums">
          {formatKES(grn.totalValueKes)}
        </span>
      ),
    },
    {
      key: 'threeWayMatch',
      header: '3-Way Matched',
      width: '100px',
      align: 'center',
      accessor: (grn) => (
        <Badge
          variant={grn.billGenerated ? 'success' : 'neutral'}
          className={`text-[10px] ${grn.billGenerated ? 'bg-emerald-50 text-emerald-700' : ''}`}
        >
          {grn.billGenerated ? 'Billed (AP)' : 'Pending Bill'}
        </Badge>
      ),
    },
    {
      key: 'receivedBy',
      header: 'Receiving Officer',
      width: '100px',
      accessor: (grn) => (
        <span className="text-[#54657E]">{grn.receivedBy}</span>
      ),
    },
  ];

  const soColumns: Column<SalesOrderRecord>[] = [
    {
      key: 'orderNumber',
      header: 'Order #',
      width: '100px',
      accessor: (so) => so.orderNumber,
      className: 'font-mono font-bold text-[#0F172A]',
    },
    {
      key: 'orderDate',
      header: 'Order Date',
      width: '100px',
      accessor: (so) => (
        <span className="font-mono text-[11px] text-[#54657E]">{so.orderDate}</span>
      ),
    },
    {
      key: 'customer',
      header: 'Customer Account',
      width: '160px',
      accessor: (so) => (
        <div className="min-w-0">
          <div className="font-semibold text-[#0F172A]">{so.customerName}</div>
          <div className="text-[10px] text-[#64748B]">Rep: {so.salesRepName}</div>
        </div>
      ),
      className: 'min-w-0',
    },
    {
      key: 'quoteSource',
      header: 'Source Quote',
      width: '100px',
      accessor: (so) => (
        <span className="font-mono text-[11px] text-[#54657E]">
          {so.quotationNumber || 'Direct Order'}
        </span>
      ),
    },
    {
      key: 'contractValue',
      header: 'Contract Value',
      width: '110px',
      align: 'right',
      accessor: (so) => (
        <span className="font-mono font-bold text-[#0F172A] tabular-nums">
          {formatKES(so.totalAmountKes)}
        </span>
      ),
    },
    {
      key: 'allocation',
      header: 'Inventory Allocation',
      width: '100px',
      align: 'center',
      accessor: (so) => (
        <Badge
          variant={so.stockReserved ? 'warning' : 'neutral'}
          className={`text-[10px] ${so.stockReserved ? 'bg-amber-50 text-amber-800' : ''}`}
        >
          {so.stockReserved ? 'Stock Reserved' : 'No Hold'}
        </Badge>
      ),
    },
    {
      key: 'soStatus',
      header: 'Status',
      width: '80px',
      align: 'center',
      accessor: (so) => (
        <Badge variant="slateBlue" className="text-[10px]">
          {so.status}
        </Badge>
      ),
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
            {[1, 2, 3, 4].map((i) => (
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
          title="Failed to load procurement data"
          description={error}
          dismissible
          onDismiss={() => {
            error;
          }}
          action={
            onRetry ? (
              <Button variant="outline" size="sm" onClick={onRetry}>
                Retry
              </Button>
            ) : null
          }
        />
      )}

      {/* Header */}
      {!loading && !error && (
        <>
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-[#D8E2EC] pb-5">
            <div>
              <div className="flex items-center gap-2.5">
                <h1 className="text-xl font-bold tracking-tight text-[#0F172A] flex items-center gap-2.5">
                  <ShoppingCart className="text-[#E03616]" size={22} />
                  Procurement & Order Fulfillment
                </h1>
                <Badge variant="slateBlue">Supply Chain</Badge>
              </div>
              <p className="mt-1 text-xs text-[#54657E]">
                End-to-end 8-step procurement workflow, Purchase Orders, Goods Receipt Notes (GRN), 3-way matching bills, and commercial sales order fulfillment.
              </p>
            </div>

            {/* Header Action Buttons */}
            <div className="flex flex-wrap items-center gap-2">
              {canCreate && (
                <>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setIsCreateSupplierOpen(true)}
                    className="flex items-center gap-1.5 text-xs bg-white"
                  >
                    <Truck size={14} /> Add Vendor
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setIsCreateSalesOrderOpen(true)}
                    className="flex items-center gap-1.5 text-xs bg-white"
                  >
                    <ShoppingBag size={14} /> Create Sales Order
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => setIsCreatePOOpen(true)}
                    className="flex items-center gap-1.5 text-xs"
                  >
                    <Plus size={14} /> Create Purchase Order
                  </Button>
                </>
              )}
            </div>
          </div>

          {/* KPI Cards Strip */}
          <KPICardGrid
            cards={[
              {
                label: 'Total Purchase Commitment',
                value: formatKES(totalPOSpend),
                subtitle: `${purchaseOrders.length} Purchase Orders Issued`,
                icon: <ShoppingCart size={14} />,
                iconColor: '#0F172A',
              },
              {
                label: 'Pending PO Approvals',
                value: pendingApprovalsCount,
                subtitle: pendingApprovalsCount > 0 ? 'Awaiting Review' : 'All POs Cleared',
                icon: <Clock size={14} />,
                iconColor: pendingApprovalsCount > 0 ? '#E03616' : '#047857',
              },
              {
                label: 'GRN Receipts Delivered',
                value: goodsReceiptNotes.length,
                subtitle: 'Stock Allocated & Billed',
                icon: <PackageCheck size={14} />,
                iconColor: '#1B2436',
              },
              {
                label: 'Sales Order Pipeline',
                value: formatKES(totalSalesOrderValue),
                subtitle: `${salesOrders.length} Confirmed Orders Reserved`,
                icon: <ShoppingBag size={14} />,
                iconColor: '#047857',
              },
            ]}
            columns={4}
            gap={4}
          />

          {/* Subtab Navigation */}
          <Tabs
            tabs={[
              { id: 'pos', label: 'Purchase Orders', icon: <ShoppingCart size={14} />, badge: purchaseOrders.length },
              { id: 'grn', label: 'Goods Receipt Notes (GRN)', icon: <PackageCheck size={14} />, badge: goodsReceiptNotes.length },
              { id: 'sales_orders', label: 'Sales Orders & Fulfillment', icon: <ShoppingBag size={14} />, badge: salesOrders.length },
              { id: 'suppliers', label: 'Approved Vendors', icon: <Truck size={14} />, badge: suppliers.length },
            ]}
            activeTab={activeTab}
            onChange={(tabId: string) => setActiveTab(tabId as ProcurementTab)}
            variant="underline"
            fullWidth
          />

          {/* TAB 1: PURCHASE ORDERS */}
          <TabPanel id="pos" activeTab={activeTab}>
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    options={[
                      { value: 'ALL', label: 'All Statuses' },
                      { value: 'PENDING_APPROVAL', label: 'Pending Approval' },
                      { value: 'APPROVED', label: 'Approved (Ready for GRN)' },
                      { value: 'RECEIVED', label: 'Received & Fulfilled' },
                      { value: 'DRAFT', label: 'Draft' },
                    ]}
                    className="w-48"
                  />

                  <div className="relative w-64">
                    <Search
                      size={14}
                      className="absolute left-3 top-1/2 -translate-y-1/2 text-[#64748B]"
                    />
                    <Input
                      type="text"
                      placeholder="Search PO #, supplier name, PIN..."
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      className="w-full"
                    />
                  </div>
                </div>

                <span className="text-xs text-[#54657E]">
                  Showing {filteredPOs.length} of {purchaseOrders.length} purchase orders
                </span>
              </div>

              {filteredPOs.length === 0 ? (
                <EmptyState
                  icon={<FileText className="w-16 h-16 text-[#CBD5E1]" />}
                  title="No purchase orders found"
                  description="No purchase orders match your search and filters."
                />
              ) : (
                <div className="rounded-xl border border-[#D8E2EC] bg-white overflow-hidden shadow-xs">
                  <Table
                    columns={poColumns}
                    data={filteredPOs}
                    keyAccessor={(po) => po.id}
                    isLoading={false}
                    emptyMessage="No purchase orders found"
                    showBorders={true}
                    stickyHeader={true}
                  />
                </div>
              )}
            </div>
          </TabPanel>

          {/* TAB 2: GOODS RECEIPT NOTES (GRN) */}
          <TabPanel id="grn" activeTab={activeTab}>
            <div className="space-y-4">
              <div className="rounded-xl border border-[#D8E2EC] bg-white overflow-hidden shadow-xs">
                <div className="p-3.5 bg-[#E8EEF5] border-b border-[#D8E2EC] flex items-center justify-between">
                  <h3 className="text-xs font-bold text-[#1B2436] uppercase tracking-wider">
                    Delivered Goods Receipt Register & Warehouse Allocations
                  </h3>
                  <span className="text-[11px] text-[#54657E]">
                    {goodsReceiptNotes.length} Verified Deliveries
                  </span>
                </div>

                {goodsReceiptNotes.length === 0 ? (
                  <EmptyState
                    icon={<Warehouse className="w-16 h-16 text-[#CBD5E1]" />}
                    title="No GRN receipts"
                    description="No goods receipt notes recorded yet."
                  />
                ) : (
                  <Table
                    columns={grnColumns}
                    data={goodsReceiptNotes}
                    keyAccessor={(grn) => grn.id}
                    isLoading={false}
                    emptyMessage="No GRN receipts found"
                    showBorders={true}
                    stickyHeader={true}
                  />
                )}
              </div>
            </div>
          </TabPanel>

          {/* TAB 3: COMMERCIAL SALES ORDERS & FULFILLMENT */}
          <TabPanel id="sales_orders" activeTab={activeTab}>
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="relative w-80">
                  <Search
                    size={14}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-[#64748B]"
                  />
                  <Input
                    type="text"
                    placeholder="Search sales orders by number, customer..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="w-full"
                  />
                </div>
                {canCreate && (
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => setIsCreateSalesOrderOpen(true)}
                    className="flex items-center gap-1.5 text-xs"
                  >
                    <Plus size={14} /> New Sales Order
                  </Button>
                )}
              </div>

              {filteredSalesOrders.length === 0 ? (
                <EmptyState
                  icon={<ShoppingBag className="w-16 h-16 text-[#CBD5E1]" />}
                  title="No sales orders found"
                  description="No sales orders match your search."
                />
              ) : (
                <div className="rounded-xl border border-[#D8E2EC] bg-white overflow-hidden shadow-xs">
                  <Table
                    columns={soColumns}
                    data={filteredSalesOrders}
                    keyAccessor={(so) => so.id}
                    isLoading={false}
                    emptyMessage="No sales orders found"
                    showBorders={true}
                    stickyHeader={true}
                  />
                </div>
              )}
            </div>
          </TabPanel>

          {/* TAB 4: APPROVED VENDORS DIRECTORY */}
          <TabPanel id="suppliers" activeTab={activeTab}>
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold text-[#0F172A]">Approved Vendor Directory</h3>
                  <p className="text-xs text-[#54657E]">
                    Registered commercial suppliers with verified KRA PIN credentials and agreed credit terms.
                  </p>
                </div>
                {canCreate && (
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => setIsCreateSupplierOpen(true)}
                    className="flex items-center gap-1.5 text-xs"
                  >
                    <Plus size={14} /> Register Vendor
                  </Button>
                )}
              </div>

              {suppliers.length === 0 ? (
                <EmptyState
                  icon={<Truck className="w-16 h-16 text-[#CBD5E1]" />}
                  title="No approved vendors"
                  description="No suppliers registered yet."
                  action={{
                    label: 'Register Vendor',
                    onClick: () => setIsCreateSupplierOpen(true),
                  }}
                />
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {suppliers.map((supp) => (
                    <div
                      key={supp.id}
                      className="rounded-xl border border-[#D8E2EC] bg-white p-4 shadow-xs space-y-3"
                    >
                      <div className="flex items-start justify-between">
                        <div>
                          <h4 className="font-bold text-sm text-[#0F172A]">{supp.name}</h4>
                          <span className="text-[11px] font-mono text-[#64748B]">
                            PIN: {supp.kraPin}
                          </span>
                        </div>
                        <Badge variant="frost" className="text-[10px]">
                          Rating {supp.rating} / 5
                        </Badge>
                      </div>

                      <div className="text-xs text-[#54657E] space-y-1 pt-2 border-t border-[#E8EEF5]">
                        <div><span className="font-semibold text-[#0F172A]">Category:</span> {supp.category}</div>
                        <div><span className="font-semibold text-[#0F172A]">Contact:</span> {supp.contactPerson} ({supp.phone})</div>
                        <div><span className="font-semibold text-[#0F172A]">Email:</span> {supp.email}</div>
                        <div><span className="font-semibold text-[#0F172A]">Address:</span> {supp.address}</div>
                      </div>

                      <div className="pt-2 border-t border-[#E8EEF5] flex items-center justify-between text-xs font-mono">
                        <span className="text-[#64748B]">Terms: Net {supp.paymentTermsDays}d</span>
                        <span className="font-bold text-[#1B2436] tabular-nums">
                          Spend: {formatKES(supp.totalSpendKes)}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </TabPanel>
        </>
      )}

      {/* MODAL 1: CREATE PURCHASE ORDER */}
      <CreatePurchaseOrderModal
        isOpen={isCreatePOOpen}
        onClose={() => setIsCreatePOOpen(false)}
        suppliers={suppliers}
        products={products}
        branches={branches}
        userFullName={userFullName}
        onCreatePO={onCreatePO}
      />

      {/* MODAL 2: GOODS RECEIPT (GRN) */}
      <GoodsReceiptModal
        isOpen={isGRNModalOpen}
        onClose={() => {
          setIsGRNModalOpen(false);
          setSelectedPOForGRN(null);
        }}
        purchaseOrder={selectedPOForGRN}
        warehouses={warehouses}
        products={products}
        userFullName={userFullName}
        onConfirmReceipt={onConfirmReceipt}
      />

      {/* MODAL 3: CREATE SALES ORDER */}
      <CreateSalesOrderModal
        isOpen={isCreateSalesOrderOpen}
        onClose={() => setIsCreateSalesOrderOpen(false)}
        customers={customers}
        products={products}
        quotations={quotations}
        userFullName={userFullName}
        onCreateSalesOrder={onCreateSalesOrder}
      />

      {/* MODAL 4: CREATE SUPPLIER */}
      <CreateSupplierModal
        isOpen={isCreateSupplierOpen}
        onClose={() => setIsCreateSupplierOpen(false)}
        onAddSupplier={onAddSupplier}
      />
    </div>
  );
}
