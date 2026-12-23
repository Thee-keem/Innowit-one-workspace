import React, { useState, useEffect, useCallback } from 'react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Alert } from '@/components/ui/Alert';
import { InvoiceRecord, PaymentRecord } from '@/types';
import { DollarSign, ShieldCheck, CreditCard, CheckCircle2 } from 'lucide-react';
import { formatKES } from '@/lib/utils';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Card } from '@/components/ui/Card';

interface RecordPaymentModalProps {
  isOpen: boolean;
  onClose: () => void;
  invoice: InvoiceRecord | null;
  onRecordPayment: (
    invoiceId: string,
    payment: PaymentRecord,
    isFullSettlement: boolean
  ) => void;
  currentUserFullName: string;
}

export function RecordPaymentModal({
  isOpen,
  onClose,
  invoice,
  onRecordPayment,
  currentUserFullName,
}: RecordPaymentModalProps) {
  const [amountKes, setAmountKes] = useState(invoice ? String(invoice.balanceDue) : '0');
  const [paymentMethod, setPaymentMethod] = useState<PaymentRecord['paymentMethod']>('BANK_TRANSFER');
  const [referenceCode, setReferenceCode] = useState('');
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);

  if (!isOpen || !invoice) return null;

  const newRemainingBalance = invoice.balanceDue - (Number(amountKes) || 0);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!amountKes || Number(amountKes) <= 0) {
      setError('Amount must be greater than zero');
      return;
    }
    if (Number(amountKes) > invoice.balanceDue) {
      setError('Payment amount cannot exceed balance due');
      return;
    }

    const payment: PaymentRecord = {
      id: `pay_${Date.now()}`,
      invoiceId: invoice.id,
      invoiceNumber: invoice.invoiceNumber,
      customerName: invoice.customerName,
      paymentNumber: `PAY-2026-${String(Date.now()).slice(-6)}`,
      date,
      paymentDate: date,
      amount: Number(amountKes),
      paymentMethod,
      referenceCode,
      referenceNumber: undefined,
      recordedBy: currentUserFullName,
      notes,
    };

    onRecordPayment(invoice.id, payment, newRemainingBalance <= 0.01);
    setError(null);
    setAmountKes(String(invoice.balanceDue));
    setReferenceCode('');
    setNotes('');
    setPaymentMethod('BANK_TRANSFER');
    setDate(new Date().toISOString().slice(0, 10));
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={() => { setError(null); onClose(); }}
      title={`Record Payment — ${invoice.invoiceNumber}`}
      description={`Outstanding balance: ${formatKES(invoice.balanceDue)}`}
      maxWidth="lg"
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        <Card className="border border-alpineFrost-300 bg-white p-4 rounded-xl">
          <div>
            <label className="block text-xs font-semibold text-[#0F172A] mb-1">Payment Amount (KES)</label>
            <Input
              required
              type="number"
              placeholder="e.g. 5000"
              value={amountKes}
              onChange={(e) => setAmountKes(e.target.value)}
              min="1"
              max={invoice.balanceDue}
              className="w-full font-mono"
              error={error || undefined}
            />
            <div className="mt-1 flex items-center justify-between text-[11px] text-[#54657E]">
              <span>Remaining balance after payment:</span>
              <strong className="font-mono text-[#0F172A]">{formatKES(newRemainingBalance)}</strong>
            </div>
          </div>

          <Select
            label="Payment Method"
            options={[
              { value: 'BANK_TRANSFER', label: 'Bank Wire / RTGS / EFT' },
              { value: 'M-PESA', label: 'M-Pesa Corporate Paybill' },
              { value: 'CHEQUE', label: "Banker's Cheque" },
              { value: 'CASH', label: 'Cash / Petty Float' },
            ]}
            value={paymentMethod}
            onChange={(e) => setPaymentMethod(e.target.value as PaymentRecord['paymentMethod'])}
            className="w-full"
          />

          <Input
            label="Receipt Date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            type="date"
            className="w-full"
          />

          <Input
            label="Reference / Transaction Code"
            error={error || undefined}
            placeholder="e.g. M-Pesa Code QG721HD89 or NCBA-TRF-094812"
            value={referenceCode}
            onChange={(e) => setReferenceCode(e.target.value)}
            required
            className="w-full"
          />

          <Input
            label="Notes & Verification Details"
            placeholder="Banking slip number, cashier initials, branch deposit..."
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="w-full"
          />
        </Card>

        {error && (
          <Alert variant="danger" title="Validation Error" description={error} dismissible onDismiss={() => setError(null)} />
        )}

        <div className="flex items-center justify-end gap-3 pt-3 border-t border-alpineFrost-300">
          <Button type="button" variant="outline" size="sm" onClick={() => { setError(null); onClose(); }}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" size="sm">
            Record Payment
          </Button>
        </div>
      </form>
    </Modal>
  );
}
