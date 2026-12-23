import React, { useState } from 'react';
import {
  Package,
  Plus,
  AlertTriangle,
  CheckCircle2,
  Warehouse,
  ArrowLeftRight,
  SlidersHorizontal,
  Landmark,
  Search,
  Filter,
  FileText,
  Boxes,
  ArrowUpRight,
  ArrowDownRight,
  Clock,
  AlertCircle,
  ArrowRight,
  ArrowLeft,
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
  ProductRecord,
  UserRole,
  WarehouseRecord,
  WarehouseStockRecord,
  StockMovementRecord,
  FixedAssetRecord,
  JournalEntry,
} from '@/types';
import { formatKES } from '@/lib/utils';
import { hasPermission } from '@/modules/auth/rbac';
import { StockAdjustmentModal } from '@/components/erp/inventory/StockAdjustmentModal';
import { StockTransferModal } from '@/components/erp/inventory/StockTransferModal';
import { FixedAssetModal } from '@/components/erp/inventory/FixedAssetModal';

interface InventoryViewProps {
  products: ProductRecord[];
  warehouses: WarehouseRecord[];
  warehouseStocks: WarehouseStockRecord[];
  stockMovements: StockMovementRecord[];
  fixedAssets: FixedAssetRecord[];
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  userRole: UserRole;
  userFullName: string;
  onAddProduct: (product: ProductRecord) => void;
  onPostAdjustment: (
    movement: StockMovementRecord,
    journalEntry: JournalEntry,
    updatedProduct: ProductRecord
  ) => void;
  onTransferStock: (movements: StockMovementRecord[]) => void;
  onAddAsset: (asset: FixedAssetRecord) => void;
}

type InventoryTab = 'catalog' | 'warehouses' | 'movements' | 'assets';

