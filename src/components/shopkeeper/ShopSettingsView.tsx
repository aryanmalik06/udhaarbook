import React, { useState } from 'react';
import { CheckCircle2, Flag, ShieldCheck, Store } from 'lucide-react';
import type { AuditLog, Dispute, DisputeStatus, Shop, UserProfile } from '../../types/udhaar.ts';
import { resolveDispute, updateShopProfile } from '../../services/udhaarService.ts';

export const ShopSettingsView: React.FC<{
  shop: Shop;
  actor: UserProfile;
  disputes: Dispute[];
  auditLogs: AuditLog[];
}> = ({ shop, actor, disputes, auditLogs }) => {
  const [name, setName] = useState(shop.name);
  const [category, setCategory] = useState(shop.category);
  const [phone, setPhone] = useState(shop.phone);
  const [whatsappPhone, setWhatsappPhone] = useState(shop.whatsappPhone || '');
  const [city, setCity] = useState(shop.city || '');
  const [address, setAddress] = useState(shop.address || '');
  const [gstin, setGstin] = useState(shop.gstin || '');
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [resolutionText, setResolutionText] = useState<Record<string, string>>({});

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedMsg(null);
    try {
      await updateShopProfile(shop.id, {
        name,
        category,
        phone,
        whatsappPhone,
        city,
        address,
        gstin,
      });
      setSavedMsg('Shop profile updated.');
    } finally {
      setSaving(false);
    }
  };

  const handleResolve = async (dispute: Dispute, status: DisputeStatus) => {
    await resolveDispute({
      shop,
      actor,
      dispute,
      status,
      resolutionNotes: resolutionText[dispute.id] || `Marked ${status} by shopkeeper`,
    });
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
          Shop Settings, Disputes &amp; Audit Trail
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Manage shop details, resolve customer-reported discrepancies, and review audit history
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form
          onSubmit={(e) => void handleSave(e)}
          className="lg:col-span-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Store className="w-4 h-4 text-emerald-600" />
              Shop Profile
            </h2>
            <span className="text-xs font-medium text-slate-500 uppercase">
              Plan: {shop.plan} · {shop.status}
            </span>
          </div>

          {savedMsg && (
            <div className="rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 p-2.5 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4" />
              {savedMsg}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Shop Name
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Category
              </label>
              <input
                type="text"
                required
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Phone
              </label>
              <input
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                WhatsApp Phone
              </label>
              <input
                type="tel"
                value={whatsappPhone}
                onChange={(e) => setWhatsappPhone(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                City
              </label>
              <input
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Address
            </label>
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              GSTIN
            </label>
            <input
              type="text"
              value={gstin}
              onChange={(e) => setGstin(e.target.value)}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm"
            />
          </div>

          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
          >
            {saving ? 'Saving...' : 'Save Shop Profile'}
          </button>
        </form>

        {/* Disputes & Audit Trail */}
        <div className="lg:col-span-6 space-y-6">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Flag className="w-4 h-4 text-amber-600" />
              Customer Reported Disputes ({disputes.length})
            </h2>

            {disputes.length === 0 ? (
              <p className="text-xs text-slate-500">No disputes reported by customers.</p>
            ) : (
              <div className="space-y-3">
                {disputes.map((d) => (
                  <div
                    key={d.id}
                    className="rounded-xl border border-slate-200 dark:border-slate-700 p-3.5 space-y-2 text-xs"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-slate-900 dark:text-white">
                        {d.customerName} · {d.entityRef}
                      </span>
                      <span className="uppercase font-mono text-[11px] text-amber-600">
                        {d.status}
                      </span>
                    </div>
                    <p className="text-slate-600 dark:text-slate-300">{d.reason}</p>
                    {(d.status === 'open' || d.status === 'under_review') && (
                      <div className="flex flex-wrap gap-2 pt-1">
                        <input
                          type="text"
                          value={resolutionText[d.id] || ''}
                          onChange={(e) =>
                            setResolutionText((prev) => ({ ...prev, [d.id]: e.target.value }))
                          }
                          placeholder="Resolution note..."
                          className="flex-1 min-w-[160px] rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1 text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => void handleResolve(d, 'resolved')}
                          className="rounded bg-emerald-600 px-2.5 py-1 text-white font-semibold"
                        >
                          Resolve
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleResolve(d, 'rejected')}
                          className="rounded border border-slate-200 dark:border-slate-700 px-2.5 py-1 font-semibold"
                        >
                          Reject
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              Immutable Shop Audit Trail ({auditLogs.length})
            </h2>
            <div className="max-h-64 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
              {auditLogs.slice(0, 30).map((log) => (
                <div key={log.id} className="py-2.5 text-xs space-y-0.5">
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                      {log.action}
                    </span>
                    <span className="text-slate-400">{log.actorEmail}</span>
                  </div>
                  <p className="text-slate-600 dark:text-slate-300">{log.summary}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
