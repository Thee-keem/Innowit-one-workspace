import React, { useState } from 'react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select, type SelectOption } from '@/components/ui/Select';
import { Alert } from '@/components/ui/Alert';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '@/components/ui/Card';
import { Skeleton } from '@/components/ui/Skeleton';
import {
  InvoiceRecord,
  InvoiceLineItem,
  CustomerRecord,
  ProductRecord,
} from '@/types';
import { Plus, Trash2, ShieldCheck, DollarSign, Calculator } from 'lucide-react';
import { formatKES } from '@/lib/utils';

interface CreateInvoiceModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreateInvoice: (invoice: InvoiceRecord) => void;
  customers: CustomerRecord[];
  products: ProductRecord[];
  invoiceCount: number;
}

export function CreateInvoiceModal({
  isOpen,
  onClose,
  onCreateInvoice,
  customers,
  products,
  invoiceCount,
}: CreateInvoiceModalProps) {
  const [customerId, setCustomerId] = useState(customers[0]?.id || '');
  const [issueDate, setIssueDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [paymentTermsDays, setPaymentTermsDays] = useState('30');
  const [formError, setFormError] = useState<string | null>(null);

  // Compute default due date
  const computeDueDate = (issue: string, terms: number) => {
    const d = new Date(issue);
    d.setDate(d.getDate() + terms);
    return d.toISOString().slice(0, 10);
  };

  const [dueDate, setDueDate] = useState(() => computeDueDate(issueDate, 30));

  // Line items state
  const [items, setItems] = useState<
    {
      productId: string;
      description: string;
      quantity: number;
      unitPrice: number;
      taxRate: number;
    }[]
  >([
    {
      productId: products[0]?.id || 'prod_01',
      description: products[0]?.name || 'Standard Enterprise Software License',
      quantity: 1,
      unitPrice: products[0]?.unitPriceKes || 500000,
      taxRate: 0.16,
    },
  ]);

  const selectedCustomer = customers.find((c) => c.id === customerId);

  const handleTermsChange = (termsStr: string) => {
    setPaymentTermsDays(termsStr);
    setDueDate(computeDueDate(issueDate, parseInt(termsStr) || 30));
  };

  const handleIssueDateChange = (dateStr: string) => {
    setIssueDate(dateStr);
    setDueDate(computeDueDate(dateStr, parseInt(paymentTermsDays) || 30));
  };

  const handleProductSelect = (index: number, prodId: string) => {
    const prod = products.find((p) => p.id === prodId);
    const updated = [...items];
    updated[index] = {
      ...updated[index],
      productId: prodId,
      description: prod?.name || '',
      unitPrice: prod?.unitPriceKes || 0,
      taxRate: prod?.vatRate || 0.16,
    };
    setItems(updated);
  };

  const handleItemFieldChange = (index: number, field: string, value: any) => {
    const updated = [...items];
    updated[index] = { ...updated[index], [field]: value };
    setItems(updated);
  };

  const handleAddItem = () => {
    const defaultProd = products[0];
    setItems([
      ...items,
      {
        productId: defaultProd?.id || 'prod_01',
        description: defaultProd?.name || 'Additional Line Item',
        quantity: 1,
        unitPrice: defaultProd?.unitPriceKes || 100000,
        taxRate: defaultProd?.vatRate || 0.16,
      },
    ]);
  };

  const handleRemoveItem = (index: number) => {
    if (items.length <= 1) return;
    setItems(items.filter((_, i) => i !== index));
  };

  // Calculations
  const calculatedItems: InvoiceLineItem[] = items.map((it, idx) => {
    const prod = products.find((p) => p.id === it.productId);
    const subtotal = (Number(it.quantity) || 1) * (Number(it.unitPrice) || 0);
    const taxAmount = subtotal * (Number(it.taxRate) || 0.16);
    return {
      id: `item_${Date.now()}_${idx}`,
      productId: it.productId,
      productName: prod?.name || 'Commercial Product',
      description: it.description,
      quantity: Number(it.quantity) || 1,
      unitPrice: Number(it.unitPrice) || 0,
      taxRate: Number(it.taxRate) || 0.16,
      taxClassification: 'STANDARD_16',
      taxAmount,
      lineTotal: subtotal + taxAmount,
    };
  });

  const totalSubtotal = calculatedItems.reduce((sum, it) => sum + (it.quantity * it.unitPrice), 0);
  const totalTax = calculatedItems.reduce((sum, it) => sum + it.taxAmount, 0);
  const grandTotal = totalSubtotal + totalTax;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!customerId) {
      setFormError('Please select a customer account.');
      return;
    }
    if (grandTotal <= 0) {
      setFormError('Invoice must have at least one line item with a positive total.');
      return;
    }

    const invoiceSeq = String(invoiceCount + 45).padStart(4, '0');
    const invoiceNumber = `INV-2026-${invoiceSeq}`;
    const controlNum = `KRA202611${invoiceSeq}`;

    const newInvoice: InvoiceRecord = {
      id: `inv_${Date.now()}`,
      invoiceNumber,
      customerId,
      customerName: selectedCustomer?.name || 'Enterprise Customer',
      customerPin: selectedCustomer?.kraPin || 'P051000000X',
      customerAddress: selectedCustomer?.billingAddress || `${selectedCustomer?.city}, Kenya`,
      issueDate,
      dueDate,
      paymentTermsDays: parseInt(paymentTermsDays) || 30,
      status: 'POSTED',
      items: calculatedItems,
      subtotal: totalSubtotal,
      taxAmount: totalTax,
      totalAmount: grandTotal,
      paidAmount: 0,
      balanceDue: grandTotal,
      kraControlNumber: controlNum,
      kraQrPayload: `https://itax.kra.go.ke/verify?cu=KRAMU010049281&receipt=${controlNum}`,
      payments: [],
      createdAt: new Date().toISOString().slice(0, 10),
    };

    onCreateInvoice(newInvoice);
    onClose();
  };

  // Prepare select options
  const customerOptions: SelectOption[] = customers.map((c) => ({
    value: c.id,
    label: `${c.name} (PIN: ${c.kraPin})`,
  }));

  const paymentTermOptions: SelectOption[] = [
    { value: '0', label: 'Cash on Delivery (COD)' },
    { value: '15', label: 'Net 15 Days' },
    { value: '30', label: 'Net 30 Days (Standard)' },
    { value: '45', label: 'Net 45 Days' },
    { value: '60', label: 'Net 60 Days' },
  ];

  const productOptions: SelectOption[] = products.map((p) => ({
    value: p.id,
    label: `${p.name} (${formatKES(p.unitPriceKes)})`,
  }));

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Create Sales Tax Invoice"
      description="Draft and post commercial invoice to Accounts Receivable and Kenya eTIMS transmission queue."
      maxWidth="2xl"
    >
      <form onSubmit={handleSubmit} className="space-y-6">
        {formError && (
          <Alert variant="danger" title="Validation Error" description={formError} />
        )}

        {/* Customer & Terms Card */}
        <Card variant="outlined" padding="md">
          <CardHeader>
            <CardTitle>Customer & Payment Terms</CardTitle>
            <CardDescription>Select the customer account and configure payment terms for this invoice.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="md:col-span-2">
                <Select
                  label="Customer Account"
                  required
                  value={customerId}
                  onChange={(e) => setCustomerId(e.target.value)}
                  options={customerOptions}
                  placeholder="Select customer"
                  error={formError === 'Please select a customer account.' ? formError : undefined}
                />
              </div>

              <div>
                <Select
                  label="Payment Terms"
                  value={paymentTermsDays}
                  onChange={(e) => handleTermsChange(e.target.value)}
                  options={paymentTermOptions}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4 pt-2 border-t border-[#E8EEF5]">
              <div>
                <Input
                  label="Issue / Invoice Date"
                  type="date"
                  required
                  value={issueDate}
                  onChange={(e) => handleIssueDateChange(e.target.value)}
                  error={formError === 'Please select a customer account.' ? undefined : undefined}
                />
              </div>

              <div>
                <Input
                  label="Due Date (Auto-Computed)"
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  readOnly
                />
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Line Items Card */}
        <Card variant="outlined" padding="md">
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle>Invoice Line Items</CardTitle>
                <CardDescription>Add products or services to this invoice.</CardDescription>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={handleAddItem}
                className="text-[#E03616] hover:bg-[#FEF2F1]"
              >
                <Plus size={14} className="mr-1" /> Add Product Item
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            {items.length === 0 ? (
              <Skeleton variant="rectangular" height="120px" className="rounded-lg border border-[#D8E2EC]" />
            ) : (
              <div className="space-y-3 max-h-64 overflow-y-auto">
                {items.map((it, idx) => {
                  const sub = (it.quantity || 1) * (it.unitPrice || 0);
                  const vat = sub * (it.taxRate || 0.16);

                  return (
                    <div
                      key={idx}
                      className="p-4 rounded-lg border border-[#D8E2EC] bg-[#F8FAFC] space-y-3"
                    >
                      <div className="grid grid-cols-12 gap-3 items-center">
                        <div className="col-span-12 md:col-span-5">
                          <Select
                            value={it.productId}
                            onChange={(e) => handleProductSelect(idx, e.target.value)}
                            options={productOptions}
                            placeholder="Select product"
                          />
                        </div>

                        <div className="col-span-12 md:col-span-2">
                          <Input
                            type="number"
                            min={1}
                            placeholder="Qty"
                            value={it.quantity}
                            onChange={(e) => handleItemFieldChange(idx, 'quantity', parseInt(e.target.value) || 1)}
                            className="text-center font-mono"
                          />
                        </div>

                        <div className="col-span-12 md:col-span-4">
                          <Input
                            type="number"
                            placeholder="Unit Price"
                            value={it.unitPrice}
                            onChange={(e) => handleItemFieldChange(idx, 'unitPrice', parseFloat(e.target.value) || 0)}
                            leftIcon={<span className="text-[10px] text-[#94A3B8]">KES</span>}
                            className="text-right font-mono"
                          />
                        </div>

                        <div className="col-span-12 md:col-span-1 text-center">
                          <button
                            type="button"
                            onClick={() => handleRemoveItem(idx)}
                            disabled={items.length <= 1}
                            className="text-[#94A3B8] hover:text-[#E03616] disabled:opacity-20 disabled:cursor-not-allowed transition-colors p-1"
                            aria-label="Remove line item"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </div>

                      <div className="flex items-center justify-between text-[11px] text-[#64748B] pt-2 border-t border-[#E8EEF5]">
                        <Input
                          type="text"
                          placeholder="Item memo / SLA description..."
                          value={it.description}
                          onChange={(e) => handleItemFieldChange(idx, 'description', e.target.value)}
                          className="bg-transparent focus:ring-0 focus:border-transparent flex-1 pr-3 text-xs"
                        />
                        <span className="font-mono text-[#0F172A] whitespace-nowrap">
                          Subtotal: <strong>{formatKES(sub)}</strong> + VAT 16%: <strong>{formatKES(vat)}</strong>
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Financial Totals Card */}
        <Card variant="default" padding="md" className="bg-[#1B2436] border-[#2D3A52] text-white">
          <CardHeader>
            <CardTitle className="text-white">Financial Totals Summary</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 font-mono text-xs">
            <div className="flex items-center justify-between text-[#94A3B8]">
              <span>Subtotal (Excl. Tax):</span>
              <span className="tabular-nums font-semibold text-white">{formatKES(totalSubtotal)}</span>
            </div>
            <div className="flex items-center justify-between text-[#94A3B8]">
              <span>Kenya Output VAT (16% Standard):</span>
              <span className="tabular-nums font-semibold text-white">{formatKES(totalTax)}</span>
            </div>
            <div className="flex items-center justify-between text-sm font-bold pt-3 border-t border-[#2D3A52]">
              <span>Total Payable Amount:</span>
              <span className="text-[#E03616] tabular-nums">{formatKES(grandTotal)}</span>
            </div>
          </CardContent>
        </Card>

        {/* Compliance Note */}
        <div className="flex items-center gap-2 text-[11px] text-[#64748B]">
          <ShieldCheck size={14} className="text-[#10B981]" />
          <span>Automatic Double-Entry Posting: Dr Accounts Receivable (1200), Cr Revenue (4010), Cr Output VAT (2020).</span>
        </div>

        {/* Form Actions */}
        <CardFooter className="border-t border-[#D8E2EC] bg-transparent p-0">
          <div className="flex items-center justify-end gap-3">
            <Button type="button" variant="outline" size="sm" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm">
              Validate &amp; Post to Ledger
            </Button>
          </div>
        </CardFooter>
      </form>
    </Modal>
  );
}