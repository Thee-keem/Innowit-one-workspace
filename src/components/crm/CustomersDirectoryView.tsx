import React, { useState } from 'react';
import {
  Users,
  Plus,
  Search,
  Filter,
  ArrowUpDown,
  Mail,
  Phone,
  MapPin,
  Building2,
  ExternalLink,
  Briefcase,
  DollarSign,
  ShieldCheck,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Table, Column } from '@/components/ui/Table';
import { KPICard, KPICardGrid } from '@/components/ui/KPICard';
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
  onUpdateCustomer?: (customerId: string, updates: Partial<CustomerRecord>) => void;
  onArchiveCustomer?: (customerId: string) => void;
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

  // Modals & Drawers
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
      let valA = a[sortField] || '';
      let valB = b[sortField] || '';

      if (typeof valA === 'number' && typeof valB === 'number') {
        return sortOrder === 'asc' ? valA - valB : valB - valA;
      }
      return sortOrder === 'asc'
        ? String(valA).localeCompare(String(valB))
        : String(valB).localeCompare(String(valA));
    });

  const totalOutstanding = customers.reduce((sum, c) => sum + c.outstandingBalanceKes, 0);
  const totalInvoiced = customers.reduce((sum, c) => sum + c.totalRevenueKes, 0);
  const activeCount = customers.filter((c) => c.status === 'ACTIVE').length;
  const debtorCount = customers.filter((c) => c.outstandingBalanceKes > 0).length;

  const kpiCards = [
    {
      label: 'Registered Accounts',
      value: customers.length,
      subtitle: `${activeCount} active · ${debtorCount} with debt`,
      icon: <Users size={14} />,
      iconColor: '#1B2436',
    },
    {
      label: 'All-Time Realized Invoicing',
      value: formatKES(totalInvoiced),
      subtitle: 'Posted to General Ledger',
      icon: <DollarSign size={14} />,
      iconColor: '#E03616',
    },
    {
      label: 'Debtor Receivables Outstanding',
      value: formatKES(totalOutstanding),
      subtitle: 'Active Accounts Receivable balance',
      icon: <ShieldCheck size={14} />,
      iconColor: '#E03616',
    },
  ];

  const columns: Column<CustomerRecord>[] = [
    {
      key: 'customerCode',
      header: 'Code',
      accessor: 'customerCode',
      width: '100px',
      sortable: true,
      render: (value) => <span className="font-mono text-[#54657E] font-medium">{String(value || 'CUST-000')}</span>,
    },
    {
      key: 'name',
      header: 'Customer Account',
      accessor: (cust) => (
        <div className="min-w-0">
          <div className="font-bold text-[#0F172A] group-hover:text-[#E03616] transition-colors truncate">
            {cust.name}
          </div>
          <div className="text-[11px] text-[#64748B] flex items-center gap-2 mt-0.5">
            <span>{cust.email}</span>
            {deals.filter((d) => d.customerId === cust.id).length > 0 && (
              <span className="text-[#1B2436] font-semibold">
                · {deals.filter((d) => d.customerId === cust.id).length} active deal{deals.filter((d) => d.customerId === cust.id).length > 1 ? 's' : ''}
              </span>
            )}
          </div>
        </div>
      ),
      sortable: true,
      minWidth: '250px',
    },
    {
      key: 'kraPin',
      header: 'KRA PIN',
      accessor: 'kraPin',
      width: '140px',
      render: (value) => <span className="font-mono text-[#E03616] font-bold">{String(value)}</span>,
    },
    {
      key: 'city',
      header: 'City / Hub',
      accessor: (cust) => <span className="text-[#54657E]">{cust.city}, Kenya</span>,
      width: '140px',
    },
    {
      key: 'totalRevenueKes',
      header: 'Total Invoiced',
      accessor: 'totalRevenueKes',
      width: '160px',
      align: 'right',
      sortable: true,
      render: (value) => <span className="font-mono tabular-nums font-semibold text-[#0F172A]">{formatKES(value as number)}</span>,
    },
    {
      key: 'outstandingBalanceKes',
      header: 'Debtor Balance',
      accessor: 'outstandingBalanceKes',
      width: '160px',
      align: 'right',
      sortable: true,
      render: (value) => (
        <span className={`font-mono tabular-nums font-bold ${(value as number) > 0 ? 'text-[#E03616]' : 'text-emerald-700'}`}>
          {formatKES(value as number)}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      accessor: 'status',
      width: '100px',
      align: 'center',
      render: (value) => (
        <Badge variant={value === 'ACTIVE' ? 'success' : 'neutral'} className="text-[10px]">
          {String(value)}
        </Badge>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      accessor: () => null,
      width: '140px',
      align: 'center',
      render: (_, cust) => (
        <div className="flex items-center justify-center gap-1" onClick={(e) => e.stopPropagation()}>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setActiveCustomer(cust)}
            className="text-xs h-7 px-2"
          >
            Profile
          </Button>
          <Button
            variant="primary"
            size="sm"
            onClick={() => setDealModalCustomer(cust)}
            className="text-xs h-7 px-2"
          >
            + Deal
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      {/* Top Controls Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 bg-white p-3 rounded-xl border border-[#D8E2EC] shadow-xs">
        <div className="flex items-center gap-2 flex-1 max-w-md">
          <Input
            type="text"
            placeholder="Search by customer name, code (CUST-...), KRA PIN, city..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            leftIcon={<Search size={14} />}
            className="w-full"
          />
        </div>

        <div className="flex items-center gap-2">
          {/* Status Filter */}
          <Select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as any)}
            options={[
              { value: 'ALL', label: 'All Statuses' },
              { value: 'ACTIVE', label: 'Active Accounts' },
              { value: 'HAS_DEBT', label: 'Debtors with Outstanding Balance' },
              { value: 'INACTIVE', label: 'Inactive Accounts' },
            ]}
            className="w-48"
          />

          <Button
            variant="primary"
            size="sm"
            onClick={() => setIsCreateModalOpen(true)}
            className="flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap"
          >
            <Plus size={14} /> Add Customer
          </Button>
        </div>
      </div>

      {/* Directory Metrics Strip */}
      <KPICardGrid cards={kpiCards} columns={3} gap={3} />

      {/* Customers Data Table */}
      <Table
        columns={columns}
        data={filtered}
        keyAccessor={(cust) => cust.id}
        isLoading={false}
        emptyMessage="No customers found matching your search and filters."
        onRowClick={(cust) => setActiveCustomer(cust)}
        sortColumn={sortField}
        sortDirection={sortOrder}
        onSort={(column: string) => handleSort(column as SortField)}
        showBorders={true}
        stickyHeader={true}
        maxHeight="600px"
        rowClassName={(cust) => `hover:bg-[#F8FAFC] transition-colors cursor-pointer group ${cust.status === 'INACTIVE' ? 'opacity-60' : ''}`}
      />

      {/* Create Customer Modal */}
      <CreateCustomerModal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        onCreateCustomer={onCreateCustomer}
      />

      {/* Customer 5-Tab Detail Profile Drawer */}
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

      {/* Quick Deal Creation for Customer */}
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

      {/* Quick Task Creation for Customer */}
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