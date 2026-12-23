/**
 * Phase 4 — API-wired Chart of Accounts
 * Fetches accounts from /api/accounting/accounts and passes them to ChartOfAccountsView.
 * Replaces the static DEFAULT_ACCOUNTS prop-drilling pattern from App.tsx.
 */
import React, { useState, useEffect, useCallback } from 'react';
import { ChartOfAccountsView } from '@/components/views/ChartOfAccountsView';
import { apiClient } from '@/services/api/apiClient';
import { Account, UserRole, AccountType } from '@/types';
import { Skeleton } from '@/components/ui/Skeleton';
import { Alert } from '@/components/ui/Alert';

interface ChartOfAccountsApiViewProps {
  userRole: UserRole;
}

export function ChartOfAccountsApiView({ userRole }: ChartOfAccountsApiViewProps) {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchAccounts = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await apiClient.getAccounts({ limit: 500 });
      const raw = (res as any)?.data ?? (res as any) ?? [];
      const list: any[] = Array.isArray(raw.data) ? raw.data : Array.isArray(raw) ? raw : [];
      const mapped: Account[] = list.map((a: any): Account => ({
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
      setAccounts(mapped);
    } catch (err: any) {
      setError(err?.message ?? 'Failed to load accounts');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAccounts();
  }, [fetchAccounts]);

  const handleAddAccount = useCallback(async (newAccount: Account) => {
    try {
      await apiClient.createAccount({
        accountNumber: newAccount.accountNumber,
        name: newAccount.name,
        type: newAccount.type,
        subType: newAccount.subType,
        normalBalance: undefined,
        currency: newAccount.currency,
        description: newAccount.description,
        parentId: undefined,
        isControl: false,
      });
      await fetchAccounts();
    } catch (err: any) {
      setError(err?.message ?? 'Failed to create account');
    }
  }, [fetchAccounts]);

  // Loading state
  if (loading) {
    return (
      <div className="rounded-xl border border-alpineFrost-300 bg-white p-6 shadow-xs">
        <div className="h-8 w-3/4 animate-pulse rounded-full bg-alpineFrost-200" />
        <div className="h-6 w-1/2 mt-2 animate-pulse rounded-full bg-alpineFrost-200" />
        <div className="grid grid-cols-2 md:grid-cols-5 gap-3 mt-6">
          {[1, 2, 3, 4, 5].map((i) => (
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
        title="Failed to load chart of accounts"
        description={error}
        dismissible
        onDismiss={() => setError(null)}
      />
    );
  }

  return (
    <ChartOfAccountsView
      accounts={accounts}
      onAddAccount={handleAddAccount}
      userRole={userRole}
    />
  );
}
