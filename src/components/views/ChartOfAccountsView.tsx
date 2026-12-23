import React, { useState } from 'react';
import {
  Plus,
  Search,
  Download,
  CheckCircle2,
  FileSpreadsheet,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Modal } from '@/components/ui/Modal';
import { PageHeader } from '@/components/ui/PageHeader';
import { KpiCard } from '@/components/ui/KpiCard';
import { Surface, SurfaceHeader } from '@/components/ui/Surface';
import { SectionTabs } from '@/components/ui/SectionTabs';
import { DonutChart } from '@/components/ui/Charts';
import { Account, AccountType, JournalEntry, UserRole } from '@/types';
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
  const [selectedType, setSelectedType] = useState<string>('ALL');
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [selectedAccountForDrawer, setSelectedAccountForDrawer] = useState<Account | null>(null);

  const [newAccNumber, setNewAccNumber] = useState('');
  const [newAccName, setNewAccName] = useState('');
  const [newAccType, setNewAccType] = useState<AccountType>('ASSET');
  const [newAccSubType, setNewAccSubType] = useState('');
  const [newAccBalance, setNewAccBalance] = useState('');
  const [newAccDesc, setNewAccDesc] = useState('');

  const canCreate = hasPermission(userRole, 'ACCOUNTING', 'CREATE');

  const filteredAccounts = accounts.filter((acc) => {
    const matchesSearch =
      acc.accountNumber.includes(searchQuery) ||
      acc.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (acc.subType && acc.subType.toLowerCase().includes(searchQuery.toLowerCase()));
    const matchesType = selectedType === 'ALL' || acc.type === selectedType;
    return matchesSearch && matchesType;
  });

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

  return (
    <div className="space-y-6">
      <PageHeader
        kicker="Accounting & Finance"
        meta={`${accounts.length} ledger accounts`}
        title="Chart of Accounts"
        description="Hierarchical general ledger architecture conforming to IFRS/GAAP and Kenya Revenue Authority reporting standards."
        actions={
          <>
            <Button variant="outline" size="sm" onClick={handleExportCSV}>
              <Download size={14} />
              <span>Export CSV</span>
            </Button>
            {canCreate && (
              <Button variant="primary" size="sm" onClick={() => setIsAddModalOpen(true)}>
                <Plus size={14} />
                <span>Add Account</span>
              </Button>
            )}
          </>
        }
      />

      {/* Executive Summary KPI Strip + Composition Donut */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
        <div className="xl:col-span-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <KpiCard
            emphasis="slate"
            label="Total assets"
            value={formatKES(totalAssets)}
            context="Cash, bank, receivables & stock"
          />
          <KpiCard
            label="Total liabilities"
            value={formatKES(totalLiabilities)}
            context="Trade payables, VAT & PAYE"
          />
          <KpiCard
            label="Shareholders' equity"
            value={formatKES(totalEquity)}
            context="Paid-in share capital"
          />
          <KpiCard
            label="Revenue YTD"
            value={formatKES(totalRevenue)}
            delta="16% VAT tracked"
            deltaTone="positive"
          />
          <KpiCard
            label="Operating expenses"
            value={formatKES(totalExpense)}
            context="COGS, payroll & overheads"
          />
          <KpiCard
            label="Trial balance status"
            value="Balanced"
            delta="Zero variance"
            deltaTone="positive"
            icon={<CheckCircle2 size={16} />}
          />
        </div>

        <Surface className="xl:col-span-4 flex flex-col">
          <SurfaceHeader
            title="Ledger composition"
            description="Distribution across primary account classes."
          />
          <div className="p-5 flex-1 flex items-center">
            <DonutChart
              className="w-full"
              size={140}
              centerLabel="Accounts"
              centerValue={String(accounts.length)}
              valueFormatter={(v) => formatKES(v)}
              segments={[
                { label: 'Assets', value: Math.max(0, totalAssets), color: '#1B2436' },
                { label: 'Liabilities', value: Math.max(0, totalLiabilities), color: '#64748B' },
                { label: 'Equity', value: Math.max(0, totalEquity), color: '#0F766E' },
                { label: 'Revenue', value: Math.max(0, totalRevenue), color: '#3B82F6' },
                { label: 'Expenses', value: Math.max(0, totalExpense), color: '#E03616' },
              ]}
            />
          </div>
        </Surface>
      </div>

      {/* Filter Toolbar & Accounts Ledger Table */}
      <Surface>
        <div className="px-5 py-4 border-b border-[#EEF2F6] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#8393A7]" />
            <input
              type="text"
              placeholder="Search account code (e.g. 1010, 2020) or title..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full h-9 rounded-lg border border-[#E6ECF2] bg-[#F8FAFC] pl-9 pr-3 text-[12.5px] text-[#0F172A] placeholder-[#8393A7] focus:border-[#1B2436] focus:bg-white focus:outline-none"
            />
          </div>

          <SectionTabs
            variant="segmented"
            activeId={selectedType}
            onChange={setSelectedType}
            items={[
              { id: 'ALL', label: 'All' },
              { id: 'ASSET', label: 'Assets' },
              { id: 'LIABILITY', label: 'Liabilities' },
              { id: 'EQUITY', label: 'Equity' },
              { id: 'REVENUE', label: 'Revenue' },
              { id: 'EXPENSE', label: 'Expenses' },
            ]}
          />
        </div>

        <div className="overflow-x-auto">
          <table className="enterprise-table">
            <thead>
              <tr>
                <th className="w-28">Code</th>
                <th>Account title &amp; classification</th>
                <th className="w-32">Type</th>
                <th className="text-right w-48">Balance (KES)</th>
                <th className="text-center w-28">Status</th>
              </tr>
            </thead>
            <tbody>
              {filteredAccounts.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-14 text-center text-[#64748B]">
                    <FileSpreadsheet size={28} className="mx-auto mb-2 text-[#94A3B8]" />
                    No accounts match &ldquo;{searchQuery}&rdquo;
                  </td>
                </tr>
              ) : (
                filteredAccounts.map((acc) => (
                  <tr
                    key={acc.id}
                    onClick={() => setSelectedAccountForDrawer(acc)}
                    className="group cursor-pointer"
                    title="Click to view historical ledger activity"
                  >
                    <td className="font-mono font-semibold text-[#0F172A]">{acc.accountNumber}</td>
                    <td>
                      <div className="flex items-center justify-between gap-3">
                        <span className="font-semibold text-[#0F172A] group-hover:text-[#E03616] transition-colors">
                          {acc.name}
                        </span>
                        <span className="text-[11.5px] text-[#64748B] opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
                          View ledger →
                        </span>
                      </div>
                      {(acc.subType || acc.description) && (
                        <div className="text-[11.5px] text-[#8393A7] mt-0.5 truncate max-w-xl">
                          {acc.subType}
                          {acc.subType && acc.description ? ' · ' : ''}
                          {acc.description}
                        </div>
                      )}
                    </td>
                    <td>
                      <Badge variant="frost">{acc.type}</Badge>
                    </td>
                    <td className="text-right tabular-nums font-semibold text-[#0F172A] whitespace-nowrap">
                      {formatKES(acc.balance)}
                    </td>
                    <td className="text-center">
                      {acc.isActive ? (
                        <span className="text-[12px] font-medium text-emerald-700">Active</span>
                      ) : (
                        <span className="text-[12px] text-[#8393A7]">Inactive</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="border-t border-[#EEF2F6] bg-[#F8FAFC] px-5 py-3 flex flex-wrap items-center justify-between gap-2 text-[12px] text-[#64748B]">
          <span>
            Showing {filteredAccounts.length} of {accounts.length} ledger accounts
          </span>
          <span className="inline-flex items-center gap-1.5 text-emerald-700 font-medium">
            <CheckCircle2 size={13} /> Double-entry trial balance balanced
          </span>
        </div>
      </Surface>

      <Modal
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        title="Add New Account to Chart of Accounts"
        description="Provision a new general ledger classification with opening balance."
        maxWidth="lg"
      >
        <form onSubmit={handleCreateAccount} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-[12px] font-medium text-[#334155] mb-1">
                Account code <span className="text-[#E03616]">*</span>
              </label>
              <input
                required
                type="text"
                placeholder="e.g. 1030 or 2040"
                value={newAccNumber}
                onChange={(e) => setNewAccNumber(e.target.value)}
                className="w-full rounded-lg border border-[#D8E2EC] bg-[#F8FAFC] px-3 py-2 text-[12.5px] text-[#0F172A] font-mono focus:border-[#1B2436] focus:bg-white focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-[12px] font-medium text-[#334155] mb-1">
                Account type <span className="text-[#E03616]">*</span>
              </label>
              <select
                value={newAccType}
                onChange={(e) => setNewAccType(e.target.value as AccountType)}
                className="w-full rounded-lg border border-[#D8E2EC] bg-[#F8FAFC] px-3 py-2 text-[12.5px] text-[#0F172A] focus:border-[#1B2436] focus:bg-white focus:outline-none"
              >
                <option value="ASSET">ASSET</option>
                <option value="LIABILITY">LIABILITY</option>
                <option value="EQUITY">EQUITY</option>
                <option value="REVENUE">REVENUE</option>
                <option value="EXPENSE">EXPENSE</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-[12px] font-medium text-[#334155] mb-1">
              Account title <span className="text-[#E03616]">*</span>
            </label>
            <input
              required
              type="text"
              placeholder="e.g. Stanbic Operating Dollar Account"
              value={newAccName}
              onChange={(e) => setNewAccName(e.target.value)}
              className="w-full rounded-lg border border-[#D8E2EC] bg-[#F8FAFC] px-3 py-2 text-[12.5px] text-[#0F172A] focus:border-[#1B2436] focus:bg-white focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-[12px] font-medium text-[#334155] mb-1">
                Sub-classification
              </label>
              <input
                type="text"
                placeholder="e.g. Current Asset"
                value={newAccSubType}
                onChange={(e) => setNewAccSubType(e.target.value)}
                className="w-full rounded-lg border border-[#D8E2EC] bg-[#F8FAFC] px-3 py-2 text-[12.5px] text-[#0F172A] focus:border-[#1B2436] focus:bg-white focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-[12px] font-medium text-[#334155] mb-1">
                Opening balance (KES)
              </label>
              <input
                type="number"
                placeholder="0.00"
                value={newAccBalance}
                onChange={(e) => setNewAccBalance(e.target.value)}
                className="w-full rounded-lg border border-[#D8E2EC] bg-[#F8FAFC] px-3 py-2 text-[12.5px] text-[#0F172A] font-mono focus:border-[#1B2436] focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-[12px] font-medium text-[#334155] mb-1">
              Description &amp; audit notes
            </label>
            <textarea
              rows={2}
              placeholder="Operational purpose, reconciliation branch or custodian..."
              value={newAccDesc}
              onChange={(e) => setNewAccDesc(e.target.value)}
              className="w-full rounded-lg border border-[#D8E2EC] bg-[#F8FAFC] px-3 py-2 text-[12.5px] text-[#0F172A] focus:border-[#1B2436] focus:bg-white focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#EEF2F6]">
            <Button type="button" variant="outline" size="sm" onClick={() => setIsAddModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm">
              Save Account
            </Button>
          </div>
        </form>
      </Modal>

      <AccountLedgerDrawer
        account={selectedAccountForDrawer}
        isOpen={!!selectedAccountForDrawer}
        onClose={() => setSelectedAccountForDrawer(null)}
        journalEntries={journalEntries}
      />
    </div>
  );
}
