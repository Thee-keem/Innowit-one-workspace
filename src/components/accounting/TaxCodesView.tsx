import React, { useState, useEffect, useCallback } from 'react';
import { Percent, RefreshCw, AlertTriangle, Plus, Check } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { apiClient, ApiError } from '@/services/api/apiClient';
import { UserRole } from '@/types';
import { hasPermission } from '@/modules/auth/rbac';
import { Table, Column } from '@/components/ui/Table';
import { KPICard, KPICardGrid } from '@/components/ui/KPICard';
import { Alert } from '@/components/ui/Alert';
import { Skeleton } from '@/components/ui/Skeleton';
import { EmptyState } from '@/components/ui/EmptyState';
import { Modal } from '@/components/ui/Modal';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';

interface TaxCodesViewProps {
  userRole: UserRole;
}

interface TaxCode {
  id: string | number;
  code: string;
  name: string;
  kind: string;
  ratePercent?: string | number | null;
  rate?: number | null;
  effectiveFrom: string | null;
  isActive: boolean;
}

interface TaxCodeFormData {
  code: string;
  name: string;
  kind: string;
  rate: string;
  effectiveFrom: string;
}

const TAX_CODE_KINDS = [
  { value: 'VAT_STANDARD', label: 'Standard VAT' },
  { value: 'VAT_ZERO', label: 'Zero Rated' },
  { value: 'VAT_EXEMPT', label: 'Exempt' },
  { value: 'VAT_REVERSE_CHARGE', label: 'Reverse Charge' },
  { value: 'WHT_INCOME', label: 'WHT Income' },
  { value: 'WHT_VAT', label: 'WHT VAT' },
  { value: 'NONE', label: 'Out of Scope / None' },
];

