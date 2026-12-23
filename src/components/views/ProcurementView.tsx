import React, { useMemo, useState } from 'react';
import {
  ShoppingCart,
  Plus,
  PackageCheck,
  CheckCircle2,
  ShoppingBag,
  Truck,
  Search,
  Check,
  Clock,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { PageHeader } from '@/components/ui/PageHeader';
import { KpiCard } from '@/components/ui/KpiCard';
import { Surface, SurfaceHeader } from '@/components/ui/Surface';
import { SectionTabs } from '@/components/ui/SectionTabs';
import { DonutChart, ProgressMeter, formatCompactNumber } from '@/components/ui/Charts';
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

  // Metrics (preserved verbatim)
  const totalPOSpend = purchaseOrders.reduce((sum, po) => sum + po.totalAmountKes, 0);
  const pendingApprovalsCount = purchaseOrders.filter((po) => po.status === 'PENDING_APPROVAL').length;
  const totalSalesOrderValue = salesOrders.reduce((sum, so) => sum + so.totalAmountKes, 0);

  const poStatusSegments = useMemo(() => {
    const groups: Array<{ key: string; label: string; color: string }> = [
      { key: 'RECEIVED', label: 'Received', color: '#059669' },
      { key: 'APPROVED', label: 'Approved', color: '#141D2E' },
      { key: 'PENDING_APPROVAL', label: 'Pending Approval', color: '#E03616' },
      { key: 'DRAFT', label: 'Draft', color: '#94A3B8' },
    ];
    return groups.map((g) => {
      const matching = purchaseOrders.filter((po) => po.status === g.key);
      return {
        label: g.label,
        value: matching.reduce((sum, po) => sum + po.totalAmountKes, 0),
        sublabel: `${matching.length} ${matching.length === 1 ? 'order' : 'orders'}`,
        color: g.color,
      };
    });
  }, [purchaseOrders]);

  const topVendorsBySpend = useMemo(() => {
    const sorted = [...suppliers].sort((a, b) => b.totalSpendKes - a.totalSpendKes).slice(0, 4);
    const maxSpend = Math.max(1, ...sorted.map((s) => s.totalSpendKes));
    return sorted.map((s) => ({
      supplier: s,
      pct: (s.totalSpendKes / maxSpend) * 100,
    }));
  }, [suppliers]);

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

  return (
    <div className="space-y-6">
      <PageHeader
        kicker="ERP Operations"
        meta={`${suppliers.length} vendors · ${supplierBills.length} bills matched`}
        title="Procurement & Fulfillment"
        description="End-to-end purchase orders, goods receipt notes, 3-way AP bill matching, vendor governance, and commercial sales order fulfillment."
        actions={
          canCreate ? (
            <>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setIsCreateSupplierOpen(true)}
                className="flex items-center gap-1.5"
              >
                <Truck size={14} /> Add Vendor
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setIsCreateSalesOrderOpen(true)}
                className="flex items-center gap-1.5"
              >
                <ShoppingBag size={14} /> New Sales Order
              </Button>
              <Button
                variant="primary"
                size="sm"
                onClick={() => setIsCreatePOOpen(true)}
                className="flex items-center gap-1.5"
              >
                <Plus size={14} /> Create PO
              </Button>
            </>
          ) : undefined
        }
      />

      {/* Executive KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard
          emphasis="slate"
          label="Purchase commitment"
          value={formatKES(totalPOSpend)}
          context={`${purchaseOrders.length} purchase orders issued`}
          icon={<ShoppingCart size={16} />}
        />
        <KpiCard
          emphasis={pendingApprovalsCount > 0 ? 'accent' : 'default'}
          label="Pending PO approvals"
          value={
            pendingApprovalsCount > 0 ? `${pendingApprovalsCount} Awaiting` : 'All Cleared'
          }
          delta={pendingApprovalsCount > 0 ? 'Review needed' : 'Up to date'}
          deltaTone={pendingApprovalsCount > 0 ? 'warning' : 'positive'}
          context="Finance Manager or Admin signoff"
          icon={
            pendingApprovalsCount > 0 ? (
              <Clock size={16} />
            ) : (
              <CheckCircle2 size={16} className="text-emerald-600" />
            )
          }
        />
        <KpiCard
          label="GRN receipts delivered"
          value={`${goodsReceiptNotes.length} GRNs`}
          context="Stock allocated & matched to AP"
          icon={<PackageCheck size={16} />}
        />
        <KpiCard
          label="Sales order pipeline"
          value={formatKES(totalSalesOrderValue)}
          context={`${salesOrders.length} confirmed orders reserved`}
          icon={<ShoppingBag size={16} />}
        />
      </div>

      {/* Procurement Analytics */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <Surface className="lg:col-span-7">
          <SurfaceHeader
            title="Purchase order spend by status"
            description="Commitment distribution across approval and receiving stages."
          />
          <div className="p-5 sm:p-6">
            <DonutChart
              segments={poStatusSegments}
              centerLabel="Total POs"
              centerValue={`KES ${formatCompactNumber(totalPOSpend)}`}
              valueFormatter={(v) => formatKES(v)}
            />
          </div>
        </Surface>

        <Surface className="lg:col-span-5">
          <SurfaceHeader
            title="Top vendor concentration"
            description="Cumulative spend across approved commercial suppliers."
          />
          <div className="p-5 sm:p-6 space-y-4">
            {topVendorsBySpend.map(({ supplier, pct }, idx) => (
              <ProgressMeter
                key={supplier.id}
                label={supplier.name}
                valueLabel={formatKES(supplier.totalSpendKes)}
                percent={pct}
                color={idx === 0 ? '#E03616' : '#1B2436'}
                sublabel={`${supplier.category} · Net ${supplier.paymentTermsDays}d · Rating ${supplier.rating}/5`}
              />
            ))}
          </div>
        </Surface>
      </div>

      {/* Scrollable Subtab Navigation */}
      <SectionTabs<ProcurementTab>
        variant="underline"
        activeId={activeTab}
        onChange={setActiveTab}
        items={[
          { id: 'pos', label: 'Purchase Orders', count: purchaseOrders.length, icon: <ShoppingCart size={15} /> },
          { id: 'grn', label: 'Goods Receipts (GRN)', count: goodsReceiptNotes.length, icon: <PackageCheck size={15} /> },
          { id: 'sales_orders', label: 'Sales Orders', count: salesOrders.length, icon: <ShoppingBag size={15} /> },
          { id: 'suppliers', label: 'Approved Vendors', count: suppliers.length, icon: <Truck size={15} /> },
        ]}
      />

      {/* TAB 1: PURCHASE ORDERS */}
      {activeTab === 'pos' && (
        <Surface>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 py-4 border-b border-[#EEF2F6]">
            <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 w-full sm:w-auto">
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="rounded-lg border border-[#DCE4EE] bg-[#F8FAFC] px-3 py-2 text-[12.5px] text-[#0F172A] focus:border-[#E03616] focus:bg-white focus:outline-none w-full sm:w-auto"
              >
                <option value="ALL">All Statuses</option>
                <option value="PENDING_APPROVAL">Pending Approval</option>
                <option value="APPROVED">Approved (Ready for GRN)</option>
                <option value="RECEIVED">Received &amp; Fulfilled</option>
                <option value="DRAFT">Draft</option>
              </select>

              <div className="relative w-full sm:w-64">
                <Search
                  size={14}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-[#94A3B8]"
                />
                <input
                  type="text"
                  placeholder="Search PO #, supplier, PIN..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full rounded-lg border border-[#DCE4EE] bg-[#F8FAFC] pl-9 pr-3 py-2 text-[12.5px] text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#E03616] focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            <span className="text-[12px] text-[#64748B] tabular-nums">
              Showing {filteredPOs.length} of {purchaseOrders.length} purchase orders
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="enterprise-table">
              <thead>
                <tr>
                  <th className="w-32">PO Number</th>
                  <th className="w-28">Order Date</th>
                  <th>Supplier &amp; KRA PIN</th>
                  <th className="w-32">Branch</th>
                  <th className="text-right w-36">Total Amount</th>
                  <th className="text-center w-36">Status</th>
                  <th className="text-right w-44">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredPOs.map((po) => {
                  const isPending = po.status === 'PENDING_APPROVAL';
                  const isApproved = po.status === 'APPROVED';
                  const isReceived = po.status === 'RECEIVED';

                  return (
                    <tr key={po.id}>
                      <td className="font-mono font-semibold text-[#0F172A] whitespace-nowrap">
                        {po.poNumber}
                      </td>
                      <td className="font-mono text-[11.5px] text-[#64748B] whitespace-nowrap">
                        {po.orderDate}
                      </td>
                      <td>
                        <div className="font-semibold text-[#0F172A]">{po.supplierName}</div>
                        <div className="text-[11px] text-[#64748B] font-mono">
                          PIN: {po.supplierPin}
                        </div>
                      </td>
                      <td className="text-[#475569] whitespace-nowrap">
                        {po.branchName.replace(' Branch', '')}
                      </td>
                      <td className="text-right font-mono tabular-nums font-semibold text-[#0F172A] whitespace-nowrap">
                        {formatKES(po.totalAmountKes)}
                      </td>
                      <td className="text-center whitespace-nowrap">
                        <Badge
                          variant={
                            isReceived
                              ? 'success'
                              : isApproved
                              ? 'slateBlue'
                              : isPending
                              ? 'bloodOrange'
                              : 'neutral'
                          }
                        >
                          {po.status.replace('_', ' ')}
                        </Badge>
                      </td>
                      <td className="text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1.5">
                          {isPending && canApprove && (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => onApprovePO(po.id)}
                              className="h-7 px-2.5 text-[11.5px] border-emerald-600/40 text-emerald-700 hover:bg-emerald-50 flex items-center gap-1"
                            >
                              <Check size={12} /> Approve
                            </Button>
                          )}
                          {isApproved && (
                            <Button
                              variant="primary"
                              size="sm"
                              onClick={() => handleOpenGRN(po)}
                              className="h-7 px-2.5 text-[11.5px] flex items-center gap-1"
                            >
                              <PackageCheck size={12} /> Receive GRN
                            </Button>
                          )}
                          {isReceived && (
                            <span className="text-[11.5px] text-emerald-700 font-medium inline-flex items-center gap-1">
                              <CheckCircle2 size={13} /> Received
                            </span>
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
      )}

      {/* TAB 2: GOODS RECEIPT NOTES (GRN) */}
      {activeTab === 'grn' && (
        <Surface>
          <SurfaceHeader
            title="Delivered goods receipt register"
            description={`${goodsReceiptNotes.length} verified deliveries allocated across warehouses.`}
          />
          <div className="overflow-x-auto">
            <table className="enterprise-table">
              <thead>
                <tr>
                  <th className="w-32">GRN Number</th>
                  <th className="w-32">PO Ref</th>
                  <th className="w-28">Received</th>
                  <th>Vendor</th>
                  <th>Warehouse Facility</th>
                  <th className="text-right w-36">Receipt Value</th>
                  <th className="text-center w-32">3-Way Match</th>
                  <th className="w-32">Officer</th>
                </tr>
              </thead>
              <tbody>
                {goodsReceiptNotes.map((grn) => (
                  <tr key={grn.id}>
                    <td className="font-mono font-semibold text-[#0F172A] whitespace-nowrap">
                      {grn.grnNumber}
                    </td>
                    <td className="font-mono text-[#64748B] whitespace-nowrap">{grn.poNumber}</td>
                    <td className="font-mono text-[11.5px] text-[#64748B] whitespace-nowrap">
                      {grn.receivedDate}
                    </td>
                    <td className="font-semibold text-[#0F172A]">{grn.supplierName}</td>
                    <td className="text-[#475569]">{grn.warehouseName}</td>
                    <td className="text-right font-mono tabular-nums font-semibold text-[#0F172A] whitespace-nowrap">
                      {formatKES(grn.totalValueKes)}
                    </td>
                    <td className="text-center whitespace-nowrap">
                      {grn.billGenerated ? (
                        <Badge variant="success">Billed (AP)</Badge>
                      ) : (
                        <Badge variant="neutral">Pending Bill</Badge>
                      )}
                    </td>
                    <td className="text-[#475569] whitespace-nowrap">{grn.receivedBy}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Surface>
      )}

      {/* TAB 3: COMMERCIAL SALES ORDERS & FULFILLMENT */}
      {activeTab === 'sales_orders' && (
        <Surface>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 py-4 border-b border-[#EEF2F6]">
            <div className="relative w-full sm:w-80">
              <Search
                size={14}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-[#94A3B8]"
              />
              <input
                type="text"
                placeholder="Search sales orders by number, customer..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full rounded-lg border border-[#DCE4EE] bg-[#F8FAFC] pl-9 pr-3 py-2 text-[12.5px] text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#E03616] focus:bg-white focus:outline-none"
              />
            </div>
            {canCreate && (
              <Button
                variant="primary"
                size="sm"
                onClick={() => setIsCreateSalesOrderOpen(true)}
                className="flex items-center gap-1.5"
              >
                <Plus size={14} /> New Sales Order
              </Button>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="enterprise-table">
              <thead>
                <tr>
                  <th className="w-32">Order #</th>
                  <th className="w-28">Order Date</th>
                  <th>Customer Account</th>
                  <th className="w-32">Source Quote</th>
                  <th className="text-right w-36">Contract Value</th>
                  <th className="text-center w-36">Allocation</th>
                  <th className="text-center w-28">Status</th>
                </tr>
              </thead>
              <tbody>
                {filteredSalesOrders.map((so) => (
                  <tr key={so.id}>
                    <td className="font-mono font-semibold text-[#0F172A] whitespace-nowrap">
                      {so.orderNumber}
                    </td>
                    <td className="font-mono text-[11.5px] text-[#64748B] whitespace-nowrap">
                      {so.orderDate}
                    </td>
                    <td>
                      <div className="font-semibold text-[#0F172A]">{so.customerName}</div>
                      <div className="text-[11px] text-[#64748B]">Rep: {so.salesRepName}</div>
                    </td>
                    <td className="font-mono text-[11.5px] text-[#64748B] whitespace-nowrap">
                      {so.quotationNumber || 'Direct Order'}
                    </td>
                    <td className="text-right font-mono tabular-nums font-semibold text-[#0F172A] whitespace-nowrap">
                      {formatKES(so.totalAmountKes)}
                    </td>
                    <td className="text-center whitespace-nowrap">
                      {so.stockReserved ? (
                        <Badge variant="warning">Stock Reserved</Badge>
                      ) : (
                        <Badge variant="neutral">No Hold</Badge>
                      )}
                    </td>
                    <td className="text-center whitespace-nowrap">
                      <Badge variant="slateBlue">{so.status}</Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Surface>
      )}

      {/* TAB 4: APPROVED VENDORS DIRECTORY */}
      {activeTab === 'suppliers' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-[15px] font-semibold text-[#0F172A]">Approved vendor directory</h3>
              <p className="text-[12.5px] text-[#64748B]">
                Registered commercial suppliers with verified KRA PIN credentials and agreed credit terms.
              </p>
            </div>
            {canCreate && (
              <Button
                variant="primary"
                size="sm"
                onClick={() => setIsCreateSupplierOpen(true)}
                className="flex items-center gap-1.5"
              >
                <Plus size={14} /> Register Vendor
              </Button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {suppliers.map((supp) => (
              <Surface key={supp.id} padded className="space-y-4 flex flex-col justify-between">
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h4 className="font-semibold text-[14px] text-[#0F172A] truncate">
                        {supp.name}
                      </h4>
                      <span className="text-[11.5px] font-mono text-[#64748B]">
                        PIN: {supp.kraPin}
                      </span>
                    </div>
                    <Badge variant="frost">{supp.rating} / 5</Badge>
                  </div>

                  <div className="text-[12.5px] text-[#475569] space-y-1.5 pt-3 border-t border-[#EEF2F6]">
                    <div className="flex justify-between gap-2">
                      <span className="text-[#64748B]">Category</span>
                      <span className="font-medium text-[#0F172A]">{supp.category}</span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-[#64748B]">Contact</span>
                      <span className="font-medium text-[#0F172A] text-right">
                        {supp.contactPerson}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-[#64748B]">Phone</span>
                      <span className="font-mono text-[#334155]">{supp.phone}</span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-[#64748B]">Email</span>
                      <span className="text-[#334155] truncate">{supp.email}</span>
                    </div>
                  </div>
                </div>

                <div className="pt-3 border-t border-[#EEF2F6] flex items-center justify-between text-[12px] font-mono">
                  <span className="text-[#64748B]">Net {supp.paymentTermsDays}d</span>
                  <span className="font-semibold text-[#0F172A] tabular-nums">
                    {formatKES(supp.totalSpendKes)}
                  </span>
                </div>
              </Surface>
            ))}
          </div>
        </div>
      )}

      <CreatePurchaseOrderModal
        isOpen={isCreatePOOpen}
        onClose={() => setIsCreatePOOpen(false)}
        suppliers={suppliers}
        products={products}
        branches={branches}
        userFullName={userFullName}
        onCreatePO={onCreatePO}
      />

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

      <CreateSalesOrderModal
        isOpen={isCreateSalesOrderOpen}
        onClose={() => setIsCreateSalesOrderOpen(false)}
        customers={customers}
        products={products}
        quotations={quotations}
        userFullName={userFullName}
        onCreateSalesOrder={onCreateSalesOrder}
      />

      <CreateSupplierModal
        isOpen={isCreateSupplierOpen}
        onClose={() => setIsCreateSupplierOpen(false)}
        onAddSupplier={onAddSupplier}
      />
    </div>
  );
}
