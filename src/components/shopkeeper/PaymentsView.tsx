import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  IndianRupee,
  RotateCcw,
  X,
} from 'lucide-react';
import type {
  Bill,
  Customer,
  LedgerAdjustment,
  Payment,
  PaymentMethod,
  ReminderJob,
  Shop,
  UserProfile,
} from '../../types/udhaar.ts';
import {
  recordPaymentWithWorkflow,
  reversePaymentWithAudit,
} from '../../services/udhaarService.ts';
import { formatDateTimeReadable, formatINR, rupeesToPaise } from '../../utils/currency.ts';

export const PaymentsView: React.FC<{
  shop: Shop;
  actor: UserProfile;
  customers: Customer[];
  bills: Bill[];
  payments: Payment[];
  adjustments: LedgerAdjustment[];
  reminderJobs: ReminderJob[];
  initialCustomerId?: string;
}> = ({
  shop,
  actor,
  customers,
  bills,
  payments,
  adjustments,
  reminderJobs,
  initialCustomerId,
}) => {
  const [customerId, setCustomerId] = useState(initialCustomerId || customers[0]?.id || '');
  const [amountRupees, setAmountRupees] = useState('');
  const [method, setMethod] = useState<PaymentMethod>('upi');
  const [upiRef, setUpiRef] = useState('');
  const [notes, setNotes] = useState('');
  const [allocationMode, setAllocationMode] = useState<'fifo' | 'manual'>('fifo');
  const [manualAmounts, setManualAmounts] = useState<Record<string, string>>({});
  const [simulateFailure, setSimulateFailure] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [receiptInfo, setReceiptInfo] = useState<{
    paymentNumber: string;
    amountPaise: number;
    remainingPaise: number;
    deliveryStatus?: string;
    waMeUrl?: string;
    failureReason?: string;
  } | null>(null);
  const [reverseTarget, setReverseTarget] = useState<Payment | null>(null);
  const [reverseReason, setReverseReason] = useState('');

  const selectedCustomer = customers.find((c) => c.id === customerId) || null;

  const openBills = useMemo(() => {
    if (!selectedCustomer) return [];
    return bills
      .filter((b) => b.customerId === selectedCustomer.id && !b.isReversed && b.outstandingPaise > 0)
      .sort((a, b) => a.billDateIso.localeCompare(b.billDateIso));
  }, [selectedCustomer, bills]);

  const totalCustomerOutstandingPaise = useMemo(() => {
    if (!selectedCustomer) return 0;
    const validBills = bills.filter((b) => b.customerId === selectedCustomer.id && !b.isReversed);
    const validPays = payments.filter((p) => p.customerId === selectedCustomer.id && !p.isReversed);
    const validAdjs = adjustments.filter(
      (a) => a.customerId === selectedCustomer.id && (a.type === 'credit_note' || a.type === 'waiver')
    );
    return Math.max(
      0,
      validBills.reduce((s, b) => s + b.totalAmountPaise, 0) -
        validPays.reduce((s, p) => s + p.amountPaise, 0) -
        validAdjs.reduce((s, a) => s + a.amountPaise, 0)
    );
  }, [selectedCustomer, bills, payments, adjustments]);

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCustomer) {
      setError('Select a customer.');
      return;
    }

    let amountPaise = rupeesToPaise(amountRupees || '0');
    let manualAllocations: Array<{ billId: string; allocatedPaise: number }> | undefined;

    if (allocationMode === 'manual') {
      manualAllocations = openBills
        .map((b) => ({
          billId: b.id,
          allocatedPaise: rupeesToPaise(manualAmounts[b.id] || '0'),
        }))
        .filter((a) => a.allocatedPaise > 0);
      const manualSum = manualAllocations.reduce((s, a) => s + a.allocatedPaise, 0);
      if (!amountPaise && manualSum > 0) {
        amountPaise = manualSum;
      }
      if (manualAllocations.length === 0) {
        setError('Enter allocation amounts for at least one open bill.');
        return;
      }
    }

    if (amountPaise <= 0) {
      setError('Payment amount must be greater than ₹0.');
      return;
    }

    setSubmitting(true);
    setError(null);
    setReceiptInfo(null);

    try {
      const res = await recordPaymentWithWorkflow({
        shop,
        actor,
        customer: selectedCustomer,
        amountPaise,
        paymentDateIso: new Date().toISOString(),
        method,
        upiRef,
        notes,
        manualAllocations,
        existingBills: bills,
        existingPayments: payments,
        existingAdjustments: adjustments,
        existingReminderJobs: reminderJobs,
        simulateWhatsAppFailure: simulateFailure,
      });

      setReceiptInfo({
        paymentNumber: res.payment.paymentNumber,
        amountPaise: res.payment.amountPaise,
        remainingPaise: res.remainingOutstandingPaise,
        deliveryStatus: res.whatsappResult?.deliveryStatus,
        waMeUrl: res.whatsappResult?.waMeUrl,
        failureReason: res.whatsappResult?.failureReason,
      });
      setAmountRupees('');
      setUpiRef('');
      setNotes('');
      setManualAmounts({});
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to record payment.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmReverse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reverseTarget) return;
    const customer = customers.find((c) => c.id === reverseTarget.customerId);
    await reversePaymentWithAudit({
      shop,
      actor,
      payment: reverseTarget,
      customer,
      reason: reverseReason || 'Authorized payment reversal',
      allBills: bills,
      allPayments: payments,
      allAdjustments: adjustments,
    });
    setReverseTarget(null);
    setReverseReason('');
  };

  const sortedPayments = useMemo(
    () => [...payments].sort((a, b) => b.paymentDateIso.localeCompare(a.paymentDateIso)),
    [payments]
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
          Receive Payment &amp; Payment History
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Record partial or full payments, allocate across oldest or specific bills, and confirm via WhatsApp
        </p>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 p-3.5 text-sm text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {receiptInfo && (
        <div className="rounded-2xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/30 p-5 space-y-2">
          <div className="flex items-center gap-2 text-sm font-bold text-emerald-800 dark:text-emerald-200">
            <CheckCircle2 className="w-5 h-5 text-emerald-600" />
            <span>
              Payment {receiptInfo.paymentNumber} recorded ({formatINR(receiptInfo.amountPaise)}) ·
              Remaining Balance: {formatINR(receiptInfo.remainingPaise)}
            </span>
          </div>
          {receiptInfo.deliveryStatus && (
            <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-700 dark:text-slate-300">
              <span>
                WhatsApp Confirmation: <strong className="uppercase">{receiptInfo.deliveryStatus}</strong>
                {receiptInfo.failureReason ? ` — ${receiptInfo.failureReason}` : ''}
              </span>
              {receiptInfo.waMeUrl && (
                <a
                  href={receiptInfo.waMeUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                >
                  Send Receipt on WhatsApp
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
            </div>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Receive Payment Form */}
        <form
          onSubmit={(e) => void handleRecordPayment(e)}
          className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 h-fit"
        >
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            Record New Payment
          </h2>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Customer *
            </label>
            <select
              value={customerId}
              onChange={(e) => setCustomerId(e.target.value)}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2.5 text-sm"
            >
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.fullName} ({c.mobile})
                </option>
              ))}
            </select>
            {selectedCustomer && (
              <div className="mt-2 flex items-center justify-between text-xs bg-slate-50 dark:bg-slate-800/70 rounded-lg px-3 py-2">
                <span className="text-slate-500">Current Outstanding:</span>
                <span className="font-bold tabular-nums text-red-600 dark:text-red-400">
                  {formatINR(totalCustomerOutstandingPaise)}
                </span>
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Amount Received (₹) *
              </label>
              <div className="flex gap-1.5">
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  value={amountRupees}
                  onChange={(e) => setAmountRupees(e.target.value)}
                  placeholder="0"
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm tabular-nums"
                />
                {totalCustomerOutstandingPaise > 0 && (
                  <button
                    type="button"
                    onClick={() => setAmountRupees(String(totalCustomerOutstandingPaise / 100))}
                    className="px-2.5 py-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 whitespace-nowrap"
                  >
                    Full
                  </button>
                )}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Payment Method
              </label>
              <select
                value={method}
                onChange={(e) => setMethod(e.target.value as PaymentMethod)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm"
              >
                <option value="cash">Cash</option>
                <option value="upi">UPI</option>
                <option value="bank_transfer">Bank Transfer</option>
                <option value="other">Other</option>
              </select>
            </div>
          </div>

          {method === 'upi' && (
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                UPI Transaction Reference (Optional)
              </label>
              <input
                type="text"
                value={upiRef}
                onChange={(e) => setUpiRef(e.target.value)}
                placeholder="e.g. UTR 432198765432"
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm"
              />
            </div>
          )}

          {openBills.length > 0 && (
            <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Bill Allocation Mode
                </span>
                <div className="flex gap-1 p-0.5 rounded-md bg-slate-100 dark:bg-slate-800">
                  <button
                    type="button"
                    onClick={() => setAllocationMode('fifo')}
                    className={`px-2 py-1 rounded text-[11px] font-semibold ${
                      allocationMode === 'fifo'
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white'
                        : 'text-slate-500'
                    }`}
                  >
                    Auto (Oldest First)
                  </button>
                  <button
                    type="button"
                    onClick={() => setAllocationMode('manual')}
                    className={`px-2 py-1 rounded text-[11px] font-semibold ${
                      allocationMode === 'manual'
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white'
                        : 'text-slate-500'
                    }`}
                  >
                    Pick Specific Bills
                  </button>
                </div>
              </div>

              {allocationMode === 'manual' && (
                <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                  {openBills.map((b) => (
                    <div
                      key={b.id}
                      className="flex items-center justify-between gap-2 text-xs border border-slate-200 dark:border-slate-700 rounded-lg p-2"
                    >
                      <div className="min-w-0">
                        <p className="font-mono font-semibold truncate">{b.billNumber}</p>
                        <p className="text-slate-500">Due: {formatINR(b.outstandingPaise)}</p>
                      </div>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        max={b.outstandingPaise / 100}
                        value={manualAmounts[b.id] || ''}
                        onChange={(e) => {
                          const next = { ...manualAmounts, [b.id]: e.target.value };
                          setManualAmounts(next);
                          const sum = Object.values(next).reduce(
                            (acc, v) => acc + (parseFloat(v) || 0),
                            0
                          );
                          if (sum > 0) setAmountRupees(String(sum));
                        }}
                        placeholder="₹0"
                        className="w-24 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-1 text-right tabular-nums"
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Payment Notes
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional notes..."
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm"
            />
          </div>

          <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400 cursor-pointer">
            <input
              type="checkbox"
              checked={simulateFailure}
              onChange={(e) => setSimulateFailure(e.target.checked)}
              className="rounded border-slate-300 text-amber-600"
            />
            <span>Simulate WhatsApp API failure (Scenario 8 test)</span>
          </label>

          <button
            type="submit"
            disabled={submitting || !selectedCustomer}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 py-3 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60 min-h-[48px]"
          >
            <IndianRupee className="w-4 h-4" />
            <span>{submitting ? 'Recording...' : 'Record Payment & Send Receipt'}</span>
          </button>
        </form>

        {/* Payment History Table */}
        <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              Recorded Payments ({sortedPayments.length})
            </h2>
          </div>

          {sortedPayments.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
              No payments recorded yet.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {sortedPayments.map((pay) => (
                <div
                  key={pay.id}
                  className="p-4 flex flex-wrap items-center justify-between gap-3 hover:bg-slate-50/70 dark:hover:bg-slate-800/30"
                >
                  <div>
                    <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span className="font-mono font-semibold text-slate-900 dark:text-white">
                        {pay.paymentNumber}
                      </span>
                      <span>·</span>
                      <span className="uppercase">{pay.method}</span>
                      {pay.upiRef && <span>· Ref: {pay.upiRef}</span>}
                    </div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-white mt-0.5">
                      {pay.customerName}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {formatDateTimeReadable(pay.paymentDateIso)}
                      {pay.allocations.length > 0 &&
                        ` · Applied to ${pay.allocations.map((a) => a.billNumber).join(', ')}`}
                      {pay.isReversed ? ` · REVERSED (${pay.reversalReason})` : ''}
                    </p>
                  </div>

                  <div className="flex items-center gap-3">
                    <span
                      className={`text-sm font-bold tabular-nums ${
                        pay.isReversed
                          ? 'line-through text-slate-400'
                          : 'text-emerald-600 dark:text-emerald-400'
                      }`}
                    >
                      {formatINR(pay.amountPaise)}
                    </span>
                    {!pay.isReversed && (
                      <button
                        type="button"
                        onClick={() => setReverseTarget(pay)}
                        title="Reverse payment"
                        className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-red-600"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {reverseTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <form
            onSubmit={(e) => void handleConfirmReverse(e)}
            className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Reverse Payment {reverseTarget.paymentNumber}
              </h3>
              <button
                type="button"
                onClick={() => setReverseTarget(null)}
                className="p-1 rounded-lg text-slate-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Reversing restores the unpaid balance on allocated bills and writes an audit entry.
            </p>
            <input
              type="text"
              required
              value={reverseReason}
              onChange={(e) => setReverseReason(e.target.value)}
              placeholder="Reason for reversing payment..."
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReverseTarget(null)}
                className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-red-600 text-white text-xs font-semibold hover:bg-red-700"
              >
                Confirm Reversal
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
