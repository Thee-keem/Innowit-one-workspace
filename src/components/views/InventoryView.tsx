import React, { useMemo, useState } from 'react';
import {
  Plus,
  AlertTriangle,
  CheckCircle2,
  Warehouse,
  ArrowLeftRight,
  SlidersHorizontal,
  Landmark,
  Search,
  Boxes,
  Package,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Modal } from '@/components/ui/Modal';
import { PageHeader } from '@/components/ui/PageHeader';
import { KpiCard } from '@/components/ui/KpiCard';
import { Surface, SurfaceHeader } from '@/components/ui/Surface';
import { SectionTabs } from '@/components/ui/SectionTabs';
import { DonutChart, ProgressMeter, formatCompactNumber } from '@/components/ui/Charts';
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

const CATEGORY_PALETTE = ['#141D2E', '#E03616', '#3B82F6', '#059669', '#D97706', '#64748B'];

export function InventoryView({
  products,
  warehouses,
  warehouseStocks,
  stockMovements,
  fixedAssets,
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

  // Financial Metrics (preserved verbatim)
  const totalValue = products.reduce((sum, p) => sum + p.unitPriceKes * p.stockOnHand, 0);
  const lowStockProducts = products.filter((p) => p.stockOnHand <= p.reorderLevel);
  const totalFixedAssetValue = fixedAssets.reduce((sum, a) => sum + a.netBookValueKes, 0);
  const totalUnitsOnHand = products.reduce((sum, p) => sum + p.stockOnHand, 0);

  const categoryValuationSegments = useMemo(() => {
    const totals = new Map<string, { value: number; count: number }>();
    products.forEach((p) => {
      const key = p.category || 'Uncategorized';
      const existing = totals.get(key) || { value: 0, count: 0 };
      totals.set(key, {
        value: existing.value + p.unitPriceKes * p.stockOnHand,
        count: existing.count + 1,
      });
    });
    return Array.from(totals.entries())
      .sort((a, b) => b[1].value - a[1].value)
      .slice(0, 6)
      .map(([cat, info], idx) => ({
        label: cat,
        value: info.value,
        sublabel: `${info.count} ${info.count === 1 ? 'SKU' : 'SKUs'}`,
        color: CATEGORY_PALETTE[idx % CATEGORY_PALETTE.length],
      }));
  }, [products]);

  const warehouseUtilization = useMemo(() => {
    return warehouses.map((wh) => {
      const allocatedUnits = warehouseStocks
        .filter((ws) => ws.warehouseId === wh.id)
        .reduce((sum, ws) => sum + ws.quantityOnHand, 0);
      const binCount = warehouseStocks.filter((ws) => ws.warehouseId === wh.id).length;
      const pct = wh.capacityUnits > 0 ? (allocatedUnits / wh.capacityUnits) * 100 : 0;
      return { wh, allocatedUnits, binCount, pct };
    });
  }, [warehouses, warehouseStocks]);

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

  return (
    <div className="space-y-6">
      <PageHeader
        kicker="ERP Operations"
        meta={`${warehouses.length} facilities · ${products.length} SKUs`}
        title="Inventory & Multi-Warehouse"
        description="Multi-facility stock control, bin-level reservations, immutable movement ledger, fixed assets register, and KRA eTIMS tax classification."
        actions={
          canCreate ? (
            <>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setIsTransferModalOpen(true)}
                className="flex items-center gap-1.5"
              >
                <ArrowLeftRight size={14} /> Transfer Stock
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setIsAdjustmentModalOpen(true)}
                className="flex items-center gap-1.5"
              >
                <SlidersHorizontal size={14} className="text-[#E03616]" /> Stock Adjustment
              </Button>
              <Button
                variant="primary"
                size="sm"
                onClick={() => setIsAddProductModalOpen(true)}
                className="flex items-center gap-1.5"
              >
                <Plus size={14} /> Add Product
              </Button>
            </>
          ) : undefined
        }
      />

      {/* Executive KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard
          emphasis="slate"
          label="Total inventory valuation"
          value={formatKES(totalValue)}
          context="GL asset account 1300 balance"
          icon={<Package size={16} />}
        />
        <KpiCard
          label="Active catalog SKUs"
          value={`${products.length} SKUs`}
          delta={`${totalUnitsOnHand.toLocaleString()} units`}
          deltaTone="neutral"
          context={`Across ${warehouses.length} facilities`}
          icon={<Boxes size={16} />}
        />
        <KpiCard
          emphasis={lowStockProducts.length > 0 ? 'accent' : 'default'}
          label="Replenishment alerts"
          value={
            lowStockProducts.length > 0
              ? `${lowStockProducts.length} Low Stock`
              : 'Optimal Stock'
          }
          delta={lowStockProducts.length > 0 ? 'Below reorder' : 'All healthy'}
          deltaTone={lowStockProducts.length > 0 ? 'negative' : 'positive'}
          context="Automatic reorder threshold monitor"
          icon={
            lowStockProducts.length > 0 ? (
              <AlertTriangle size={16} />
            ) : (
              <CheckCircle2 size={16} className="text-emerald-600" />
            )
          }
        />
        <KpiCard
          label="Fixed assets net book value"
          value={formatKES(totalFixedAssetValue)}
          context={`${fixedAssets.length} capital assets depreciated`}
          icon={<Landmark size={16} />}
        />
      </div>

      {/* Analytical Overview */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <Surface className="lg:col-span-7">
          <SurfaceHeader
            title="Inventory valuation by category"
            description="Current on-hand stock value across product classifications."
          />
          <div className="p-5 sm:p-6">
            <DonutChart
              segments={categoryValuationSegments}
              centerLabel="Total value"
              centerValue={`KES ${formatCompactNumber(totalValue)}`}
              valueFormatter={(v) => formatKES(v)}
            />
          </div>
        </Surface>

        <Surface className="lg:col-span-5">
          <SurfaceHeader
            title="Facility capacity utilization"
            description="Allocated bin units relative to rated hub capacity."
          />
          <div className="p-5 sm:p-6 space-y-4">
            {warehouseUtilization.map(({ wh, allocatedUnits, binCount, pct }) => (
              <ProgressMeter
                key={wh.id}
                label={wh.name}
                valueLabel={`${allocatedUnits.toLocaleString()} / ${wh.capacityUnits.toLocaleString()}`}
                percent={Math.min(100, pct)}
                color={wh.isCentral ? '#E03616' : '#1B2436'}
                sublabel={`${wh.code} · ${binCount} active ${binCount === 1 ? 'bin' : 'bins'} · ${pct.toFixed(1)}% utilized`}
              />
            ))}
          </div>
        </Surface>
      </div>

      {/* Scrollable Subtab Navigation */}
      <SectionTabs<InventoryTab>
        variant="underline"
        activeId={activeTab}
        onChange={setActiveTab}
        items={[
          { id: 'catalog', label: 'Product Catalog', count: products.length, icon: <Boxes size={15} /> },
          { id: 'warehouses', label: 'Warehouses & Bins', count: warehouses.length, icon: <Warehouse size={15} /> },
          { id: 'movements', label: 'Movement Ledger', count: stockMovements.length, icon: <ArrowLeftRight size={15} /> },
          { id: 'assets', label: 'Fixed Assets', count: fixedAssets.length, icon: <Landmark size={15} /> },
        ]}
      />

      {/* TAB 1: PRODUCT CATALOG MASTER */}
      {activeTab === 'catalog' && (
        <Surface>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 py-4 border-b border-[#EEF2F6]">
            <div className="relative w-full sm:w-80">
              <Search
                size={14}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-[#94A3B8]"
              />
              <input
                type="text"
                placeholder="Search by SKU, product name, or category..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full rounded-lg border border-[#DCE4EE] bg-[#F8FAFC] pl-9 pr-3 py-2 text-[12.5px] text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#E03616] focus:bg-white focus:outline-none transition-colors"
              />
            </div>
            <span className="text-[12px] text-[#64748B] tabular-nums">
              Showing {filteredProducts.length} of {products.length} products
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="enterprise-table">
              <thead>
                <tr>
                  <th className="w-36">SKU Code</th>
                  <th>Item Name &amp; Category</th>
                  <th className="w-36">KRA Tax Code</th>
                  <th className="text-right w-36">Unit Price</th>
                  <th className="text-right w-28">On Hand</th>
                  <th className="text-right w-40">Valuation</th>
                  <th className="text-center w-28">Status</th>
                </tr>
              </thead>
              <tbody>
                {filteredProducts.map((prod) => {
                  const isLow = prod.stockOnHand <= prod.reorderLevel;
                  return (
                    <tr key={prod.id}>
                      <td className="font-mono font-semibold text-[#0F172A] whitespace-nowrap">
                        {prod.sku}
                      </td>
                      <td>
                        <div className="font-semibold text-[#0F172A]">{prod.name}</div>
                        <div className="text-[11px] text-[#64748B] mt-0.5">{prod.category}</div>
                      </td>
                      <td className="whitespace-nowrap">
                        <Badge variant="frost" className="font-mono">
                          Code {prod.taxCode} · {prod.taxCode === 'A' ? '16%' : '0%'}
                        </Badge>
                      </td>
                      <td className="text-right font-mono tabular-nums font-medium text-[#0F172A] whitespace-nowrap">
                        {formatKES(prod.unitPriceKes)}
                      </td>
                      <td className="text-right font-mono tabular-nums whitespace-nowrap">
                        <span className={isLow ? 'text-[#C42B0F] font-bold' : 'text-[#334155] font-medium'}>
                          {prod.stockOnHand}
                        </span>
                      </td>
                      <td className="text-right font-mono tabular-nums font-semibold text-[#0F172A] whitespace-nowrap">
                        {formatKES(prod.unitPriceKes * prod.stockOnHand)}
                      </td>
                      <td className="text-center whitespace-nowrap">
                        {isLow ? (
                          <Badge variant="danger">Reorder</Badge>
                        ) : (
                          <Badge variant="success">Healthy</Badge>
                        )}
                      </td>
                    </tr>
                  );
                })}
                {filteredProducts.length === 0 && (
                  <tr>
                    <td colSpan={7} className="text-center py-10 text-[#64748B]">
                      No products match your search query.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </Surface>
      )}

      {/* TAB 2: MULTI-WAREHOUSE HUBS & BINS */}
      {activeTab === 'warehouses' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {warehouses.map((wh) => {
              const binCount = warehouseStocks.filter((ws) => ws.warehouseId === wh.id).length;
              return (
                <Surface key={wh.id} padded className="space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="h-10 w-10 rounded-xl bg-[#141D2E] text-white flex items-center justify-center font-mono font-bold text-xs shrink-0">
                        {wh.code.slice(-2)}
                      </div>
                      <div className="min-w-0">
                        <h3 className="font-semibold text-[14px] text-[#0F172A] truncate">
                          {wh.name}
                        </h3>
                        <span className="text-[11.5px] font-mono text-[#64748B]">{wh.code}</span>
                      </div>
                    </div>
                    {wh.isCentral && <Badge variant="bloodOrange">Central</Badge>}
                  </div>

                  <div className="text-[12.5px] text-[#475569] space-y-1.5 pt-3 border-t border-[#EEF2F6]">
                    <div className="flex justify-between gap-2">
                      <span className="text-[#64748B]">Location</span>
                      <span className="font-medium text-[#0F172A] text-right">{wh.location}</span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-[#64748B]">Manager</span>
                      <span className="font-medium text-[#0F172A] text-right">{wh.managerName}</span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-[#64748B]">Contact</span>
                      <span className="font-mono text-[#334155] text-right">{wh.contactPhone}</span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-[#64748B]">Capacity</span>
                      <span className="font-mono tabular-nums font-medium text-[#0F172A]">
                        {wh.capacityUnits.toLocaleString()} units
                      </span>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-[#EEF2F6] flex items-center justify-between text-[12px]">
                    <span className="text-[#64748B]">Allocated bins</span>
                    <span className="font-mono font-semibold text-[#141D2E] tabular-nums">
                      {binCount} active
                    </span>
                  </div>
                </Surface>
              );
            })}
          </div>

          <Surface>
            <SurfaceHeader
              title="Bin stock allocations & reservation holds"
              description="Physical balances across facilities minus sales order reservations."
            />
            <div className="overflow-x-auto">
              <table className="enterprise-table">
                <thead>
                  <tr>
                    <th>Warehouse</th>
                    <th>SKU / Item</th>
                    <th>Bin Location</th>
                    <th className="text-right">Physical On Hand</th>
                    <th className="text-right">Reserved</th>
                    <th className="text-right">Net Available</th>
                  </tr>
                </thead>
                <tbody>
                  {warehouseStocks.map((ws) => {
                    const prod = products.find((p) => p.id === ws.productId);
                    const netAvailable = Math.max(0, ws.quantityOnHand - ws.quantityReserved);
                    return (
                      <tr key={ws.id}>
                        <td className="font-semibold text-[#0F172A] whitespace-nowrap">
                          {ws.warehouseCode}
                        </td>
                        <td>
                          <span className="font-mono font-semibold text-[#0F172A]">{prod?.sku}</span>
                          <span className="text-[11px] text-[#64748B] block">{prod?.name}</span>
                        </td>
                        <td className="font-mono text-[#475569] whitespace-nowrap">
                          {ws.binLocation}
                        </td>
                        <td className="text-right font-mono tabular-nums font-semibold text-[#0F172A]">
                          {ws.quantityOnHand}
                        </td>
                        <td className="text-right font-mono tabular-nums text-amber-700 font-medium">
                          {ws.quantityReserved}
                        </td>
                        <td className="text-right font-mono tabular-nums font-semibold text-emerald-700">
                          {netAvailable}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Surface>
        </div>
      )}

      {/* TAB 3: IMMUTABLE STOCK MOVEMENT LEDGER */}
      {activeTab === 'movements' && (
        <Surface>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 py-4 border-b border-[#EEF2F6]">
            <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 w-full sm:w-auto">
              <select
                value={selectedWarehouseFilter}
                onChange={(e) => setSelectedWarehouseFilter(e.target.value)}
                className="rounded-lg border border-[#DCE4EE] bg-[#F8FAFC] px-3 py-2 text-[12.5px] text-[#0F172A] focus:border-[#E03616] focus:bg-white focus:outline-none"
              >
                <option value="ALL">All Warehouses</option>
                {warehouses.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name}
                  </option>
                ))}
              </select>

              <div className="relative w-full sm:w-64">
                <Search
                  size={14}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-[#94A3B8]"
                />
                <input
                  type="text"
                  placeholder="Filter movement ledger..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full rounded-lg border border-[#DCE4EE] bg-[#F8FAFC] pl-9 pr-3 py-2 text-[12.5px] text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#E03616] focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            <span className="text-[12px] text-[#64748B] tabular-nums">
              Immutable ledger · {filteredMovements.length} entries
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="enterprise-table">
              <thead>
                <tr>
                  <th className="w-32">Movement #</th>
                  <th className="w-32">Timestamp</th>
                  <th className="w-28">Type</th>
                  <th>Item &amp; Facility</th>
                  <th className="text-right w-24">Qty</th>
                  <th className="text-right w-36">Total Value</th>
                  <th>Ref Document &amp; Reason</th>
                  <th className="w-32">Officer</th>
                </tr>
              </thead>
              <tbody>
                {filteredMovements.map((m) => {
                  const isPositive = m.quantity > 0;
                  return (
                    <tr key={m.id}>
                      <td className="font-mono font-semibold text-[#0F172A] whitespace-nowrap">
                        {m.movementNumber}
                      </td>
                      <td className="font-mono text-[11.5px] text-[#64748B] whitespace-nowrap">
                        {m.timestamp}
                      </td>
                      <td className="whitespace-nowrap">
                        <Badge
                          variant={
                            m.movementType === 'RECEIPT'
                              ? 'success'
                              : m.movementType === 'ADJUSTMENT'
                              ? 'bloodOrange'
                              : 'slateBlue'
                          }
                        >
                          {m.movementType}
                        </Badge>
                      </td>
                      <td>
                        <div className="font-semibold text-[#0F172A]">{m.productSku}</div>
                        <div className="text-[11px] text-[#64748B]">
                          {m.warehouseName}
                          {m.targetWarehouseName ? ` → ${m.targetWarehouseName}` : ''}
                        </div>
                      </td>
                      <td className="text-right font-mono tabular-nums font-bold whitespace-nowrap">
                        <span className={isPositive ? 'text-emerald-700' : 'text-[#C42B0F]'}>
                          {isPositive ? `+${m.quantity}` : m.quantity}
                        </span>
                      </td>
                      <td className="text-right font-mono tabular-nums font-semibold text-[#0F172A] whitespace-nowrap">
                        {formatKES(m.totalValueKes)}
                      </td>
                      <td>
                        <div className="font-mono text-[#0F172A] font-medium text-[11.5px]">
                          {m.referenceDocument}
                        </div>
                        <div className="text-[11px] text-[#64748B] line-clamp-1">{m.reason}</div>
                      </td>
                      <td className="text-[#475569] text-[12px] whitespace-nowrap">
                        {m.performedBy}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Surface>
      )}

      {/* TAB 4: CAPITAL FIXED ASSETS REGISTER */}
      {activeTab === 'assets' && (
        <Surface>
          <SurfaceHeader
            title="Fixed asset capital register"
            description="Straight-line annual depreciation schedule for computing hardware, servers, and vehicles."
            actions={
              canCreate ? (
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => setIsAssetModalOpen(true)}
                  className="flex items-center gap-1.5"
                >
                  <Plus size={14} /> Capitalize Asset
                </Button>
              ) : undefined
            }
          />
          <div className="overflow-x-auto">
            <table className="enterprise-table">
              <thead>
                <tr>
                  <th className="w-32">Asset Tag</th>
                  <th>Equipment Description</th>
                  <th className="w-28">Category</th>
                  <th>Location &amp; Custodian</th>
                  <th className="text-right w-36">Acquisition Cost</th>
                  <th className="text-right w-36">Accum. Deprec.</th>
                  <th className="text-right w-36">Net Book Value</th>
                  <th className="text-center w-24">Status</th>
                </tr>
              </thead>
              <tbody>
                {fixedAssets.map((asset) => (
                  <tr key={asset.id}>
                    <td className="font-mono font-semibold text-[#0F172A] whitespace-nowrap">
                      {asset.assetTag}
                    </td>
                    <td>
                      <div className="font-semibold text-[#0F172A]">{asset.name}</div>
                      <div className="text-[11px] text-[#64748B] font-mono">
                        Purchased {asset.purchaseDate} · {(asset.depreciationRateAnnual * 100).toFixed(0)}%/yr
                      </div>
                    </td>
                    <td className="whitespace-nowrap">
                      <Badge variant="frost">{asset.category}</Badge>
                    </td>
                    <td>
                      <div className="text-[#0F172A] font-medium">{asset.location}</div>
                      <div className="text-[11px] text-[#64748B]">Custodian: {asset.custodian}</div>
                    </td>
                    <td className="text-right font-mono tabular-nums text-[#475569] whitespace-nowrap">
                      {formatKES(asset.purchaseCostKes)}
                    </td>
                    <td className="text-right font-mono tabular-nums text-[#C42B0F] whitespace-nowrap">
                      {formatKES(asset.accumulatedDepreciationKes)}
                    </td>
                    <td className="text-right font-mono tabular-nums font-semibold text-[#0F172A] whitespace-nowrap">
                      {formatKES(asset.netBookValueKes)}
                    </td>
                    <td className="text-center whitespace-nowrap">
                      <Badge variant="slateBlue">{asset.status}</Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Surface>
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
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#0F172A] mb-1.5">
                SKU Code <span className="text-[#E03616]">*</span>
              </label>
              <input
                required
                type="text"
                placeholder="e.g. INNO-DEVICE-01"
                value={sku}
                onChange={(e) => setSku(e.target.value.toUpperCase())}
                className="w-full rounded-lg border border-[#DCE4EE] bg-[#F8FAFC] px-3 py-2 text-xs text-[#0F172A] font-mono uppercase focus:border-[#E03616] focus:bg-white focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#0F172A] mb-1.5">
                Category
              </label>
              <input
                type="text"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-lg border border-[#DCE4EE] bg-[#F8FAFC] px-3 py-2 text-xs text-[#0F172A] focus:border-[#E03616] focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#0F172A] mb-1.5">
              Product Description / Title <span className="text-[#E03616]">*</span>
            </label>
            <input
              required
              type="text"
              placeholder="e.g. Cisco Business Switch 24-Port Gigabit"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-lg border border-[#DCE4EE] bg-[#F8FAFC] px-3 py-2 text-xs text-[#0F172A] focus:border-[#E03616] focus:bg-white focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#0F172A] mb-1.5">
                Price (KES) <span className="text-[#E03616]">*</span>
              </label>
              <input
                required
                type="number"
                placeholder="0.00"
                value={unitPrice}
                onChange={(e) => setUnitPrice(e.target.value)}
                className="w-full rounded-lg border border-[#DCE4EE] bg-[#F8FAFC] px-3 py-2 text-xs text-[#0F172A] font-mono focus:border-[#E03616] focus:bg-white focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#0F172A] mb-1.5">
                Initial Stock
              </label>
              <input
                type="number"
                placeholder="0"
                value={stockOnHand}
                onChange={(e) => setStockOnHand(e.target.value)}
                className="w-full rounded-lg border border-[#DCE4EE] bg-[#F8FAFC] px-3 py-2 text-xs text-[#0F172A] font-mono focus:border-[#E03616] focus:bg-white focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#0F172A] mb-1.5">
                Reorder Level
              </label>
              <input
                type="number"
                value={reorderLevel}
                onChange={(e) => setReorderLevel(e.target.value)}
                className="w-full rounded-lg border border-[#DCE4EE] bg-[#F8FAFC] px-3 py-2 text-xs text-[#0F172A] font-mono focus:border-[#E03616] focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#0F172A] mb-1.5">
              Kenya eTIMS Tax Classification Code
            </label>
            <select
              value={taxCode}
              onChange={(e) => setTaxCode(e.target.value as 'A' | 'B' | 'E')}
              className="w-full rounded-lg border border-[#DCE4EE] bg-[#F8FAFC] px-3 py-2 text-xs text-[#0F172A] focus:border-[#E03616] focus:bg-white focus:outline-none"
            >
              <option value="A">Code A: Standard 16% VAT</option>
              <option value="B">Code B: Zero Rated 0% VAT</option>
              <option value="E">Code E: Exempt Supplies</option>
            </select>
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-4 border-t border-[#EEF2F6]">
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

      <StockAdjustmentModal
        isOpen={isAdjustmentModalOpen}
        onClose={() => setIsAdjustmentModalOpen(false)}
        products={products}
        warehouses={warehouses}
        userFullName={userFullName}
        onPostAdjustment={onPostAdjustment}
      />

      <StockTransferModal
        isOpen={isTransferModalOpen}
        onClose={() => setIsTransferModalOpen(false)}
        products={products}
        warehouses={warehouses}
        userFullName={userFullName}
        onTransferStock={onTransferStock}
      />

      <FixedAssetModal
        isOpen={isAssetModalOpen}
        onClose={() => setIsAssetModalOpen(false)}
        onAddAsset={onAddAsset}
      />
    </div>
  );
}
