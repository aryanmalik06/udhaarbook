import type { DeliveryStatus, MessageMode, MessageType } from '../types/udhaar.ts';
import { buildWaMeUrl, formatDateReadable, formatPlainINR, normalizeIndianPhone } from '../utils/currency.ts';

export interface WhatsAppSendPayload {
  recipientPhone: string;
  customerName: string;
  shopName: string;
  messageType: MessageType;
  relatedEntityType: 'bill' | 'payment';
  relatedEntityId: string;
  billDateIso?: string;
  items?: Array<{ name: string; quantity: number; unit: string; totalPricePaise: number }>;
  totalBillPaise?: number;
  previousBalancePaise?: number;
  currentOutstandingPaise?: number;
  paymentDateIso?: string;
  amountReceivedPaise?: number;
  remainingOutstandingPaise?: number;
  ledgerUrl?: string;
  simulateFailure?: boolean;
}

export interface WhatsAppSendResult {
  templateName: string;
  messageBody: string;
  mode: MessageMode;
  deliveryStatus: DeliveryStatus;
  whatsappMessageId?: string;
  failureReason?: string;
  attemptCount: number;
  waMeUrl: string;
}

export function isWhatsAppConfigured(): boolean {
  return Boolean(
    process.env.WHATSAPP_ACCESS_TOKEN?.trim() &&
      process.env.WHATSAPP_PHONE_NUMBER_ID?.trim()
  );
}

export function getWhatsAppStatus() {
  const configured = isWhatsAppConfigured();
  const phoneId = process.env.WHATSAPP_PHONE_NUMBER_ID?.trim() || '';
  return {
    configured,
    mode: configured ? ('live' as const) : ('demo' as const),
    apiVersion: process.env.WHATSAPP_API_VERSION?.trim() || 'v21.0',
    phoneNumberIdMasked: phoneId ? `***${phoneId.slice(-4)}` : null,
  };
}

