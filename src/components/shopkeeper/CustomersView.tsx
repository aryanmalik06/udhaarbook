import React, { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Edit3,
  ExternalLink,
  RefreshCw,
  Search,
  ShieldOff,
  UserPlus,
  X,
} from 'lucide-react';
import type {
  Bill,
  Customer,
  LedgerAdjustment,
  Payment,
  Shop,
  UserProfile,
} from '../../types/udhaar.ts';
import {
  getLedgerUrl,
  registerCustomer,
  rotateCustomerLedgerLink,
  updateCustomerDetails,
} from '../../services/udhaarService.ts';
import { formatINR } from '../../utils/currency.ts';
import type { ShopNavTab } from './DashboardView.tsx';

export const CustomersView: React.FC<{
  shop: Shop;
  actor: UserProfile;
  customers: Customer[];
  bills: Bill[];
  payments: Payment[];
  adjustments: LedgerAdjustment[];
  onNavigate: (tab: ShopNavTab, customerId?: string) => void;
  onOpenPublicLedger: (token: string) => void;
}> = ({
  shop,
  actor,
  customers,
  bills,
  payments,
  adjustments,
  onNavigate,
  onOpenPublicLedger,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'outstanding' | 'settled'>('all');
  const [showForm, setShowForm] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);

  const [fullName, setFullName] = useState('');
  const [mobile, setMobile] = useState('');
  const [whatsappNumber, setWhatsappNumber] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');
  const [whatsappConsent, setWhatsappConsent] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const customerSummaries = useMemo(() => {
    return customers.map((c) => {
      const validBills = bills.filter((b) => b.customerId === c.id && !b.isReversed);
      const validPays = payments.filter((p) => p.customerId === c.id && !p.isReversed);
      const validAdjs = adjustments.filter(
        (a) => a.customerId === c.id && (a.type === 'credit_note' || a.type === 'waiver')
      );
      const creditPaise = validBills.reduce((s, b) => s + b.totalAmountPaise, 0);
      const paidPaise = validPays.reduce((s, p) => s + p.amountPaise, 0);
      const adjPaise = validAdjs.reduce((s, a) => s + a.amountPaise, 0);
      const outstandingPaise = Math.max(0, creditPaise - paidPaise - adjPaise);
      return {
        customer: c,
        billCount: validBills.length,
        creditPaise,
        paidPaise,
        outstandingPaise,
      };
    });
  }, [customers, bills, payments, adjustments]);

  const filtered = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return customerSummaries.filter(({ customer, outstandingPaise }) => {
      if (statusFilter === 'outstanding' && outstandingPaise <= 0) return false;
      if (statusFilter === 'settled' && outstandingPaise > 0) return false;
      if (!q) return true;
      return (
        customer.fullName.toLowerCase().includes(q) ||
        customer.mobile.toLowerCase().includes(q) ||
        customer.whatsappNumber.toLowerCase().includes(q) ||
        customer.customerCode.toLowerCase().includes(q)
      );
    });
  }, [customerSummaries, searchTerm, statusFilter]);

  const openNewForm = () => {
    setEditingCustomer(null);
    setFullName('');
    setMobile('');
    setWhatsappNumber('');
    setEmail('');
    setAddress('');
    setWhatsappConsent(true);
    setError(null);
    setShowForm(true);
  };

  const openEditForm = (cust: Customer) => {
    setEditingCustomer(cust);
    setFullName(cust.fullName);
    setMobile(cust.mobile);
    setWhatsappNumber(cust.whatsappNumber);
    setEmail(cust.email || '');
    setAddress(cust.address || '');
    setWhatsappConsent(cust.whatsappConsent);
    setError(null);
    setShowForm(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim() || !mobile.trim()) {
      setError('Full name and mobile number are required.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      if (editingCustomer) {
        await updateCustomerDetails({
          shop,
          customer: editingCustomer,
          updates: {
            fullName: fullName.trim(),
            mobile: mobile.trim(),
            whatsappNumber: (whatsappNumber || mobile).trim(),
            email: email.trim(),
            address: address.trim(),
            whatsappConsent,
          },
          bills,
          payments,
          adjustments,
        });
      } else {
        await registerCustomer({
          shop,
          actor,
          existingCustomers: customers,
          fullName,
          mobile,
          whatsappNumber: whatsappNumber || mobile,
          email,
          address,
          whatsappConsent,
        });
      }
      setShowForm(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save customer.');
    } finally {
      setSaving(false);
    }
  };

  const handleCopyLink = async (cust: Customer) => {
    const url = getLedgerUrl(cust.ledgerShareToken);
    await navigator.clipboard.writeText(url);
    setCopiedId(cust.id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
            Customers ({customers.length})
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Shop-isolated customer directory with duplicate phone protection and revocable ledger links
          </p>
        </div>

        <button
          type="button"
          onClick={openNewForm}
          className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 min-h-[40px]"
        >
          <UserPlus className="w-4 h-4" />
          Add Customer
        </button>
      </div>

      {/* Search & Filter */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[240px] max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search by customer name, ID, or mobile..."
            className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 pl-9 pr-3 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
          />
        </div>

        <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
          {(['all', 'outstanding', 'settled'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setStatusFilter(tab)}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                statusFilter === tab
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
              }`}
            >
              {tab === 'all' ? 'All' : tab === 'outstanding' ? 'With Balance' : 'Settled'}
            </button>
          ))}
        </div>
      </div>

      {/* Customer Table / Cards */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center space-y-3">
          <p className="text-sm text-slate-600 dark:text-slate-300">
            {customers.length === 0
              ? 'No customers registered in this shop yet.'
              : 'No customers match your search criteria.'}
          </p>
          {customers.length === 0 && (
            <button
              type="button"
              onClick={openNewForm}
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
            >
              <UserPlus className="w-4 h-4" />
              Register First Customer
            </button>
          )}
        </div>
      ) : (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 text-xs text-slate-500 dark:text-slate-400">
                  <th className="text-left px-4 py-3 font-semibold">Customer</th>
                  <th className="text-left px-4 py-3 font-semibold">Contact</th>
                  <th className="text-right px-4 py-3 font-semibold">Total Credit</th>
                  <th className="text-right px-4 py-3 font-semibold">Paid</th>
                  <th className="text-right px-4 py-3 font-semibold">Outstanding</th>
                  <th className="text-right px-4 py-3 font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filtered.map(({ customer, billCount, creditPaise, paidPaise, outstandingPaise }) => (
                  <tr
                    key={customer.id}
                    className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors"
                  >
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => onNavigate('ledger', customer.id)}
                        className="text-left font-semibold text-slate-900 dark:text-white hover:text-emerald-600"
                      >
                        {customer.fullName}
                      </button>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {customer.customerCode} · {billCount} bill(s)
                      </p>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
                      <p className="tabular-nums">{customer.mobile}</p>
                      <p className="text-slate-400">
                        WA: {customer.whatsappNumber} {customer.whatsappConsent ? '' : '(Muted)'}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-slate-700 dark:text-slate-300">
                      {formatINR(creditPaise)}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-emerald-600 dark:text-emerald-400">
                      {formatINR(paidPaise)}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums font-bold">
                      <span
                        className={
                          outstandingPaise > 0
                            ? 'text-red-600 dark:text-red-400'
                            : 'text-emerald-600 dark:text-emerald-400'
                        }
                      >
                        {formatINR(outstandingPaise)}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => onNavigate('ledger', customer.id)}
                          className="px-2.5 py-1.5 rounded-md bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 text-xs font-semibold hover:bg-emerald-100 whitespace-nowrap"
                        >
                          Ledger
                        </button>
                        <button
                          type="button"
                          onClick={() => onNavigate('new_bill', customer.id)}
                          className="px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
                        >
                          + Bill
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleCopyLink(customer)}
                          title="Copy secure customer ledger link"
                          className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          {copiedId === customer.id ? (
                            <Check className="w-3.5 h-3.5 text-emerald-600" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenPublicLedger(customer.ledgerShareToken)}
                          title="Preview customer web ledger"
                          className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditForm(customer)}
                          title="Edit customer"
                          className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Add / Edit Customer Modal */}
      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                {editingCustomer ? `Edit ${editingCustomer.fullName}` : 'Register New Customer'}
              </h2>
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {error && (
              <div className="rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 p-3 text-xs text-red-700 dark:text-red-300">
                {error}
              </div>
            )}

            <form onSubmit={(e) => void handleSave(e)} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Full Name *
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="e.g. Rahul Sharma"
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Mobile Number *
                  </label>
                  <input
                    type="tel"
                    required
                    value={mobile}
                    onChange={(e) => setMobile(e.target.value)}
                    placeholder="9876543210"
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    WhatsApp Number
                  </label>
                  <input
                    type="tel"
                    value={whatsappNumber}
                    onChange={(e) => setWhatsappNumber(e.target.value)}
                    placeholder="Defaults to mobile"
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Email (Optional)
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="customer@example.com"
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Address
                </label>
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="House / street / locality"
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm"
                />
              </div>

              <label className="flex items-center gap-2.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={whatsappConsent}
                  onChange={(e) => setWhatsappConsent(e.target.checked)}
                  className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-600"
                />
                <span>Customer opted in to automated WhatsApp bill &amp; payment updates</span>
              </label>

              {editingCustomer && (
                <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      void rotateCustomerLedgerLink({
                        shop,
                        actor,
                        customer: editingCustomer,
                        bills,
                        payments,
                        adjustments,
                      }).then(() => setShowForm(false))
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Regenerate Ledger Link
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void updateCustomerDetails({
                        shop,
                        customer: editingCustomer,
                        updates: { ledgerLinkRevoked: !editingCustomer.ledgerLinkRevoked },
                        bills,
                        payments,
                        adjustments,
                      }).then(() => setShowForm(false))
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 dark:border-red-900 px-3 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30"
                  >
                    <ShieldOff className="w-3.5 h-3.5" />
                    {editingCustomer.ledgerLinkRevoked ? 'Re-enable Link' : 'Revoke Public Link'}
                  </button>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowForm(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 disabled:opacity-60"
                >
                  {saving ? 'Saving...' : editingCustomer ? 'Save Changes' : 'Register Customer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
