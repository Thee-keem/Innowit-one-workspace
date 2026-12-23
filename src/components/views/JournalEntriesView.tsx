import React, { useState } from 'react';
import {
  Plus,
  CheckCircle2,
  AlertTriangle,
  ShieldCheck,
  RotateCcw,
  Search,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Modal } from '@/components/ui/Modal';
import { PageHeader } from '@/components/ui/PageHeader';
import { Surface } from '@/components/ui/Surface';
import { SectionTabs } from '@/components/ui/SectionTabs';
import { JournalEntry, JournalLine, Account, UserRole } from '@/types';
import { formatKES, formatDate } from '@/lib/utils';
import { hasPermission } from '@/modules/auth/rbac';

interface JournalEntriesViewProps {
  entries: JournalEntry[];
  accounts: Account[];
  onAddEntry: (newEntry: JournalEntry) => void;
  onReverseEntry?: (originalEntryId: string, reversingEntry: JournalEntry) => void;
  userRole: UserRole;
  userFullName: string;
}

export function JournalEntriesView({
  entries,
  accounts,
  onAddEntry,
  onReverseEntry,
  userRole,
  userFullName,
}: JournalEntriesViewProps) {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedEntry, setSelectedEntry] = useState<JournalEntry | null>(entries[0] || null);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'POSTED' | 'DRAFT' | 'REVERSED'>('ALL');

  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [reference, setReference] = useState('');
  const [memo, setMemo] = useState('');
  const [lines, setLines] = useState<
    { accountId: string; description: string; debit: number; credit: number }[]
  >([
    { accountId: accounts[0]?.id || '', description: '', debit: 0, credit: 0 },
    { accountId: accounts[1]?.id || '', description: '', debit: 0, credit: 0 },
  ]);

  const canPostGL = hasPermission(userRole, 'ACCOUNTING', 'POST_GL');

  const totalDebit = lines.reduce((sum, l) => sum + (Number(l.debit) || 0), 0);
  const totalCredit = lines.reduce((sum, l) => sum + (Number(l.credit) || 0), 0);
  const isBalanced = totalDebit > 0 && Math.abs(totalDebit - totalCredit) < 0.01;

  const handleAddLine = () => {
    setLines([...lines, { accountId: accounts[0]?.id || '', description: '', debit: 0, credit: 0 }]);
  };

  const handleLineChange = (index: number, field: string, value: string | number) => {
    const updated = [...lines];
    updated[index] = { ...updated[index], [field]: value };
    setLines(updated);
  };

  const handleRemoveLine = (index: number) => {
    if (lines.length <= 2) return;
    setLines(lines.filter((_, i) => i !== index));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isBalanced) return;

    const populatedLines: JournalLine[] = lines.map((l, idx) => {
      const acc = accounts.find((a) => a.id === l.accountId);
      return {
        id: `jel_${Date.now()}_${idx}`,
        accountId: l.accountId,
        accountNumber: acc?.accountNumber || '0000',
        accountName: acc?.name || 'General Account',
        description: l.description || memo,
        debit: Number(l.debit) || 0,
        credit: Number(l.credit) || 0,
      };
    });

    const newEntry: JournalEntry = {
      id: `je_${Date.now()}`,
      entryNumber: `JE-2026-${String(entries.length + 42).padStart(4, '0')}`,
      date,
      reference: reference || 'GL-MANUAL',
      memo,
      postedBy: `${userFullName} (${userRole})`,
      status: canPostGL ? 'POSTED' : 'DRAFT',
      lines: populatedLines,
      totalDebit,
      totalCredit,
    };

    onAddEntry(newEntry);
    setSelectedEntry(newEntry);
    setIsModalOpen(false);
    setReference('');
    setMemo('');
    setLines([
      { accountId: accounts[0]?.id || '', description: '', debit: 0, credit: 0 },
      { accountId: accounts[1]?.id || '', description: '', debit: 0, credit: 0 },
    ]);
  };

  const handleCreateReversal = (entry: JournalEntry) => {
    if (entry.isReversed) return;

    const revLines: JournalLine[] = entry.lines.map((l, idx) => ({
      id: `jel_rev_${Date.now()}_${idx}`,
      accountId: l.accountId,
      accountNumber: l.accountNumber,
      accountName: l.accountName,
      description: `Reversal: ${l.description || entry.memo}`,
      debit: l.credit,
      credit: l.debit,
    }));

    const reversingSeq = `JE-2026-${String(entries.length + 43).padStart(4, '0')}`;
    const reversingEntry: JournalEntry = {
      id: `je_${Date.now()}`,
      entryNumber: reversingSeq,
      date: new Date().toISOString().slice(0, 10),
      reference: `REV-${entry.entryNumber}`,
      memo: `Reversing Entry for ${entry.entryNumber}: ${entry.memo}`,
      postedBy: `${userFullName} (${userRole})`,
      status: 'POSTED',
      lines: revLines,
      totalDebit: entry.totalCredit,
      totalCredit: entry.totalDebit,
      isReversed: false,
      reversalEntryId: entry.id,
      sourceModule: 'GENERAL_LEDGER_REVERSAL',
      sourceId: entry.id,
    };

    if (onReverseEntry) {
      onReverseEntry(entry.id, reversingEntry);
    } else {
      onAddEntry(reversingEntry);
    }
    setSelectedEntry(reversingEntry);
  };

  const filteredEntries = entries.filter((e) => {
    const matchesSearch =
      e.entryNumber.toLowerCase().includes(searchQuery.toLowerCase()) ||
      e.memo.toLowerCase().includes(searchQuery.toLowerCase()) ||
      e.reference.toLowerCase().includes(searchQuery.toLowerCase());

    if (statusFilter === 'POSTED') return matchesSearch && e.status === 'POSTED' && !e.isReversed;
    if (statusFilter === 'DRAFT') return matchesSearch && e.status === 'DRAFT';
    if (statusFilter === 'REVERSED') return matchesSearch && e.isReversed;
    return matchesSearch;
  });

  return (
    <div className="space-y-6">
      <PageHeader
        kicker="Accounting & Finance"
        meta={`${entries.length} vouchers`}
        title="Journal Entries"
        description="Immutable double-entry debits and credits ledger with atomic balancing and reversing entry audit lineage."
        actions={
          <Button variant="primary" size="sm" onClick={() => setIsModalOpen(true)}>
            <Plus size={14} />
            <span>New Journal Entry</span>
          </Button>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <Surface className="lg:col-span-5">
          <div className="p-4 border-b border-[#EEF2F6] space-y-3">
            <div className="relative">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#8393A7]" />
              <input
                type="text"
                placeholder="Search entry #, reference, or memo..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full h-9 rounded-lg border border-[#E6ECF2] bg-[#F8FAFC] pl-9 pr-3 text-[12.5px] text-[#0F172A] placeholder-[#8393A7] focus:border-[#1B2436] focus:bg-white focus:outline-none"
              />
            </div>

            <SectionTabs
              variant="segmented"
              activeId={statusFilter}
              onChange={setStatusFilter}
              className="w-full"
              items={[
                { id: 'ALL', label: 'All' },
                { id: 'POSTED', label: 'Posted' },
                { id: 'DRAFT', label: 'Draft' },
                { id: 'REVERSED', label: 'Reversed' },
              ]}
            />
          </div>

          <div className="divide-y divide-[#F1F5F9] max-h-[620px] overflow-y-auto">
            {filteredEntries.length === 0 ? (
              <div className="py-14 text-center text-[12.5px] text-[#64748B]">
                No journal vouchers match your filter.
              </div>
            ) : (
              filteredEntries.map((entry) => {
                const isSelected = selectedEntry?.id === entry.id;
                return (
                  <button
                    key={entry.id}
                    type="button"
                    onClick={() => setSelectedEntry(entry)}
                    className={`w-full px-4 py-3.5 text-left transition-colors cursor-pointer ${
                      isSelected ? 'bg-[#EDF2F7]/80' : 'hover:bg-[#F8FAFC]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={`font-mono font-semibold text-[12.5px] ${
                            isSelected ? 'text-[#E03616]' : 'text-[#0F172A]'
                          }`}
                        >
                          {entry.entryNumber}
                        </span>
                        {entry.isReversed && <Badge variant="warning">Reversed</Badge>}
                      </div>
                      <Badge variant={entry.status === 'POSTED' ? 'frost' : 'warning'}>
                        {entry.status}
                      </Badge>
                    </div>
                    <div className="mt-1 text-[12.5px] font-medium text-[#334155] truncate">
                      {entry.memo}
                    </div>
                    <div className="mt-2 flex items-center justify-between text-[11.5px] text-[#8393A7]">
                      <span>{formatDate(entry.date)}</span>
                      <span className="text-[#0F172A] font-semibold tabular-nums">
                        {formatKES(entry.totalDebit)}
                      </span>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </Surface>

        <Surface padded className="lg:col-span-7 space-y-6">
          {selectedEntry ? (
            <>
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-5 border-b border-[#EEF2F6]">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-[18px] font-bold text-[#0F172A] font-mono">
                      {selectedEntry.entryNumber}
                    </h2>
                    <Badge variant={selectedEntry.status === 'POSTED' ? 'success' : 'warning'}>
                      {selectedEntry.status}
                    </Badge>
                    {selectedEntry.isReversed && <Badge variant="warning">Reversed</Badge>}
                  </div>
                  <p className="mt-1.5 text-[13px] text-[#64748B] leading-relaxed">
                    {selectedEntry.memo}
                  </p>
                </div>

                <div className="flex flex-col sm:items-end gap-2.5 shrink-0">
                  <div className="sm:text-right text-[12px]">
                    <span className="text-[#8393A7]">Reference: </span>
                    <span className="font-mono font-semibold text-[#0F172A]">
                      {selectedEntry.reference}
                    </span>
                  </div>
                  {selectedEntry.status === 'POSTED' && !selectedEntry.isReversed && canPostGL && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleCreateReversal(selectedEntry)}
                    >
                      <RotateCcw size={13} />
                      <span>Create Reversal</span>
                    </Button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pb-5 border-b border-[#EEF2F6] text-[12.5px]">
                <div>
                  <div className="text-[11.5px] text-[#8393A7]">Posting date</div>
                  <div className="mt-0.5 font-mono font-medium text-[#0F172A]">
                    {formatDate(selectedEntry.date)}
                  </div>
                </div>
                <div>
                  <div className="text-[11.5px] text-[#8393A7]">Posted by</div>
                  <div className="mt-0.5 font-medium text-[#0F172A] truncate">
                    {selectedEntry.postedBy}
                  </div>
                </div>
                <div>
                  <div className="text-[11.5px] text-[#8393A7]">Ledger check</div>
                  <div className="mt-0.5 text-emerald-700 font-medium inline-flex items-center gap-1.5">
                    <ShieldCheck size={14} /> Balanced entry
                  </div>
                </div>
              </div>

              <div className="space-y-3">
                <h3 className="text-[13px] font-semibold text-[#0F172A]">
                  Double-entry allocations
                </h3>
                <div className="rounded-xl border border-[#EEF2F6] overflow-x-auto">
                  <table className="enterprise-table min-w-[460px]">
                    <thead>
                      <tr>
                        <th>Account</th>
                        <th>Line memo</th>
                        <th className="text-right">Debit (KES)</th>
                        <th className="text-right">Credit (KES)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {selectedEntry.lines.map((line: JournalLine) => (
                        <tr key={line.id}>
                          <td>
                            <span className="font-mono font-semibold text-[#0F172A] mr-2">
                              {line.accountNumber}
                            </span>
                            <span className="text-[#334155]">{line.accountName}</span>
                          </td>
                          <td className="text-[#64748B] text-[12px]">{line.description}</td>
                          <td className="text-right tabular-nums text-[#0F172A] font-medium whitespace-nowrap">
                            {line.debit > 0 ? formatKES(line.debit) : '—'}
                          </td>
                          <td className="text-right tabular-nums text-[#0F172A] font-medium whitespace-nowrap">
                            {line.credit > 0 ? formatKES(line.credit) : '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr className="bg-[#F8FAFC] border-t border-[#E6ECF2] font-semibold text-[12.5px]">
                        <td colSpan={2} className="px-4 py-3 text-right text-[#64748B]">
                          Total balancing sum
                        </td>
                        <td className="px-4 py-3 text-right text-emerald-700 tabular-nums whitespace-nowrap">
                          {formatKES(selectedEntry.totalDebit)}
                        </td>
                        <td className="px-4 py-3 text-right text-emerald-700 tabular-nums whitespace-nowrap">
                          {formatKES(selectedEntry.totalCredit)}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>
            </>
          ) : (
            <div className="py-20 text-center text-[13px] text-[#64748B]">
              Select a journal entry on the left to inspect double-entry postings.
            </div>
          )}
        </Surface>
      </div>

      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title="Create New Double-Entry Journal Entry"
        description="Every journal voucher requires equal total debits and credits before posting to the general ledger."
        maxWidth="2xl"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-[12px] font-medium text-[#334155] mb-1">
                Posting date <span className="text-[#E03616]">*</span>
              </label>
              <input
                required
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full rounded-lg border border-[#D8E2EC] bg-[#F8FAFC] px-3 py-2 text-[12.5px] text-[#0F172A] focus:border-[#1B2436] focus:bg-white focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-[12px] font-medium text-[#334155] mb-1">
                Reference / voucher no.
              </label>
              <input
                type="text"
                placeholder="e.g. NCBA-TRF-0912"
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                className="w-full rounded-lg border border-[#D8E2EC] bg-[#F8FAFC] px-3 py-2 text-[12.5px] text-[#0F172A] focus:border-[#1B2436] focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-[12px] font-medium text-[#334155] mb-1">
              Memo / purpose <span className="text-[#E03616]">*</span>
            </label>
            <input
              required
              type="text"
              placeholder="e.g. Monthly server hosting settlement & VAT allocation"
              value={memo}
              onChange={(e) => setMemo(e.target.value)}
              className="w-full rounded-lg border border-[#D8E2EC] bg-[#F8FAFC] px-3 py-2 text-[12.5px] text-[#0F172A] focus:border-[#1B2436] focus:bg-white focus:outline-none"
            />
          </div>

          <div className="space-y-2.5 pt-3 border-t border-[#EEF2F6]">
            <div className="flex items-center justify-between">
              <span className="text-[12.5px] font-semibold text-[#0F172A]">
                Ledger distribution lines
              </span>
              <button
                type="button"
                onClick={handleAddLine}
                className="text-[12px] text-[#E03616] hover:text-[#C42B0F] inline-flex items-center gap-1 font-semibold cursor-pointer"
              >
                <Plus size={13} /> Add line
              </button>
            </div>

            <div className="space-y-2 max-h-60 overflow-y-auto">
              {lines.map((line, idx) => (
                <div
                  key={idx}
                  className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center bg-[#F8FAFC] p-2.5 rounded-lg border border-[#EEF2F6]"
                >
                  <div className="sm:col-span-5">
                    <select
                      value={line.accountId}
                      onChange={(e) => handleLineChange(idx, 'accountId', e.target.value)}
                      className="w-full rounded-md border border-[#D8E2EC] bg-white px-2 py-1.5 text-[12px] text-[#0F172A]"
                    >
                      {accounts.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.accountNumber} - {a.name} ({a.type})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-3">
                    <input
                      type="number"
                      placeholder="Debit KES"
                      value={line.debit || ''}
                      onChange={(e) =>
                        handleLineChange(idx, 'debit', parseFloat(e.target.value) || 0)
                      }
                      className="w-full rounded-md border border-[#D8E2EC] bg-white px-2.5 py-1.5 text-[12px] text-[#0F172A] font-mono text-right"
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <input
                      type="number"
                      placeholder="Credit KES"
                      value={line.credit || ''}
                      onChange={(e) =>
                        handleLineChange(idx, 'credit', parseFloat(e.target.value) || 0)
                      }
                      className="w-full rounded-md border border-[#D8E2EC] bg-white px-2.5 py-1.5 text-[12px] text-[#0F172A] font-mono text-right"
                    />
                  </div>
                  <div className="sm:col-span-1 text-right sm:text-center">
                    <button
                      type="button"
                      onClick={() => handleRemoveLine(idx)}
                      disabled={lines.length <= 2}
                      className="text-[#8393A7] hover:text-[#E03616] text-sm disabled:opacity-25 cursor-pointer font-bold px-1"
                    >
                      ×
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-[#F8FAFC] border border-[#E6ECF2] text-[12px] tabular-nums">
              <div className="flex flex-wrap items-center gap-4">
                <span>
                  Debit: <strong className="text-[#0F172A]">{formatKES(totalDebit)}</strong>
                </span>
                <span>
                  Credit: <strong className="text-[#0F172A]">{formatKES(totalCredit)}</strong>
                </span>
              </div>
              {isBalanced ? (
                <span className="text-emerald-700 inline-flex items-center gap-1 font-semibold">
                  <CheckCircle2 size={14} /> Balanced (0.00 diff)
                </span>
              ) : (
                <span className="text-[#C42B0F] inline-flex items-center gap-1 font-semibold">
                  <AlertTriangle size={14} /> Diff: {formatKES(Math.abs(totalDebit - totalCredit))}
                </span>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[#EEF2F6]">
            <span className="text-[12px] text-[#64748B]">
              {canPostGL ? 'Will post directly to GL' : 'Will save as draft for review'}
            </span>
            <div className="flex items-center gap-2">
              <Button type="button" variant="outline" size="sm" onClick={() => setIsModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" size="sm" disabled={!isBalanced}>
                {canPostGL ? 'Post to General Ledger' : 'Save Draft'}
              </Button>
            </div>
          </div>
        </form>
      </Modal>
    </div>
  );
}
