import React, { useEffect, useMemo, useState } from 'react';
import {
  collection,
  collectionGroup,
  doc,
  onSnapshot,
} from 'firebase/firestore';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Bell,
  CreditCard,
  Flag,
  LayoutDashboard,
  LogOut,
  Moon,
  ReceiptText,
  Settings,
  Shield,
  Store,
  Sun,
  UserCheck,
  Users,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext.tsx';
import { useTheme } from '../hooks/useTheme.ts';
import { db, handleFirestoreError, OperationType } from '../lib/firebase.ts';
import {
  adminSavePlatformSettings,
  adminUpdateShopStatusAndPlan,
  adminUpdateSubscription,
  resolveDispute,
  reverseBillWithAudit,
} from '../services/udhaarService.ts';
import type {
  AuditLog,
  Bill,
  Customer,
  Dispute,
  MessageLog,
  Payment,
  PlatformSetting,
  Shop,
  ShopStatus,
  Subscription,
  SubscriptionPlan,
  UserProfile,
} from '../types/udhaar.ts';
import { formatDateTimeReadable, formatINR, paiseToRupees } from '../utils/currency.ts';

type AdminNavTab =
  | 'overview'
  | 'shops'
  | 'shopkeepers'
  | 'customers'
  | 'transactions'
  | 'subscriptions'
  | 'notifications'
  | 'audit'
  | 'settings';

