import { auth } from './firebase.ts';
import type {
  BillCalculationInput,
  BillCalculationOutput,
  PaymentAllocationInput,
  PaymentAllocationResult,
} from '../server/finance.ts';
import type { WhatsAppSendPayload, WhatsAppSendResult } from '../server/whatsapp.ts';

async function getBearerHeaders(): Promise<Record<string, string>> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Authentication required to call backend API.');
  }
  const token = await user.getIdToken();
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };
}

export async function fetchWhatsAppStatus(): Promise<{
  configured: boolean;
  mode: 'live' | 'demo';
  apiVersion: string;
  phoneNumberIdMasked: string | null;
}> {
  const headers = await getBearerHeaders();
  const res = await fetch('/api/whatsapp/status', { headers });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: 'Failed to check WhatsApp status' }));
    throw new Error(err.error || 'Failed to check WhatsApp status');
  }
  return res.json();
}

export async function sendWhatsAppNotificationApi(
  payload: WhatsAppSendPayload
): Promise<WhatsAppSendResult> {
  const headers = await getBearerHeaders();
  const res = await fetch('/api/whatsapp/send', {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: 'Failed to dispatch WhatsApp notification' }));
    throw new Error(err.error || 'Failed to dispatch WhatsApp notification');
  }
  return res.json();
}

export async function calculateBillApi(
  input: BillCalculationInput
): Promise<BillCalculationOutput> {
  const headers = await getBearerHeaders();
  const res = await fetch('/api/ledger/calculate-bill', {
    method: 'POST',
    headers,
    body: JSON.stringify(input),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: 'Failed to calculate bill totals' }));
    throw new Error(err.error || 'Failed to calculate bill totals');
  }
  return res.json();
}

export async function allocatePaymentApi(
  input: PaymentAllocationInput
): Promise<PaymentAllocationResult> {
  const headers = await getBearerHeaders();
  const res = await fetch('/api/ledger/allocate-payment', {
    method: 'POST',
    headers,
    body: JSON.stringify(input),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: 'Failed to allocate payment' }));
    throw new Error(err.error || 'Failed to allocate payment');
  }
  return res.json();
}
