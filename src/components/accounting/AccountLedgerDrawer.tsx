import React from 'react';
import { X, Layers, ArrowRight, ShieldCheck, Download } from 'lucide-react';
import { colors } from '@/design-tokens';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Table, Column, KPICard, KPICardGrid, Alert } from '@/components/ui';
import { Account, JournalEntry, JournalLine } from '@/types';
import { formatKES, formatDate } from '@/lib/utils';

interface AccountLedgerDrawerProps {
  account: Account | null;
  isOpen: boolean;
  onClose: () => void;
  journalEntries: JournalEntry[];
}

export function AccountLedgerDrawer({
  account,
  isOpen,
  onClose,
  journalEntries,
}: AccountLedgerDrawerProps) {
  if (!isOpen || !account) return null;

  // Extract all journal lines affecting this account
  const accountLines: {
    entryNumber: string;
    date: string;
    reference: string;
    memo: string;
    line: JournalLine;
  }[] = [];

  journalEntries.forEach((entry) => {
    entry.lines.forEach((l) => {
      if (l.accountId === account.id || l.accountNumber === account.accountNumber) {
        accountLines.push({
          entryNumber: entry.entryNumber,
          date: entry.date,
          reference: entry.reference,
          memo: l.description || entry.memo,
          line: l,
        });
      }
    });
  });

  // Calculate total debits and credits
  const totalDebit = accountLines.reduce((sum, al) => sum + al.line.debit, 0);
  const totalCredit = accountLines.reduce((sum, al) => sum + al.line.credit, 0);

  // Define table columns for journal lines
  const columns: Column<{ entryNumber: string; date: string; reference: string; memo: string; debit: number; credit: number }>[] = [
    {
      key: 'entryNumber',
      header: 'Voucher #',
      accessor: (row) => row.entryNumber,
      width: '120',
      minWidth: '100',
      align: 'left',
    },
    {
      key: 'memo',
      header: 'Memo',
      accessor: (row) => row.memo,
      width: '200',
      minWidth: '150',
      align: 'left',
    },
    {
      key: 'debit',
      header: 'Debit',
      accessor: (row) => formatKES(row.debit),
      width: '140',
      minWidth: '120',
      align: 'right',
    },
    {
      key: 'credit',
      header: 'Credit',
      accessor: (row) => formatKES(row.credit),
      width: '140',
      minWidth: '120',
      align: 'right',
    },
  ];

  return (
    <div className="fixed inset-y-0 right-0 z-50 w-full max-w-xl bg-white border-l border-[#D8E2EC] shadow-2xl flex flex-col animate-in slide-in-from-right duration-200 text-[#0F172A] font-mono">
      {/* Header */}
      <div className="p-5 border-b border-[#D8E2EC] bg-[#F8FAFC]">
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-[#1B2436] text-white flex items-center justify-center font-bold text-sm shadow-xs font-mono">
              {account.accountNumber}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-[#0F172A]">{account.name}</h2>
                <Badge variant="frost">{account.type}</Badge>
              </div>
              <span className="text-xs text-[#64748B]">
                {account.subType || 'General Ledger Account'} · Currency: {account.currency}
              </span>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#64748B] hover:text-[#0F172A] hover:bg-[#F0F4F8] transition-colors cursor-pointer"
            title="Close Drawer"
            aria-label="Close ledger drawer"
          >
            <X size={18} />
          </button>
        </div>

        {/* Balance Card Grid */}
        <KPICardGrid
          cards={[
            {
              label: 'Total Debits',
              value: totalDebit,
              subtitle: formatKES(totalDebit),
              icon: null,
              iconColor: undefined,
              variant: 'default',
              className: 'border-[#D8E2EC]',
            },
            {
              label: 'Total Credits',
              value: totalCredit,
              subtitle: formatKES(totalCredit),
              icon: null,
              iconColor: undefined,
              variant: 'default',
              className: 'border-[#D8E2EC]',
            },
            {
              label: 'Current Balance',
              value: account.balance,
              subtitle: formatKES(account.balance),
              icon: null,
              iconColor: colors.bloodOrange[500],
              variant: 'default',
              className: 'border-[#D8E2EC]',
            },
          ]}
          columns={3}
          gap={2}
        />

      </div>

      {/* Lines Body */}
      <div className="flex-1 overflow-y-auto p-5 space-y-4 bg-white">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[#64748B]">
            Historical Journal Line Audit ({accountLines.length} Entries)
          </h3>
          <span className="text-[11px] text-[#64748B] font-mono">Real-Time Ledger</span>
        </div>

        {accountLines.length === 0 ? (
          <Alert variant="info">
            No journal lines recorded against account {account.accountNumber} yet.
          </Alert>
        ) : (
          <Table
            columns={columns}
            data={accountLines.map((al) => ({
              entryNumber: al.entryNumber,
              date: al.date,
              reference: al.reference,
              memo: al.memo,
              debit: al.line.debit,
              credit: al.line.credit,
            }))}
            keyAccessor={(row) => row.entryNumber}
            emptyMessage=""
            sortColumn={undefined}
            sortDirection={undefined}
            onSort={undefined}
            selectionMode={undefined}
            rowClassName={undefined}
            stickyHeader={false}
            maxHeight={undefined}
            showBorders={true}
          />
        )}
      </div>

      {/* Footer */}
      <div className="p-4 border-t border-[#D8E2EC] bg-[#F8FAFC] flex items-center justify-between text-xs">
        <span className="text-[#64748B] font-mono text-[11px]">
          Audited under General Ledger Rules
        </span>
        <Button variant="outline" size="sm" onClick={onClose}>
          Close
        </Button>
      </div>
    </div>
  );
}