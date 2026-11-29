import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  BookOpenCheck,
  CheckCircle2,
  Clock,
  Download,
  FileSpreadsheet,
  Flag,
  MessageSquare,
  Moon,
  Sun,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext.tsx';
import { useTheme } from '../hooks/useTheme.ts';
import {
  fetchLedgerShareByToken,
  submitCustomerDispute,
} from '../services/udhaarService.ts';
import type { LedgerShare } from '../types/udhaar.ts';
import {
  buildWaMeUrl,
  formatDateReadable,
  formatDateTimeReadable,
  formatINR,
} from '../utils/currency.ts';
import {
  exportCustomerStatementExcel,
  exportCustomerStatementPDF,
} from '../utils/exportReports.ts';

export const CustomerPublicLedger: React.FC<{
  shareToken: string;
  onExit: () => void;
}> = ({ shareToken, onExit }) => {
  const { firebaseUser, signInWithGoogle } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const [share, setShare] = useState<LedgerShare | null>(null);
  const [loading, setLoading] = useState(true);
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [disputeTarget, setDisputeTarget] = useState<{
    entityType: 'bill' | 'payment';
    entityId: string;
    entityRef: string;
  } | null>(null);
  const [disputeReason, setDisputeReason] = useState('');
  const [submittingDispute, setSubmittingDispute] = useState(false);
  const [disputeFeedback, setDisputeFeedback] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetchLedgerShareByToken(shareToken)
      .then((res) => {
        if (active) setShare(res);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [shareToken]);

  const filteredBills = useMemo(() => {
    if (!share) return [];
    return share.bills.filter((b) => {
      const d = b.billDateIso.slice(0, 10);
      if (dateFrom && d < dateFrom) return false;
      if (dateTo && d > dateTo) return false;
      return true;
    });
  }, [share, dateFrom, dateTo]);

  const filteredPayments = useMemo(() => {
    if (!share) return [];
    return share.payments.filter((p) => {
      const d = p.paymentDateIso.slice(0, 10);
      if (dateFrom && d < dateFrom) return false;
      if (dateTo && d > dateTo) return false;
      return true;
    });
  }, [share, dateFrom, dateTo]);

  const handleSubmitDispute = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!share || !disputeTarget || !firebaseUser) return;
    if (disputeReason.trim().length < 5) {
      setDisputeFeedback('Please provide at least 5 characters explaining the issue.');
      return;
    }
    setSubmittingDispute(true);
    setDisputeFeedback(null);
    try {
      await submitCustomerDispute({
        share,
        reportedByUid: firebaseUser.uid,
        entityType: disputeTarget.entityType,
        entityId: disputeTarget.entityId,
        entityRef: disputeTarget.entityRef,
        reason: disputeReason,
      });
      setDisputeFeedback('Dispute logged! Both the shopkeeper and platform team can review it.');
      setDisputeReason('');
    } catch (err) {
      setDisputeFeedback(err instanceof Error ? err.message : 'Unable to submit dispute.');
    } finally {
      setSubmittingDispute(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-6">
        <div className="text-sm text-slate-600 dark:text-slate-300">Loading customer ledger...</div>
      </div>
    );
  }

  if (!share || share.revoked) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 text-center space-y-4">
          <AlertCircle className="w-10 h-10 text-red-600 mx-auto" />
          <h1 className="text-lg font-bold text-slate-900 dark:text-white">
            Ledger link unavailable
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            This customer ledger link is invalid or has been revoked by the shopkeeper. Please ask
            your shopkeeper for a fresh WhatsApp link.
          </p>
          <button
            type="button"
            onClick={onExit}
            className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
          >
            <ArrowLeft className="w-4 h-4" />
            Return to UdhaarBook
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 pb-12">
      <header className="sticky top-0 z-30 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md">
        <div className="max-w-5xl mx-auto px-4 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-8 h-8 rounded-lg bg-emerald-600 text-white flex items-center justify-center shrink-0">
              <BookOpenCheck className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-bold truncate text-slate-900 dark:text-white">
                {share.shopName}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                Digital Customer Ledger · Read-Only
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={toggleTheme}
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label="Toggle theme"
            >
              {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={onExit}
              className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              Exit
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 py-6 space-y-6">
        {/* Customer Summary Header */}
        <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {share.customerCode} · {share.customerMobile}
              </p>
              <h1 className="text-2xl font-bold text-slate-900 dark:text-white mt-0.5">
                {share.customerName}
              </h1>
              {share.shopPhone && (
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Shop Contact: {share.shopPhone}
                  {share.shopAddress ? ` · ${share.shopAddress}` : ''}
                </p>
              )}
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() =>
                  exportCustomerStatementPDF({
                    shopName: share.shopName,
                    shopPhone: share.shopPhone,
                    shopAddress: share.shopAddress,
                    customerName: share.customerName,
                    customerCode: share.customerCode,
                    customerMobile: share.customerMobile,
                    totalCreditPaise: share.totalCreditPaise,
                    totalPaidPaise: share.totalPaidPaise,
                    outstandingPaise: share.outstandingPaise,
                    bills: filteredBills,
                    payments: filteredPayments,
                  })
                }
                className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 transition-colors min-h-[40px]"
              >
                <Download className="w-4 h-4" />
                Download PDF
              </button>
              <button
                type="button"
                onClick={() =>
                  exportCustomerStatementExcel({
                    customerName: share.customerName,
                    bills: filteredBills,
                    payments: filteredPayments,
                  })
                }
                className="inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors min-h-[40px]"
              >
                <FileSpreadsheet className="w-4 h-4" />
                Excel
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4 border-t border-slate-200 dark:border-slate-800">
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">Total Credit</p>
              <p className="text-xl font-bold tabular-nums text-slate-900 dark:text-white mt-1">
                {formatINR(share.totalCreditPaise)}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">Total Payments Made</p>
              <p className="text-xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400 mt-1">
                {formatINR(share.totalPaidPaise)}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">Pending Balance</p>
              <p
                className={`text-xl font-bold tabular-nums mt-1 ${
                  share.outstandingPaise > 0
                    ? 'text-red-600 dark:text-red-400'
                    : 'text-emerald-600 dark:text-emerald-400'
                }`}
              >
                {formatINR(share.outstandingPaise)}
              </p>
            </div>
          </div>
        </section>

        {/* Date Filter Bar */}
        <section className="flex flex-wrap items-center gap-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5">
          <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
            Filter by date:
          </span>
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
              className="text-xs font-medium text-emerald-600 hover:underline"
            >
              Clear
            </button>
          )}
        </section>

        {/* Purchased Bills List */}
        <section className="space-y-3">
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            Credit Bills &amp; Purchased Items ({filteredBills.length})
          </h2>

          {filteredBills.length === 0 ? (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 text-sm text-slate-500 dark:text-slate-400">
              No bills found for the selected filter.
            </div>
          ) : (
            <div className="space-y-3">
              {filteredBills.map((bill) => {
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
                    className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                          <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                            {bill.billNumber}
                          </span>
                          <span>·</span>
                          <span>{formatDateTimeReadable(bill.billDateIso)}</span>
                        </div>
                        <div className={`mt-1 inline-flex items-center gap-1.5 text-xs font-semibold ${statusColor}`}>
                          {bill.paymentStatus === 'paid' ? (
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          ) : (
                            <Clock className="w-3.5 h-3.5" />
                          )}
                          <span>
                            {bill.isReversed
                              ? 'Reversed'
                              : bill.paymentStatus === 'paid'
                                ? 'Fully Paid'
                                : bill.paymentStatus === 'partial'
                                  ? 'Partially Paid'
                                  : 'Outstanding'}
                          </span>
                        </div>
                      </div>

                      <div className="text-right">
                        <p className="text-base font-bold tabular-nums text-slate-900 dark:text-white">
                          {formatINR(bill.totalAmountPaise)}
                        </p>
                        <p className="text-xs tabular-nums text-slate-500 dark:text-slate-400">
                          Paid: {formatINR(bill.paidAmountPaise)} · Due:{' '}
                          <span className="font-semibold text-slate-900 dark:text-white">
                            {formatINR(bill.outstandingPaise)}
                          </span>
                        </p>
                      </div>
                    </div>

                    <div className="border-t border-slate-100 dark:border-slate-800 pt-3 overflow-x-auto">
                      <table className="w-full text-xs">
                        <thead>
                          <tr className="text-slate-500 dark:text-slate-400 border-b border-slate-100 dark:border-slate-800">
                            <th className="text-left pb-1.5 font-medium">Item</th>
                            <th className="text-right pb-1.5 font-medium">Qty</th>
                            <th className="text-right pb-1.5 font-medium">Rate</th>
                            <th className="text-right pb-1.5 font-medium">Total</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                          {bill.items.map((item, idx) => (
                            <tr key={idx}>
                              <td className="py-1.5 font-medium text-slate-800 dark:text-slate-200">
                                {item.name}
                              </td>
                              <td className="py-1.5 text-right tabular-nums text-slate-600 dark:text-slate-300">
                                {item.quantity} {item.unit}
                              </td>
                              <td className="py-1.5 text-right tabular-nums text-slate-600 dark:text-slate-300">
                                {formatINR(item.unitPricePaise)}
                              </td>
                              <td className="py-1.5 text-right tabular-nums font-semibold text-slate-900 dark:text-white">
                                {formatINR(item.totalPricePaise)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    <div className="flex justify-end pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          setDisputeTarget({
                            entityType: 'bill',
                            entityId: bill.id,
                            entityRef: bill.billNumber,
                          });
                          setDisputeFeedback(null);
                        }}
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-red-600 transition-colors"
                      >
                        <Flag className="w-3.5 h-3.5" />
                        Report Incorrect Bill
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Payments History */}
        <section className="space-y-3">
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            Payment History ({filteredPayments.length})
          </h2>

          {filteredPayments.length === 0 ? (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 text-sm text-slate-500 dark:text-slate-400">
              No payments recorded yet.
            </div>
          ) : (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800">
              {filteredPayments.map((pay) => (
                <div
                  key={pay.id}
                  className="p-4 flex flex-wrap items-center justify-between gap-3"
                >
                  <div>
                    <p className="text-xs font-mono font-semibold text-slate-900 dark:text-white">
                      {pay.paymentNumber}{' '}
                      <span className="font-sans font-normal text-slate-500">
                        · {pay.method.toUpperCase()}
                        {pay.upiRef ? ` · Ref: ${pay.upiRef}` : ''}
                      </span>
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {formatDateReadable(pay.paymentDateIso)}
                      {pay.isReversed ? ' · Reversed' : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-4">
                    <span className="text-sm font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                      {formatINR(pay.amountPaise)}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setDisputeTarget({
                          entityType: 'payment',
                          entityId: pay.id,
                          entityRef: pay.paymentNumber,
                        });
                        setDisputeFeedback(null);
                      }}
                      className="text-xs text-slate-500 hover:text-red-600 inline-flex items-center gap-1"
                    >
                      <Flag className="w-3.5 h-3.5" />
                      Report
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </main>

      {/* Dispute Modal */}
      {disputeTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Report Discrepancy · {disputeTarget.entityRef}
              </h3>
              <button
                type="button"
                onClick={() => setDisputeTarget(null)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {disputeFeedback && (
              <div className="rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 p-3 text-xs text-emerald-800 dark:text-emerald-200">
                {disputeFeedback}
              </div>
            )}

            <textarea
              rows={3}
              value={disputeReason}
              onChange={(e) => setDisputeReason(e.target.value)}
              placeholder="Describe the incorrect item, quantity, or missing payment..."
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-3 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />

            <div className="space-y-2.5">
              {firebaseUser ? (
                <button
                  type="button"
                  disabled={submittingDispute}
                  onClick={(e) => void handleSubmitDispute(e)}
                  className="w-full rounded-lg bg-emerald-600 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                >
                  {submittingDispute ? 'Submitting Dispute...' : 'Submit Official Dispute'}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void signInWithGoogle()}
                  className="w-full rounded-lg bg-emerald-600 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700"
                >
                  Sign in with Google to Log Official Dispute
                </button>
              )}

              {share.shopPhone && (
                <a
                  href={buildWaMeUrl(
                    share.shopPhone,
                    `Hello ${share.shopName}, I noticed an issue with ${disputeTarget.entityRef} on my ledger (${share.customerName} · ${share.customerCode}): ${disputeReason || 'Please review this entry.'}`
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 py-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <MessageSquare className="w-4 h-4 text-emerald-600" />
                  Send Correction Request via WhatsApp
                </a>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
