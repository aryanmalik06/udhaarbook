import React, { useState } from 'react';
import {
  AlertTriangle,
  BellRing,
  CheckCircle2,
  ExternalLink,
  RefreshCw,
} from 'lucide-react';
import type {
  Customer,
  MessageLog,
  ReminderJob,
  Shop,
} from '../../types/udhaar.ts';
import {
  evaluateDueReminders,
  retryMessageLog,
  updateShopProfile,
} from '../../services/udhaarService.ts';
import { buildWaMeUrl, formatDateTimeReadable } from '../../utils/currency.ts';

export const WhatsAppSettingsView: React.FC<{
  shop: Shop;
  customers: Customer[];
  reminderJobs: ReminderJob[];
  messageLogs: MessageLog[];
  whatsappApiStatus: {
    configured: boolean;
    mode: 'live' | 'demo';
    apiVersion: string;
    phoneNumberIdMasked: string | null;
  } | null;
}> = ({ shop, customers, reminderJobs, messageLogs, whatsappApiStatus }) => {
  const [delayMinutes, setDelayMinutes] = useState(String(shop.reminderDelayMinutes || 60));
  const [followUpHours, setFollowUpHours] = useState(String(shop.followUpIntervalHours || 24));
  const [autoEnabled, setAutoEnabled] = useState(shop.autoRemindersEnabled);
  const [simulateFailure, setSimulateFailure] = useState(false);
  const [saving, setSaving] = useState(false);
  const [evaluating, setEvaluating] = useState(false);
  const [retryingId, setRetryingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const handleSaveSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      await updateShopProfile(shop.id, {
        reminderDelayMinutes: Math.max(1, parseInt(delayMinutes, 10) || 60),
        followUpIntervalHours: Math.max(1, parseInt(followUpHours, 10) || 24),
        autoRemindersEnabled: autoEnabled,
        whatsappMode: whatsappApiStatus?.configured ? 'live' : 'demo',
      });
      setFeedback('Reminder timing and WhatsApp rules saved.');
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Failed to save settings.');
    } finally {
      setSaving(false);
    }
  };

  const handleEvaluateReminders = async (forceRunAllScheduled: boolean) => {
    setEvaluating(true);
    setFeedback(null);
    try {
      const res = await evaluateDueReminders({
        shop,
        reminderJobs,
        customers,
        forceRunAllScheduled,
        simulateFailure,
      });
      setFeedback(
        `Reminder check complete — Dispatched: ${res.sent}, Skipped (Already Paid): ${res.skippedPaid}, Failed/Retry: ${res.failed}.`
      );
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Failed to evaluate reminders.');
    } finally {
      setEvaluating(false);
    }
  };

  const handleRetryLog = async (log: MessageLog) => {
    setRetryingId(log.id);
    try {
      await retryMessageLog({ shop, log, simulateFailure });
    } finally {
      setRetryingId(null);
    }
  };

  const scheduledJobs = reminderJobs.filter((j) => j.status === 'scheduled');
  const sortedLogs = [...messageLogs].slice(0, 50);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
          WhatsApp Business Cloud API &amp; Reminders
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Automated bill confirmations, 1-hour reminder verification, and delivery audit logs
        </p>
      </div>

      {/* Mode Banner */}
      <div
        className={`rounded-2xl border p-5 flex flex-wrap items-start justify-between gap-4 ${
          whatsappApiStatus?.configured
            ? 'border-emerald-200 dark:border-emerald-900 bg-emerald-50/70 dark:bg-emerald-950/30'
            : 'border-amber-200 dark:border-amber-900 bg-amber-50/70 dark:bg-amber-950/30'
        }`}
      >
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-sm font-bold">
            {whatsappApiStatus?.configured ? (
              <>
                <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                <span className="text-emerald-900 dark:text-emerald-200">
                  Live Meta WhatsApp Cloud API Active ({whatsappApiStatus.apiVersion})
                </span>
              </>
            ) : (
              <>
                <AlertTriangle className="w-5 h-5 text-amber-600" />
                <span className="text-amber-900 dark:text-amber-200">
                  Demo Mode Active — Manual WhatsApp Share Enabled
                </span>
              </>
            )}
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300 max-w-2xl">
            {whatsappApiStatus?.configured
              ? `Connected via server environment credentials (Phone ID: ${whatsappApiStatus.phoneNumberIdMasked}). All automated messages transmit via Meta Graph API with retry protection.`
              : 'Server environment variables WHATSAPP_ACCESS_TOKEN and WHATSAPP_PHONE_NUMBER_ID are not configured. UdhaarBook never falsely marks unconfigured messages as delivered—logs show DEMO_ONLY and provide instant wa.me manual sharing links.'}
          </p>
        </div>
      </div>

      {feedback && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3.5 text-xs font-medium text-slate-800 dark:text-slate-200">
          {feedback}
        </div>
      )}

      {/* Schedule Config & Reminder Evaluator */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <form
          onSubmit={(e) => void handleSaveSchedule(e)}
          className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4"
        >
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">
            Reminder Schedule Configuration
          </h2>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                First Reminder Delay (Minutes)
              </label>
              <input
                type="number"
                min="1"
                max="10080"
                value={delayMinutes}
                onChange={(e) => setDelayMinutes(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Follow-Up Interval (Hours)
              </label>
              <input
                type="number"
                min="1"
                max="720"
                value={followUpHours}
                onChange={(e) => setFollowUpHours(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm tabular-nums"
              />
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={autoEnabled}
              onChange={(e) => setAutoEnabled(e.target.checked)}
              className="rounded border-slate-300 text-emerald-600"
            />
            <span>Automatically schedule unpaid balance reminders after creating credit bills</span>
          </label>

          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
          >
            {saving ? 'Saving...' : 'Save Reminder Rules'}
          </button>
        </form>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              Scheduled Reminder Queue ({scheduledJobs.length} pending)
            </h2>
            <BellRing className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Before sending any reminder, UdhaarBook re-reads the live bill balance from Firestore. If
            the bill was already paid, the job is automatically marked <code className="font-mono">skipped_paid</code>.
          </p>

          <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400 cursor-pointer">
            <input
              type="checkbox"
              checked={simulateFailure}
              onChange={(e) => setSimulateFailure(e.target.checked)}
              className="rounded border-slate-300 text-amber-600"
            />
            <span>Simulate WhatsApp API failure during test run (Scenario 8)</span>
          </label>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={evaluating}
              onClick={() => void handleEvaluateReminders(false)}
              className="rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
            >
              Run Due Reminders Now
            </button>
            <button
              type="button"
              disabled={evaluating || scheduledJobs.length === 0}
              onClick={() => void handleEvaluateReminders(true)}
              className="rounded-lg border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-semibold disabled:opacity-50"
            >
              Verify &amp; Trigger All Pending Jobs
            </button>
          </div>
        </div>
      </div>

      {/* WhatsApp Message Delivery Logs */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">
            WhatsApp Message Delivery Logs ({sortedLogs.length})
          </h2>
        </div>

        {sortedLogs.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            No WhatsApp messages logged yet.
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {sortedLogs.map((log) => (
              <div key={log.id} className="p-4 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs">
                    <span className="font-semibold text-slate-900 dark:text-white">
                      {log.customerName}
                    </span>{' '}
                    <span className="text-slate-500">({log.recipientPhone})</span>
                    <span className="mx-1.5 text-slate-300">·</span>
                    <span className="capitalize font-medium text-slate-700 dark:text-slate-300">
                      {log.messageType.replace('_', ' ')}
                    </span>
                    <span className="mx-1.5 text-slate-300">·</span>
                    <span className="text-slate-400">Attempts: {log.attemptCount}</span>
                  </div>

                  <div className="flex items-center gap-2">
                    <span
                      className={`text-[11px] font-mono font-semibold uppercase ${
                        log.deliveryStatus === 'sent' || log.deliveryStatus === 'delivered'
                          ? 'text-emerald-600'
                          : log.deliveryStatus === 'demo_only'
                            ? 'text-amber-600'
                            : 'text-red-600'
                      }`}
                    >
                      {log.deliveryStatus}
                    </span>
                    {(log.deliveryStatus === 'failed' || log.deliveryStatus === 'pending_retry') && (
                      <button
                        type="button"
                        disabled={retryingId === log.id}
                        onClick={() => void handleRetryLog(log)}
                        className="inline-flex items-center gap-1 rounded border border-slate-200 dark:border-slate-700 px-2 py-1 text-[11px] font-semibold"
                      >
                        <RefreshCw className="w-3 h-3" />
                        Retry
                      </button>
                    )}
                    <a
                      href={buildWaMeUrl(log.recipientPhone, log.messageBody)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 px-2.5 py-1 text-[11px] font-semibold"
                    >
                      <span>Share</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                </div>

                {log.failureReason && (
                  <p className="text-xs text-red-600 dark:text-red-400">{log.failureReason}</p>
                )}

                <pre className="text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/60 rounded-lg p-3 whitespace-pre-wrap font-sans">
                  {log.messageBody}
                </pre>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