export function formatWhatsAppMessage(payload: WhatsAppSendPayload): {
  templateName: string;
  messageBody: string;
} {
  const firstName = payload.customerName.trim().split(/\s+/)[0] || payload.customerName;

  if (payload.messageType === 'new_bill') {
    const itemsLines = (payload.items || [])
      .map((item) => `- ${item.name} ${item.quantity} ${item.unit} – ${formatPlainINR(item.totalPricePaise)}`)
      .join('\n');
    const dateStr = formatDateReadable(payload.billDateIso || new Date().toISOString());
    const totalBill = formatPlainINR(payload.totalBillPaise ?? 0);
    const prevBal = formatPlainINR(payload.previousBalancePaise ?? 0);
    const currBal = formatPlainINR(payload.currentOutstandingPaise ?? 0);
    const ledgerSuffix = payload.ledgerUrl ? `\n\nView digital ledger: ${payload.ledgerUrl}` : '';

    return {
      templateName: 'udhaar_new_bill_v1',
      messageBody:
        `Hello ${firstName},\n\n` +
        `You have purchased the following items from ${payload.shopName}:\n\n` +
        `Date: ${dateStr}\n\n` +
        `Items:\n${itemsLines}\n\n` +
        `Total Bill: ${totalBill}\n\n` +
        `Previous Balance: ${prevBal}\n\n` +
        `Current Outstanding Balance: ${currBal}\n\n` +
        `Please keep this message as your digital transaction record.\n\n` +
        `Thank you!${ledgerSuffix}`,
    };
  }

  if (payload.messageType === 'reminder') {
    const dateStr = formatDateReadable(payload.billDateIso || new Date().toISOString());
    const outstanding = formatPlainINR(payload.currentOutstandingPaise ?? 0);
    const ledgerSuffix = payload.ledgerUrl ? `\n\nView ledger: ${payload.ledgerUrl}` : '';

    return {
      templateName: 'udhaar_payment_reminder_v1',
      messageBody:
        `Hello ${firstName},\n\n` +
        `This is a friendly reminder from ${payload.shopName}.\n\n` +
        `Your outstanding balance is ${outstanding}.\n\n` +
        `Bill Date: ${dateStr}.\n\n` +
        `Please verify your transaction and clear the pending amount when convenient.\n\n` +
        `Thank you!${ledgerSuffix}`,
    };
  }

  if (payload.messageType === 'partial_payment') {
    const payDate = formatDateReadable(payload.paymentDateIso || new Date().toISOString());
    const prevOut = formatPlainINR(payload.previousBalancePaise ?? 0);
    const received = formatPlainINR(payload.amountReceivedPaise ?? 0);
    const remaining = formatPlainINR(payload.remainingOutstandingPaise ?? 0);

    return {
      templateName: 'udhaar_partial_payment_v1',
      messageBody:
        `Hello ${firstName},\n\n` +
        `We have successfully recorded your payment.\n\n` +
        `Shop: ${payload.shopName}\n\n` +
        `Payment Date: ${payDate}\n\n` +
        `Previous Outstanding: ${prevOut}\n\n` +
        `Amount Received: ${received}\n\n` +
        `Remaining Outstanding: ${remaining}\n\n` +
        `Thank you for your payment!`,
    };
  }

  const prevOut = formatPlainINR(payload.previousBalancePaise ?? 0);
  const received = formatPlainINR(payload.amountReceivedPaise ?? 0);
  return {
    templateName: 'udhaar_full_payment_v1',
    messageBody:
      `Hello ${firstName},\n\n` +
      `Congratulations! Your outstanding balance has been fully cleared.\n\n` +
      `Shop: ${payload.shopName}\n\n` +
      `Total Previous Outstanding: ${prevOut}\n\n` +
      `Total Payment Received: ${received}\n\n` +
      `Remaining Balance: ₹0\n\n` +
      `Payment Status: FULLY PAID\n\n` +
      `Thank you for your trust!`,
  };
}

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export async function dispatchWhatsAppMessage(
  payload: WhatsAppSendPayload
): Promise<WhatsAppSendResult> {
  const { templateName, messageBody } = formatWhatsAppMessage(payload);
  const waMeUrl = buildWaMeUrl(payload.recipientPhone, messageBody);

  // Scenario 8: Explicit failure simulation for verifying retry & honest failure logging
  if (payload.simulateFailure) {
    return {
      templateName,
      messageBody,
      mode: isWhatsAppConfigured() ? 'live' : 'demo',
      deliveryStatus: 'pending_retry',
      failureReason:
        'Meta WhatsApp Cloud API Error 131026 (HTTP 503 Service Unavailable — Simulated failure after 3 retry attempts). Message queued for retry; not delivered.',
      attemptCount: 3,
      waMeUrl,
    };
  }

  const accessToken = process.env.WHATSAPP_ACCESS_TOKEN?.trim();
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID?.trim();
  const apiVersion = process.env.WHATSAPP_API_VERSION?.trim() || 'v21.0';

  if (!accessToken || !phoneNumberId) {
    return {
      templateName,
      messageBody,
      mode: 'demo',
      deliveryStatus: 'demo_only',
      failureReason:
        'Meta WhatsApp Business Cloud API credentials are not configured on the server (Demo Mode). Use the manual WhatsApp share link.',
      attemptCount: 1,
      waMeUrl,
    };
  }

  const normalizedRecipient = normalizeIndianPhone(payload.recipientPhone);
  const endpoint = `https://graph.facebook.com/${apiVersion}/${encodeURIComponent(phoneNumberId)}/messages`;
  const maxAttempts = 3;
  let lastError = 'Unknown WhatsApp API error';

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          recipient_type: 'individual',
          to: normalizedRecipient,
          type: 'text',
          text: {
            preview_url: true,
            body: messageBody,
          },
        }),
      });

      const data = (await response.json().catch(() => ({}))) as {
        messages?: Array<{ id?: string }>;
        error?: { message?: string; code?: number };
      };

      if (response.ok && data.messages?.[0]?.id) {
        return {
          templateName,
          messageBody,
          mode: 'live',
          deliveryStatus: 'sent',
          whatsappMessageId: data.messages[0].id,
          attemptCount: attempt,
          waMeUrl,
        };
      }

      const apiMsg = data.error?.message || `HTTP ${response.status}`;
      lastError = `Meta Graph API error (${response.status}): ${apiMsg}`;

      // Do not retry 4xx client/auth/validation errors except 429 rate limit
      if (response.status >= 400 && response.status < 500 && response.status !== 429) {
        return {
          templateName,
          messageBody,
          mode: 'live',
          deliveryStatus: 'failed',
          failureReason: lastError,
          attemptCount: attempt,
          waMeUrl,
        };
      }
    } catch (err) {
      lastError = err instanceof Error ? err.message : 'Network error calling Meta Graph API';
    }

    if (attempt < maxAttempts) {
      const backoffMs = 500 * Math.pow(2, attempt - 1) + Math.floor(Math.random() * 150);
      await delay(backoffMs);
    }
  }

  return {
    templateName,
    messageBody,
    mode: 'live',
    deliveryStatus: 'pending_retry',
    failureReason: `${lastError} (exhausted ${maxAttempts} attempts; pending retry)`,
    attemptCount: maxAttempts,
    waMeUrl,
  };
}
