import React, { useEffect, useState } from 'react';
import {
  collection,
  onSnapshot,
  orderBy,
  query,
} from 'firebase/firestore';
import {
  BarChart3,
  BookOpenCheck,
  FilePlus2,
  IndianRupee,
  LayoutDashboard,
  LogOut,
  MessageSquareText,
  Moon,
  ReceiptText,
  Settings,
  Shield,
  Sun,
  Users,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext.tsx';
import { useTheme } from '../hooks/useTheme.ts';
import { fetchWhatsAppStatus } from '../lib/api.ts';
import { db, handleFirestoreError, OperationType } from '../lib/firebase.ts';
import { evaluateDueReminders } from '../services/udhaarService.ts';
import type {
  AuditLog,
  Bill,
  Customer,
  Dispute,
  LedgerAdjustment,
  MessageLog,
  Payment,
  Product,
  ReminderJob,
  Shop,
} from '../types/udhaar.ts';
import { PWAInstallButton } from './PWAInstallButton.tsx';
import { CustomerLedgerView } from './shopkeeper/CustomerLedgerView.tsx';
import { CustomersView } from './shopkeeper/CustomersView.tsx';
import { DashboardView, type ShopNavTab } from './shopkeeper/DashboardView.tsx';
import { NewBillView } from './shopkeeper/NewBillView.tsx';
import { PaymentsView } from './shopkeeper/PaymentsView.tsx';
import { ReportsView } from './shopkeeper/ReportsView.tsx';
import { ShopSettingsView } from './shopkeeper/ShopSettingsView.tsx';
import { TransactionsView } from './shopkeeper/TransactionsView.tsx';
import { WhatsAppSettingsView } from './shopkeeper/WhatsAppSettingsView.tsx';

const NAV_ITEMS: Array<{ id: ShopNavTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'customers', label: 'Customers', icon: Users },
  { id: 'new_bill', label: 'New Bill', icon: FilePlus2 },
  { id: 'transactions', label: 'Transactions', icon: ReceiptText },
  { id: 'payments', label: 'Payments', icon: IndianRupee },
  { id: 'ledger', label: 'Customer Ledger', icon: BookOpenCheck },
  { id: 'reports', label: 'Reports', icon: BarChart3 },
  { id: 'whatsapp', label: 'WhatsApp Settings', icon: MessageSquareText },
  { id: 'settings', label: 'Shop Settings', icon: Settings },
];

const MOBILE_TABS: ShopNavTab[] = ['dashboard', 'customers', 'new_bill', 'payments', 'ledger'];

