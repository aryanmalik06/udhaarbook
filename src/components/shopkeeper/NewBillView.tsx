import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  Plus,
  Send,
  Trash2,
} from 'lucide-react';
import type {
  Bill,
  Customer,
  LedgerAdjustment,
  Payment,
  PaymentMethod,
  Product,
  Shop,
  UserProfile,
} from '../../types/udhaar.ts';
import { createBillWithWorkflow } from '../../services/udhaarService.ts';
import { formatINR, rupeesToPaise } from '../../utils/currency.ts';
import type { ShopNavTab } from './DashboardView.tsx';

interface DraftItemRow {
  id: string;
  name: string;
  quantity: string;
  unit: string;
  unitPriceRupees: string;
}

const UNITS = ['kg', 'g', 'L', 'ml', 'pcs', 'pack', 'box', 'dozen'];

export const NewBillView: React.FC<{
  shop: Shop;
  actor: UserProfile;
  customers: Customer[];
  products: Product[];
  bills: Bill[];
  payments: Payment[];
  adjustments: LedgerAdjustment[];
  initialCustomerId?: string;
  onNavigate: (tab: ShopNavTab, customerId?: string) => void;
}> = ({
  shop,
  actor,
  customers,
  products,
  bills,
  payments,
  adjustments,
  initialCustomerId,
  onNavigate,
}) => {
  const [customerId, setCustomerId] = useState(initialCustomerId || customers[0]?.id || '');
  const [billDateTime, setBillDateTime] = useState(() => {
    const now = new Date();
    now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
    return now.toISOString().slice(0, 16);
  });
  const [rows, setRows] = useState<DraftItemRow[]>([
    { id: '1', name: '', quantity: '1', unit: 'kg', unitPriceRupees: '' },
  ]);
  const [discountRupees, setDiscountRupees] = useState('0');
  const [initialPaymentRupees, setInitialPaymentRupees] = useState('0');
  const [initialPaymentMethod, setInitialPaymentMethod] = useState<PaymentMethod>('cash');
  const [notes, setNotes] = useState('');
  const [simulateFailure, setSimulateFailure] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successInfo, setSuccessInfo] = useState<{
    billNumber: string;
    totalPaise: number;
    outstandingPaise: number;
    deliveryStatus?: string;
    waMeUrl?: string;
    failureReason?: string;
  } | null>(null);

  const selectedCustomer = customers.find((c) => c.id === customerId) || null;

  const previousBalancePaise = useMemo(() => {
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

  const previewTotals = useMemo(() => {
    const subtotalPaise = rows.reduce((sum, r) => {
      const qty = parseFloat(r.quantity) || 0;
      const unitP = rupeesToPaise(r.unitPriceRupees || '0');
      return sum + Math.round(qty * unitP);
    }, 0);
    const discountPaise = Math.min(rupeesToPaise(discountRupees || '0'), subtotalPaise);
    const finalTotalPaise = Math.max(0, subtotalPaise - discountPaise);
    const paidNowPaise = Math.min(rupeesToPaise(initialPaymentRupees || '0'), finalTotalPaise);
    const billOutstandingPaise = Math.max(0, finalTotalPaise - paidNowPaise);
    return {
      subtotalPaise,
      discountPaise,
      finalTotalPaise,
      paidNowPaise,
      billOutstandingPaise,
      newTotalCustomerBalancePaise: previousBalancePaise + billOutstandingPaise,
    };
  }, [rows, discountRupees, initialPaymentRupees, previousBalancePaise]);

  const addRow = () => {
    setRows((prev) => [
      ...prev,
      { id: String(Date.now() + Math.random()), name: '', quantity: '1', unit: 'kg', unitPriceRupees: '' },
    ]);
  };

  const removeRow = (id: string) => {
    if (rows.length <= 1) return;
    setRows((prev) => prev.filter((r) => r.id !== id));
  };

  const updateRow = (id: string, patch: Partial<DraftItemRow>) => {
    setRows((prev) =>
      prev.map((r) => {
        if (r.id !== id) return r;
        const next = { ...r, ...patch };
        if (patch.name !== undefined) {
          const matched = products.find(
            (p) => p.name.toLowerCase() === patch.name?.trim().toLowerCase()
          );
          if (matched && !r.unitPriceRupees) {
            next.unit = matched.defaultUnit;
            next.unitPriceRupees = String(matched.defaultPricePaise / 100);
          }
        }
        return next;
      })
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCustomer) {
      setError('Please select a registered customer first.');
      return;
    }

    const parsedItems = rows
      .filter((r) => r.name.trim())
      .map((r) => ({
        name: r.name.trim(),
        quantity: parseFloat(r.quantity) || 0,
        unit: r.unit,
        unitPricePaise: rupeesToPaise(r.unitPriceRupees || '0'),
      }));

    if (parsedItems.length === 0) {
      setError('Add at least one product item.');
      return;
    }

    setSubmitting(true);
    setError(null);
    setSuccessInfo(null);

    try {
      const isoDate = new Date(billDateTime).toISOString();
      const result = await createBillWithWorkflow({
        shop,
        actor,
        customer: selectedCustomer,
        billDateIso: isoDate,
        items: parsedItems,
        discountPaise: rupeesToPaise(discountRupees || '0'),
        initialPaymentPaise: rupeesToPaise(initialPaymentRupees || '0'),
        initialPaymentMethod,
        notes,
        existingBills: bills,
        existingPayments: payments,
        existingAdjustments: adjustments,
        simulateWhatsAppFailure: simulateFailure,
      });

      setSuccessInfo({
        billNumber: result.bill.billNumber,
        totalPaise: result.bill.totalAmountPaise,
        outstandingPaise: result.bill.outstandingPaise,
        deliveryStatus: result.whatsappResult?.deliveryStatus,
        waMeUrl: result.whatsappResult?.waMeUrl,
        failureReason: result.whatsappResult?.failureReason,
      });

      // Reset item rows for next bill
      setRows([{ id: String(Date.now()), name: '', quantity: '1', unit: 'kg', unitPriceRupees: '' }]);
      setDiscountRupees('0');
      setInitialPaymentRupees('0');
      setNotes('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create bill.');
    } finally {
      setSubmitting(false);
    }
  };

  if (customers.length === 0) {
    return (
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center space-y-3">
        <h2 className="text-lg font-bold text-slate-900 dark:text-white">
          Register a customer before creating a bill
        </h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Every Udhaar bill is linked to a verified customer profile and WhatsApp number.
        </p>
        <button
          type="button"
          onClick={() => onNavigate('customers')}
          className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
        >
          Go to Customers
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
          Create New Udhaar Bill
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Add multiple items, calculate backend totals, update customer ledger, and send WhatsApp record
        </p>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 p-3.5 text-sm text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {successInfo && (
        <div className="rounded-2xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/30 p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-emerald-800 dark:text-emerald-200 font-semibold text-sm">
              <CheckCircle2 className="w-5 h-5 text-emerald-600" />
              <span>
                Bill {successInfo.billNumber} saved ({formatINR(successInfo.totalPaise)} · Due:{' '}
                {formatINR(successInfo.outstandingPaise)})
              </span>
            </div>
            {selectedCustomer && (
              <button
                type="button"
                onClick={() => onNavigate('ledger', selectedCustomer.id)}
                className="text-xs font-semibold text-emerald-700 dark:text-emerald-300 underline"
              >
                Open Customer Ledger
              </button>
            )}
          </div>

          {successInfo.deliveryStatus && (
            <div className="text-xs text-slate-700 dark:text-slate-300 flex flex-wrap items-center justify-between gap-3">
              <span>
                WhatsApp Status: <strong className="uppercase">{successInfo.deliveryStatus}</strong>
                {successInfo.failureReason ? ` — ${successInfo.failureReason}` : ''}
              </span>
              {successInfo.waMeUrl && (
                <a
                  href={successInfo.waMeUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                >
                  <span>Share via WhatsApp</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
            </div>
          )}
        </div>
      )}

      <form onSubmit={(e) => void handleSubmit(e)} className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 space-y-5">
          {/* Customer & Date Selection */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Select Customer *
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
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Bill Date &amp; Time *
              </label>
              <input
                type="datetime-local"
                required
                value={billDateTime}
                onChange={(e) => setBillDateTime(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2.5 text-sm"
              />
            </div>
          </div>

          {/* Multi-Item Table */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Purchased Items
              </h2>
              <button
                type="button"
                onClick={addRow}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Product
              </button>
            </div>

            <datalist id="shop-products-catalog">
              {products.map((p) => (
                <option key={p.id} value={p.name} />
              ))}
            </datalist>

            <div className="space-y-3">
              {rows.map((row, index) => {
                const lineTotal =
                  Math.round((parseFloat(row.quantity) || 0) * rupeesToPaise(row.unitPriceRupees || '0'));
                return (
                  <div
                    key={row.id}
                    className="grid grid-cols-12 gap-2 items-end pb-3 border-b border-slate-100 dark:border-slate-800 last:border-b-0 last:pb-0"
                  >
                    <div className="col-span-12 sm:col-span-4">
                      <label className="block text-[11px] text-slate-500 mb-1">
                        Item #{index + 1}
                      </label>
                      <input
                        type="text"
                        required
                        list="shop-products-catalog"
                        value={row.name}
                        onChange={(e) => updateRow(row.id, { name: e.target.value })}
                        placeholder="e.g. Rice, Sugar, Oil"
                        className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm"
                      />
                    </div>
                    <div className="col-span-4 sm:col-span-2">
                      <label className="block text-[11px] text-slate-500 mb-1">Qty</label>
                      <input
                        type="number"
                        step="0.01"
                        min="0.01"
                        required
                        value={row.quantity}
                        onChange={(e) => updateRow(row.id, { quantity: e.target.value })}
                        className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-2 text-sm tabular-nums"
                      />
                    </div>
                    <div className="col-span-4 sm:col-span-2">
                      <label className="block text-[11px] text-slate-500 mb-1">Unit</label>
                      <select
                        value={row.unit}
                        onChange={(e) => updateRow(row.id, { unit: e.target.value })}
                        className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-2 text-sm"
                      >
                        {UNITS.map((u) => (
                          <option key={u} value={u}>
                            {u}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="col-span-4 sm:col-span-2">
                      <label className="block text-[11px] text-slate-500 mb-1">Unit Price (₹)</label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        required
                        value={row.unitPriceRupees}
                        onChange={(e) => updateRow(row.id, { unitPriceRupees: e.target.value })}
                        placeholder="0"
                        className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-2 text-sm tabular-nums"
                      />
                    </div>
                    <div className="col-span-12 sm:col-span-2 flex items-center justify-between sm:justify-end gap-2 pt-1">
                      <span className="text-sm font-bold tabular-nums text-slate-900 dark:text-white">
                        {formatINR(lineTotal)}
                      </span>
                      {rows.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removeRow(row.id)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30"
                          aria-label="Remove item"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Discount & Initial Payment */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Discount (₹)
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={discountRupees}
                onChange={(e) => setDiscountRupees(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm tabular-nums"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Payment Received Now (₹)
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={initialPaymentRupees}
                onChange={(e) => setInitialPaymentRupees(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm tabular-nums"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Payment Method
              </label>
              <select
                value={initialPaymentMethod}
                onChange={(e) => setInitialPaymentMethod(e.target.value as PaymentMethod)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm"
              >
                <option value="cash">Cash</option>
                <option value="upi">UPI</option>
                <option value="bank_transfer">Bank Transfer</option>
                <option value="other">Other</option>
              </select>
            </div>

            <div className="sm:col-span-3">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Bill Notes (Optional)
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Any remarks for this bill..."
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm"
              />
            </div>
          </div>
        </div>

        {/* Summary & Submit Column */}
        <div className="lg:col-span-4 space-y-4">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 sticky top-20">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              Bill Summary
            </h2>

            <div className="space-y-2 text-sm">
              <div className="flex justify-between text-slate-600 dark:text-slate-300">
                <span>Subtotal</span>
                <span className="tabular-nums font-medium">{formatINR(previewTotals.subtotalPaise)}</span>
              </div>
              <div className="flex justify-between text-slate-600 dark:text-slate-300">
                <span>Discount</span>
                <span className="tabular-nums font-medium">-{formatINR(previewTotals.discountPaise)}</span>
              </div>
              <div className="flex justify-between text-slate-900 dark:text-white font-bold pt-2 border-t border-slate-100 dark:border-slate-800">
                <span>Final Bill Amount</span>
                <span className="tabular-nums">{formatINR(previewTotals.finalTotalPaise)}</span>
              </div>
              <div className="flex justify-between text-emerald-600 dark:text-emerald-400">
                <span>Payment Received</span>
                <span className="tabular-nums font-medium">{formatINR(previewTotals.paidNowPaise)}</span>
              </div>
              <div className="flex justify-between text-red-600 dark:text-red-400 font-bold">
                <span>Bill Outstanding</span>
                <span className="tabular-nums">{formatINR(previewTotals.billOutstandingPaise)}</span>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-1 text-xs text-slate-500 dark:text-slate-400">
              <div className="flex justify-between">
                <span>Previous Customer Balance</span>
                <span className="tabular-nums">{formatINR(previousBalancePaise)}</span>
              </div>
              <div className="flex justify-between font-semibold text-slate-900 dark:text-white">
                <span>New Total Balance</span>
                <span className="tabular-nums">{formatINR(previewTotals.newTotalCustomerBalancePaise)}</span>
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400 pt-2 cursor-pointer">
              <input
                type="checkbox"
                checked={simulateFailure}
                onChange={(e) => setSimulateFailure(e.target.checked)}
                className="rounded border-slate-300 text-amber-600"
              />
              <span>Simulate WhatsApp API failure (test retry log)</span>
            </label>

            <button
              type="submit"
              disabled={submitting}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 py-3 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60 transition-colors min-h-[48px]"
            >
              <Send className="w-4 h-4" />
              <span>{submitting ? 'Saving Bill...' : 'Save Bill & Notify Customer'}</span>
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};
