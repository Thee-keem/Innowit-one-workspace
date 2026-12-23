import React, { useState, useCallback, useEffect } from 'react';
import {
  Package,
  Plus,
  Eye,
  RotateCcw,
  AlertCircle,
  CheckCircle2,
  Loader2,
  ChevronLeft,
  Warehouse,
  Package as PackageIcon,
  PackageCheck,
  CreditCard,
  AlertTriangle,
  FileText,
  ChevronRight,
  Truck,
  X,
  Search,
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
import { apiClient, ApiError, getApiBaseUrl } from '@/services/api/apiClient';
import { getAccessToken } from '@/utils/auth';
import { UserRole } from '@/types';
import { formatKES } from '@/lib/utils';
import { hasPermission } from '@/modules/auth/rbac';

// ============================================================
// Type Definitions — matched to server/routes/sales.ts responses
// ============================================================

export interface SalesOrderItem {
  id: string;
  productId: string;
  quantity: number;
  unitPrice: number;
  taxRate: number;
  totalAmount: number;
  description: string | null;
  product: {
    id: string;
    sku: string;
    name: string;
  };
}

export interface SalesOrderAllocation {
  id: string;
  salesOrderId: string;
  salesOrderLineId: string;
  productId: string;
  quantity: number;
  allocatedBy: string;
  allocatedAt: string;
  product: {
    id: string;
    sku: string;
    name: string;
  };
}

export interface ShipmentLine {
  id: string;
  shipmentId: string;
  salesOrderId: string;
  productId: string;
  quantity: number;
  batchId: string | null;
  serialNumbers: string[];
  product: {
    id: string;
    sku: string;
    name: string;
  };
}

export interface Shipment {
  id: string;
  organizationId: string;
  salesOrderId: string;
  warehouseId: string;
  shipmentNumber: string;
  referenceDocument: string | null;
  notes: string | null;
  trackingNumber: string | null;
  carrier: string | null;
  shippedBy: string;
  shippedAt: string;
  status: 'DRAFT' | 'POSTED' | 'CANCELLED';
  idempotencyKey: string | null;
  payloadHash: string | null;
  lines: ShipmentLine[];
  salesOrder?: {
    customer: { id: string; name: string };
  };
}

export interface SalesOrder {
  id: string;
  organizationId: string;
  customerId: string;
  warehouseId: string;
  orderNumber: string;
  totalAmount: number;
  orderStatus:
    | 'DRAFT'
    | 'APPROVED'
    | 'PARTIALLY_ALLOCATED'
    | 'ALLOCATED'
    | 'PARTIALLY_SHIPPED'
    | 'SHIPPED'
    | 'INVOICED'
    | 'CLOSED'
    | 'CANCELLED';
  expectedDate: string | null;
  notes: string | null;
  createdBy: string;
  approvedBy: string | null;
  approvedAt: string | null;
  createdAt: string;
  updatedAt: string;
  customer: {
    id: string;
    name: string;
    customerCode: string;
  };
  items: SalesOrderItem[];
  allocations: SalesOrderAllocation[];
  shipments: Shipment[];
  invoice?: {
    id: string;
    invoiceNumber: string;
    status: string;
    totalAmount: string | number;
  } | null;
}

export interface SalesOrdersResponse {
  success: boolean;
  data: SalesOrder[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    pages: number;
  };
}

export interface SalesOrderResponse {
  success: boolean;
  data: SalesOrder;
}

export interface AllocateRequestLine {
  productId: string;
  quantity: number;
}

export interface AllocateRequest {
  lines: AllocateRequestLine[];
  warehouseId: string;
}

export interface AllocateResponse {
  success: boolean;
  data: {
    allocations: SalesOrderAllocation[];
    reservations: any[];
  };
}

export interface ShipRequestLine {
  productId: string;
  quantity: number;
  batchId?: string;
  serialNumbers?: string[];
}

export interface ShipRequest {
  lines: ShipRequestLine[];
  referenceDocument?: string;
  notes?: string;
  trackingNumber?: string;
  carrier?: string;
  idempotencyKey?: string;
}

export interface ShipResponse {
  success: boolean;
  data: {
    shipment: Shipment;
    inventoryMovements: any[];
  };
}

export interface PostInvoiceRequest {
  invoiceId: string;
  ipAddress?: string;
}

export interface PostInvoiceResponse {
  success: boolean;
  data: {
    journalEntryId: string;
  };
}

// ============================================================
// Status Configuration
// ============================================================

const FULFILLMENT_STATUSES = [
  { value: 'ALL', label: 'All Statuses' },
  { value: 'APPROVED', label: 'Approved' },
  { value: 'PARTIALLY_ALLOCATED', label: 'Partially Allocated' },
  { value: 'ALLOCATED', label: 'Fully Allocated' },
  { value: 'PARTIALLY_SHIPPED', label: 'Partially Shipped' },
  { value: 'SHIPPED', label: 'Shipped' },
  { value: 'INVOICED', label: 'Invoiced' },
  { value: 'CLOSED', label: 'Closed' },
  { value: 'CANCELLED', label: 'Cancelled' },
] as const;

type FulfillmentStatusValue = typeof FULFILLMENT_STATUSES[number]['value'];

type SalesOrderStatus = SalesOrder['orderStatus'];

type BadgeVariantType =
  | 'default'
  | 'primary'
  | 'secondary'
  | 'success'
  | 'warning'
  | 'danger'
  | 'info'
  | 'outline'
  | 'sandbox'
  | 'bloodOrange'
  | 'slateBlue'
  | 'frost'
  | 'neutral'
  | 'teal';

const STATUS_BADGE_VARIANT: Record<SalesOrderStatus, BadgeVariantType> = {
  DRAFT: 'neutral',
  APPROVED: 'slateBlue',
  PARTIALLY_ALLOCATED: 'warning',
  ALLOCATED: 'frost',
  PARTIALLY_SHIPPED: 'warning',
  SHIPPED: 'frost',
  INVOICED: 'success',
  CLOSED: 'neutral',
  CANCELLED: 'danger',
};

const STATUS_ICON: Record<SalesOrderStatus, React.ReactNode> = {
  DRAFT: <Package size={12} className="text-[#64748B]" />,
  APPROVED: <CheckCircle2 size={12} className="text-[#1B2436]" />,
  PARTIALLY_ALLOCATED: <Package size={12} className="text-[#B45309]" />,
  ALLOCATED: <PackageIcon size={12} className="text-[#1B2436]" />,
  PARTIALLY_SHIPPED: <Truck size={12} className="text-[#B45309]" />,
  SHIPPED: <Truck size={12} className="text-[#1B2436]" />,
  INVOICED: <FileText size={12} className="text-[#047857]" />,
  CLOSED: <CheckCircle2 size={12} className="text-[#64748B]" />,
  CANCELLED: <AlertTriangle size={12} className="text-[#E03616]" />,
};

function getStatusBadgeVariant(status: SalesOrderStatus) {
  return STATUS_BADGE_VARIANT[status];
}

function getStatusIcon(status: SalesOrderStatus) {
  return STATUS_ICON[status];
}

function computeLineFulfillment(item: SalesOrderItem, order: SalesOrder) {
  const allocated = order.allocations
    .filter((a) => a.productId === item.productId)
    .reduce((sum, a) => sum + a.quantity, 0);
  const shipped = order.shipments
    .flatMap((s) => s.lines)
    .filter((l) => l.productId === item.productId)
    .reduce((sum, l) => sum + l.quantity, 0);
  return { ordered: item.quantity, allocated, shipped };
}

// ============================================================
// API Helper — uses fetch directly since apiClient.request is private
// ============================================================

async function apiRequest<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
  const token = getAccessToken();
  const headers: HeadersInit = {
    'Content-Type': 'application/json',
    ...options.headers,
  };

  if (token) {
    (headers as Record<string, string>)['Authorization'] = `Bearer ${token}`;
  }

  const response = await fetch(`${getApiBaseUrl()}${endpoint}`, {
    ...options,
    headers,
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({
      error: 'Request failed',
      code: 'REQUEST_FAILED',
    }));
    throw new ApiError(response.status, error.code, error.error, error.details);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return response.json();
}

// ============================================================
// SalesFulfillmentView Component
// ============================================================

interface SalesFulfillmentViewProps {
  userRole: UserRole;
}

export function SalesFulfillmentView({ userRole }: SalesFulfillmentViewProps) {
  // ---- Data State ----
  const [orders, setOrders] = useState<SalesOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedOrder, setSelectedOrder] = useState<SalesOrder | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  // ---- Filter State ----
  const [statusFilter, setStatusFilter] = useState<FulfillmentStatusValue>('ALL');
  const [searchTerm, setSearchTerm] = useState('');

  // ---- Mutation State ----
  const [allocatingOrderId, setAllocatingOrderId] = useState<string | null>(null);
  const [shippingOrderId, setShippingOrderId] = useState<string | null>(null);
  const [invoicingOrderId, setInvoicingOrderId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // ---- Permission Checks ----
  const canAllocate =
    hasPermission(userRole, 'SALES', 'UPDATE') ||
    hasPermission(userRole, 'INVENTORY', 'UPDATE');
  const canShip =
    hasPermission(userRole, 'SALES', 'UPDATE') ||
    hasPermission(userRole, 'INVENTORY', 'UPDATE');
  const canInvoice =
    hasPermission(userRole, 'SALES', 'POST_GL') ||
    hasPermission(userRole, 'ACCOUNTING', 'POST_GL');
  const canView = hasPermission(userRole, 'SALES', 'VIEW');

  // ---- Fetch Orders ----
  const fetchOrders = useCallback(async () => {
    if (!canView) return;
    setLoading(true);
    setError(null);
    try {
      const params: Record<string, string> = { page: '1', limit: '50' };
      if (statusFilter !== 'ALL') params.status = statusFilter;
      if (searchTerm) params.search = searchTerm;

      const query = new URLSearchParams(params).toString();
      const res = await apiRequest<SalesOrdersResponse>(`/sales/orders?${query}`);
      setOrders(res.data);
    } catch (e) {
      if (e instanceof ApiError) {
        setError(e.message);
      } else {
        setError('Failed to load sales orders');
      }
    } finally {
      setLoading(false);
    }
  }, [canView, statusFilter, searchTerm]);

  useEffect(() => {
    fetchOrders();
  }, [fetchOrders]);

  // ---- Fetch Order Detail ----
  const fetchOrderDetail = useCallback(async (orderId: string) => {
    setDetailLoading(true);
    try {
      const res = await apiRequest<SalesOrderResponse>(`/sales/orders/${orderId}`);
      setSelectedOrder(res.data);
    } catch (e) {
      if (e instanceof ApiError) {
        setActionError(e.message);
      } else {
        setActionError('Failed to load order details');
      }
    } finally {
      setDetailLoading(false);
    }
  }, []);

  const handleOrderClick = useCallback(
    (order: SalesOrder) => {
      setSelectedOrder(order);
      fetchOrderDetail(order.id);
    },
    [fetchOrderDetail]
  );

  const closeDetail = useCallback(() => {
    setSelectedOrder(null);
    setActionError(null);
  }, []);

  // ---- Mutations ----

  const handleAllocate = async (order: SalesOrder) => {
    if (!canAllocate) return;
    const unallocatedItems = order.items.filter((item) => {
      const { allocated } = computeLineFulfillment(item, order);
      return allocated < item.quantity;
    });

    if (unallocatedItems.length === 0) {
      setActionError('All items already fully allocated');
      return;
    }

    const lines = unallocatedItems.map((item) => {
      const { allocated } = computeLineFulfillment(item, order);
      return { productId: item.productId, quantity: item.quantity - allocated };
    });

    setAllocatingOrderId(order.id);
    setActionError(null);

    try {
      const payload: AllocateRequest = { lines, warehouseId: order.warehouseId };
      await apiRequest<AllocateResponse>(`/sales/orders/${order.id}/allocate`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      await fetchOrders();
      await fetchOrderDetail(order.id);
    } catch (e) {
      if (e instanceof ApiError) {
        setActionError(e.message);
      } else {
        setActionError('Allocation failed');
      }
    } finally {
      setAllocatingOrderId(null);
    }
  };

  const handleShip = async (order: SalesOrder) => {
    if (!canShip) return;
    const unshippedItems = order.items.filter((item) => {
      const { shipped } = computeLineFulfillment(item, order);
      return shipped < item.quantity;
    });

    if (unshippedItems.length === 0) {
      setActionError('All items already fully shipped');
      return;
    }

    const lines = unshippedItems.map((item) => {
      const { shipped } = computeLineFulfillment(item, order);
      return { productId: item.productId, quantity: item.quantity - shipped };
    });

    setShippingOrderId(order.id);
    setActionError(null);

    try {
      const payload: ShipRequest = { lines };
      await apiRequest<ShipResponse>(`/sales/orders/${order.id}/ship`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      await fetchOrders();
      await fetchOrderDetail(order.id);
    } catch (e) {
      if (e instanceof ApiError) {
        setActionError(e.message);
      } else {
        setActionError('Shipment failed');
      }
    } finally {
      setShippingOrderId(null);
    }
  };

  const handlePostInvoice = async (order: SalesOrder) => {
    if (!canInvoice) return;

    if (
      order.orderStatus === 'INVOICED' ||
      order.orderStatus === 'CLOSED' ||
      order.orderStatus === 'CANCELLED'
    ) {
      setActionError('Order already invoiced, closed, or cancelled');
      return;
    }

    if (!order.invoice) {
      setActionError(
        'No sales invoice exists for this order. Create it in Accounting > Sales Invoices first, then post the AR entry here.'
      );
      return;
    }

    const postedShipment = [...order.shipments]
      .filter((s) => s.status === 'POSTED')
      .sort(
        (a, b) =>
          new Date(b.shippedAt).getTime() - new Date(a.shippedAt).getTime()
      )[0];

    if (!postedShipment) {
      setActionError('No posted shipment found to invoice');
      return;
    }

    if (
      !window.confirm(
        `Post AR for invoice ${order.invoice.invoiceNumber} (shipment ${postedShipment.shipmentNumber})? This creates a general ledger entry.`
      )
    ) {
      return;
    }

    setInvoicingOrderId(order.id);
    setActionError(null);

    try {
      const payload: PostInvoiceRequest = { invoiceId: order.invoice.id };
      await apiRequest<PostInvoiceResponse>(`/sales/orders/${order.id}/post-invoice`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      await fetchOrders();
      await fetchOrderDetail(order.id);
    } catch (e) {
      if (e instanceof ApiError) {
        setActionError(e.message);
      } else {
        setActionError('Invoice posting failed');
      }
    } finally {
      setInvoicingOrderId(null);
    }
  };

  // ---- Render Helpers ----

  const filteredOrders = orders.filter((order) => {
    const matchesStatus =
      statusFilter === 'ALL' || order.orderStatus === statusFilter;
    const matchesSearch =
      order.orderNumber.toLowerCase().includes(searchTerm.toLowerCase()) ||
      order.customer.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      order.customer.customerCode.toLowerCase().includes(searchTerm.toLowerCase());
    return matchesStatus && matchesSearch;
  });

  const isOrderFullyAllocated = (order: SalesOrder) =>
    order.items.every(
      (item) => computeLineFulfillment(item, order).allocated >= item.quantity
    );

  const isOrderFullyShipped = (order: SalesOrder) =>
    order.items.every(
      (item) => computeLineFulfillment(item, order).shipped >= item.quantity
    );

  const hasUnallocated = (order: SalesOrder) =>
    order.items.some(
      (item) => computeLineFulfillment(item, order).allocated < item.quantity
    );

  const hasUnshipped = (order: SalesOrder) =>
    order.items.some(
      (item) => computeLineFulfillment(item, order).shipped < item.quantity
    );

  // ============================================================
  // Table Columns
  // ============================================================

  const orderColumns: Column<SalesOrder>[] = [
    {
      key: 'orderNumber',
      header: 'Order #',
      width: '110px',
      accessor: (o) => o.orderNumber,
      className: 'font-mono font-bold text-[#0F172A]',
    },
    {
      key: 'orderDate',
      header: 'Order Date',
      width: '100px',
      accessor: (o) => (
        <span className="font-mono text-[11px] text-[#54657E]">
          {o.createdAt.split('T')[0]}
        </span>
      ),
    },
    {
      key: 'customer',
      header: 'Customer',
      width: '160px',
      accessor: (o) => (
        <div className="min-w-0">
          <div className="font-semibold text-[#0F172A]">{o.customer.name}</div>
          <div className="text-[10px] text-[#64748B] font-mono">
            {o.customer.customerCode}
          </div>
        </div>
      ),
      className: 'min-w-0',
    },
    {
      key: 'warehouse',
      header: 'Warehouse',
      width: '110px',
      accessor: (o) => (
        <div className="flex items-center gap-1.5 text-xs text-[#334155]">
          <Warehouse size={12} className="text-[#64748B]" />
          {o.warehouseId.slice(0, 8)}...
        </div>
      ),
    },
    {
      key: 'orderValue',
      header: 'Order Value',
      width: '110px',
      align: 'right',
      accessor: (o) => (
        <span className="font-mono font-bold text-[#0F172A] tabular-nums">
          {formatKES(o.totalAmount)}
        </span>
      ),
    },
    {
      key: 'fulfillmentStatus',
      header: 'Fulfillment Status',
      width: '110px',
      align: 'center',
      accessor: (o) => (
        <Badge
          variant={getStatusBadgeVariant(o.orderStatus)}
          className="text-[10px] flex items-center justify-center gap-1"
        >
          {getStatusIcon(o.orderStatus)}
          {o.orderStatus}
        </Badge>
      ),
    },
    {
      key: 'allocation',
      header: 'Allocation',
      width: '110px',
      align: 'center',
      accessor: (o) => {
        const fulfillment = o.items.map((item) =>
          computeLineFulfillment(item, o)
        );
        const totalOrdered = fulfillment.reduce((s, f) => s + f.ordered, 0);
        const totalAllocated = fulfillment.reduce((s, f) => s + f.allocated, 0);
        const allocPct =
          totalOrdered > 0
            ? Math.round((totalAllocated / totalOrdered) * 100)
            : 0;
        return (
          <div className="flex items-center justify-center gap-1.5">
            <Progress
              value={allocPct}
              size="sm"
              variant={allocPct >= 100 ? 'success' : 'warning'}
              showLabel={false}
              className="w-20"
            />
            <span className="text-[10px] text-[#54657E] font-mono tabular-nums">
              {allocPct}%
            </span>
          </div>
        );
      },
    },
    {
      key: 'shipment',
      header: 'Shipment',
      width: '100px',
      align: 'center',
      accessor: (o) => {
        const fulfillment = o.items.map((item) =>
          computeLineFulfillment(item, o)
        );
        const totalOrdered = fulfillment.reduce((s, f) => s + f.ordered, 0);
        const totalShipped = fulfillment.reduce((s, f) => s + f.shipped, 0);
        const shipPct =
          totalOrdered > 0
            ? Math.round((totalShipped / totalOrdered) * 100)
            : 0;
        return (
          <div className="flex items-center justify-center gap-1.5">
            <Progress
              value={shipPct}
              size="sm"
              variant={shipPct >= 100 ? 'success' : 'warning'}
              showLabel={false}
              className="w-20"
            />
            <span className="text-[10px] text-[#54657E] font-mono tabular-nums">
              {shipPct}%
            </span>
          </div>
        );
      },
    },
    {
      key: 'actions',
      header: 'Actions',
      width: '150px',
      align: 'right',
      accessor: (o) => {
        const isSelected = selectedOrder?.id === o.id;
        return (
          <div className="flex items-center justify-end gap-1.5">
            {/* Allocate Action */}
            {hasUnallocated(o) &&
              o.orderStatus !== 'CANCELLED' &&
              o.orderStatus !== 'CLOSED' &&
              canAllocate && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleAllocate(o);
                  }}
                  disabled={allocatingOrderId === o.id}
                  className="h-7 px-2 text-[11px] border-[#E03616] text-[#E03616] hover:bg-[#FEF2F1] flex items-center gap-1"
                >
                  {allocatingOrderId === o.id ? (
                    <Loader2 size={12} className="animate-spin" />
                  ) : (
                    <Package size={12} />
                  )}
                  Allocate
                </Button>
              )}

            {/* Ship Action */}
            {isOrderFullyAllocated(o) &&
              hasUnshipped(o) &&
              o.orderStatus !== 'CANCELLED' &&
              o.orderStatus !== 'CLOSED' &&
              canShip && (
                <Button
                  variant="primary"
                  size="sm"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleShip(o);
                  }}
                  disabled={shippingOrderId === o.id}
                  className="h-7 px-2 text-[11px] flex items-center gap-1"
                >
                  {shippingOrderId === o.id ? (
                    <Loader2 size={12} className="animate-spin" />
                  ) : (
                    <Truck size={12} />
                  )}
                  Ship
                </Button>
              )}

            {/* Post Invoice Action */}
            {(o.orderStatus === 'SHIPPED' ||
              o.orderStatus === 'PARTIALLY_SHIPPED') &&
              canInvoice && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={(e) => {
                    e.stopPropagation();
                    handlePostInvoice(o);
                  }}
                  disabled={invoicingOrderId === o.id || !o.invoice}
                  title={
                    o.invoice
                      ? `Post AR for invoice ${o.invoice.invoiceNumber}`
                      : 'No sales invoice yet — create it in Accounting > Sales Invoices'
                  }
                  className="h-7 px-2 text-[11px] border-[#E03616] text-[#E03616] hover:bg-[#FEF2F1] disabled:border-[#D8E2EC] disabled:text-[#64748B] flex items-center gap-1"
                >
                  {invoicingOrderId === o.id ? (
                    <Loader2 size={12} className="animate-spin" />
                  ) : (
                    <FileText size={12} />
                  )}
                  {o.invoice ? 'Post Invoice' : 'No Invoice'}
                </Button>
              )}

            {/* View Detail Indicator */}
            <Button
              variant="ghost"
              size="sm"
              onClick={(e) => {
                e.stopPropagation();
                handleOrderClick(o);
              }}
              className="h-7 px-2 text-[11px] flex items-center gap-1"
            >
              <Eye size={12} />
              View
            </Button>
          </div>
        );
      },
    },
  ];

  const lineItemColumns: Column<SalesOrderItem>[] = [
    {
      key: 'sku',
      header: 'SKU',
      width: '90px',
      accessor: (i) => i.product.sku,
      className: 'font-mono text-[#0F172A]',
    },
    {
      key: 'product',
      header: 'Product',
      width: '150px',
      accessor: (i) => (
        <div className="font-medium text-[#0F172A]">{i.product.name}</div>
      ),
    },
    {
      key: 'ordered',
      header: 'Ordered',
      width: '80px',
      align: 'right',
      accessor: (i) => (
        <span className="font-mono tabular-nums">{i.quantity}</span>
      ),
    },
    {
      key: 'allocated',
      header: 'Allocated',
      width: '90px',
      align: 'right',
      accessor: (i) => i.product.sku,
      render: (value, row) => {
        const { allocated } = computeLineFulfillment(
          row,
          selectedOrder!
        );
        return (
          <span className="text-right font-mono tabular-nums">{allocated}</span>
        );
      },
    },
    {
      key: 'shipped',
      header: 'Shipped',
      width: '80px',
      align: 'right',
      accessor: (i) => i.product.sku,
      render: (value, row) => {
        const { shipped } = computeLineFulfillment(
          row,
          selectedOrder!
        );
        return (
          <span className="text-right font-mono tabular-nums">{shipped}</span>
        );
      },
    },
    {
      key: 'remaining',
      header: 'Remaining',
      width: '90px',
      align: 'right',
      accessor: (i) => i.product.sku,
      render: (value, row) => {
        const { ordered, shipped } = computeLineFulfillment(
          row,
          selectedOrder!
        );
        return (
          <span className="font-mono tabular-nums font-bold text-[#0F172A]">
            {ordered - shipped}
          </span>
        );
      },
    },
    {
      key: 'unitPrice',
      header: 'Unit Price',
      width: '100px',
      align: 'right',
      accessor: (i) => (
        <span className="font-mono tabular-nums text-[#334155]">
          {formatKES(i.unitPrice)}
        </span>
      ),
    },
    {
      key: 'lineTotal',
      header: 'Line Total',
      width: '110px',
      align: 'right',
      accessor: (i) => (
        <span className="font-mono font-bold text-[#0F172A] tabular-nums">
          {formatKES(i.totalAmount)}
        </span>
      ),
    },
  ];

  const allocationColumns: Column<SalesOrderAllocation>[] = [
    {
      key: 'sku',
      header: 'SKU',
      width: '90px',
      accessor: (a) => a.product.sku,
      className: 'font-mono text-[#0F172A]',
    },
    {
      key: 'product',
      header: 'Product',
      width: '150px',
      accessor: (a) => (
        <div className="font-medium text-[#0F172A]">{a.product.name}</div>
      ),
    },
    {
      key: 'qtyReserved',
      header: 'Qty Reserved',
      width: '90px',
      align: 'right',
      accessor: (a) => (
        <span className="font-mono tabular-nums font-bold text-[#0F172A]">
          {a.quantity}
        </span>
      ),
    },
    {
      key: 'allocatedAt',
      header: 'Allocated At',
      width: '130px',
      accessor: (a) => (
        <span className="text-[11px] text-[#54657E]">
          {new Date(a.allocatedAt).toLocaleString()}
        </span>
      ),
    },
    {
      key: 'allocatedBy',
      header: 'Allocated By',
      width: '100px',
      accessor: (a) => (
        <span className="text-[11px] text-[#54657E]">
          {a.allocatedBy.slice(0, 8)}
        </span>
      ),
    },
  ];

  // ============================================================
  // Render
  // ============================================================

  if (!canView) {
    return (
      <Alert
        variant="danger"
        title="Insufficient permissions"
        description="Required: SALES:VIEW to access Sales Fulfillment."
      />
    );
  }

  return (
    <div className="space-y-6">
      {/* Loading / Error / Empty States */}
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
      {!loading && error && (
        <Alert
          variant="danger"
          title="Failed to load fulfillment data"
          description={error}
          dismissible
          onDismiss={() => {
            error;
          }}
          action={
            <Button variant="outline" size="sm" onClick={fetchOrders}>
              Retry
            </Button>
          }
        />
      )}
      {!loading && !error && orders.length === 0 && (
        <EmptyState
          icon={<PackageIcon className="w-16 h-16 text-[#CBD5E1]" />}
          title="No sales orders found"
          description="Create a sales order to begin fulfillment."
        />
      )}

      {/* Header */}
      {!loading && !error && (
        <>
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-[#D8E2EC] pb-5">
            <div>
              <div className="flex items-center gap-2.5">
                <h1 className="text-xl font-bold tracking-tight text-[#0F172A] flex items-center gap-2.5">
                  <PackageCheck className="text-[#E03616]" size={22} />
                  Sales Fulfillment Workspace
                </h1>
                <Badge variant="slateBlue">Phase 5.4</Badge>
              </div>
              <p className="mt-1 text-xs text-[#54657E]">
                Order → Reserve/Allocate → Pick/Pack/Ship → Invoice Linkage. Real-time inventory reservations and shipment tracking.
              </p>
            </div>
          </div>

          {/* KPI Cards Strip */}
          <KPICardGrid
            cards={[
              {
                label: 'Orders in Queue',
                value: filteredOrders.length,
                subtitle: `${orders.length} total | ${statusFilter !== 'ALL' ? `Filtered: ${statusFilter}` : 'All statuses'}`,
                icon: <Package size={14} />,
                iconColor: '#1B2436',
              },
              {
                label: 'Awaiting Allocation',
                value: filteredOrders.filter(
                  (o) => hasUnallocated(o) && o.orderStatus !== 'CANCELLED'
                ).length,
                subtitle:
                  filteredOrders.filter((o) => hasUnallocated(o)).length > 0
                    ? 'Need Stock'
                    : 'All Allocated',
                icon:
                  filteredOrders.filter((o) => hasUnallocated(o)).length > 0
                    ? <AlertTriangle size={14} />
                    : <CheckCircle2 size={14} />,
                iconColor:
                  filteredOrders.filter((o) => hasUnallocated(o)).length > 0
                    ? '#E03616'
                    : '#047857',
              },
              {
                label: 'Ready to Ship',
                value: filteredOrders.filter(
                  (o) =>
                    isOrderFullyAllocated(o) &&
                    hasUnshipped(o) &&
                    o.orderStatus !== 'CANCELLED'
                ).length,
                subtitle: 'Allocated, not yet shipped',
                icon: <Truck size={14} />,
                iconColor: '#1B2436',
              },
              {
                label: 'Awaiting Invoice',
                value: filteredOrders.filter(
                  (o) =>
                    o.orderStatus === 'SHIPPED' ||
                    o.orderStatus === 'PARTIALLY_SHIPPED'
                ).length,
                subtitle: 'FINANCE_MANAGER posts AR',
                icon: <FileText size={14} />,
                iconColor: '#047857',
              },
            ]}
            columns={4}
            gap={4}
          />

          {/* Filters & Search */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2 flex-wrap">
              <Select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as FulfillmentStatusValue)}
                options={FULFILLMENT_STATUSES.map((s) => ({ value: s.value, label: s.label }))}
                className="w-48"
              />
              <div className="relative w-72">
                <Search
                  size={14}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-[#64748B]"
                />
                <Input
                  type="text"
                  placeholder="Search order #, customer..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full"
                />
              </div>
            </div>
            <span className="text-xs text-[#54657E]">
              Showing {filteredOrders.length} of {orders.length} orders
            </span>
          </div>

          {/* Orders Table */}
          <div className="rounded-xl border border-[#D8E2EC] bg-white overflow-hidden shadow-xs">
            <Table
              columns={orderColumns}
              data={filteredOrders}
              keyAccessor={(o) => o.id}
              isLoading={false}
              emptyMessage="No orders match your filters"
              showBorders={true}
              stickyHeader={true}
              rowClassName={(o) => {
                const isSelected = selectedOrder?.id === o.id;
                return `transition-colors cursor-pointer hover:bg-[#F8FAFC] ${isSelected ? 'bg-[#FEF2F1]' : ''}`;
              }}
            />
          </div>

          {/* Order Detail Drawer */}
          {selectedOrder && (
            <Modal
              isOpen
              onClose={closeDetail}
              title={selectedOrder.orderNumber}
              description={`${selectedOrder.customer.name} • ${selectedOrder.customer.customerCode}`}
              maxWidth="xl"
            >
              <div className="space-y-4">
                {/* Error Banner */}
                {actionError && (
                  <Alert variant="danger" title="Action Error" description={actionError} dismissible onDismiss={() => setActionError(null)} />
                )}

                {/* Order Summary KPIs */}
                <KPICardGrid
                  cards={[
                    {
                      label: 'Order Value',
                      value: formatKES(selectedOrder.totalAmount),
                      icon: <CreditCard size={14} />,
                      iconColor: '#1B2436',
                    },
                    {
                      label: 'Lines',
                      value: selectedOrder.items.length,
                      icon: <Package size={14} />,
                      iconColor: '#1B2436',
                    },
                    {
                      label: 'Warehouse',
                      value: selectedOrder.warehouseId.slice(0, 8),
                      subtitle: 'Storage facility',
                      icon: <Warehouse size={14} />,
                      iconColor: '#64748B',
                    },
                  ]}
                  columns={3}
                  gap={3}
                />

                {/* Line Items Table */}
                <div className="rounded-xl border border-[#D8E2EC] bg-white overflow-hidden shadow-xs">
                  <div className="p-3 bg-[#E8EEF5] border-b border-[#D8E2EC] flex items-center justify-between">
                    <h3 className="text-xs font-bold text-[#1B2436] uppercase tracking-wider">
                      Line Items & Fulfillment
                    </h3>
                    <span className="text-[11px] text-[#54657E]">
                      {selectedOrder.items.length} lines
                    </span>
                  </div>
                  <Table
                    columns={lineItemColumns}
                    data={selectedOrder.items}
                    keyAccessor={(i) => i.id}
                    isLoading={false}
                    showBorders={true}
                    stickyHeader={true}
                  />
                </div>

                {/* Allocations Section */}
                {selectedOrder.allocations.length > 0 && (
                  <div className="rounded-xl border border-[#D8E2EC] bg-white overflow-hidden shadow-xs">
                    <div className="p-3 bg-[#E8EEF5] border-b border-[#D8E2EC] flex items-center justify-between">
                      <h3 className="text-xs font-bold text-[#1B2436] uppercase tracking-wider flex items-center gap-1.5">
                        <PackageIcon size={12} />
                        Stock Allocations & Reservations
                      </h3>
                      <span className="text-[11px] text-[#54657E]">
                        {selectedOrder.allocations.length} allocations
                      </span>
                    </div>
                    <Table
                      columns={allocationColumns}
                      data={selectedOrder.allocations}
                      keyAccessor={(a) => a.id}
                      isLoading={false}
                      showBorders={true}
                      stickyHeader={true}
                    />
                  </div>
                )}

                {/* Shipments Section */}
                {selectedOrder.shipments.length > 0 && (
                  <div className="rounded-xl border border-[#D8E2EC] bg-white overflow-hidden shadow-xs">
                    <div className="p-3 bg-[#E8EEF5] border-b border-[#D8E2EC] flex items-center justify-between">
                      <h3 className="text-xs font-bold text-[#1B2436] uppercase tracking-wider flex items-center gap-1.5">
                        <Truck size={12} />
                        Shipments
                      </h3>
                      <span className="text-[11px] text-[#54657E]">
                        {selectedOrder.shipments.length} shipment(s)
                      </span>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="border-b border-[#D8E2EC] bg-[#F8FAFC] text-[11px] font-semibold text-[#54657E]">
                          <tr>
                            <th className="py-2.5 px-3">Shipment #</th>
                            <th className="py-2.5 px-3">Status</th>
                            <th className="py-2.5 px-3">Tracking</th>
                            <th className="py-2.5 px-3">Shipped At</th>
                            <th className="py-2.5 px-3">Shipped By</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#D8E2EC] text-[#334155]">
                          {selectedOrder.shipments.map((shipment) => (
                            <tr key={shipment.id} className="hover:bg-[#F8FAFC]">
                              <td className="py-2.5 px-3 font-mono font-bold text-[#0F172A]">
                                {shipment.shipmentNumber}
                              </td>
                              <td className="py-2.5 px-3 text-center">
                                <Badge
                                  variant={
                                    shipment.status === 'POSTED'
                                      ? 'success'
                                      : shipment.status === 'CANCELLED'
                                      ? 'danger'
                                      : 'default'
                                  }
                                  className="text-[10px]"
                                >
                                  {shipment.status}
                                </Badge>
                              </td>
                              <td className="py-2.5 px-3 font-mono text-[#54657E]">
                                {shipment.trackingNumber || '—'}
                              </td>
                              <td className="py-2.5 px-3 font-mono text-[#54657E]">
                                {new Date(shipment.shippedAt).toLocaleString()}
                              </td>
                              <td className="py-2.5 px-3 text-[11px] text-[#54657E]">
                                {shipment.shippedBy.slice(0, 8)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            </Modal>
          )}
        </>
      )}
    </div>
  );
}