const ADMIN_NAV: Array<{ id: AdminNavTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'shops', label: 'Shops', icon: Store },
  { id: 'shopkeepers', label: 'Shopkeepers', icon: UserCheck },
  { id: 'customers', label: 'Customers', icon: Users },
  { id: 'transactions', label: 'Transactions', icon: ReceiptText },
  { id: 'subscriptions', label: 'Subscriptions', icon: CreditCard },
  { id: 'notifications', label: 'Notifications', icon: Bell },
  { id: 'audit', label: 'Audit Logs', icon: Shield },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export const AdminWorkspace: React.FC = () => {
  const { userProfile, setWorkspaceMode, signOutUser, activeShop } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const [activeTab, setActiveTab] = useState<AdminNavTab>('overview');
  const [shopSearch, setShopSearch] = useState('');

  const [shops, setShops] = useState<Shop[]>([]);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [bills, setBills] = useState<Bill[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [subscriptions, setSubscriptions] = useState<Subscription[]>([]);
  const [messageLogs, setMessageLogs] = useState<MessageLog[]>([]);
  const [disputes, setDisputes] = useState<Dispute[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);

  const [defaultReminderMinutes, setDefaultReminderMinutes] = useState('60');
  const [maxRetryAttempts, setMaxRetryAttempts] = useState('3');
  const [whatsappApiVersion, setWhatsappApiVersion] = useState('v21.0');
  const [supportEmail, setSupportEmail] = useState('support@udhaarbook.in');
  const [maintenanceMode, setMaintenanceMode] = useState(false);
  const [settingsSaved, setSettingsSaved] = useState(false);

  useEffect(() => {
    const unsubs = [
      onSnapshot(
        collection(db, 'shops'),
        (snap) => setShops(snap.docs.map((d) => d.data() as Shop)),
        (err) => handleFirestoreError(err, OperationType.LIST, 'shops')
      ),
      onSnapshot(
        collection(db, 'users'),
        (snap) => setUsers(snap.docs.map((d) => d.data() as UserProfile)),
        (err) => handleFirestoreError(err, OperationType.LIST, 'users')
      ),
      onSnapshot(
        collection(db, 'subscriptions'),
        (snap) => setSubscriptions(snap.docs.map((d) => d.data() as Subscription)),
        (err) => handleFirestoreError(err, OperationType.LIST, 'subscriptions')
      ),
      onSnapshot(
        collectionGroup(db, 'customers'),
        (snap) => setCustomers(snap.docs.map((d) => d.data() as Customer)),
        (err) => handleFirestoreError(err, OperationType.LIST, 'collectionGroup/customers')
      ),
      onSnapshot(
        collectionGroup(db, 'bills'),
        (snap) => setBills(snap.docs.map((d) => d.data() as Bill)),
        (err) => handleFirestoreError(err, OperationType.LIST, 'collectionGroup/bills')
      ),
      onSnapshot(
        collectionGroup(db, 'payments'),
        (snap) => setPayments(snap.docs.map((d) => d.data() as Payment)),
        (err) => handleFirestoreError(err, OperationType.LIST, 'collectionGroup/payments')
      ),
      onSnapshot(
        collectionGroup(db, 'messageLogs'),
        (snap) => setMessageLogs(snap.docs.map((d) => d.data() as MessageLog)),
        (err) => handleFirestoreError(err, OperationType.LIST, 'collectionGroup/messageLogs')
      ),
      onSnapshot(
        collectionGroup(db, 'disputes'),
        (snap) => setDisputes(snap.docs.map((d) => d.data() as Dispute)),
        (err) => handleFirestoreError(err, OperationType.LIST, 'collectionGroup/disputes')
      ),
      onSnapshot(
        collectionGroup(db, 'auditLogs'),
        (snap) => {
          const items = snap.docs.map((d) => d.data() as AuditLog);
          items.sort((a, b) => {
            const aSec = (a.createdAt as { seconds?: number } | null)?.seconds ?? 0;
            const bSec = (b.createdAt as { seconds?: number } | null)?.seconds ?? 0;
            return bSec - aSec;
          });
          setAuditLogs(items);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'collectionGroup/auditLogs')
      ),
      onSnapshot(
        doc(db, 'platformSettings', 'global'),
        (snap) => {
          if (snap.exists()) {
            const s = snap.data() as PlatformSetting;
            setDefaultReminderMinutes(String(s.defaultReminderMinutes));
            setMaxRetryAttempts(String(s.maxRetryAttempts));
            setWhatsappApiVersion(s.whatsappApiVersion);
            setSupportEmail(s.supportEmail);
            setMaintenanceMode(s.maintenanceMode);
          }
        },
        (err) => handleFirestoreError(err, OperationType.GET, 'platformSettings/global')
      ),
    ];

    return () => unsubs.forEach((u) => u());
  }, []);

  const kpis = useMemo(() => {
    const validBills = bills.filter((b) => !b.isReversed);
    const validPays = payments.filter((p) => !p.isReversed);
    const activeSubs = subscriptions.filter((s) => s.status === 'active');
    return {
      totalShops: shops.length,
      activeShops: shops.filter((s) => s.status === 'active').length,
      totalShopkeepers: users.filter((u) => u.role === 'shopkeeper').length,
      totalCustomers: customers.length,
      totalBills: validBills.length,
      totalCreditPaise: validBills.reduce((s, b) => s + b.totalAmountPaise, 0),
      totalOutstandingPaise: validBills.reduce((s, b) => s + b.outstandingPaise, 0),
      totalPaymentsPaise: validPays.reduce((s, p) => s + p.amountPaise, 0),
      mrrPaise: activeSubs.reduce((s, sub) => s + sub.monthlyFeePaise, 0),
      waSent: messageLogs.filter((m) => m.deliveryStatus === 'sent' || m.deliveryStatus === 'delivered').length,
      waDemo: messageLogs.filter((m) => m.deliveryStatus === 'demo_only').length,
      waFailed: messageLogs.filter((m) => m.deliveryStatus === 'failed' || m.deliveryStatus === 'pending_retry').length,
      openDisputes: disputes.filter((d) => d.status === 'open' || d.status === 'under_review').length,
    };
  }, [shops, users, customers, bills, payments, subscriptions, messageLogs, disputes]);

  const shopChartData = useMemo(() => {
    return shops.slice(0, 8).map((shop) => {
      const sBills = bills.filter((b) => b.shopId === shop.id && !b.isReversed);
      const sPays = payments.filter((p) => p.shopId === shop.id && !p.isReversed);
      return {
        name: shop.name.slice(0, 14),
        credit: paiseToRupees(sBills.reduce((s, b) => s + b.totalAmountPaise, 0)),
        paid: paiseToRupees(sPays.reduce((s, p) => s + p.amountPaise, 0)),
      };
    });
  }, [shops, bills, payments]);

  if (!userProfile) return null;

  const filteredShops = shops.filter((s) => {
    const q = shopSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      s.name.toLowerCase().includes(q) ||
      s.ownerEmail.toLowerCase().includes(q) ||
      (s.city || '').toLowerCase().includes(q)
    );
  });

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex">
      {/* Admin Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        <div className="h-16 px-5 border-b border-slate-200 dark:border-slate-800 flex items-center gap-2.5">
          <span className="w-8 h-8 rounded-lg bg-slate-900 dark:bg-emerald-600 text-white flex items-center justify-center shrink-0">
            <Shield className="w-4 h-4" />
          </span>
          <span className="font-bold text-base tracking-tight truncate">UdhaarBook Admin</span>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {ADMIN_NAV.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                  active
                    ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 font-semibold'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
          {activeShop && (
            <button
              type="button"
              onClick={() => setWorkspaceMode('shopkeeper')}
              className="w-full rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
            >
              Switch to Shop Dashboard
            </button>
          )}
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span className="truncate">{userProfile.email}</span>
            <button
              type="button"
              onClick={() => void signOutUser()}
              className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 h-14 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-sm font-bold truncate">Super Admin Console</span>
            <span className="text-xs text-slate-400">
              / {ADMIN_NAV.find((n) => n.id === activeTab)?.label}
            </span>
          </div>
          <div className="flex items-center gap-2">
            {activeShop && (
              <button
                type="button"
                onClick={() => setWorkspaceMode('shopkeeper')}
                className="lg:hidden px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold"
              >
                Shop View
              </button>
            )}
            <button
              type="button"
              onClick={toggleTheme}
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-700"
              aria-label="Toggle theme"
            >
              {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </header>

        {/* Mobile Admin Nav Strip */}
        <div className="lg:hidden flex items-center gap-2 px-4 py-2 overflow-x-auto border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          {ADMIN_NAV.map((n) => (
            <button
              key={n.id}
              type="button"
              onClick={() => setActiveTab(n.id)}
              className={`px-3 py-1 rounded-md text-xs font-semibold whitespace-nowrap ${
                activeTab === n.id
                  ? 'bg-emerald-600 text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
              }`}
            >
              {n.label}
            </button>
          ))}
        </div>

        <main className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-6 space-y-6">
          {activeTab === 'overview' && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
                  <p className="text-xs text-slate-500">Registered Shops</p>
                  <p className="text-2xl font-bold tabular-nums mt-1">{kpis.totalShops}</p>
                  <p className="text-xs text-emerald-600 mt-1">{kpis.activeShops} active</p>
                </div>
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
                  <p className="text-xs text-slate-500">Platform Outstanding</p>
                  <p className="text-2xl font-bold tabular-nums text-red-600 mt-1">
                    {formatINR(kpis.totalOutstandingPaise)}
                  </p>
                  <p className="text-xs text-slate-500 mt-1">
                    {kpis.totalBills} bills · {kpis.totalCustomers} customers
                  </p>
                </div>
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
                  <p className="text-xs text-slate-500">Recorded Payments &amp; MRR</p>
                  <p className="text-2xl font-bold tabular-nums text-emerald-600 mt-1">
                    {formatINR(kpis.totalPaymentsPaise)}
                  </p>
                  <p className="text-xs text-slate-500 mt-1">
                    Subscription MRR: {formatINR(kpis.mrrPaise)}
                  </p>
                </div>
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
                  <p className="text-xs text-slate-500">WhatsApp &amp; Disputes</p>
                  <p className="text-2xl font-bold tabular-nums mt-1">{messageLogs.length}</p>
                  <p className="text-xs text-slate-500 mt-1">
                    Sent: {kpis.waSent} · Demo: {kpis.waDemo} · Failed: {kpis.waFailed} · Open Disputes: {kpis.openDisputes}
                  </p>
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
                <h2 className="text-sm font-bold">Credit vs Payments by Shop (₹)</h2>
                <div className="h-72">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={shopChartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                      <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                      <YAxis tick={{ fontSize: 12 }} />
                      <Tooltip />
                      <Bar dataKey="credit" name="Credit (₹)" fill="#64748b" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="paid" name="Payments (₹)" fill="#16a34a" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </>
          )}

          {activeTab === 'shops' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-lg font-bold">Registered Shops ({filteredShops.length})</h2>
                <input
                  type="text"
                  value={shopSearch}
                  onChange={(e) => setShopSearch(e.target.value)}
                  placeholder="Search shop name or owner email..."
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm w-72"
                />
              </div>

              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 text-xs text-slate-500">
                      <th className="text-left px-4 py-3">Shop</th>
                      <th className="text-left px-4 py-3">Owner</th>
                      <th className="text-left px-4 py-3">Plan</th>
                      <th className="text-left px-4 py-3">Status</th>
                      <th className="text-right px-4 py-3">Control</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {filteredShops.map((shop) => (
                      <tr key={shop.id}>
                        <td className="px-4 py-3">
                          <p className="font-semibold">{shop.name}</p>
                          <p className="text-xs text-slate-500">
                            {shop.category} · {shop.city || 'India'}
                          </p>
                        </td>
                        <td className="px-4 py-3 text-xs">
                          <p>{shop.ownerEmail}</p>
                          <p className="text-slate-500">{shop.phone}</p>
                        </td>
                        <td className="px-4 py-3">
                          <select
                            value={shop.plan}
                            onChange={(e) =>
                              void adminUpdateShopStatusAndPlan({
                                shop,
                                actor: userProfile,
                                status: shop.status,
                                plan: e.target.value as SubscriptionPlan,
                              })
                            }
                            className="rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-1 text-xs capitalize"
                          >
                            <option value="starter">starter</option>
                            <option value="growth">growth</option>
                            <option value="enterprise">enterprise</option>
                          </select>
                        </td>
                        <td className="px-4 py-3 text-xs font-semibold uppercase">
                          <span
                            className={
                              shop.status === 'active'
                                ? 'text-emerald-600'
                                : shop.status === 'suspended'
                                  ? 'text-red-600'
                                  : 'text-slate-500'
                            }
                          >
                            {shop.status}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <select
                            value={shop.status}
                            onChange={(e) =>
                              void adminUpdateShopStatusAndPlan({
                                shop,
                                actor: userProfile,
                                status: e.target.value as ShopStatus,
                                plan: shop.plan,
                              })
                            }
                            className="rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-1 text-xs"
                          >
                            <option value="active">Activate</option>
                            <option value="inactive">Deactivate</option>
                            <option value="suspended">Suspend</option>
                          </select>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeTab === 'shopkeepers' && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 text-xs text-slate-500">
                    <th className="text-left px-4 py-3">Name</th>
                    <th className="text-left px-4 py-3">Email</th>
                    <th className="text-left px-4 py-3">Role</th>
                    <th className="text-left px-4 py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {users.map((u) => (
                    <tr key={u.uid}>
                      <td className="px-4 py-3 font-semibold">{u.displayName}</td>
                      <td className="px-4 py-3 text-xs">{u.email}</td>
                      <td className="px-4 py-3 text-xs uppercase font-mono">{u.role}</td>
                      <td className="px-4 py-3 text-xs uppercase text-emerald-600 font-semibold">
                        {u.status}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {activeTab === 'customers' && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 text-xs text-slate-500">
                    <th className="text-left px-4 py-3">Customer</th>
                    <th className="text-left px-4 py-3">Shop ID</th>
                    <th className="text-left px-4 py-3">Mobile (Masked)</th>
                    <th className="text-left px-4 py-3">Consent</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {customers.map((c) => (
                    <tr key={c.id}>
                      <td className="px-4 py-3">
                        <p className="font-semibold">{c.fullName}</p>
                        <p className="text-xs text-slate-500">{c.customerCode}</p>
                      </td>
                      <td className="px-4 py-3 text-xs font-mono">{c.shopId}</td>
                      <td className="px-4 py-3 text-xs tabular-nums">
                        ******{c.mobile.slice(-4)}
                      </td>
                      <td className="px-4 py-3 text-xs">
                        {c.whatsappConsent ? 'Opted In' : 'Muted'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {activeTab === 'transactions' && (
            <div className="space-y-6">
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
                <h2 className="text-sm font-bold flex items-center gap-2">
                  <Flag className="w-4 h-4 text-amber-600" />
                  Reported Disputes ({disputes.length})
                </h2>
                {disputes.length === 0 ? (
                  <p className="text-xs text-slate-500">No disputes reported.</p>
                ) : (
                  disputes.map((d) => {
                    const parentShop = shops.find((s) => s.id === d.shopId);
                    return (
                      <div
                        key={d.id}
                        className="rounded-xl border border-slate-200 dark:border-slate-700 p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs"
                      >
                        <div>
                          <p className="font-semibold">
                            {d.customerName} · {d.entityRef} ({parentShop?.name || d.shopId})
                          </p>
                          <p className="text-slate-500 mt-0.5">{d.reason}</p>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono uppercase">{d.status}</span>
                          {parentShop && (d.status === 'open' || d.status === 'under_review') && (
                            <button
                              type="button"
                              onClick={() =>
                                void resolveDispute({
                                  shop: parentShop,
                                  actor: userProfile,
                                  dispute: d,
                                  status: 'resolved',
                                  resolutionNotes: 'Resolved by Super Admin',
                                })
                              }
                              className="rounded bg-emerald-600 px-2.5 py-1 text-white font-semibold"
                            >
                              Resolve
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 text-xs text-slate-500">
                      <th className="text-left px-4 py-3">Bill #</th>
                      <th className="text-left px-4 py-3">Customer</th>
                      <th className="text-right px-4 py-3">Total</th>
                      <th className="text-right px-4 py-3">Outstanding</th>
                      <th className="text-right px-4 py-3">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {bills.slice(0, 40).map((b) => {
                      const parentShop = shops.find((s) => s.id === b.shopId);
                      return (
                        <tr key={b.id}>
                          <td className="px-4 py-3 font-mono text-xs">{b.billNumber}</td>
                          <td className="px-4 py-3 text-xs">{b.customerName}</td>
                          <td className="px-4 py-3 text-right tabular-nums text-xs">
                            {formatINR(b.totalAmountPaise)}
                          </td>
                          <td className="px-4 py-3 text-right tabular-nums text-xs font-semibold">
                            {b.isReversed ? 'REVERSED' : formatINR(b.outstandingPaise)}
                          </td>
                          <td className="px-4 py-3 text-right">
                            {!b.isReversed && parentShop && (
                              <button
                                type="button"
                                onClick={() =>
                                  void reverseBillWithAudit({
                                    shop: parentShop,
                                    actor: userProfile,
                                    bill: b,
                                    customer: customers.find((c) => c.id === b.customerId),
                                    reason: 'Super Admin authorized reversal',
                                    allBills: bills.filter((x) => x.shopId === b.shopId),
                                    allPayments: payments.filter((x) => x.shopId === b.shopId),
                                    allAdjustments: [],
                                    allReminderJobs: [],
                                  })
                                }
                                className="text-xs text-red-600 hover:underline font-semibold"
                              >
                                Reverse
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeTab === 'subscriptions' && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 text-xs text-slate-500">
                    <th className="text-left px-4 py-3">Shop</th>
                    <th className="text-left px-4 py-3">Plan</th>
                    <th className="text-right px-4 py-3">Monthly Fee</th>
                    <th className="text-left px-4 py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {subscriptions.map((sub) => (
                    <tr key={sub.id}>
                      <td className="px-4 py-3 font-semibold">{sub.shopName}</td>
                      <td className="px-4 py-3">
                        <select
                          value={sub.plan}
                          onChange={(e) =>
                            void adminUpdateSubscription({
                              subscription: sub,
                              plan: e.target.value as SubscriptionPlan,
                              status: sub.status,
                            })
                          }
                          className="rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-1 text-xs capitalize"
                        >
                          <option value="starter">Starter (₹0)</option>
                          <option value="growth">Growth (₹499/mo)</option>
                          <option value="enterprise">Enterprise (₹1,499/mo)</option>
                        </select>
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums text-xs">
                        {formatINR(sub.monthlyFeePaise)}
                      </td>
                      <td className="px-4 py-3">
                        <select
                          value={sub.status}
                          onChange={(e) =>
                            void adminUpdateSubscription({
                              subscription: sub,
                              plan: sub.plan,
                              status: e.target.value as Subscription['status'],
                            })
                          }
                          className="rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-1 text-xs"
                        >
                          <option value="active">active</option>
                          <option value="past_due">past_due</option>
                          <option value="cancelled">cancelled</option>
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {activeTab === 'notifications' && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800">
              {messageLogs.slice(0, 50).map((m) => (
                <div key={m.id} className="p-4 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div>
                    <p className="font-semibold">
                      {m.customerName} ({m.recipientPhone}) · {m.messageType}
                    </p>
                    {m.failureReason && <p className="text-red-600 mt-0.5">{m.failureReason}</p>}
                  </div>
                  <span className="font-mono uppercase text-slate-600 dark:text-slate-300">
                    {m.mode} · {m.deliveryStatus}
                  </span>
                </div>
              ))}
            </div>
          )}

          {activeTab === 'audit' && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800">
              {auditLogs.slice(0, 80).map((a) => (
                <div key={a.id} className="p-4 text-xs space-y-0.5">
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-semibold">{a.action}</span>
                    <span className="text-slate-500">{a.actorEmail}</span>
                  </div>
                  <p className="text-slate-600 dark:text-slate-300">{a.summary}</p>
                </div>
              ))}
            </div>
          )}

          {activeTab === 'settings' && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setSettingsSaved(false);
                void adminSavePlatformSettings(userProfile, {
                  defaultReminderMinutes: Math.max(1, parseInt(defaultReminderMinutes, 10) || 60),
                  maxRetryAttempts: Math.max(1, parseInt(maxRetryAttempts, 10) || 3),
                  whatsappApiVersion,
                  supportEmail,
                  maintenanceMode,
                }).then(() => setSettingsSaved(true));
              }}
              className="max-w-xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4"
            >
              <h2 className="text-base font-bold">Global Platform Settings</h2>
              {settingsSaved && (
                <div className="rounded-lg bg-emerald-50 dark:bg-emerald-950/40 p-3 text-xs text-emerald-700 dark:text-emerald-300">
                  Global settings saved to Firestore.
                </div>
              )}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium mb-1">Default Reminder Delay (min)</label>
                  <input
                    type="number"
                    value={defaultReminderMinutes}
                    onChange={(e) => setDefaultReminderMinutes(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Max WhatsApp Retries</label>
                  <input
                    type="number"
                    value={maxRetryAttempts}
                    onChange={(e) => setMaxRetryAttempts(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Meta Graph API Version</label>
                <input
                  type="text"
                  value={whatsappApiVersion}
                  onChange={(e) => setWhatsappApiVersion(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Platform Support Email</label>
                <input
                  type="email"
                  value={supportEmail}
                  onChange={(e) => setSupportEmail(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm"
                />
              </div>
              <label className="flex items-center gap-2 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={maintenanceMode}
                  onChange={(e) => setMaintenanceMode(e.target.checked)}
                />
                <span>Enable Maintenance Mode notice</span>
              </label>
              <button
                type="submit"
                className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
              >
                Save Global Settings
              </button>
            </form>
          )}
        </main>
      </div>
    </div>
  );
};
