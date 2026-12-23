/**
 * Phase 4 — API-wired Journal Entries
 * Fetches journals and accounts from live API; wraps JournalEntriesView.
 * Eliminates DEFAULT_JOURNAL_ENTRIES and DEFAULT_ACCOUNTS static props from App.tsx.
 */
import React, { useState, useEffect, useCallback } from 'react';
import { JournalEntriesView } from '@/components/views/JournalEntriesView';
import { apiClient } from '@/services/api/apiClient';
import { JournalEntry, JournalLine, Account, AccountType, UserRole } from '@/types';
import { Skeleton } from '@/components/ui/Skeleton';
import { Alert } from '@/components/ui/Alert';

interface JournalEntriesApiViewProps {
  userRole: UserRole;
  userFullName: string;
}

export function JournalEntriesApiView({ userRole, userFullName }: JournalEntriesApiViewProps) {
  const [entries, setEntries] = useState<JournalEntry[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const [journalsRes, accountsRes] = await Promise.all([
        apiClient.getJournals({ limit: 200 }),
        apiClient.getAccounts({ limit: 500 }),
      ]);

      // Map journals to frontend JournalEntry type
      const jRaw = (journalsRes as any)?.data ?? journalsRes;
      const jList: any[] = Array.isArray(jRaw?.data) ? jRaw.data : Array.isArray(jRaw) ? jRaw : [];
      const mappedEntries: JournalEntry[] = jList.map((j: any): JournalEntry => ({
        id: j.id,
        entryNumber: j.reference ?? j.id.slice(0, 8).toUpperCase(),
        date: (j.postingDate ?? j.date ?? '').slice(0, 10),
        reference: j.reference ?? j.id.slice(0, 8).toUpperCase(),
        memo: j.description ?? '',
        postedBy: j.postedBy ?? j.createdBy ?? 'system',
        createdBy: j.createdBy,
        status: (j.status === 'REVERSED' ? 'VOID' : j.status) as 'DRAFT' | 'POSTED' | 'VOID',
        lines: (j.lines ?? []).map((l: any): JournalLine => ({
          id: l.id,
          accountId: l.accountId,
          accountNumber: l.account?.code ?? '',
          accountName: l.account?.name ?? '',
          description: l.description ?? '',
          debit: Number(l.debit ?? 0),
          credit: Number(l.credit ?? 0),
        })),
        totalDebit: (j.lines ?? []).reduce((s: number, l: any) => s + Number(l.debit ?? 0), 0),
        totalCredit: (j.lines ?? []).reduce((s: number, l: any) => s + Number(l.credit ?? 0), 0),
        isReversed: j.isReversed ?? false,
        reversalEntryId: j.reversalEntryId,
        sourceModule: j.sourceModule,
        sourceId: j.sourceId,
        postedAt: j.postedAt,
      }));
      setEntries(mappedEntries);

      // Map accounts
      const aRaw = (accountsRes as any)?.data ?? accountsRes;
      const aList: any[] = Array.isArray(aRaw?.data) ? aRaw.data : Array.isArray(aRaw) ? aRaw : [];
      const mappedAccounts: Account[] = aList.map((a: any): Account => ({
        id: a.id,
        organizationId: a.organizationId ?? '',
        accountNumber: a.code ?? a.accountNumber ?? '',
        name: a.name,
        type: (a.type as AccountType) ?? 'ASSET',
        subType: a.subType ?? '',
        balance: Number(a.openingBalance ?? a.balance ?? 0),
        description: a.description ?? '',
        currency: a.currency ?? 'KES',
        isActive: a.isActive !== false,
      }));
      setAccounts(mappedAccounts);
    } catch (err: any) {
      setError(err?.message ?? 'Failed to load journal entries');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Loading state
  if (loading) {
    return (
      <div className="rounded-xl border border-alpineFrost-300 bg-white p-6 shadow-xs">
        <div className="h-8 w-3/4 animate-pulse rounded-full bg-alpineFrost-200" />
        <div className="h-6 w-1/2 mt-2 animate-pulse rounded-full bg-alpineFrost-200" />
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mt-6">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="rounded-xl border border-alpineFrost-300 bg-white p-3.5 shadow-xs">
              <div className="h-4 w-2/3 mb-2 animate-pulse rounded-full bg-alpineFrost-200" />
              <div className="h-6 w-full animate-pulse rounded-full bg-alpineFrost-200" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  // Error state
  if (error) {
    return (
      <Alert
        variant="danger"
        title="Failed to load journal entries"
        description={error}
        dismissible
        onDismiss={() => setError(null)}
      />
    );
  }

  const handleAddEntry = useCallback(async (newEntry: JournalEntry) => {
    try {
      await apiClient.createJournal({
        postingDate: newEntry.date,
        description: newEntry.memo,
        lines: newEntry.lines.map((l) => ({
          accountId: l.accountId,
          debit: String(l.debit),
          credit: String(l.credit),
          description: l.description,
        })),
      });
      await fetchData();
    } catch (err: any) {
      setError(err?.message ?? 'Failed to create journal entry');
    }
  }, [fetchData]);

  return (
    <JournalEntriesView
      entries={entries}
      accounts={accounts}
      userRole={userRole}
      userFullName={userFullName}
      onAddEntry={handleAddEntry}
    />
  );
}