export function TaxCodesView({ userRole }: TaxCodesViewProps) {
  const [taxCodes, setTaxCodes] = useState<TaxCode[]>([]);
  const [vatSummary, setVatSummary] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [formData, setFormData] = useState<TaxCodeFormData>({
    code: '',
    name: '',
    kind: 'VAT_STANDARD',
    rate: '',
    effectiveFrom: '',
  });
  const [formErrors, setFormErrors] = useState<Partial<Record<keyof TaxCodeFormData, string>>>({});
  const [submitting, setSubmitting] = useState(false);

  const canCreate = hasPermission(userRole, 'ACCOUNTING', 'CREATE');

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const now = new Date();
      const fromDate = `${now.getFullYear()}-01-01`;
      const toDate = now.toISOString().slice(0, 10);
      const [tcRes, vsRes] = await Promise.allSettled([
        apiClient.getTaxCodes(),
        apiClient.getVatSummary({ from: fromDate, to: toDate }),
      ]);
      const errors: string[] = [];
      if (tcRes.status === 'fulfilled') {
        setTaxCodes(tcRes.value.data || []);
      } else {
        const err = tcRes.reason;
        errors.push(err instanceof ApiError ? err.message : 'Failed to load tax codes');
      }
      if (vsRes.status === 'fulfilled') {
        setVatSummary(vsRes.value.data);
      } else {
        const err = vsRes.reason;
        errors.push(err instanceof ApiError ? err.message : 'Failed to load VAT summary');
      }
      if (errors.length > 0) {
        setError(errors.join(' · '));
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load tax data');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);

  const validateForm = (): boolean => {
    const next: Partial<Record<keyof TaxCodeFormData, string>> = {};
    if (!formData.code.trim()) next.code = 'Tax code is required';
    if (!formData.name.trim()) next.name = 'Tax code name is required';
    if (!formData.kind) next.kind = 'Tax kind is required';
    if (!formData.rate.trim()) next.rate = 'Rate is required';
    else if (isNaN(Number(formData.rate)) || Number(formData.rate) < 0) next.rate = 'Rate must be a non-negative number';
    if (!formData.effectiveFrom) next.effectiveFrom = 'Effective date is required';
    setFormErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleInputChange = (key: keyof TaxCodeFormData, value: string) => {
    setFormData((prev) => ({ ...prev, [key]: value }));
    if (formErrors[key]) {
      setFormErrors((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
  };

  const handleCreateTaxCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateForm()) return;
    setSubmitting(true);
    try {
      await apiClient.createTaxCode({
        code: formData.code.trim(),
        name: formData.name.trim(),
        kind: formData.kind,
        ratePercent: Number(formData.rate),
        effectiveFrom: formData.effectiveFrom,
        isActive: true,
      });
      setIsAddModalOpen(false);
      setFormData({ code: '', name: '', kind: 'VAT_STANDARD', rate: '', effectiveFrom: '' });
      setFormErrors({});
      await fetchData();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to create tax code');
    } finally {
      setSubmitting(false);
    }
  };

  const getKindBadge = (kind: string) => {
    switch (kind) {
      case 'VAT_STANDARD':
      case 'STANDARD_VAT':
        return <Badge variant="success">Standard VAT</Badge>;
      case 'VAT_ZERO':
      case 'ZERO_RATED':
        return <Badge variant="slateBlue">Zero Rated</Badge>;
      case 'VAT_EXEMPT':
      case 'EXEMPT':
        return <Badge variant="neutral">Exempt</Badge>;
      case 'VAT_REVERSE_CHARGE':
        return <Badge variant="warning">Reverse Charge</Badge>;
      case 'NONE':
      case 'OUT_OF_SCOPE':
        return <Badge variant="frost">Out of Scope</Badge>;
      case 'WHT_INCOME': return <Badge variant="slateBlue">WHT Income</Badge>;
      case 'WHT_VAT': return <Badge variant="slateBlue">WHT VAT</Badge>;
      default: return <Badge variant="neutral">{kind}</Badge>;
    }
  };

  const sumVatBucket = (rows: any[] | undefined): number =>
    Array.isArray(rows) ? rows.reduce((sum, r) => sum + Number(r?.taxAmount || 0), 0) : 0;

  const formatVatKes = (val: unknown): string =>
    `KES ${Number(val || 0).toLocaleString('en-KE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

  const outputVatTotal = vatSummary
    ? (vatSummary.outputVat !== undefined ? Number(vatSummary.outputVat || 0) : sumVatBucket(vatSummary.output))
    : 0;
  const inputVatTotal = vatSummary
    ? (vatSummary.inputVat !== undefined ? Number(vatSummary.inputVat || 0) : sumVatBucket(vatSummary.input))
    : 0;
  const netVatTotal = vatSummary
    ? (vatSummary.netVat !== undefined
        ? Number(vatSummary.netVat || 0)
        : vatSummary.netPayable !== undefined
        ? Number(vatSummary.netPayable || 0)
        : outputVatTotal - inputVatTotal)
    : 0;
  const whtTotal = vatSummary ? Number(vatSummary.whtPayable || 0) : 0;

  const vatSummaryCards = vatSummary ? [
    {
      label: 'OUT',
      value: formatVatKes(outputVatTotal),
      subtitle: 'Output VAT (Sales)',
      iconColor: '#E03616',
    },
    {
      label: 'IN',
      value: formatVatKes(inputVatTotal),
      subtitle: 'Input VAT (Purchases)',
      iconColor: '#475569',
    },
    {
      label: 'NET',
      value: formatVatKes(netVatTotal),
      subtitle: 'Net VAT Payable',
      iconColor: '#0F172A',
    },
    {
      label: 'WHT',
      value: formatVatKes(whtTotal),
      subtitle: 'WHT Payable',
      iconColor: '#E03616',
    },
  ] : [];

  const renderLoadingTable = () => (
    <div className="rounded-xl border border-[#D8E2EC] bg-white overflow-hidden">
      <SkeletonTable columns={6} rows={5} />
    </div>
  );

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-[#D8E2EC] pb-5">
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="text-xl font-bold tracking-tight text-[#0F172A] flex items-center gap-2.5">
                <Percent className="text-[#E03616]" size={22} />
                Tax Codes &amp; VAT Summary
              </h1>
              <Badge variant="slateBlue">Tax Engine</Badge>
            </div>
            <p className="mt-1 text-xs text-[#64748B]">Effective-dated tax rules, Kenyan VAT catalogue, and WHT codes.</p>
          </div>
          <div className="flex items-center gap-2.5">
            <Button variant="outline" size="sm" onClick={fetchData} className="flex items-center gap-1.5 text-xs" disabled>
              <RefreshCw size={14} /> Refresh
            </Button>
          </div>
        </div>
        {renderLoadingTable()}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-[#D8E2EC] pb-5">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-xl font-bold tracking-tight text-[#0F172A] flex items-center gap-2.5">
              <Percent className="text-[#E03616]" size={22} />
              Tax Codes &amp; VAT Summary
            </h1>
            <Badge variant="slateBlue">Tax Engine</Badge>
          </div>
          <p className="mt-1 text-xs text-[#64748B]">Effective-dated tax rules, Kenyan VAT catalogue, and WHT codes.</p>
        </div>
        <div className="flex items-center gap-2.5">
          <Button
            variant="outline"
            size="sm"
            onClick={fetchData}
            className="flex items-center gap-1.5 text-xs"
            aria-label="Refresh tax codes"
          >
            <RefreshCw size={14} /> Refresh
          </Button>
          {canCreate && (
            <Button
              variant="primary"
              size="sm"
              onClick={() => setIsAddModalOpen(true)}
              className="flex items-center gap-1.5 text-xs"
              aria-label="Add new tax code"
            >
              <Plus size={14} /> New Tax Code
            </Button>
          )}
        </div>
      </div>

      {error && (
        <Alert
          variant="danger"
          dismissible
          onDismiss={() => setError(null)}
          title="Error"
          description={error}
          aria-label="Tax data load error"
        />
      )}

      {/* VAT Summary Panel */}
      {vatSummary && (
        <div className="rounded-xl border border-[#D8E2EC] bg-white p-4 shadow-xs">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[#0B1120] mb-3">VAT Summary (Current Period)</h3>
          <KPICardGrid cards={vatSummaryCards} columns={4} gap={4} />
        </div>
      )}

      {/* Tax Codes Table */}
      {taxCodes.length === 0 ? (
        <EmptyState
          icon={<AlertTriangle size={24} className="text-[#64748B]" />}
          title="No tax codes configured"
          description="Add tax codes to manage Kenyan VAT rates and withholding tax classifications."
          action={
            canCreate
              ? {
                  label: 'Add Tax Code',
                  onClick: () => setIsAddModalOpen(true),
                  variant: 'primary',
                }
              : undefined
          }
        />
      ) : (
        <div className="border border-[#D8E2EC] rounded-xl overflow-hidden text-xs">
          <Table
            columns={[
              { key: 'code', header: 'Code', accessor: 'code', width: '120', align: 'left' },
              { key: 'name', header: 'Name', accessor: 'name', width: '200', align: 'left' },
              {
                key: 'kind',
                header: 'Kind',
                accessor: 'kind',
                width: '100',
                align: 'center',
                render: (value: unknown) => getKindBadge(value as string),
              },
              {
                key: 'rate',
                header: 'Rate (%)',
                accessor: (row: TaxCode) => row.ratePercent ?? row.rate ?? 0,
                width: '100',
                align: 'right',
                render: (value: unknown) => `${Number(value || 0).toFixed(2)}%`,
              },
              {
                key: 'effectiveFrom',
                header: 'Effective From',
                accessor: 'effectiveFrom',
                width: '150',
                align: 'left',
                render: (value: unknown) => value ? new Date(value as string).toLocaleDateString() : '—',
              },
              {
                key: 'isActive',
                header: 'Active',
                accessor: 'isActive',
                width: '80',
                align: 'center',
                render: (value: unknown) => value ? (
                  <span className="text-[#047857] font-semibold text-[11px]" aria-label="Active">
                    <Check size={12} className="mr-1" /> Active
                  </span>
                ) : (
                  <span className="text-[#64748B] text-[11px]" aria-label="Inactive">Inactive</span>
                ),
              },
            ]}
            data={taxCodes}
            keyAccessor={(row) => row.id.toString()}
            isLoading={false}
            emptyMessage="No tax codes configured"
          />
        </div>
      )}

      {/* Add Tax Code Modal */}
      <Modal
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        title="Create New Tax Code"
        description="Define an effective-dated tax rule for Kenyan VAT or withholding tax."
        maxWidth="lg"
        footer={
          <div className="flex items-center justify-end gap-3">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsAddModalOpen(false)}
              disabled={submitting}
              aria-label="Cancel"
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={handleCreateTaxCode}
              disabled={submitting || Object.keys(formErrors).length > 0}
              aria-label="Create tax code"
            >
              {submitting ? 'Creating…' : 'Create Tax Code'}
            </Button>
          </div>
        }
      >
        <form onSubmit={handleCreateTaxCode} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Input
                label="Tax Code *"
                value={formData.code}
                onChange={(e) => handleInputChange('code', e.target.value)}
                error={formErrors.code}
                required
                aria-label="Tax code"
                aria-invalid={formErrors.code ? 'true' : 'false'}
              />
            </div>
            <div className="space-y-2">
              <Input
                label="Name *"
                value={formData.name}
                onChange={(e) => handleInputChange('name', e.target.value)}
                error={formErrors.name}
                required
                aria-label="Tax code name"
                aria-invalid={formErrors.name ? 'true' : 'false'}
              />
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Select
                label="Kind *"
                value={formData.kind}
                onChange={(e) => handleInputChange('kind', e.target.value as TaxCodeFormData['kind'])}
                error={formErrors.kind}
                required
                placeholder="Select tax kind"
                options={TAX_CODE_KINDS.map((k) => ({ value: k.value, label: k.label }))}
                aria-label="Tax kind"
                aria-invalid={formErrors.kind ? 'true' : 'false'}
              />
            </div>
            <div className="space-y-2">
              <Input
                label="Rate (%) *"
                type="number"
                value={formData.rate}
                onChange={(e) => handleInputChange('rate', e.target.value)}
                error={formErrors.rate}
                required
                hint="Enter the tax rate as a percentage"
                aria-label="Tax rate"
                aria-invalid={formErrors.rate ? 'true' : 'false'}
              />
            </div>
          </div>
          <div className="space-y-2">
            <Input
              label="Effective From *"
              type="date"
              value={formData.effectiveFrom}
              onChange={(e) => handleInputChange('effectiveFrom', e.target.value)}
              error={formErrors.effectiveFrom}
              required
              aria-label="Effective date"
              aria-invalid={formErrors.effectiveFrom ? 'true' : 'false'}
            />
          </div>
        </form>
      </Modal>
    </div>
  );
}

function SkeletonTable({ columns, rows }: { columns: number; rows: number }) {
  return (
    <div className="rounded-xl border border-[#D8E2EC] bg-white overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full border-collapse">
          <thead className="bg-[#F8FAFC] border-b border-[#D8E2EC]">
            <tr>
              {Array.from({ length: columns }).map((_, i) => (
                <th key={i} className="px-4 py-3 text-left">
                  <Skeleton variant="text" width="80%" height="0.75rem" />
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: rows }).map((_, rowIndex) => (
              <tr key={rowIndex} className="border-b border-[#E8EEF5] last:border-b-0">
                {Array.from({ length: columns }).map((_, colIndex) => (
                  <td key={colIndex} className="px-4 py-3">
                    <Skeleton variant="text" width="90%" height="0.875rem" />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