export function InventoryView({
  products,
  warehouses,
  warehouseStocks,
  stockMovements,
  fixedAssets,
  loading = false,
  error = null,
  onRetry,
  userRole,
  userFullName,
  onAddProduct,
  onPostAdjustment,
  onTransferStock,
  onAddAsset,
}: InventoryViewProps) {
  const [activeTab, setActiveTab] = useState<InventoryTab>('catalog');
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedWarehouseFilter, setSelectedWarehouseFilter] = useState('ALL');

  // Modals
  const [isAddProductModalOpen, setIsAddProductModalOpen] = useState(false);
  const [isAdjustmentModalOpen, setIsAdjustmentModalOpen] = useState(false);
  const [isTransferModalOpen, setIsTransferModalOpen] = useState(false);
  const [isAssetModalOpen, setIsAssetModalOpen] = useState(false);

  // New Product Form State
  const [sku, setSku] = useState('');
  const [name, setName] = useState('');
  const [category, setCategory] = useState('Hardware');
  const [unitPrice, setUnitPrice] = useState('');
  const [stockOnHand, setStockOnHand] = useState('');
  const [reorderLevel, setReorderLevel] = useState('10');
  const [taxCode, setTaxCode] = useState<'A' | 'B' | 'E'>('A');

  const canCreate = hasPermission(userRole, 'INVENTORY', 'CREATE');
  const canApprove = hasPermission(userRole, 'INVENTORY', 'APPROVE');

  // Financial Metrics
  const totalValue = products.reduce((sum, p) => sum + p.unitPriceKes * p.stockOnHand, 0);
  const lowStockProducts = products.filter((p) => p.stockOnHand <= p.reorderLevel);
  const totalFixedAssetValue = fixedAssets.reduce((sum, a) => sum + a.netBookValueKes, 0);

  const filteredProducts = products.filter((p) => {
    const matchesSearch =
      p.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      p.sku.toLowerCase().includes(searchTerm.toLowerCase()) ||
      p.category.toLowerCase().includes(searchTerm.toLowerCase());
    return matchesSearch;
  });

  const filteredMovements = stockMovements.filter((m) => {
    const matchesWh =
      selectedWarehouseFilter === 'ALL' ||
      m.warehouseId === selectedWarehouseFilter ||
      m.targetWarehouseId === selectedWarehouseFilter;
    const matchesSearch =
      m.productSku.toLowerCase().includes(searchTerm.toLowerCase()) ||
      m.productName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      m.movementNumber.toLowerCase().includes(searchTerm.toLowerCase()) ||
      m.referenceDocument.toLowerCase().includes(searchTerm.toLowerCase());
    return matchesWh && matchesSearch;
  });

  const handleAddProductSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!sku || !name) return;

    const newProd: ProductRecord = {
      id: `prod_${Date.now()}`,
      sku: sku.trim().toUpperCase(),
      name: name.trim(),
      category: category.trim(),
      unitPriceKes: parseFloat(unitPrice) || 0,
      stockOnHand: parseInt(stockOnHand) || 0,
      reorderLevel: parseInt(reorderLevel) || 10,
      vatRate: taxCode === 'A' ? 0.16 : 0,
      taxCode,
    };

    onAddProduct(newProd);
    setIsAddProductModalOpen(false);

    setSku('');
    setName('');
    setUnitPrice('');
    setStockOnHand('');
  };

  // ============================================================
  // Table Columns
  // ============================================================

  const productColumns: Column<ProductRecord>[] = [
    {
      key: 'sku',
      header: 'SKU Code',
      width: '120px',
      accessor: (p) => p.sku,
      className: 'font-mono font-bold text-[#0F172A]',
    },
    {
      key: 'name',
      header: 'Item Name & Category',
      width: '200px',
      accessor: (p) => (
        <div className="min-w-0">
          <div className="font-semibold text-[#0F172A]">{p.name}</div>
          <div className="text-[10px] text-[#64748B] font-mono mt-0.5">
            {p.category}
          </div>
        </div>
      ),
      className: 'min-w-0',
    },
    {
      key: 'taxCode',
      header: 'KRA Tax Code',
      width: '110px',
      accessor: (p) => (
        <Badge variant="frost" className="font-mono text-[#1B2436]">
          Code {p.taxCode} ({p.taxCode === 'A' ? '16%' : '0%'})
        </Badge>
      ),
    },
    {
      key: 'unitPrice',
      header: 'Unit Price (KES)',
      width: '110px',
      align: 'right',
      accessor: (p) => (
        <span className="font-mono text-[#0F172A] tabular-nums font-semibold">
          {formatKES(p.unitPriceKes)}
        </span>
      ),
    },
    {
      key: 'stockOnHand',
      header: 'Stock On Hand',
      width: '100px',
      align: 'right',
      accessor: (p) => {
        const isLow = p.stockOnHand <= p.reorderLevel;
        return (
          <span
            className={`font-mono tabular-nums ${isLow ? 'text-[#E03616] font-bold' : 'text-[#334155]'}`}
          >
            {p.stockOnHand}
          </span>
        );
      },
    },
    {
      key: 'valuation',
      header: 'Valuation (KES)',
      width: '130px',
      align: 'right',
      accessor: (p) => (
        <span className="font-mono font-bold text-[#1B2436] tabular-nums">
          {formatKES(p.unitPriceKes * p.stockOnHand)}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      width: '100px',
      align: 'center',
      accessor: (p) => {
        const isLow = p.stockOnHand <= p.reorderLevel;
        return (
          <Badge
            variant={isLow ? 'danger' : 'success'}
            className={`text-[10px] ${isLow ? '' : 'bg-emerald-50 text-emerald-700'}`}
          >
            {isLow ? 'Reorder Low' : 'Healthy'}
          </Badge>
        );
      },
    },
  ];

  const warehouseStockColumns: Column<WarehouseStockRecord>[] = [
    {
      key: 'warehouseCode',
      header: 'Warehouse',
      width: '120px',
      accessor: (ws) => ws.warehouseCode,
      className: 'font-semibold text-[#0F172A]',
    },
    {
      key: 'sku',
      header: 'SKU / Item',
      width: '160px',
      accessor: (ws) => {
        const prod = products.find((p) => p.id === ws.productId);
        return (
          <div className="min-w-0">
            <span className="font-mono font-bold text-[#0F172A]">{prod?.sku}</span>
            <span className="text-[10px] text-[#64748B] block">{prod?.name}</span>
          </div>
        );
      },
      className: 'min-w-0',
    },
    {
      key: 'binLocation',
      header: 'Bin Location',
      width: '120px',
      accessor: (ws) => (
        <span className="font-mono text-[#54657E]">{ws.binLocation}</span>
      ),
    },
    {
      key: 'onHand',
      header: 'Physical On Hand',
      width: '120px',
      align: 'right',
      accessor: (ws) => (
        <span className="font-mono tabular-nums font-bold text-[#0F172A]">
          {ws.quantityOnHand}
        </span>
      ),
    },
    {
      key: 'reserved',
      header: 'Reserved',
      width: '110px',
      align: 'right',
      accessor: (ws) => (
        <span className="font-mono tabular-nums font-semibold text-amber-600">
          {ws.quantityReserved}
        </span>
      ),
    },
    {
      key: 'netAvailable',
      header: 'Net Available',
      width: '120px',
      align: 'right',
      accessor: (ws) => {
        const netAvailable = Math.max(0, ws.quantityOnHand - ws.quantityReserved);
        return (
          <span className="font-mono tabular-nums font-bold text-emerald-700">
            {netAvailable}
          </span>
        );
      },
    },
  ];

  const movementColumns: Column<StockMovementRecord>[] = [
    {
      key: 'movementNumber',
      header: 'Movement #',
      width: '110px',
      accessor: (m) => m.movementNumber,
      className: 'font-mono font-bold text-[#0F172A]',
    },
    {
      key: 'timestamp',
      header: 'Timestamp',
      width: '110px',
      accessor: (m) => (
        <span className="font-mono text-[11px] text-[#64748B]">{m.timestamp}</span>
      ),
    },
    {
      key: 'type',
      header: 'Type',
      width: '90px',
      accessor: (m) => {
        const variantMap: Record<string, 'frost' | 'bloodOrange' | 'slateBlue'> = {
          RECEIPT: 'frost',
          ADJUSTMENT: 'bloodOrange',
        };
        const variant =
          variantMap[m.movementType] ?? 'slateBlue';
        return (
          <Badge variant={variant} className="text-[10px]">
            {m.movementType}
          </Badge>
        );
      },
    },
    {
      key: 'item',
      header: 'Item & Facility',
      width: '150px',
      accessor: (m) => (
        <div className="min-w-0">
          <div className="font-semibold text-[#0F172A]">{m.productSku}</div>
          <div className="text-[10px] text-[#64748B]">
            {m.warehouseName}
            {m.targetWarehouseName ? ` → ${m.targetWarehouseName}` : ''}
          </div>
        </div>
      ),
      className: 'min-w-0',
    },
    {
      key: 'quantity',
      header: 'Quantity',
      width: '80px',
      align: 'right',
      accessor: (m) => {
        const isPositive = m.quantity > 0;
        return (
          <span
            className={`font-mono tabular-nums font-bold ${
              isPositive ? 'text-emerald-700' : 'text-[#E03616]'
            }`}
          >
            {isPositive ? `+${m.quantity}` : m.quantity}
          </span>
        );
      },
    },
    {
      key: 'value',
      header: 'Total Value',
      width: '110px',
      align: 'right',
      accessor: (m) => (
        <span className="font-mono tabular-nums font-semibold text-[#1B2436]">
          {formatKES(m.totalValueKes)}
        </span>
      ),
    },
    {
      key: 'reference',
      header: 'Ref Document & Reason',
      width: '140px',
      accessor: (m) => (
        <div className="min-w-0">
          <div className="font-mono text-[#0F172A] font-semibold text-[11px]">
            {m.referenceDocument}
          </div>
          <div className="text-[10px] text-[#64748B] line-clamp-1">{m.reason}</div>
        </div>
      ),
      className: 'min-w-0',
    },
    {
      key: 'officer',
      header: 'Officer',
      width: '100px',
      accessor: (m) => (
        <span className="text-[#54657E] text-[11px]">{m.performedBy}</span>
      ),
    },
  ];

  const fixedAssetColumns: Column<FixedAssetRecord>[] = [
    {
      key: 'assetTag',
      header: 'Asset Tag',
      width: '110px',
      accessor: (a) => a.assetTag,
      className: 'font-mono font-bold text-[#0F172A]',
    },
    {
      key: 'name',
      header: 'Equipment Description',
      width: '180px',
      accessor: (a) => (
        <div className="min-w-0">
          <div className="font-semibold text-[#0F172A]">{a.name}</div>
          <div className="text-[10px] text-[#64748B] font-mono">
            Purchased: {a.purchaseDate} (Rate: {(a.depreciationRateAnnual * 100).toFixed(0)}%/yr)
          </div>
        </div>
      ),
      className: 'min-w-0',
    },
    {
      key: 'category',
      header: 'Category',
      width: '90px',
      accessor: (a) => (
        <Badge variant="frost" className="text-[10px]">
          {a.category}
        </Badge>
      ),
    },
    {
      key: 'location',
      header: 'Location & Custodian',
      width: '140px',
      accessor: (a) => (
        <div className="text-xs">
          <div className="text-[#0F172A]">{a.location}</div>
          <div className="text-[10px] text-[#64748B]">Custodian: {a.custodian}</div>
        </div>
      ),
    },
    {
      key: 'acquisitionCost',
      header: 'Acquisition Cost',
      width: '110px',
      align: 'right',
      accessor: (a) => (
        <span className="font-mono tabular-nums text-[#54657E]">
          {formatKES(a.purchaseCostKes)}
        </span>
      ),
    },
    {
      key: 'accumDeprec',
      header: 'Accum. Deprec.',
      width: '110px',
      align: 'right',
      accessor: (a) => (
        <span className="font-mono tabular-nums text-[#E03616]">
          {formatKES(a.accumulatedDepreciationKes)}
        </span>
      ),
    },
    {
      key: 'netBookValue',
      header: 'Net Book Value',
      width: '110px',
      align: 'right',
      accessor: (a) => (
        <span className="font-mono font-bold text-[#1B2436] tabular-nums">
          {formatKES(a.netBookValueKes)}
        </span>
      ),
    },
    {
      key: 'assetStatus',
      header: 'Status',
      width: '80px',
      align: 'center',
      accessor: (a) => (
        <Badge variant="slateBlue" className="text-[10px]">
          {a.status}
        </Badge>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      {/* Loading State */}
      {loading && (
        <div className="rounded-xl border border-[#D8E2EC] bg-white p-6 shadow-xs">
          <Skeleton className="h-8 w-3/4" />
          <Skeleton className="h-6 w-1/2 mt-2" />
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mt-6">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="rounded-xl border border-[#D8E2EC] bg-white p-4 shadow-xs">
                <Skeleton className="h-4 w-2/3 mb-2" />
                <Skeleton className="h-6 w-full" />
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Error State */}
      {!loading && error && (
        <Alert
          variant="danger"
          title="Failed to load inventory data"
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
                  <Package className="text-[#E03616]" size={22} />
                  Inventory & Multi-Warehouse Operations
                </h1>
                <Badge variant="slateBlue">ERP Core</Badge>
              </div>
              <p className="mt-1 text-xs text-[#54657E]">
                Multi-facility stock tracking, bin locations, immutable movements ledger, and KRA eTIMS tax classification mapping.
              </p>
            </div>

            {/* Global Action Buttons */}
            <div className="flex flex-wrap items-center gap-2">
              {canCreate && (
                <>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setIsTransferModalOpen(true)}
                    className="flex items-center gap-1.5 text-xs bg-white"
                  >
                    <ArrowLeftRight size={14} /> Transfer Stock
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setIsAdjustmentModalOpen(true)}
                    className="flex items-center gap-1.5 text-xs bg-white"
                  >
                    <SlidersHorizontal size={14} className="text-[#E03616]" /> Stock Adjustment
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => setIsAddProductModalOpen(true)}
                    className="flex items-center gap-1.5 text-xs"
                  >
                    <Plus size={14} /> Add Product / SKU
                  </Button>
                </>
              )}
            </div>
          </div>

          {/* KPI Cards Strip */}
          <KPICardGrid
            cards={[
              {
                label: 'Total Inventory Valuation',
                value: formatKES(totalValue),
                subtitle: 'GL Asset Account 1300 Balance',
                icon: <Warehouse size={14} />,
                iconColor: '#1B2436',
              },
              {
                label: 'Active Catalog SKUs',
                value: products.length,
                subtitle: `Items across ${warehouses.length} Facilities`,
                icon: <Boxes size={14} />,
                iconColor: '#1B2436',
              },
              {
                label: 'Replenishment Alerts',
                value: lowStockProducts.length,
                subtitle: lowStockProducts.length > 0 ? 'Below Threshold' : 'Optimal Stock',
                icon: <AlertTriangle size={14} />,
                iconColor: lowStockProducts.length > 0 ? '#E03616' : '#047857',
              },
              {
                label: 'Fixed Assets Net Book Value',
                value: formatKES(totalFixedAssetValue),
                subtitle: `${fixedAssets.length} Capital Assets Depreciated`,
                icon: <Landmark size={14} />,
                iconColor: '#1B2436',
              },
            ]}
            columns={4}
            gap={4}
          />

          {/* Subtab Navigation */}
          <Tabs
            tabs={[
              { id: 'catalog', label: 'Product Catalog Master', icon: <Boxes size={14} />, badge: products.length },
              { id: 'warehouses', label: 'Multi-Warehouse Hubs & Bins', icon: <Warehouse size={14} />, badge: warehouses.length },
              { id: 'movements', label: 'Stock Movement Ledger', icon: <ArrowLeftRight size={14} />, badge: stockMovements.length },
              { id: 'assets', label: 'Capital Fixed Assets Register', icon: <Landmark size={14} />, badge: fixedAssets.length },
            ]}
            activeTab={activeTab}
            onChange={(tabId: string) => setActiveTab(tabId as InventoryTab)}
            variant="underline"
            fullWidth
          />

          {/* TAB 1: PRODUCT CATALOG MASTER */}
          <TabPanel id="catalog" activeTab={activeTab}>
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="relative w-full sm:w-80">
                  <Search
                    size={14}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-[#64748B]"
                  />
                  <Input
                    type="text"
                    placeholder="Search products by SKU, name or category..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="w-full"
                  />
                </div>
                <span className="text-xs text-[#54657E]">
                  Showing {filteredProducts.length} of {products.length} products
                </span>
              </div>

              {filteredProducts.length === 0 ? (
                <EmptyState
                  icon={<Search className="w-16 h-16 text-[#CBD5E1]" />}
                  title="No products found"
                  description="No inventory products match your search and filters."
                  action={{
                    label: 'Add Product',
                    onClick: () => setIsAddProductModalOpen(true),
                  }}
                />
              ) : (
                <div className="rounded-xl border border-[#D8E2EC] bg-white overflow-hidden shadow-xs">
                  <Table
                    columns={productColumns}
                    data={filteredProducts}
                    keyAccessor={(p) => p.id}
                    isLoading={false}
                    emptyMessage="No products in catalog"
                    showBorders={true}
                    stickyHeader={true}
                    rowClassName={(p) =>
                      `transition-colors hover:bg-[#F8FAFC] ${p.stockOnHand <= p.reorderLevel ? 'border-l-2 border-[#E03616]' : ''}`
                    }
                  />
                </div>
              )}
            </div>
          </TabPanel>

          {/* TAB 2: MULTI-WAREHOUSE HUBS & BINS */}
          <TabPanel id="warehouses" activeTab={activeTab}>
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {warehouses.map((wh) => (
                  <div
                    key={wh.id}
                    className="rounded-xl border border-[#D8E2EC] bg-white p-4 shadow-xs space-y-3"
                  >
                    <div className="flex items-start justify-between">
                      <div className="flex items-center gap-2.5">
                        <div className="h-8 w-8 rounded-lg bg-[#1B2436] text-white flex items-center justify-center font-bold text-xs">
                          {wh.code.slice(-2)}
                        </div>
                        <div>
                          <h3 className="font-bold text-sm text-[#0F172A]">{wh.name}</h3>
                          <span className="text-[11px] font-mono text-[#64748B]">{wh.code}</span>
                        </div>
                      </div>
                      {wh.isCentral && (
                        <Badge variant="bloodOrange" className="text-[10px]">
                          Central Master
                        </Badge>
                      )}
                    </div>

                    <div className="text-xs text-[#54657E] space-y-1 pt-2 border-t border-[#E8EEF5]">
                      <div>
                        <span className="font-semibold text-[#0F172A]">Location:</span> {wh.location}
                      </div>
                      <div>
                        <span className="font-semibold text-[#0F172A]">Manager:</span>
                        {wh.managerName} ({wh.contactPhone})
                      </div>
                      <div>
                        <span className="font-semibold text-[#0F172A]">Capacity:</span>{' '}
                        {wh.capacityUnits.toLocaleString()} Storage Units
                      </div>
                    </div>

                    <div className="pt-2 border-t border-[#E8EEF5] flex items-center justify-between text-xs">
                      <span className="text-[#64748B]">Allocated Bins:</span>
                      <span className="font-mono font-bold text-[#1B2436]">
                        {warehouseStocks.filter((ws) => ws.warehouseId === wh.id).length} Active Bins
                      </span>
                    </div>
                  </div>
                ))}
              </div>

              {/* Warehouse Stocks Detail Grid */}
              {warehouseStocks.length === 0 ? (
                <EmptyState
                  icon={<Warehouse className="w-16 h-16 text-[#CBD5E1]" />}
                  title="No stock allocations"
                  description="No warehouse bin stock allocations found."
                />
              ) : (
                <div className="rounded-xl border border-[#D8E2EC] bg-white overflow-hidden shadow-xs">
                  <Table
                    columns={warehouseStockColumns}
                    data={warehouseStocks}
                    keyAccessor={(ws) => ws.id}
                    isLoading={false}
                    emptyMessage="No stock allocations found"
                    showBorders={true}
                    stickyHeader={true}
                  />
                </div>
              )}
            </div>
          </TabPanel>

          {/* TAB 3: IMMUTABLE STOCK MOVEMENT LEDGER */}
          <TabPanel id="movements" activeTab={activeTab}>
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Select
                    value={selectedWarehouseFilter}
                    onChange={(e) => setSelectedWarehouseFilter(e.target.value)}
                    options={[
                      { value: 'ALL', label: 'All Warehouses' },
                      ...warehouses.map((w) => ({ value: w.id, label: w.name })),
                    ]}
                    className="w-56"
                  />

                  <div className="relative w-64">
                    <Search
                      size={14}
                      className="absolute left-3 top-1/2 -translate-y-1/2 text-[#64748B]"
                    />
                    <Input
                      type="text"
                      placeholder="Filter movement ledger..."
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      className="w-full"
                    />
                  </div>
                </div>

                <span className="text-xs text-[#54657E]">
                  Immutable audit ledger ({filteredMovements.length} entries)
                </span>
              </div>

              {filteredMovements.length === 0 ? (
                <EmptyState
                  icon={<FileText className="w-16 h-16 text-[#CBD5E1]" />}
                  title="No stock movements"
                  description="No inventory movements recorded yet."
                />
              ) : (
                <div className="rounded-xl border border-[#D8E2EC] bg-white overflow-hidden shadow-xs">
                  <Table
                    columns={movementColumns}
                    data={filteredMovements}
                    keyAccessor={(m) => m.id}
                    isLoading={false}
                    emptyMessage="No movements in ledger"
                    showBorders={true}
                    stickyHeader={true}
                  />
                </div>
              )}
            </div>
          </TabPanel>

          {/* TAB 4: CAPITAL FIXED ASSETS REGISTER */}
          <TabPanel id="assets" activeTab={activeTab}>
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold text-[#0F172A]">Fixed Asset Capital Register</h3>
                  <p className="text-xs text-[#54657E]">
                    Straight-line annual depreciation engine for computing equipment, servers, and logistics vehicles.
                  </p>
                </div>
                {canCreate && (
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => setIsAssetModalOpen(true)}
                    className="flex items-center gap-1.5 text-xs"
                  >
                    <Plus size={14} /> Capitalize Fixed Asset
                  </Button>
                )}
              </div>

              {fixedAssets.length === 0 ? (
                <EmptyState
                  icon={<Landmark className="w-16 h-16 text-[#CBD5E1]" />}
                  title="No fixed assets"
                  description="No capital assets registered yet."
                  action={{
                    label: 'Add Fixed Asset',
                    onClick: () => setIsAssetModalOpen(true),
                  }}
                />
              ) : (
                <div className="rounded-xl border border-[#D8E2EC] bg-white overflow-hidden shadow-xs">
                  <Table
                    columns={fixedAssetColumns}
                    data={fixedAssets}
                    keyAccessor={(a) => a.id}
                    isLoading={false}
                    emptyMessage="No fixed assets found"
                    showBorders={true}
                    stickyHeader={true}
                  />
                </div>
              )}
            </div>
          </TabPanel>
        </>
      )}

      {/* MODAL 1: ADD PRODUCT / SKU */}
      <Modal
        isOpen={isAddProductModalOpen}
        onClose={() => setIsAddProductModalOpen(false)}
        title="Register Inventory Item / SKU"
        description="Add a new catalog item with selling price and eTIMS tax classification."
        maxWidth="md"
      >
        <form onSubmit={handleAddProductSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#0F172A] mb-1">
                SKU Code <span className="text-[#E03616]">*</span>
              </label>
              <Input
                required
                type="text"
                placeholder="e.g. INNO-DEVICE-01"
                value={sku}
                onChange={(e) => setSku(e.target.value.toUpperCase())}
                className="w-full font-mono uppercase"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#0F172A] mb-1">
                Category
              </label>
              <Input
                type="text"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#0F172A] mb-1">
              Product Description / Title <span className="text-[#E03616]">*</span>
            </label>
            <Input
              required
              type="text"
              placeholder="e.g. Cisco Business Switch 24-Port Gigabit"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#0F172A] mb-1">
                Price (KES) <span className="text-[#E03616]">*</span>
              </label>
              <Input
                required
                type="number"
                placeholder="0.00"
                value={unitPrice}
                onChange={(e) => setUnitPrice(e.target.value)}
                className="w-full font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#0F172A] mb-1">
                Initial Stock
              </label>
              <Input
                type="number"
                placeholder="0"
                value={stockOnHand}
                onChange={(e) => setStockOnHand(e.target.value)}
                className="w-full font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#0F172A] mb-1">
                Reorder Level
              </label>
              <Input
                type="number"
                value={reorderLevel}
                onChange={(e) => setReorderLevel(e.target.value)}
                className="w-full font-mono"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#0F172A] mb-1">
              Kenya eTIMS Tax Classification Code
            </label>
            <Select
              value={taxCode}
              onChange={(e) => setTaxCode(e.target.value as 'A' | 'B' | 'E')}
              options={[
                { value: 'A', label: 'Code A: Standard 16% VAT' },
                { value: 'B', label: 'Code B: Zero Rated 0% VAT' },
                { value: 'E', label: 'Code E: Exempt Supplies' },
              ]}
              className="w-full"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-[#D8E2EC]">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setIsAddProductModalOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm">
              Save Inventory Item
            </Button>
          </div>
        </form>
      </Modal>

      {/* MODAL 2: STOCK ADJUSTMENT */}
      <StockAdjustmentModal
        isOpen={isAdjustmentModalOpen}
        onClose={() => setIsAdjustmentModalOpen(false)}
        products={products}
        warehouses={warehouses}
        userFullName={userFullName}
        onPostAdjustment={onPostAdjustment}
      />

      {/* MODAL 3: STOCK TRANSFER */}
      <StockTransferModal
        isOpen={isTransferModalOpen}
        onClose={() => setIsTransferModalOpen(false)}
        products={products}
        warehouses={warehouses}
        userFullName={userFullName}
        onTransferStock={onTransferStock}
      />

      {/* MODAL 4: FIXED ASSET */}
      <FixedAssetModal
        isOpen={isAssetModalOpen}
        onClose={() => setIsAssetModalOpen(false)}
        onAddAsset={onAddAsset}
      />
    </div>
  );
}
