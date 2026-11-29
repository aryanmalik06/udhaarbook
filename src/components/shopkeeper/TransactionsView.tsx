import React, { useMemo, useState } from 'react';
import {
  Bell,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  IndianRupee,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';
import type {
  Bill,
  Customer,
  LedgerAdjustment,
  Payment,
  ReminderJob,
  Shop,
  UserProfile,
} from '../../types/udhaar.ts';
import {
  reverseBillWithAudit,
  sendManualBillReminder,
} from '../../services/udhaarService.ts';
import { formatDateTimeReadable, formatINR } from '../../utils/currency.ts';
import type { ShopNavTab } from './DashboardView.tsx';

export const TransactionsView: React.FC<{
  shop: Shop;
  actor: UserProfile;
  customers: Customer[];
  bills: Bill[];
  payments: Payment[];
  adjustments: LedgerAdjustment[];
  reminderJobs: ReminderJob[];
  onNavigate: (tab: ShopNavTab, customerId?: string) => void;
}> = ({
  shop,
  actor,
  customers,
  bills,
  payments,
  adjustments,
  reminderJobs,
  onNavigate,
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'unpaid' | 'partial' | 'paid' | 'reversed'>('all');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [reverseTarget, setReverseTarget] = useState<Bill | null>(null);
  const [reverseReason, setReverseReason] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ text: string; waMeUrl?: string } | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return bills
      .filter((b) => {
        if (statusFilter === 'reversed' && !b.isReversed) return false;
        if (statusFilter !== 'all' && statusFilter !== 'reversed') {
          if (b.isReversed || b.paymentStatus !== statusFilter) return false;
        }
        if (!q) return true;
        return (
          b.billNumber.toLowerCase().includes(q) ||
          b.customerName.toLowerCase().includes(q) ||
          b.items.some((i) => i.name.toLowerCase().includes(q))
        );
      })
      .sort((a, b) => b.billDateIso.localeCompare(a.billDateIso));
  }, [bills, search, statusFilter]);

  const handleSendReminder = async (bill: Bill) => {
    const customer = customers.find((c) => c.id === bill.customerId);
    if (!customer) return;
    setBusyId(bill.id);
    setBanner(null);
    try {
      const res = await sendManualBillReminder({ shop, customer, bill });
      setBanner({
        text: `Reminder processed for ${bill.billNumber}: ${res.deliveryStatus.toUpperCase()}${res.failureReason ? ` (${res.failureReason})` : ''}`,
        waMeUrl: res.waMeUrl,
      });
    } catch (err) {
      setBanner({ text: err instanceof Error ? err.message : 'Unable to send reminder.' });
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmReverse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reverseTarget) return;
    setBusyId(reverseTarget.id);
    try {
      const customer = customers.find((c) => c.id === reverseTarget.customerId);
      await reverseBillWithAudit({
        shop,
        actor,
        bill: reverseTarget,
        customer,
        reason: reverseReason || 'Shopkeeper authorized reversal',
        allBills: bills,
        allPayments: payments,
        allAdjustments: adjustments,
        allReminderJobs: reminderJobs,
      });
      setReverseTarget(null);
      setReverseReason('');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
            Credit Bills &amp; Transactions ({bills.length})
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Inspect line items, trigger reminders on unpaid bills, or record authorized reversals
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('new_bill')}
          className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 min-h-[40px]"
        >
          + New Credit Bill
        </button>
      </div>

      {banner && (
        <div className="rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/30 p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs text-emerald-900 dark:text-emerald-200">
          <span>{banner.text}</span>
          {banner.waMeUrl && (
            <a
              href={banner.waMeUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-md bg-emerald-600 px-3 py-1.5 font-semibold text-white hover:bg-emerald-700"
            >
              Open WhatsApp Share
            </a>
          )}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[240px] max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search bill #, customer, or product..."
            className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 pl-9 pr-3 py-2 text-sm"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
          {(['all', 'unpaid', 'partial', 'paid', 'reversed'] as const).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setStatusFilter(s)}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold capitalize transition-colors ${
                statusFilter === s
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              {s}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center text-sm text-slate-500 dark:text-slate-400">
          No credit bills match the selected filter.
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((bill) => {
            const expanded = expandedId === bill.id;
            const statusText = bill.isReversed
              ? 'Reversed'
              : bill.paymentStatus === 'paid'
                ? 'Fully Paid'
                : bill.paymentStatus === 'partial'
                  ? 'Partially Paid'
                  : 'Outstanding';
            const statusColor = bill.isReversed
              ? 'text-slate-500'
              : bill.paymentStatus === 'paid'
                ? 'text-emerald-600 dark:text-emerald-400'
                : bill.paymentStatus === 'partial'
                  ? 'text-amber-600 dark:text-amber-400'
                  : 'text-red-600 dark:text-red-400';

            return (
              <div
                key={bill.id}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span className="font-mono font-semibold text-slate-900 dark:text-white">
                        {bill.billNumber}
                      </span>
                      <span>·</span>
                      <span>{formatDateTimeReadable(bill.billDateIso)}</span>
                    </div>
                    <div className="flex items-center gap-3 mt-1">
                      <button
                        type="button"
                        onClick={() => onNavigate('ledger', bill.customerId)}
                        className="text-sm font-bold text-slate-900 dark:text-white hover:text-emerald-600"
                      >
                        {bill.customerName}
                      </button>
                      <span className={`inline-flex items-center gap-1 text-xs font-semibold ${statusColor}`}>
                        {bill.paymentStatus === 'paid' ? (
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        ) : (
                          <Clock className="w-3.5 h-3.5" />
                        )}
                        {statusText}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-4">
                    <div className="text-right">
                      <p className="text-sm font-bold tabular-nums text-slate-900 dark:text-white">
                        {formatINR(bill.totalAmountPaise)}
                      </p>
                      <p className="text-xs tabular-nums text-slate-500 dark:text-slate-400">
                        Paid {formatINR(bill.paidAmountPaise)} · Due {formatINR(bill.outstandingPaise)}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5">
                      {!bill.isReversed && bill.outstandingPaise > 0 && (
                        <>
                          <button
                            type="button"
                            onClick={() => onNavigate('payments', bill.customerId)}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                          >
                            <IndianRupee className="w-3.5 h-3.5" />
                            Pay
                          </button>
                          <button
                            type="button"
                            disabled={busyId === bill.id}
                            onClick={() => void handleSendReminder(bill)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
                          >
                            <Bell className="w-3.5 h-3.5 text-amber-600" />
                            Remind
                          </button>
                        </>
                      )}
                      {!bill.isReversed && (
                        <button
                          type="button"
                          onClick={() => setReverseTarget(bill)}
                          title="Reverse bill with audit log"
                          className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-red-600"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setExpandedId(expanded ? null : bill.id)}
                        className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                        aria-label="Toggle items"
                      >
                        {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                </div>

                {expanded && (
                  <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2 text-xs">
                    <table className="w-full">
                      <thead>
                        <tr className="text-slate-500 border-b border-slate-100 dark:border-slate-800">
                          <th className="text-left pb-1">Product</th>
                          <th className="text-right pb-1">Qty</th>
                          <th className="text-right pb-1">Unit Price</th>
                          <th className="text-right pb-1">Total</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800/50">
                        {bill.items.map((it, idx) => (
                          <tr key={idx}>
                            <td className="py-1.5 font-medium">{it.name}</td>
                            <td className="py-1.5 text-right tabular-nums">
                              {it.quantity} {it.unit}
                            </td>
                            <td className="py-1.5 text-right tabular-nums">
                              {formatINR(it.unitPricePaise)}
                            </td>
                            <td className="py-1.5 text-right tabular-nums font-semibold">
                              {formatINR(it.totalPricePaise)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    {bill.reversalReason && (
                      <p className="text-red-600 dark:text-red-400">
                        Reversal Reason: {bill.reversalReason}
                      </p>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Reversal Confirmation Modal */}
      {reverseTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <form
            onSubmit={(e) => void handleConfirmReverse(e)}
            className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Reverse Bill {reverseTarget.billNumber}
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
              Financial records are never silently erased. Reversing marks this bill as void and
              logs an immutable audit entry.
            </p>
            <input
              type="text"
              required
              value={reverseReason}
              onChange={(e) => setReverseReason(e.target.value)}
              placeholder="Enter reason for reversal..."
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
                disabled={busyId === reverseTarget.id}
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
