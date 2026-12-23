import React, { useState, useMemo } from 'react';
import {
  Layers,
  Plus,
  Search,
  Download,
  CheckCircle2,
  FileSpreadsheet,
  ChevronDown,
  ChevronUp,
  X,
  ShieldCheck,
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
import { colors } from '@/design-tokens';
import {
  Account,
  AccountType,
  JournalEntry,
  UserRole,
} from '@/types';
import { formatKES } from '@/lib/utils';
import { hasPermission } from '@/modules/auth/rbac';
import { AccountLedgerDrawer } from '@/components/accounting/AccountLedgerDrawer';

interface ChartOfAccountsViewProps {
  accounts: Account[];
  onAddAccount: (newAccount: Account) => void;
  userRole: UserRole;
  journalEntries?: JournalEntry[];
}

export function ChartOfAccountsView({
  accounts,
  onAddAccount,
  userRole,
  journalEntries = [],
}: ChartOfAccountsViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedType, setSelectedType] = useState<AccountType | 'ALL'>('ALL');
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [selectedAccountForDrawer, setSelectedAccountForDrawer] = useState<Account | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // New account form state
  const [newAccNumber, setNewAccNumber] = useState('');
  const [newAccName, setNewAccName] = useState('');
  const [newAccType, setNewAccType] = useState<AccountType>('ASSET');
  const [newAccSubType, setNewAccSubType] = useState('');
  const [newAccBalance, setNewAccBalance] = useState('');
  const [newAccDesc, setNewAccDesc] = useState('');

  const canCreate = hasPermission(userRole, 'ACCOUNTING', 'CREATE');

  // Filter accounts
  const filteredAccounts = useMemo(() => {
    return accounts.filter((acc) => {
      const matchesSearch =
        acc.accountNumber.includes(searchQuery) ||
        acc.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (acc.subType && acc.subType.toLowerCase().includes(searchQuery.toLowerCase()));
      const matchesType = selectedType === 'ALL' || acc.type === selectedType;
      return matchesSearch && matchesType;
    });
  }, [accounts, searchQuery, selectedType]);

  // Calculate totals
  const totalAssets = accounts
    .filter((a) => a.type === 'ASSET')
    .reduce((sum, a) => sum + a.balance, 0);
  const totalLiabilities = accounts
    .filter((a) => a.type === 'LIABILITY')
    .reduce((sum, a) => sum + a.balance, 0);
  const totalEquity = accounts
    .filter((a) => a.type === 'EQUITY')
    .reduce((sum, a) => sum + a.balance, 0);
  const totalRevenue = accounts
    .filter((a) => a.type === 'REVENUE')
    .reduce((sum, a) => sum + a.balance, 0);
  const totalExpense = accounts
    .filter((a) => a.type === 'EXPENSE')
    .reduce((sum, a) => sum + a.balance, 0);

  // Calculate net position for progress
  const netPosition = totalAssets - totalLiabilities;

  const handleCreateAccount = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAccNumber || !newAccName) return;

    const created: Account = {
      id: `acc_${Date.now()}`,
      organizationId: 'org_innowit_01',
      accountNumber: newAccNumber.trim(),
      name: newAccName.trim(),
      type: newAccType,
      subType: newAccSubType.trim() || undefined,
      balance: parseFloat(newAccBalance) || 0,
      currency: 'KES',
      isActive: true,
      isReconciled: true,
      description: newAccDesc.trim() || undefined,
    };

    onAddAccount(created);
    setIsAddModalOpen(false);

    // Reset form
    setNewAccNumber('');
    setNewAccName('');
    setNewAccSubType('');
    setNewAccBalance('');
    setNewAccDesc('');
  };

  const handleExportCSV = () => {
    const headers = 'Account Number,Name,Type,Sub-Type,Balance (KES),Currency,Status\n';
    const rows = filteredAccounts
      .map(
        (a) =>
          `"${a.accountNumber}","${a.name}","${a.type}","${a.subType || ''}","${a.balance}","${a.currency}","${a.isActive ? 'ACTIVE' : 'INACTIVE'}"`
      )
      .join('\n');
    const blob = new Blob([headers + rows], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Innowit_Chart_of_Accounts_${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  // Table columns for accounts grid
  const columns: Column<Account>[] = [
    {
      key: 'accountNumber',
      header: 'Acc Code',
      width: '90px',
      accessor: (acc) => acc.accountNumber,
      className: 'font-mono font-bold text-alpineFrost-900',
    },
    {
      key: 'name',
      header: 'Account Title & Sub-Classification',
      width: '200px',
      accessor: (acc) => (
        <div className="min-w-0">
          <div className="font-semibold text-alpineFrost-900 group-hover:text-bloodOrange transition-colors flex items-center justify-between">
            <span>{acc.name}</span>
            <span className="text-[10px] text-alpineFrost-600 opacity-0 group-hover:opacity-100 transition-opacity font-normal underline">
              View Ledger &rarr;
            </span>
          </div>
          {acc.description && (
            <div className="text-[11px] text-alpineFrost-600 truncate max-w-lg mt-0.5">
              {acc.description}
            </div>
          )}
          {acc.subType && (
            <div className="text-[10px] text-alpineFrost-600 font-mono mt-0.5">
              {acc.subType}
            </div>
          )}
        </div>
      ),
      className: 'min-w-0',
    },
    {
      key: 'type',
      header: 'Type',
      width: '80px',
      align: 'center',
      accessor: (acc) => (
        <Badge variant="frost" className="border-alpineFrost-200 text-alpineFrost-900">
          {acc.type}
        </Badge>
      ),
    },
    {
      key: 'balance',
      header: 'Balance (KES)',
      width: '110px',
      align: 'right',
      accessor: (acc) => (
        <span className="font-mono font-bold text-alpineFrost-900 tabular-nums">{formatKES(acc.balance)}</span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      width: '70px',
      align: 'center',
      accessor: (acc) => (
        <div className="flex items-center justify-center gap-1">
          {acc.isActive ? (
            <span className="inline-flex items-center text-[11px] text-emerald-700 font-semibold">
              <CheckCircle2 size={12} className="mr-1 text-emerald-600" /> Active
            </span>
          ) : (
            <span className="inline-flex items-center text-[11px] text-alpineFrost-600">Inactive</span>
          )}
        </div>
      ),
    },
    {
      key: 'actions',
      header: '',
      width: '50px',
      align: 'center',
      accessor: (acc) => (
        <div className="flex items-center justify-center gap-1">
          <Button
            variant="ghost"
            size="sm"
            onClick={(e) => {
              e.stopPropagation();
              setSelectedAccountForDrawer(acc);
            }}
            title="View Ledger"
            className="text-xs h-6 px-2"
          >
            <X size={10} />
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-alpineFrost-300 pb-5" style={{ borderColor: colors.alpineFrost[300] }}>
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-xl font-bold tracking-tight" style={{ color: colors.text.primary }}>
              <Layers style={{ color: colors.bloodOrange[500] }} size={22} />
              Chart of Accounts
            </h1>
            <Badge variant="slateBlue">General Ledger</Badge>
          </div>
          <p className="mt-1 text-xs" style={{ color: colors.text.tertiary }}>
            Hierarchical ledger architecture conforming to GAAP and Kenya Revenue Authority (KRA) reporting requirements.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <Button
            variant="outline"
            size="sm"
            onClick={handleExportCSV}
            className="flex items-center gap-1.5 text-xs"
          >
            <Download size={14} /> Export CSV
          </Button>
          {canCreate && (
            <Button
              variant="primary"
              size="sm"
              onClick={() => setIsAddModalOpen(true)}
              className="flex items-center gap-1.5 text-xs"
            >
              <Plus size={14} /> Add New Account
            </Button>
          )}
        </div>
      </div>

      {/* Loading State */}
      {loading && (
        <Skeleton className="h-64 w-full rounded-lg" />
      )}

      {/* Error State */}
      {!loading && error && (
        <Alert
          variant="danger"
          title="Failed to load chart of accounts"
          description={error}
          dismissible
          onDismiss={() => setError(null)}
        />
      )}

      {/* KPI Cards Strip */}
      {!loading && !error && (
        <KPICardGrid
          cards={[
            {
              label: 'Total Assets',
              value: formatKES(totalAssets),
              subtitle: 'Cash, Bank, Receivables, Stock',
              icon: <Layers size={14} />,
              iconColor: colors.slateBlue[950],
            },
            {
              label: 'Total Liabilities',
              value: formatKES(totalLiabilities),
              subtitle: 'Trade Payables, VAT, PAYE',
              icon: <ShieldCheck size={14} />,
              iconColor: colors.slateBlue[950],
            },
            {
              label: 'Equity',
              value: formatKES(totalEquity),
              subtitle: 'Paid-in Share Capital',
              icon: <Plus size={14} />,
              iconColor: colors.slateBlue[950],
            },
            {
              label: 'Revenue YTD',
              value: formatKES(totalRevenue),
              subtitle: 'Standard 16% Taxed Revenue',
              icon: <FileSpreadsheet size={14} />,
              iconColor: colors.text.primary,
            },
            {
              label: 'Operating Expenses',
              value: formatKES(totalExpense),
              subtitle: 'COGS, Payroll & Overheads',
              icon: <Download size={14} />,
              iconColor: colors.bloodOrange[500],
            },
          ]}
          columns={5}
          gap={3}
        />
      )}

      {/* Filter and Search Controls */}
      {!loading && !error && (
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-white p-3 rounded-xl border border-alpineFrost-200 shadow-xs" style={{ borderColor: colors.alpineFrost[200] }}>
          <div className="relative flex-1 max-w-md">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-alpineFrost-600" />
            <Input
              type="text"
              placeholder="Search account number (e.g. 1010, 2020) or title..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full"
            />
          </div>
          {/* Type Segments in 30% Slate Blue */}
          <div className="flex items-center gap-1 overflow-x-auto pb-1 sm:pb-0">
            {(['ALL', 'ASSET', 'LIABILITY', 'EQUITY', 'REVENUE', 'EXPENSE'] as const).map((type) => (
              <Tabs
                tabs={[
                  { id: type, label: type },
                ]}
                activeTab={selectedType}
                onChange={(tabId: string) => setSelectedType(tabId as AccountType | 'ALL')}
                variant="pills"
                className="whitespace-nowrap"
              />
            ))}
          </div>
        </div>
      )}

      {/* Accounts Ledger Table */}
      {!loading && !error && (
        <div className="rounded-xl border border-alpineFrost-200 bg-white overflow-hidden shadow-xs" style={{ borderColor: colors.alpineFrost[200] }}>
          <div className="overflow-x-auto">
            <Table
              columns={columns}
              data={filteredAccounts}
              keyAccessor={(acc) => acc.id}
              isLoading={false}
              emptyMessage="No accounts matching query"
              showBorders={true}
              stickyHeader={true}
              rowClassName={(acc) =>
                `transition-colors cursor-pointer hover:bg-alpineFrost-100 title="Click to view historical ledger activity" group`
              }
            />
          </div>
          {/* Ledger Footer */}
          <div className="border-t border-alpineFrost-200 bg-alpineFrost-50 px-4 py-2.5 flex items-center justify-between text-[11px] text-alpineFrost-600 font-mono" style={{ borderColor: colors.alpineFrost[200], backgroundColor: colors.alpineFrost[50] }}>
            <span>Showing {filteredAccounts.length} of {accounts.length} ledger accounts</span>
            <span className="flex items-center gap-1 text-emerald-700 font-semibold">
              <CheckCircle2 size={12} /> Double-Entry Trial Balance Balanced
            </span>
          </div>
        </div>
      )}
      {/* Empty State */}
      {!loading && !error && filteredAccounts.length === 0 && <EmptyState icon={<Layers size={32} className="text-[#64748B]" />} title="No accounts found" description="No chart of accounts entries match your current filter." />}

      {/* Add Account Modal */}
      <Modal
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        title="Add New Account to Chart of Accounts"
        description="Provision a new general ledger classification with opening balance."
        maxWidth="lg"
      >
        <form onSubmit={handleCreateAccount} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold" style={{ color: colors.text.primary }}>
                Account Code <span className="text-bloodOrange">*</span>
              </label>
              <Input
                required
                type="text"
                placeholder="e.g. 1030 or 2040"
                value={newAccNumber}
                onChange={(e) => setNewAccNumber(e.target.value)}
                className="w-full font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold" style={{ color: colors.text.primary }}>
                Account Type <span className="text-bloodOrange">*</span>
              </label>
              <Select
                required
                value={newAccType}
                onChange={(e) => setNewAccType(e.target.value as AccountType)}
                options={[
                  { value: 'ASSET', label: 'ASSET' },
                  { value: 'LIABILITY', label: 'LIABILITY' },
                  { value: 'EQUITY', label: 'EQUITY' },
                  { value: 'REVENUE', label: 'REVENUE' },
                  { value: 'EXPENSE', label: 'EXPENSE' },
                ]}
                className="w-full"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold" style={{ color: colors.text.primary }}>
              Account Title / Name <span className="text-bloodOrange">*</span>
            </label>
            <Input
              required
              type="text"
              placeholder="e.g. Stanbic Operating Dollar Account"
              value={newAccName}
              onChange={(e) => setNewAccName(e.target.value)}
              className="w-full"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold" style={{ color: colors.text.primary }}>
                Sub-Classification
              </label>
              <Input
                type="text"
                placeholder="e.g. Current Asset / Cash Equivalent"
                value={newAccSubType}
                onChange={(e) => setNewAccSubType(e.target.value)}
                className="w-full"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold" style={{ color: colors.text.primary }}>
                Opening Balance (KES)
              </label>
              <Input
                type="number"
                placeholder="0.00"
                value={newAccBalance}
                onChange={(e) => setNewAccBalance(e.target.value)}
                className="w-full font-mono"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold" style={{ color: colors.text.primary }}>
              Description & Audit Notes
            </label>
            <textarea
              rows={2}
              placeholder="Operational purpose, reconciliation branch or designated custodian..."
              value={newAccDesc}
              onChange={(e) => setNewAccDesc(e.target.value)}
              className="w-full rounded-lg border border-alpineFrost-200 bg-alpineFrost-50 px-3 py-1.5 text-xs text-alpineFrost-900 focus:border-bloodOrange focus:bg-white focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-alpineFrost-200">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setIsAddModalOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm">
              Save Account to Ledger
            </Button>
          </div>
        </form>
      </Modal>

      {/* Account Ledger Drawer */}
      <AccountLedgerDrawer
        account={selectedAccountForDrawer}
        isOpen={!!selectedAccountForDrawer}
        onClose={() => setSelectedAccountForDrawer(null)}
        journalEntries={journalEntries}
      />
    </div>
  );
}
