import React, { useMemo, useState } from 'react';
import { Download, FileSpreadsheet } from 'lucide-react';
import type { Bill, Customer, Payment, Shop } from '../../types/udhaar.ts';
import { formatINR } from '../../utils/currency.ts';
import {
  exportShopSummaryPDF,
  exportShopWorkbookExcel,
} from '../../utils/exportReports.ts';

export const ReportsView: React.FC<{
  shop: Shop;
  customers: Customer[];
  bills: Bill[];
  payments: Payment[];
}> = ({ shop, customers, bills, payments }) => {
  const [period, setPeriod] = useState<'daily' | 'weekly' | 'monthly'>('monthly');

  const validBills = useMemo(() => bills.filter((b) => !b.isReversed), [bills]);
  const validPayments = useMemo(() => payments.filter((p) => !p.isReversed), [payments]);

  const summary = useMemo(() => {
    const now = Date.now();
    const cutoffMs =
      period === 'daily'
        ? now - 86400000
        : period === 'weekly'
          ? now - 7 * 86400000
          : now - 30 * 86400000;
    const cutoffIso = new Date(cutoffMs).toISOString();

    const periodBills = validBills.filter((b) => b.billDateIso >= cutoffIso);
    const periodPayments = validPayments.filter((p) => p.paymentDateIso >= cutoffIso);

    return {
      billCount: periodBills.length,
      creditPaise: periodBills.reduce((s, b) => s + b.totalAmountPaise, 0),
      paymentCount: periodPayments.length,
      collectedPaise: periodPayments.reduce((s, p) => s + p.amountPaise, 0),
      totalOutstandingPaise: validBills.reduce((s, b) => s + b.outstandingPaise, 0),
    };
  }, [validBills, validPayments, period]);

  const aging = useMemo(() => {
    const now = Date.now();
    let d0to7 = 0;
    let d8to30 = 0;
    let d30plus = 0;
    for (const b of validBills) {
      if (b.outstandingPaise <= 0) continue;
      const ageDays = (now - new Date(b.billDateIso).getTime()) / 86400000;
      if (ageDays <= 7) d0to7 += b.outstandingPaise;
      else if (ageDays <= 30) d8to30 += b.outstandingPaise;
      else d30plus += b.outstandingPaise;
    }
    return { d0to7, d8to30, d30plus };
  }, [validBills]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
            Financial Reports &amp; Exports
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Daily, weekly, and monthly summaries with PDF and Excel workbook exports
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => exportShopSummaryPDF({ shop, customers, bills, payments })}
            className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 min-h-[40px]"
          >
            <Download className="w-4 h-4" />
            Export PDF Report
          </button>
          <button
            type="button"
            onClick={() => exportShopWorkbookExcel({ shop, customers, bills, payments })}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-semibold min-h-[40px]"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
            Export Excel (.xlsx)
          </button>
        </div>
      </div>

      {/* Period Switcher */}
      <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
        {(['daily', 'weekly', 'monthly'] as const).map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => setPeriod(p)}
            className={`px-3.5 py-1.5 rounded-md text-xs font-semibold capitalize ${
              period === p
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            {p === 'daily' ? 'Last 24 Hours' : p === 'weekly' ? 'Last 7 Days' : 'Last 30 Days'}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <p className="text-xs text-slate-500">Credit Issued ({period})</p>
          <p className="text-2xl font-bold tabular-nums text-slate-900 dark:text-white mt-1">
            {formatINR(summary.creditPaise)}
          </p>
          <p className="text-xs text-slate-500 mt-1">{summary.billCount} bill(s)</p>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <p className="text-xs text-slate-500">Payments Collected ({period})</p>
          <p className="text-2xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400 mt-1">
            {formatINR(summary.collectedPaise)}
          </p>
          <p className="text-xs text-slate-500 mt-1">{summary.paymentCount} receipt(s)</p>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <p className="text-xs text-slate-500">All-Time Pending Udhaar</p>
          <p className="text-2xl font-bold tabular-nums text-red-600 dark:text-red-400 mt-1">
            {formatINR(summary.totalOutstandingPaise)}
          </p>
          <p className="text-xs text-slate-500 mt-1">Across {customers.length} customers</p>
        </div>
      </div>

      {/* Aging Breakdown */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <h2 className="text-sm font-bold text-slate-900 dark:text-white">
          Outstanding Aging Breakdown
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 p-4">
            <p className="text-xs text-slate-500">0 – 7 Days</p>
            <p className="text-lg font-bold tabular-nums text-slate-900 dark:text-white mt-1">
              {formatINR(aging.d0to7)}
            </p>
          </div>
          <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 p-4">
            <p className="text-xs text-slate-500">8 – 30 Days</p>
            <p className="text-lg font-bold tabular-nums text-amber-600 dark:text-amber-400 mt-1">
              {formatINR(aging.d8to30)}
            </p>
          </div>
          <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 p-4">
            <p className="text-xs text-slate-500">Over 30 Days</p>
            <p className="text-lg font-bold tabular-nums text-red-600 dark:text-red-400 mt-1">
              {formatINR(aging.d30plus)}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
