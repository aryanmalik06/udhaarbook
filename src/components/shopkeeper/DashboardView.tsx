import React, { useMemo } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  BellRing,
  Download,
  FilePlus2,
  IndianRupee,
  ReceiptText,
  UserPlus,
  Users,
} from 'lucide-react';
import type {
  Bill,
  Customer,
  Payment,
  ReminderJob,
  Shop,
} from '../../types/udhaar.ts';
import { formatDateTimeReadable, formatINR, paiseToRupees } from '../../utils/currency.ts';
import { exportShopSummaryPDF } from '../../utils/exportReports.ts';

export type ShopNavTab =
  | 'dashboard'
  | 'customers'
  | 'new_bill'
  | 'transactions'
  | 'payments'
  | 'ledger'
  | 'reports'
  | 'whatsapp'
  | 'settings';

export const DashboardView: React.FC<{
  shop: Shop;
  customers: Customer[];
  bills: Bill[];
  payments: Payment[];
  reminderJobs: ReminderJob[];
  onNavigate: (tab: ShopNavTab, customerId?: string) => void;
  onRunDueReminders: () => Promise<void>;
  runningReminders: boolean;
}> = ({
  shop,
  customers,
  bills,
  payments,
  reminderJobs,
  onNavigate,
  onRunDueReminders,
  runningReminders,
}) => {
  const validBills = useMemo(() => bills.filter((b) => !b.isReversed), [bills]);
  const validPayments = useMemo(() => payments.filter((p) => !p.isReversed), [payments]);

  const metrics = useMemo(() => {
    const todayStr = new Date().toISOString().slice(0, 10);
    const sevenDaysAgo = new Date(Date.now() - 7 * 86400000).toISOString();

    const totalCreditPaise = validBills.reduce((s, b) => s + b.totalAmountPaise, 0);
    const totalPaidPaise = validPayments.reduce((s, p) => s + p.amountPaise, 0);
    const totalOutstandingPaise = validBills.reduce((s, b) => s + b.outstandingPaise, 0);

    const todaysBills = validBills.filter((b) => b.billDateIso.slice(0, 10) === todayStr);
    const todaysPayments = validPayments.filter((p) => p.paymentDateIso.slice(0, 10) === todayStr);
    const overdueBills = validBills.filter(
      (b) => b.outstandingPaise > 0 && b.billDateIso < sevenDaysAgo
    );

    return {
      totalCustomers: customers.filter((c) => c.status === 'active').length,
      totalCreditPaise,
      totalPaidPaise,
      totalOutstandingPaise,
      todaysBillsCount: todaysBills.length,
      todaysBillsPaise: todaysBills.reduce((s, b) => s + b.totalAmountPaise, 0),
      todaysPaymentsCount: todaysPayments.length,
      todaysPaymentsPaise: todaysPayments.reduce((s, p) => s + p.amountPaise, 0),
      overdueCount: overdueBills.length,
      overduePaise: overdueBills.reduce((s, b) => s + b.outstandingPaise, 0),
    };
  }, [customers, validBills, validPayments]);

  const dueReminderCount = useMemo(() => {
    const nowIso = new Date().toISOString();
    return reminderJobs.filter((j) => j.status === 'scheduled' && j.scheduledForIso <= nowIso).length;
  }, [reminderJobs]);

  const monthlyChartData = useMemo(() => {
    const map = new Map<string, { month: string; credit: number; payment: number }>();
    for (let i = 5; i >= 0; i--) {
      const d = new Date();
      d.setMonth(d.getMonth() - i);
      const key = d.toISOString().slice(0, 7);
      const label = d.toLocaleDateString('en-IN', { month: 'short' });
      map.set(key, { month: label, credit: 0, payment: 0 });
    }
    for (const b of validBills) {
      const key = b.billDateIso.slice(0, 7);
      const entry = map.get(key);
      if (entry) entry.credit += paiseToRupees(b.totalAmountPaise);
    }
    for (const p of validPayments) {
      const key = p.paymentDateIso.slice(0, 7);
      const entry = map.get(key);
      if (entry) entry.payment += paiseToRupees(p.amountPaise);
    }
    return [...map.values()];
  }, [validBills, validPayments]);

  const dailySummaryData = useMemo(() => {
    const days: Array<{ key: string; day: string; credit: number; paid: number; outstanding: number }> = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(Date.now() - i * 86400000);
      const key = d.toISOString().slice(0, 10);
      const label = d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
      days.push({ key, day: label, credit: 0, paid: 0, outstanding: 0 });
    }
    const dayMap = new Map(days.map((d) => [d.key, d]));
    for (const b of validBills) {
      const e = dayMap.get(b.billDateIso.slice(0, 10));
      if (e) e.credit += paiseToRupees(b.totalAmountPaise);
    }
    for (const p of validPayments) {
      const e = dayMap.get(p.paymentDateIso.slice(0, 10));
      if (e) e.paid += paiseToRupees(p.amountPaise);
    }
    let running = 0;
    for (const d of days) {
      running = Math.max(0, running + d.credit - d.paid);
      d.outstanding = running;
    }
    return days;
  }, [validBills, validPayments]);

  const topCustomers = useMemo(() => {
    return customers
      .map((c) => {
        const outstandingPaise = validBills
          .filter((b) => b.customerId === c.id)
          .reduce((s, b) => s + b.outstandingPaise, 0);
        return {
          id: c.id,
          name: c.fullName,
          mobile: c.mobile,
          outstandingPaise,
          outstandingRupees: paiseToRupees(outstandingPaise),
        };
      })
      .filter((c) => c.outstandingPaise > 0)
      .sort((a, b) => b.outstandingPaise - a.outstandingPaise)
      .slice(0, 5);
  }, [customers, validBills]);

  const recentActivities = useMemo(() => {
    const items = [
      ...validBills.map((b) => ({
        id: b.id,
        type: 'bill' as const,
        title: `${b.billNumber} · ${b.customerName}`,
        subtitle: `${b.items.length} item(s) · Status: ${b.paymentStatus}`,
        amountPaise: b.totalAmountPaise,
        dateIso: b.billDateIso,
        customerId: b.customerId,
      })),
      ...validPayments.map((p) => ({
        id: p.id,
        type: 'payment' as const,
        title: `${p.paymentNumber} · ${p.customerName}`,
        subtitle: `Payment via ${p.method.toUpperCase()}`,
        amountPaise: p.amountPaise,
        dateIso: p.paymentDateIso,
        customerId: p.customerId,
      })),
    ];
    return items.sort((a, b) => b.dateIso.localeCompare(a.dateIso)).slice(0, 8);
  }, [validBills, validPayments]);

  return (
    <div className="space-y-6">
      {/* Quick Actions Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
            Shop Overview
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {shop.name} · {shop.category}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigate('customers')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap min-h-[40px]"
          >
            <UserPlus className="w-4 h-4 text-emerald-600" />
            Add Customer
          </button>
          <button
            type="button"
            onClick={() => onNavigate('new_bill')}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 whitespace-nowrap min-h-[40px]"
          >
            <FilePlus2 className="w-4 h-4" />
            Create New Bill
          </button>
          <button
            type="button"
            onClick={() => onNavigate('payments')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap min-h-[40px]"
          >
            <IndianRupee className="w-4 h-4 text-emerald-600" />
            Receive Payment
          </button>
          <button
            type="button"
            onClick={() => onNavigate('ledger')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap min-h-[40px]"
          >
            <ReceiptText className="w-4 h-4 text-emerald-600" />
            View Ledger
          </button>
          <button
            type="button"
            onClick={() =>
              exportShopSummaryPDF({
                shop,
                customers,
                bills,
                payments,
              })
            }
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap min-h-[40px]"
          >
            <Download className="w-4 h-4 text-slate-500" />
            Download Report
          </button>
        </div>
      </div>

      {/* Due Reminder Queue Notice */}
      {dueReminderCount > 0 && (
        <div className="rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/30 p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-sm text-amber-900 dark:text-amber-200">
            <BellRing className="w-4 h-4 text-amber-600 shrink-0" />
            <span>
              <strong>{dueReminderCount}</strong> scheduled WhatsApp payment reminder(s) are due
              for dispatch.
            </span>
          </div>
          <button
            type="button"
            disabled={runningReminders}
            onClick={() => void onRunDueReminders()}
            className="rounded-lg bg-amber-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-60 whitespace-nowrap"
          >
            {runningReminders ? 'Processing...' : 'Verify Balance & Send Due Reminders'}
          </button>
        </div>
      )}

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Total Outstanding Balance</span>
            <IndianRupee className="w-4 h-4 text-red-600" />
          </div>
          <p className="text-2xl font-bold tabular-nums text-red-600 dark:text-red-400 mt-2">
            {formatINR(metrics.totalOutstandingPaise)}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {metrics.overdueCount} overdue (&gt;7d) · {formatINR(metrics.overduePaise)}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Total Credit Given</span>
            <ReceiptText className="w-4 h-4 text-slate-500" />
          </div>
          <p className="text-2xl font-bold tabular-nums text-slate-900 dark:text-white mt-2">
            {formatINR(metrics.totalCreditPaise)}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Today: {metrics.todaysBillsCount} bill(s) · {formatINR(metrics.todaysBillsPaise)}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Total Payments Received</span>
            <IndianRupee className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="text-2xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400 mt-2">
            {formatINR(metrics.totalPaidPaise)}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Today: {metrics.todaysPaymentsCount} payment(s) · {formatINR(metrics.todaysPaymentsPaise)}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Active Customers</span>
            <Users className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="text-2xl font-bold tabular-nums text-slate-900 dark:text-white mt-2">
            {metrics.totalCustomers}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {validBills.length} valid bills · {validPayments.length} receipts
          </p>
        </div>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              Monthly Credit vs Payment (₹)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Last 6 months comparison
            </p>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlyChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="month" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 12 }} />
                <Tooltip />
                <Bar dataKey="credit" name="Credit Given (₹)" fill="#64748b" radius={[4, 4, 0, 0]} />
                <Bar dataKey="payment" name="Payments (₹)" fill="#16a34a" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              7-Day Outstanding &amp; Daily Flow (₹)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Cumulative pending trend across recent days
            </p>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={dailySummaryData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="day" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 12 }} />
                <Tooltip />
                <Area
                  type="monotone"
                  dataKey="outstanding"
                  name="Net Trend (₹)"
                  stroke="#16a34a"
                  fill="#16a34a"
                  fillOpacity={0.14}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Top Outstanding Customers & Recent Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              Top Customers by Outstanding Amount
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('customers')}
              className="text-xs font-semibold text-emerald-600 hover:underline"
            >
              All Customers
            </button>
          </div>

          {topCustomers.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400 py-6 text-center">
              No outstanding balances right now. Add a customer and create a credit bill to begin.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {topCustomers.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => onNavigate('ledger', c.id)}
                  className="w-full py-3 flex items-center justify-between text-left hover:bg-slate-50 dark:hover:bg-slate-800/50 rounded-lg px-2 transition-colors"
                >
                  <div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">{c.name}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">{c.mobile}</p>
                  </div>
                  <span className="text-sm font-bold tabular-nums text-red-600 dark:text-red-400">
                    {formatINR(c.outstandingPaise)}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              Recent Activity
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('transactions')}
              className="text-xs font-semibold text-emerald-600 hover:underline"
            >
              All Transactions
            </button>
          </div>

          {recentActivities.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400 py-6 text-center">
              No recent bills or payments recorded yet.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {recentActivities.map((act) => (
                <button
                  key={act.id}
                  type="button"
                  onClick={() => onNavigate('ledger', act.customerId)}
                  className="w-full py-3 flex items-center justify-between text-left hover:bg-slate-50 dark:hover:bg-slate-800/50 rounded-lg px-2 transition-colors"
                >
                  <div className="min-w-0 pr-3">
                    <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                      {act.title}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {act.subtitle} · {formatDateTimeReadable(act.dateIso)}
                    </p>
                  </div>
                  <span
                    className={`text-sm font-bold tabular-nums shrink-0 ${
                      act.type === 'payment'
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-slate-900 dark:text-white'
                    }`}
                  >
                    {act.type === 'payment' ? '+' : ''}
                    {formatINR(act.amountPaise)}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