export const ShopkeeperWorkspace: React.FC<{
  shop: Shop;
  onOpenPublicLedger: (token: string) => void;
}> = ({ shop, onOpenPublicLedger }) => {
  const { userProfile, isSuperAdmin, setWorkspaceMode, signOutUser } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const [activeTab, setActiveTab] = useState<ShopNavTab>('dashboard');
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | undefined>(undefined);

  const [customers, setCustomers] = useState<Customer[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [bills, setBills] = useState<Bill[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [adjustments, setAdjustments] = useState<LedgerAdjustment[]>([]);
  const [reminderJobs, setReminderJobs] = useState<ReminderJob[]>([]);
  const [messageLogs, setMessageLogs] = useState<MessageLog[]>([]);
  const [disputes, setDisputes] = useState<Dispute[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [whatsappApiStatus, setWhatsappApiStatus] = useState<{
    configured: boolean;
    mode: 'live' | 'demo';
    apiVersion: string;
    phoneNumberIdMasked: string | null;
  } | null>(null);
  const [runningReminders, setRunningReminders] = useState(false);

  useEffect(() => {
    void fetchWhatsAppStatus()
      .then(setWhatsappApiStatus)
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    const base = `shops/${shop.id}`;
    const unsubs = [
      onSnapshot(
        query(collection(db, `${base}/customers`), orderBy('createdAt', 'desc')),
        (snap) => setCustomers(snap.docs.map((d) => d.data() as Customer)),
        (err) => handleFirestoreError(err, OperationType.LIST, `${base}/customers`)
      ),
      onSnapshot(
        collection(db, `${base}/products`),
        (snap) => setProducts(snap.docs.map((d) => d.data() as Product)),
        (err) => handleFirestoreError(err, OperationType.LIST, `${base}/products`)
      ),
      onSnapshot(
        query(collection(db, `${base}/bills`), orderBy('createdAt', 'desc')),
        (snap) => setBills(snap.docs.map((d) => d.data() as Bill)),
        (err) => handleFirestoreError(err, OperationType.LIST, `${base}/bills`)
      ),
      onSnapshot(
        query(collection(db, `${base}/payments`), orderBy('createdAt', 'desc')),
        (snap) => setPayments(snap.docs.map((d) => d.data() as Payment)),
        (err) => handleFirestoreError(err, OperationType.LIST, `${base}/payments`)
      ),
      onSnapshot(
        collection(db, `${base}/adjustments`),
        (snap) => setAdjustments(snap.docs.map((d) => d.data() as LedgerAdjustment)),
        (err) => handleFirestoreError(err, OperationType.LIST, `${base}/adjustments`)
      ),
      onSnapshot(
        query(collection(db, `${base}/reminderJobs`), orderBy('createdAt', 'desc')),
        (snap) => setReminderJobs(snap.docs.map((d) => d.data() as ReminderJob)),
        (err) => handleFirestoreError(err, OperationType.LIST, `${base}/reminderJobs`)
      ),
      onSnapshot(
        query(collection(db, `${base}/messageLogs`), orderBy('createdAt', 'desc')),
        (snap) => setMessageLogs(snap.docs.map((d) => d.data() as MessageLog)),
        (err) => handleFirestoreError(err, OperationType.LIST, `${base}/messageLogs`)
      ),
      onSnapshot(
        query(collection(db, `${base}/disputes`), orderBy('createdAt', 'desc')),
        (snap) => setDisputes(snap.docs.map((d) => d.data() as Dispute)),
        (err) => handleFirestoreError(err, OperationType.LIST, `${base}/disputes`)
      ),
      onSnapshot(
        query(collection(db, `${base}/auditLogs`), orderBy('createdAt', 'desc')),
        (snap) => setAuditLogs(snap.docs.map((d) => d.data() as AuditLog)),
        (err) => handleFirestoreError(err, OperationType.LIST, `${base}/auditLogs`)
      ),
    ];

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [shop.id]);

  const handleNavigate = (tab: ShopNavTab, customerId?: string) => {
    if (customerId) setSelectedCustomerId(customerId);
    setActiveTab(tab);
  };

  const handleRunDueReminders = async () => {
    setRunningReminders(true);
    try {
      await evaluateDueReminders({
        shop,
        reminderJobs,
        customers,
        forceRunAllScheduled: false,
      });
    } finally {
      setRunningReminders(false);
    }
  };

  if (!userProfile) return null;

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        <div className="h-16 px-5 border-b border-slate-200 dark:border-slate-800 flex items-center gap-2.5">
          <span className="w-8 h-8 rounded-lg bg-emerald-600 text-white flex items-center justify-center shrink-0">
            <BookOpenCheck className="w-4 h-4" />
          </span>
          <span className="font-bold text-base tracking-tight text-slate-900 dark:text-white truncate">
            UdhaarBook
          </span>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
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
          {isSuperAdmin && (
            <button
              type="button"
              onClick={() => setWorkspaceMode('admin')}
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-slate-900 dark:bg-slate-800 px-3 py-2 text-xs font-semibold text-white hover:opacity-90"
            >
              <Shield className="w-3.5 h-3.5 text-emerald-400" />
              Super Admin Console
            </button>
          )}
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span className="truncate">{userProfile.email}</span>
            <button
              type="button"
              onClick={() => void signOutUser()}
              title="Sign out"
              className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0 pb-20 lg:pb-8">
        {/* Top Bar (compact <=56px on mobile) */}
        <header className="sticky top-0 z-30 h-14 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 min-w-0">
            <span className="lg:hidden w-7 h-7 rounded-md bg-emerald-600 text-white flex items-center justify-center shrink-0">
              <BookOpenCheck className="w-4 h-4" />
            </span>
            <span className="text-sm font-semibold text-slate-900 dark:text-white truncate">
              {shop.name}
            </span>
            <span className="hidden sm:inline text-xs text-slate-400">
              / {NAV_ITEMS.find((n) => n.id === activeTab)?.label}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton compact />
            {isSuperAdmin && (
              <button
                type="button"
                onClick={() => setWorkspaceMode('admin')}
                className="lg:hidden px-2.5 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold"
              >
                Admin
              </button>
            )}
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
              onClick={() => void signOutUser()}
              className="lg:hidden p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
              aria-label="Sign out"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Secondary Mobile Nav Pills for extra views */}
        <div className="lg:hidden flex items-center gap-2 px-4 py-2 overflow-x-auto border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          {(['transactions', 'reports', 'whatsapp', 'settings'] as ShopNavTab[]).map((tab) => {
            const label = NAV_ITEMS.find((n) => n.id === tab)?.label || tab;
            return (
              <button
                key={tab}
                type="button"
                onClick={() => setActiveTab(tab)}
                className={`px-3 py-1 rounded-md text-xs font-semibold whitespace-nowrap ${
                  activeTab === tab
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>

        {/* Suspended Banner */}
        {shop.status !== 'active' && (
          <div className="mx-4 sm:mx-6 mt-4 rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 p-4 text-sm text-red-700 dark:text-red-300">
            This shop account is currently <strong>{shop.status.toUpperCase()}</strong>. Read-only
            access applies until reactivated by a Super Admin.
          </div>
        )}

        {/* Active Viewport */}
        <main className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-6">
          {activeTab === 'dashboard' && (
            <DashboardView
              shop={shop}
              customers={customers}
              bills={bills}
              payments={payments}
              reminderJobs={reminderJobs}
              onNavigate={handleNavigate}
              onRunDueReminders={handleRunDueReminders}
              runningReminders={runningReminders}
            />
          )}
          {activeTab === 'customers' && (
            <CustomersView
              shop={shop}
              actor={userProfile}
              customers={customers}
              bills={bills}
              payments={payments}
              adjustments={adjustments}
              onNavigate={handleNavigate}
              onOpenPublicLedger={onOpenPublicLedger}
            />
          )}
          {activeTab === 'new_bill' && (
            <NewBillView
              shop={shop}
              actor={userProfile}
              customers={customers}
              products={products}
              bills={bills}
              payments={payments}
              adjustments={adjustments}
              initialCustomerId={selectedCustomerId}
              onNavigate={handleNavigate}
            />
          )}
          {activeTab === 'transactions' && (
            <TransactionsView
              shop={shop}
              actor={userProfile}
              customers={customers}
              bills={bills}
              payments={payments}
              adjustments={adjustments}
              reminderJobs={reminderJobs}
              onNavigate={handleNavigate}
            />
          )}
          {activeTab === 'payments' && (
            <PaymentsView
              shop={shop}
              actor={userProfile}
              customers={customers}
              bills={bills}
              payments={payments}
              adjustments={adjustments}
              reminderJobs={reminderJobs}
              initialCustomerId={selectedCustomerId}
            />
          )}
          {activeTab === 'ledger' && (
            <CustomerLedgerView
              shop={shop}
              customers={customers}
              bills={bills}
              payments={payments}
              adjustments={adjustments}
              messageLogs={messageLogs}
              selectedCustomerId={selectedCustomerId}
              onSelectCustomer={setSelectedCustomerId}
              onNavigate={handleNavigate}
              onOpenPublicLedger={onOpenPublicLedger}
            />
          )}
          {activeTab === 'reports' && (
            <ReportsView
              shop={shop}
              customers={customers}
              bills={bills}
              payments={payments}
            />
          )}
          {activeTab === 'whatsapp' && (
            <WhatsAppSettingsView
              shop={shop}
              customers={customers}
              reminderJobs={reminderJobs}
              messageLogs={messageLogs}
              whatsappApiStatus={whatsappApiStatus}
            />
          )}
          {activeTab === 'settings' && (
            <ShopSettingsView
              shop={shop}
              actor={userProfile}
              disputes={disputes}
              auditLogs={auditLogs}
            />
          )}
        </main>
      </div>

      {/* Mobile Bottom Tab Bar (56px height, keeping header + bottom <= 15% of viewport) */}
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-40 h-14 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 grid grid-cols-5 items-center">
        {MOBILE_TABS.map((tabId) => {
          const item = NAV_ITEMS.find((n) => n.id === tabId)!;
          const Icon = item.icon;
          const active = activeTab === tabId;
          return (
            <button
              key={tabId}
              type="button"
              onClick={() => setActiveTab(tabId)}
              className={`flex flex-col items-center justify-center h-full min-h-[44px] ${
                active
                  ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span className="text-[10px] mt-0.5 truncate max-w-[64px]">
                {tabId === 'new_bill' ? 'New Bill' : tabId === 'ledger' ? 'Ledger' : item.label}
              </span>
            </button>
          );
        })}
      </nav>
    </div>
  );
};
