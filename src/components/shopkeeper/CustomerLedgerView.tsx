import React, { useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  ExternalLink,
  FileSpreadsheet,
  MessageSquare,
} from 'lucide-react';
import type {
  Bill,
  Customer,
  LedgerAdjustment,
  MessageLog,
  Payment,
  Shop,
} from '../../types/udhaar.ts';
import { getLedgerUrl } from '../../services/udhaarService.ts';
import {
  buildWaMeUrl,
  formatDateTimeReadable,
  formatINR,
} from '../../utils/currency.ts';
import {
  exportCustomerStatementExcel,
  exportCustomerStatementPDF,
} from '../../utils/exportReports.ts';
import type { ShopNavTab } from './DashboardView.tsx';

export const CustomerLedgerView: React.FC<{
  shop: Shop;
  customers: Customer[];
  bills: Bill[];
  payments: Payment[];
  adjustments: LedgerAdjustment[];
  messageLogs: MessageLog[];
  selectedCustomerId?: string;
  onSelectCustomer: (id: string) => void;
  onNavigate: (tab: ShopNavTab, customerId?: string) => void;
  onOpenPublicLedger: (token: string) => void;
}> = ({
  shop,
  customers,
  bills,
  payments,
  adjustments,
  messageLogs,
  selectedCustomerId,
  onSelectCustomer,
  onNavigate,
  onOpenPublicLedger,
}) => {
  const activeCustomer =
    customers.find((c) => c.id === selectedCustomerId) || customers[0] || null;
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [copied, setCopied] = useState(false);

  const ledgerData = useMemo(() => {
    if (!activeCustomer) return null;
    const custBills = bills
      .filter((b) => b.customerId === activeCustomer.id)
      .filter((b) => {
        const d = b.billDateIso.slice(0, 10);
        if (dateFrom && d < dateFrom) return false;
        if (dateTo && d > dateTo) return false;
        return true;
      })
      .sort((a, b) => b.billDateIso.localeCompare(a.billDateIso));

    const custPayments = payments
      .filter((p) => p.customerId === activeCustomer.id)
      .filter((p) => {
        const d = p.paymentDateIso.slice(0, 10);
        if (dateFrom && d < dateFrom) return false;
        if (dateTo && d > dateTo) return false;
        return true;
      })
      .sort((a, b) => b.paymentDateIso.localeCompare(a.paymentDateIso));

    const custLogs = messageLogs
      .filter((m) => m.customerId === activeCustomer.id)
      .slice(0, 25);

    const allValidBills = bills.filter((b) => b.customerId === activeCustomer.id && !b.isReversed);
    const allValidPays = payments.filter((p) => p.customerId === activeCustomer.id && !p.isReversed);
    const allValidAdjs = adjustments.filter(
      (a) => a.customerId === activeCustomer.id && (a.type === 'credit_note' || a.type === 'waiver')
    );

    const totalCreditPaise = allValidBills.reduce((s, b) => s + b.totalAmountPaise, 0);
    const totalPaidPaise = allValidPays.reduce((s, p) => s + p.amountPaise, 0);
    const totalAdjustedPaise = allValidAdjs.reduce((s, a) => s + a.amountPaise, 0);
    const remainingPaise = Math.max(0, totalCreditPaise - totalPaidPaise - totalAdjustedPaise);

    return {
      custBills,
      custPayments,
      custLogs,
      totalCreditPaise,
      totalPaidPaise,
      remainingPaise,
    };
  }, [activeCustomer, bills, payments, adjustments, messageLogs, dateFrom, dateTo]);

  if (!activeCustomer || !ledgerData) {
    return (
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center text-sm text-slate-500">
        Add a customer first to view their ledger.
      </div>
    );
  }

  const shareUrl = getLedgerUrl(activeCustomer.ledgerShareToken);

  const handleCopy = async () => {
    await navigator.clipboard.writeText(shareUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
            Customer Ledger
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Complete itemized history, payment allocations, and WhatsApp notification records
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={activeCustomer.id}
            onChange={(e) => onSelectCustomer(e.target.value)}
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm font-medium"
          >
            {customers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.fullName} ({c.mobile})
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => onNavigate('new_bill', activeCustomer.id)}
            className="rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
          >
            + Add Bill
          </button>
          <button
            type="button"
            onClick={() => onNavigate('payments', activeCustomer.id)}
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold"
          >
            Receive Payment
          </button>
        </div>
      </div>

      {/* Customer Balance Banner & Share Link */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {activeCustomer.customerCode} · Mobile: {activeCustomer.mobile} · WhatsApp:{' '}
              {activeCustomer.whatsappNumber}
            </p>
            <h2 className="text-xl font-bold text-slate-900 dark:text-white mt-0.5">
              {activeCustomer.fullName}
            </h2>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void handleCopy()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Link Copied' : 'Copy Customer Link'}
            </button>
            <button
              type="button"
              onClick={() => onOpenPublicLedger(activeCustomer.ledgerShareToken)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              Open Link
            </button>
            <a
              href={buildWaMeUrl(
                activeCustomer.whatsappNumber || activeCustomer.mobile,
                `Hello ${activeCustomer.fullName}, view your digital UdhaarBook ledger with ${shop.name} here: ${shareUrl}`
              )}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 px-3 py-1.5 text-xs font-semibold"
            >
              <MessageSquare className="w-3.5 h-3.5" />
              Share via WhatsApp
            </a>
            <button
              type="button"
              onClick={() =>
                exportCustomerStatementPDF({
                  shopName: shop.name,
                  shopPhone: shop.phone,
                  shopAddress: shop.address,
                  customerName: activeCustomer.fullName,
                  customerCode: activeCustomer.customerCode,
                  customerMobile: activeCustomer.mobile,
                  totalCreditPaise: ledgerData.totalCreditPaise,
                  totalPaidPaise: ledgerData.totalPaidPaise,
                  outstandingPaise: ledgerData.remainingPaise,
                  bills: ledgerData.custBills,
                  payments: ledgerData.custPayments,
                })
              }
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
            >
              <Download className="w-3.5 h-3.5" />
              PDF Statement
            </button>
            <button
              type="button"
              onClick={() =>
                exportCustomerStatementExcel({
                  customerName: activeCustomer.fullName,
                  bills: ledgerData.custBills,
                  payments: ledgerData.custPayments,
                })
              }
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              Excel
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4 border-t border-slate-200 dark:border-slate-800">
          <div>
            <p className="text-xs text-slate-500">Total Credit Given</p>
            <p className="text-xl font-bold tabular-nums text-slate-900 dark:text-white mt-1">
              {formatINR(ledgerData.totalCreditPaise)}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Total Payments Received</p>
            <p className="text-xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400 mt-1">
              {formatINR(ledgerData.totalPaidPaise)}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Remaining Balance</p>
            <p
              className={`text-xl font-bold tabular-nums mt-1 ${
                ledgerData.remainingPaise > 0
                  ? 'text-red-600 dark:text-red-400'
                  : 'text-emerald-600 dark:text-emerald-400'
              }`}
            >
              {formatINR(ledgerData.remainingPaise)}
            </p>
          </div>
        </div>
      </div>

      {/* Date Filters */}
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5">
        <span className="text-xs font-medium text-slate-600 dark:text-slate-300">Date Range:</span>
        <input
          type="date"
          value={dateFrom}
          onChange={(e) => setDateFrom(e.target.value)}
          className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1.5 text-xs"
        />
        <span className="text-xs text-slate-400">to</span>
        <input
          type="date"
          value={dateTo}
          onChange={(e) => setDateTo(e.target.value)}
          className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1.5 text-xs"
        />
        {(dateFrom || dateTo) && (
          <button
            type="button"
            onClick={() => {
              setDateFrom('');
              setDateTo('');
            }}
            className="text-xs font-semibold text-emerald-600 hover:underline"
          >
            Reset
          </button>
        )}
      </div>

      {/* Bills & Payments Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 space-y-3">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            Bills &amp; Purchased Items ({ledgerData.custBills.length})
          </h3>
          {ledgerData.custBills.length === 0 ? (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 text-sm text-slate-500">
              No bills recorded for this customer.
            </div>
          ) : (
            ledgerData.custBills.map((b) => {
              const color = b.isReversed
                ? 'text-slate-500'
                : b.paymentStatus === 'paid'
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : b.paymentStatus === 'partial'
                    ? 'text-amber-600 dark:text-amber-400'
                    : 'text-red-600 dark:text-red-400';
              return (
                <div
                  key={b.id}
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-xs font-mono font-semibold text-slate-900 dark:text-white">
                        {b.billNumber} ·{' '}
                        <span className="font-sans font-normal text-slate-500">
                          {formatDateTimeReadable(b.billDateIso)}
                        </span>
                      </p>
                      <span className={`inline-flex items-center gap-1 text-xs font-semibold mt-0.5 ${color}`}>
                        {b.paymentStatus === 'paid' ? (
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        ) : (
                          <Clock className="w-3.5 h-3.5" />
                        )}
                        {b.isReversed
                          ? 'Reversed'
                          : b.paymentStatus === 'paid'
                            ? 'Fully Paid'
                            : b.paymentStatus === 'partial'
                              ? 'Partially Paid'
                              : 'Outstanding'}
                      </span>
                    </div>
                    <div className="text-right text-xs">
                      <p className="text-sm font-bold tabular-nums text-slate-900 dark:text-white">
                        {formatINR(b.totalAmountPaise)}
                      </p>
                      <p className="tabular-nums text-slate-500">
                        Paid {formatINR(b.paidAmountPaise)} · Due {formatINR(b.outstandingPaise)}
                      </p>
                    </div>
                  </div>

                  <div className="border-t border-slate-100 dark:border-slate-800 pt-2 text-xs space-y-1">
                    {b.items.map((it, idx) => (
                      <div key={idx} className="flex justify-between text-slate-600 dark:text-slate-300">
                        <span>
                          {it.name} ({it.quantity} {it.unit})
                        </span>
                        <span className="tabular-nums font-medium">{formatINR(it.totalPricePaise)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })
          )}
        </div>

        <div className="lg:col-span-5 space-y-6">
          <div className="space-y-3">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Payments ({ledgerData.custPayments.length})
            </h3>
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800">
              {ledgerData.custPayments.length === 0 ? (
                <p className="p-4 text-xs text-slate-500">No payments yet.</p>
              ) : (
                ledgerData.custPayments.map((p) => (
                  <div key={p.id} className="p-3.5 flex items-center justify-between gap-2 text-xs">
                    <div>
                      <p className="font-mono font-semibold text-slate-900 dark:text-white">
                        {p.paymentNumber} · {p.method.toUpperCase()}
                      </p>
                      <p className="text-slate-500">{formatDateTimeReadable(p.paymentDateIso)}</p>
                    </div>
                    <span className="font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                      {formatINR(p.amountPaise)}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="space-y-3">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              WhatsApp Notification History ({ledgerData.custLogs.length})
            </h3>
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800">
              {ledgerData.custLogs.length === 0 ? (
                <p className="p-4 text-xs text-slate-500">No WhatsApp messages logged yet.</p>
              ) : (
                ledgerData.custLogs.map((m) => (
                  <div key={m.id} className="p-3.5 space-y-1 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold capitalize text-slate-900 dark:text-white">
                        {m.messageType.replace('_', ' ')}
                      </span>
                      <span className="font-mono uppercase text-[11px] text-slate-500">
                        {m.deliveryStatus}
                      </span>
                    </div>
                    {m.failureReason && (
                      <p className="text-[11px] text-amber-600 dark:text-amber-400">{m.failureReason}</p>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
