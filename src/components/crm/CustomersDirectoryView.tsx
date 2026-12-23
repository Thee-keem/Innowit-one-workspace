import React, { useState } from 'react';
import { Plus, Search, ArrowUpDown, Users, DollarSign, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { KpiCard } from '@/components/ui/KpiCard';
import { Surface } from '@/components/ui/Surface';
import {
  CustomerRecord,
  CustomerContact,
  DealRecord,
  TaskRecord,
  ActivityLogRecord,
  SalesRepRecord,
} from '@/types';
import { formatKES } from '@/lib/utils';
import { CreateCustomerModal } from '@/components/crm/CreateCustomerModal';
import { CustomerDetailDrawer } from '@/components/crm/CustomerDetailDrawer';
import { CreateDealModal } from '@/components/crm/CreateDealModal';
import { CreateTaskModal } from '@/components/crm/CreateTaskModal';

interface CustomersDirectoryViewProps {
  customers: CustomerRecord[];
  contacts: CustomerContact[];
  deals: DealRecord[];
  tasks: TaskRecord[];
  activities: ActivityLogRecord[];
  salesReps: SalesRepRecord[];
  onCreateCustomer: (customer: CustomerRecord) => void;
  onAddContact: (contact: CustomerContact) => void;
  onCreateDeal: (deal: DealRecord) => void;
  onCreateTask: (task: TaskRecord) => void;
  selectedCustomer?: CustomerRecord | null;
  onSelectCustomer?: (customer: CustomerRecord | null) => void;
}

type SortField = 'name' | 'totalRevenueKes' | 'outstandingBalanceKes' | 'customerCode';
type SortOrder = 'asc' | 'desc';

export function CustomersDirectoryView({
  customers,
  contacts,
  deals,
  tasks,
  activities,
  salesReps,
  onCreateCustomer,
  onAddContact,
  onCreateDeal,
  onCreateTask,
  selectedCustomer: externalSelectedCustomer,
  onSelectCustomer: externalOnSelectCustomer,
}: CustomersDirectoryViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'INACTIVE' | 'HAS_DEBT'>('ALL');
  const [sortField, setSortField] = useState<SortField>('name');
  const [sortOrder, setSortOrder] = useState<SortOrder>('asc');

  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [internalSelectedCustomer, setInternalSelectedCustomer] = useState<CustomerRecord | null>(null);
  const [dealModalCustomer, setDealModalCustomer] = useState<CustomerRecord | null>(null);
  const [taskModalCustomer, setTaskModalCustomer] = useState<CustomerRecord | null>(null);

  const activeCustomer = externalSelectedCustomer ?? internalSelectedCustomer;
  const setActiveCustomer = (cust: CustomerRecord | null) => {
    setInternalSelectedCustomer(cust);
    if (externalOnSelectCustomer) externalOnSelectCustomer(cust);
  };

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortOrder('asc');
    }
  };

  const filtered = customers
    .filter((c) => {
      const matchesSearch =
        c.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        c.kraPin.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (c.customerCode && c.customerCode.toLowerCase().includes(searchQuery.toLowerCase())) ||
        c.city.toLowerCase().includes(searchQuery.toLowerCase());

      if (statusFilter === 'ACTIVE') return matchesSearch && c.status === 'ACTIVE';
      if (statusFilter === 'INACTIVE') return matchesSearch && c.status === 'INACTIVE';
      if (statusFilter === 'HAS_DEBT') return matchesSearch && c.outstandingBalanceKes > 0;
      return matchesSearch;
    })
    .sort((a, b) => {
      const valA = a[sortField] || '';
      const valB = b[sortField] || '';
      if (typeof valA === 'number' && typeof valB === 'number') {
        return sortOrder === 'asc' ? valA - valB : valB - valA;
      }
      return sortOrder === 'asc'
        ? String(valA).localeCompare(String(valB))
        : String(valB).localeCompare(String(valA));
    });

  const totalOutstanding = customers.reduce((sum, c) => sum + c.outstandingBalanceKes, 0);
  const totalInvoiced = customers.reduce((sum, c) => sum + c.totalRevenueKes, 0);

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <KpiCard
          emphasis="slate"
          label="Registered accounts"
          value={customers.length}
          context="Enterprise clients · KRA verified"
          icon={<Users size={16} />}
        />
        <KpiCard
          label="Total invoiced revenue"
          value={formatKES(totalInvoiced)}
          context="Posted to general ledger"
          icon={<DollarSign size={16} />}
        />
        <KpiCard
          label="Receivables outstanding"
          value={formatKES(totalOutstanding)}
          delta={totalOutstanding > 0 ? 'Active AR balance' : 'Fully collected'}
          deltaTone={totalOutstanding > 0 ? 'warning' : 'positive'}
          icon={<ShieldCheck size={16} />}
        />
      </div>

      <Surface>
        <div className="px-5 py-4 border-b border-[#EEF2F6] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#8393A7]" />
            <input
              type="text"
              placeholder="Search by customer name, code, KRA PIN, or city..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full h-9 rounded-lg border border-[#E6ECF2] bg-[#F8FAFC] pl-9 pr-3 text-[12.5px] text-[#0F172A] placeholder-[#8393A7] focus:border-[#1B2436] focus:bg-white focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
              className="h-9 rounded-lg border border-[#E6ECF2] bg-[#F8FAFC] px-3 text-[12.5px] text-[#0F172A] focus:border-[#1B2436] focus:outline-none"
            >
              <option value="ALL">All Statuses</option>
              <option value="ACTIVE">Active Accounts</option>
              <option value="HAS_DEBT">With Outstanding Balance</option>
              <option value="INACTIVE">Inactive Accounts</option>
            </select>

            <Button variant="primary" size="sm" onClick={() => setIsCreateModalOpen(true)}>
              <Plus size={14} />
              <span>Add Customer</span>
            </Button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="enterprise-table">
            <thead>
              <tr>
                <th onClick={() => handleSort('customerCode')} className="cursor-pointer hover:text-[#0F172A]">
                  <span className="inline-flex items-center gap-1">
                    Code <ArrowUpDown size={11} />
                  </span>
                </th>
                <th onClick={() => handleSort('name')} className="cursor-pointer hover:text-[#0F172A]">
                  <span className="inline-flex items-center gap-1">
                    Customer account <ArrowUpDown size={11} />
                  </span>
                </th>
                <th>KRA PIN</th>
                <th>Location</th>
                <th onClick={() => handleSort('totalRevenueKes')} className="text-right cursor-pointer hover:text-[#0F172A]">
                  <span className="inline-flex items-center justify-end gap-1">
                    Total invoiced <ArrowUpDown size={11} />
                  </span>
                </th>
                <th onClick={() => handleSort('outstandingBalanceKes')} className="text-right cursor-pointer hover:text-[#0F172A]">
                  <span className="inline-flex items-center justify-end gap-1">
                    Balance due <ArrowUpDown size={11} />
                  </span>
                </th>
                <th className="text-center">Status</th>
                <th className="text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-[#64748B]">
                    No customers found matching &ldquo;{searchQuery}&rdquo;
                  </td>
                </tr>
              ) : (
                filtered.map((cust) => {
                  const custDeals = deals.filter((d) => d.customerId === cust.id);
                  return (
                    <tr
                      key={cust.id}
                      onClick={() => setActiveCustomer(cust)}
                      className="cursor-pointer group"
                    >
                      <td className="font-mono text-[12px] text-[#64748B]">
                        {cust.customerCode || 'CUST-000'}
                      </td>
                      <td>
                        <div className="font-semibold text-[#0F172A] group-hover:text-[#E03616] transition-colors">
                          {cust.name}
                        </div>
                        <div className="text-[11.5px] text-[#8393A7] mt-0.5">
                          {cust.email}
                          {custDeals.length > 0 &&
                            ` · ${custDeals.length} active deal${custDeals.length > 1 ? 's' : ''}`}
                        </div>
                      </td>
                      <td className="font-mono text-[12px] text-[#334155] font-medium">
                        {cust.kraPin}
                      </td>
                      <td className="text-[#475569]">{cust.city}, Kenya</td>
                      <td className="text-right tabular-nums font-semibold text-[#0F172A] whitespace-nowrap">
                        {formatKES(cust.totalRevenueKes)}
                      </td>
                      <td
                        className={`text-right tabular-nums font-semibold whitespace-nowrap ${
                          cust.outstandingBalanceKes > 0 ? 'text-[#C42B0F]' : 'text-emerald-700'
                        }`}
                      >
                        {formatKES(cust.outstandingBalanceKes)}
                      </td>
                      <td className="text-center">
                        <Badge variant={cust.status === 'ACTIVE' ? 'success' : 'neutral'}>
                          {cust.status}
                        </Badge>
                      </td>
                      <td className="text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                        <div className="inline-flex items-center gap-1.5">
                          <Button variant="ghost" size="sm" onClick={() => setActiveCustomer(cust)}>
                            Profile
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setDealModalCustomer(cust)}
                          >
                            + Deal
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </Surface>

      <CreateCustomerModal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        onCreateCustomer={onCreateCustomer}
      />

      <CustomerDetailDrawer
        customer={activeCustomer}
        isOpen={!!activeCustomer}
        onClose={() => setActiveCustomer(null)}
        deals={deals}
        contacts={contacts}
        tasks={tasks}
        activities={activities}
        onAddContact={onAddContact}
        onOpenNewDeal={(c) => {
          setActiveCustomer(null);
          setDealModalCustomer(c);
        }}
        onOpenNewTask={(c) => {
          setActiveCustomer(null);
          setTaskModalCustomer(c);
        }}
      />

      {dealModalCustomer && (
        <CreateDealModal
          isOpen={!!dealModalCustomer}
          onClose={() => setDealModalCustomer(null)}
          onCreateDeal={onCreateDeal}
          customers={customers}
          salesReps={salesReps}
          initialCustomer={dealModalCustomer}
        />
      )}

      {taskModalCustomer && (
        <CreateTaskModal
          isOpen={!!taskModalCustomer}
          onClose={() => setTaskModalCustomer(null)}
          onCreateTask={onCreateTask}
          customers={customers}
          deals={deals}
          salesReps={salesReps}
          initialCustomer={taskModalCustomer}
        />
      )}
    </div>
  );
}
