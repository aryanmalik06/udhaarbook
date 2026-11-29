import React, { useState } from 'react';
import {
  ArrowRight,
  BookOpenCheck,
  CheckCircle2,
  FileSpreadsheet,
  MessageSquareText,
  Moon,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext.tsx';
import { useTheme } from '../hooks/useTheme.ts';
import { PWAInstallButton } from './PWAInstallButton.tsx';

export const LandingAuthPage: React.FC<{
  onOpenLedgerToken: (token: string) => void;
}> = ({ onOpenLedgerToken }) => {
  const { signInWithGoogle, authError } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const [tokenInput, setTokenInput] = useState('');
  const [imgFailed, setImgFailed] = useState(false);

  const handleOpenToken = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = tokenInput.trim();
    if (!cleaned) return;
    // Support pasting full URL or raw token
    try {
      if (cleaned.startsWith('http')) {
        const u = new URL(cleaned);
        const q = u.searchParams.get('ledger');
        if (q) {
          onOpenLedgerToken(q);
          return;
        }
      }
    } catch {
      // treat as raw token
    }
    onOpenLedgerToken(cleaned);
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col">
      {/* 3-Zone Top Navigation Bar */}
      <header className="border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          <a
            href="/"
            className="text-lg font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0 flex items-center gap-2.5"
          >
            <span className="w-8 h-8 rounded-lg bg-emerald-600 text-white inline-flex items-center justify-center">
              <BookOpenCheck className="w-4 h-4" />
            </span>
            <span>UdhaarBook</span>
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600 dark:text-slate-300">
            <a href="#features" className="hover:text-emerald-600 transition-colors whitespace-nowrap shrink-0">
              Digital Ledger
            </a>
            <a href="#whatsapp" className="hover:text-emerald-600 transition-colors whitespace-nowrap shrink-0">
              WhatsApp Alerts
            </a>
            <a href="#customer-link" className="hover:text-emerald-600 transition-colors whitespace-nowrap shrink-0">
              Customer Access
            </a>
            <button
              type="button"
              onClick={toggleTheme}
              className="inline-flex items-center gap-1.5 hover:text-emerald-600 transition-colors whitespace-nowrap shrink-0"
              aria-label="Toggle color theme"
            >
              {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              <span>{isDark ? 'Light' : 'Dark'}</span>
            </button>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <PWAInstallButton compact />
            <button
              type="button"
              onClick={() => void signInWithGoogle()}
              className="px-4 py-2 rounded-lg bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
            >
              Sign In
            </button>
          </div>
        </div>
      </header>

      {/* Main Hero Split */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-10 lg:py-16">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
            <p className="text-xs font-semibold tracking-wider uppercase text-emerald-700 dark:text-emerald-400">
              Digital Credit &amp; Ledger Platform for Indian Retail
            </p>
            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-slate-900 dark:text-white leading-tight [text-wrap:balance]">
              Eliminate udhaar disputes with transparent bills and instant WhatsApp records
            </h1>
            <p className="text-base text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl">
              Record multi-item credit bills in seconds, allocate partial or full payments across
              open invoices, schedule automated payment reminders, and share revocable customer
              ledger statements without forcing customers to install an app.
            </p>

            {authError && (
              <div className="rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 p-3.5 text-sm text-red-700 dark:text-red-300">
                {authError}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-4 pt-2">
              <button
                type="button"
                onClick={() => void signInWithGoogle()}
                className="inline-flex items-center gap-2.5 px-6 py-3 rounded-xl bg-emerald-600 text-white font-semibold text-sm hover:bg-emerald-700 transition-colors min-h-[48px]"
              >
                <span>Continue with Google</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <PWAInstallButton />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-6 border-t border-slate-200 dark:border-slate-800">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                  <MessageSquareText className="w-4 h-4 text-emerald-600" />
                  <span>WhatsApp Cloud API</span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Bill confirmations, 1-hr reminders &amp; receipts
                </p>
              </div>
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                  <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
                  <span>PDF &amp; Excel Reports</span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Instant customer statements &amp; shop exports
                </p>
              </div>
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                  <ShieldCheck className="w-4 h-4 text-emerald-600" />
                  <span>Audit-Safe Ledgers</span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Shop-isolated data &amp; full reversal trails
                </p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-6 flex">
            <div className="w-full rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col">
              {!imgFailed ? (
                <img
                  src="/src/assets/images/shopkeeper_hero_1795976000992.jpg"
                  alt="Indian retail shopkeeper managing digital udhaar ledger on tablet"
                  referrerPolicy="no-referrer"
                  onError={() => setImgFailed(true)}
                  className="w-full h-72 sm:h-96 lg:h-full object-cover"
                />
              ) : (
                <div className="w-full h-full min-h-[320px] bg-gradient-to-br from-emerald-50 to-slate-100 dark:from-emerald-950/30 dark:to-slate-900 flex flex-col items-center justify-center p-8 text-center">
                  <BookOpenCheck className="w-12 h-12 text-emerald-600 mb-3" />
                  <p className="text-base font-semibold text-slate-800 dark:text-slate-100">
                    UdhaarBook Digital Counter
                  </p>
                  <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                    Transparent credit billing and automated WhatsApp confirmations
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Feature & Customer Ledger Access Section */}
        <section
          id="features"
          className="mt-14 pt-10 border-t border-slate-200 dark:border-slate-800 grid grid-cols-1 md:grid-cols-3 gap-6"
        >
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-2">
            <CheckCircle2 className="w-5 h-5 text-emerald-600" />
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Multi-Product Credit Billing
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              Add Rice, Sugar, Oil, or any grocery/wholesale items with unit prices, discounts, and
              partial upfront payments.
            </p>
          </div>
          <div
            id="whatsapp"
            className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-2"
          >
            <CheckCircle2 className="w-5 h-5 text-emerald-600" />
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Smart Payment Allocation
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              Allocate cash, UPI, or bank transfers automatically across oldest pending bills or
              pick specific invoices, suppressing unnecessary reminders.
            </p>
          </div>
          <div
            id="customer-link"
            className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3"
          >
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Customer Ledger Link Access
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Customers can paste their private ledger link or token here to view their bills and
              download PDF statements without signing in.
            </p>
            <form onSubmit={handleOpenToken} className="flex gap-2">
              <input
                type="text"
                value={tokenInput}
                onChange={(e) => setTokenInput(e.target.value)}
                placeholder="Paste ledger token or URL..."
                className="flex-1 min-w-0 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
              <button
                type="submit"
                className="px-3 py-2 rounded-lg bg-slate-900 dark:bg-emerald-600 text-white text-xs font-semibold hover:opacity-90 whitespace-nowrap shrink-0"
              >
                View
              </button>
            </form>
          </div>
        </section>
      </main>
    </div>
  );
};
