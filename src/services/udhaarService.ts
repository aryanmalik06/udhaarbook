import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import {
  allocatePaymentApi,
  calculateBillApi,
  sendWhatsAppNotificationApi,
} from '../lib/api.ts';
import { db, handleFirestoreError, OperationType } from '../lib/firebase.ts';
import type {
  AuditLog,
  Bill,
  Customer,
  Dispute,
  DisputeStatus,
  LedgerAdjustment,
  LedgerShare,
  MessageLog,
  Payment,
  PaymentMethod,
  PlatformSetting,
  ReminderJob,
  Shop,
  ShopStatus,
  Subscription,
  SubscriptionPlan,
  UserProfile,
} from '../types/udhaar.ts';

export const BOOTSTRAPPED_ADMIN_EMAIL = 'aryanmalik6502@gmail.com';

export function generateId(prefix = 'id'): string {
  const random =
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
      : Math.random().toString(36).slice(2, 12) + Date.now().toString(36);
  return `${prefix}_${random}`;
}

export function generateShareToken(): string {
  const bytes = new Uint8Array(18);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return (
    'ldr_' +
    Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
  );
}

export function getLedgerUrl(shareToken: string): string {
  if (typeof window === 'undefined') return `/ledger/${shareToken}`;
  return `${window.location.origin}/?ledger=${encodeURIComponent(shareToken)}`;
}

export async function ensureUserProfile(firebaseUser: User): Promise<UserProfile> {
  const userRef = doc(db, 'users', firebaseUser.uid);
  try {
    const snap = await getDoc(userRef);
    const isAdminEmail =
      (firebaseUser.email || '').toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL &&
      firebaseUser.emailVerified;

    if (snap.exists()) {
      const existing = snap.data() as UserProfile;
      return existing;
    }

    const profile: UserProfile = {
      uid: firebaseUser.uid,
      email: firebaseUser.email || '',
      displayName: firebaseUser.displayName || firebaseUser.email?.split('@')[0] || 'Shopkeeper',
      role: isAdminEmail ? 'super_admin' : 'shopkeeper',
      status: 'active',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    await setDoc(userRef, profile);
    return profile;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${firebaseUser.uid}`);
  }
}

export async function createShopWithDefaults(params: {
  user: UserProfile;
  name: string;
  category: string;
  phone: string;
  whatsappPhone?: string;
  address?: string;
  city?: string;
  gstin?: string;
}): Promise<Shop> {
  const shopId = generateId('shop');
  const subId = generateId('sub');
  const shopRef = doc(db, 'shops', shopId);
  const memberRef = doc(db, 'shops', shopId, 'members', params.user.uid);
  const subRef = doc(db, 'subscriptions', subId);
  const userRef = doc(db, 'users', params.user.uid);

  const shopData: Shop = {
    id: shopId,
    ownerUid: params.user.uid,
    ownerEmail: params.user.email,
    name: params.name.trim().slice(0, 120),
    category: params.category.trim().slice(0, 80),
    phone: params.phone.trim().slice(0, 30),
    whatsappPhone: (params.whatsappPhone || params.phone).trim().slice(0, 30),
    address: (params.address || '').trim().slice(0, 300),
    city: (params.city || '').trim().slice(0, 100),
    gstin: (params.gstin || '').trim().slice(0, 30),
    status: 'active',
    plan: 'starter',
    reminderDelayMinutes: 60,
    followUpIntervalHours: 24,
    autoRemindersEnabled: true,
    whatsappMode: 'demo',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const renewsAt = new Date();
  renewsAt.setMonth(renewsAt.getMonth() + 1);

  try {
    const batch = writeBatch(db);
    batch.set(shopRef, shopData);
    batch.set(memberRef, {
      uid: params.user.uid,
      shopId,
      email: params.user.email,
      role: 'owner',
      createdAt: serverTimestamp(),
    });
    batch.set(subRef, {
      id: subId,
      shopId,
      shopOwnerUid: params.user.uid,
      shopName: shopData.name,
      plan: 'starter',
      monthlyFeePaise: 0,
      status: 'active',
      renewsAtIso: renewsAt.toISOString(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.update(userRef, {
      activeShopId: shopId,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    return shopData;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `shops/${shopId}`);
  }
}

export async function updateShopProfile(
  shopId: string,
  updates: Partial<
    Pick<
      Shop,
      | 'name'
      | 'category'
      | 'phone'
      | 'whatsappPhone'
      | 'address'
      | 'city'
      | 'gstin'
      | 'reminderDelayMinutes'
      | 'followUpIntervalHours'
      | 'autoRemindersEnabled'
      | 'whatsappMode'
    >
  >
): Promise<void> {
  const shopRef = doc(db, 'shops', shopId);
  try {
    await updateDoc(shopRef, {
      ...updates,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `shops/${shopId}`);
  }
}

export async function syncCustomerLedgerShare(params: {
  shop: Shop;
  customer: Customer;
  bills: Bill[];
  payments: Payment[];
  adjustments: LedgerAdjustment[];
}): Promise<void> {
  const shareRef = doc(db, 'ledger_shares', params.customer.ledgerShareToken);
  const custBills = params.bills.filter((b) => b.customerId === params.customer.id);
  const custPayments = params.payments.filter((p) => p.customerId === params.customer.id);
  const custAdjustments = params.adjustments.filter((a) => a.customerId === params.customer.id);

  const validBills = custBills.filter((b) => !b.isReversed);
  const validPayments = custPayments.filter((p) => !p.isReversed);

  const totalCreditPaise = validBills.reduce((s, b) => s + b.totalAmountPaise, 0);
  const totalPaidPaise = validPayments.reduce((s, p) => s + p.amountPaise, 0);
  const totalAdjustedPaise = custAdjustments
    .filter((a) => a.type === 'credit_note' || a.type === 'waiver')
    .reduce((s, a) => s + a.amountPaise, 0);
  const outstandingPaise = Math.max(
    0,
    totalCreditPaise - totalPaidPaise - totalAdjustedPaise
  );

  const payload: LedgerShare = {
    shareToken: params.customer.ledgerShareToken,
    shopId: params.shop.id,
    shopOwnerUid: params.shop.ownerUid,
    shopName: params.shop.name,
    shopPhone: params.shop.phone || '',
    shopAddress: params.shop.address || '',
    customerId: params.customer.id,
    customerCode: params.customer.customerCode,
    customerName: params.customer.fullName,
    customerMobile: params.customer.mobile,
    revoked: params.customer.ledgerLinkRevoked,
    totalCreditPaise,
    totalPaidPaise,
    totalAdjustedPaise,
    outstandingPaise,
    bills: custBills.slice(0, 200).map((b) => ({
      id: b.id,
      billNumber: b.billNumber,
      billDateIso: b.billDateIso,
      items: b.items,
      subtotalPaise: b.subtotalPaise,
      discountPaise: b.discountPaise,
      totalAmountPaise: b.totalAmountPaise,
      paidAmountPaise: b.paidAmountPaise,
      outstandingPaise: b.outstandingPaise,
      paymentStatus: b.paymentStatus,
      isReversed: b.isReversed,
    })),
    payments: custPayments.slice(0, 200).map((p) => ({
      id: p.id,
      paymentNumber: p.paymentNumber,
      paymentDateIso: p.paymentDateIso,
      amountPaise: p.amountPaise,
      method: p.method,
      upiRef: p.upiRef || '',
      isReversed: p.isReversed,
    })),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(shareRef, payload);
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.WRITE,
      `ledger_shares/${params.customer.ledgerShareToken}`
    );
  }
}

export async function fetchLedgerShareByToken(shareToken: string): Promise<LedgerShare | null> {
  const shareRef = doc(db, 'ledger_shares', shareToken);
  try {
    const snap = await getDoc(shareRef);
    if (!snap.exists()) return null;
    return snap.data() as LedgerShare;
  } catch (error) {
    console.warn('Unable to read ledger share token:', error);
    return null;
  }
}

export async function registerCustomer(params: {
  shop: Shop;
  actor: UserProfile;
  existingCustomers: Customer[];
  fullName: string;
  mobile: string;
  whatsappNumber: string;
  email?: string;
  address?: string;
  whatsappConsent: boolean;
}): Promise<Customer> {
  const normalizedMobile = params.mobile.replace(/\D/g, '').slice(-10);
  const duplicate = params.existingCustomers.find(
    (c) => c.mobile.replace(/\D/g, '').slice(-10) === normalizedMobile && c.status === 'active'
  );
  if (duplicate) {
    throw new Error(
      `A customer with mobile ${params.mobile} is already registered in this shop (${duplicate.fullName} · ${duplicate.customerCode}).`
    );
  }

  const customerId = generateId('cust');
  const shareToken = generateShareToken();
  const codeNum = String(params.existingCustomers.length + 1).padStart(4, '0');
  const customerCode = `CUST-${codeNum}`;

  const customer: Customer = {
    id: customerId,
    shopId: params.shop.id,
    shopOwnerUid: params.shop.ownerUid,
    customerCode,
    fullName: params.fullName.trim().slice(0, 120),
    mobile: params.mobile.trim().slice(0, 30),
    whatsappNumber: (params.whatsappNumber || params.mobile).trim().slice(0, 30),
    email: (params.email || '').trim().slice(0, 200),
    address: (params.address || '').trim().slice(0, 300),
    ledgerShareToken: shareToken,
    ledgerLinkRevoked: false,
    whatsappConsent: params.whatsappConsent,
    status: 'active',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'shops', params.shop.id, 'customers', customerId), customer);
    await syncCustomerLedgerShare({
      shop: params.shop,
      customer,
      bills: [],
      payments: [],
      adjustments: [],
    });
    await writeAuditLog({
      shop: params.shop,
      actor: params.actor,
      action: 'CUSTOMER_REGISTERED',
      entityType: 'customer',
      entityId: customerId,
      summary: `Registered customer ${customer.fullName} (${customer.customerCode})`,
    });
    return customer;
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.CREATE,
      `shops/${params.shop.id}/customers/${customerId}`
    );
  }
}

export async function updateCustomerDetails(params: {
  shop: Shop;
  customer: Customer;
  updates: Partial<Pick<Customer, 'fullName' | 'mobile' | 'whatsappNumber' | 'email' | 'address' | 'whatsappConsent' | 'status' | 'ledgerLinkRevoked'>>;
  bills: Bill[];
  payments: Payment[];
  adjustments: LedgerAdjustment[];
}): Promise<void> {
  const custRef = doc(db, 'shops', params.shop.id, 'customers', params.customer.id);
  try {
    await updateDoc(custRef, {
      ...params.updates,
      updatedAt: serverTimestamp(),
    });
    const updatedCustomer = { ...params.customer, ...params.updates };
    await syncCustomerLedgerShare({
      shop: params.shop,
      customer: updatedCustomer,
      bills: params.bills,
      payments: params.payments,
      adjustments: params.adjustments,
    });
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.UPDATE,
      `shops/${params.shop.id}/customers/${params.customer.id}`
    );
  }
}

export async function rotateCustomerLedgerLink(params: {
  shop: Shop;
  actor: UserProfile;
  customer: Customer;
  bills: Bill[];
  payments: Payment[];
  adjustments: LedgerAdjustment[];
}): Promise<string> {
  const newToken = generateShareToken();
  const oldRef = doc(db, 'ledger_shares', params.customer.ledgerShareToken);
  const custRef = doc(db, 'shops', params.shop.id, 'customers', params.customer.id);

  try {
    // Revoke old share token immediately
    await updateDoc(oldRef, {
      revoked: true,
      updatedAt: serverTimestamp(),
    }).catch(() => undefined);

    await updateDoc(custRef, {
      ledgerShareToken: newToken,
      ledgerLinkRevoked: false,
      updatedAt: serverTimestamp(),
    });

    await syncCustomerLedgerShare({
      shop: params.shop,
      customer: { ...params.customer, ledgerShareToken: newToken, ledgerLinkRevoked: false },
      bills: params.bills,
      payments: params.payments,
      adjustments: params.adjustments,
    });

    await writeAuditLog({
      shop: params.shop,
      actor: params.actor,
      action: 'LEDGER_LINK_ROTATED',
      entityType: 'customer',
      entityId: params.customer.id,
      summary: `Rotated secure ledger link for ${params.customer.fullName}`,
    });

    return newToken;
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.UPDATE,
      `shops/${params.shop.id}/customers/${params.customer.id}`
    );
  }
}

export async function createBillWithWorkflow(params: {
  shop: Shop;
  actor: UserProfile;
  customer: Customer;
  billDateIso: string;
  items: Array<{ name: string; quantity: number; unit: string; unitPricePaise: number }>;
  discountPaise: number;
  initialPaymentPaise: number;
  initialPaymentMethod?: PaymentMethod;
  notes?: string;
  existingBills: Bill[];
  existingPayments: Payment[];
  existingAdjustments: LedgerAdjustment[];
  simulateWhatsAppFailure?: boolean;
}): Promise<{
  bill: Bill;
  whatsappResult?: { deliveryStatus: string; waMeUrl: string; failureReason?: string };
}> {
  // 1. Authoritative backend calculation
  const calc = await calculateBillApi({
    items: params.items,
    discountPaise: params.discountPaise,
    initialPaymentPaise: params.initialPaymentPaise,
  });

  // Compute previous outstanding balance before this bill
  const prevBills = params.existingBills.filter(
    (b) => b.customerId === params.customer.id && !b.isReversed
  );
  const prevPays = params.existingPayments.filter(
    (p) => p.customerId === params.customer.id && !p.isReversed
  );
  const prevAdjs = params.existingAdjustments.filter(
    (a) => a.customerId === params.customer.id && (a.type === 'credit_note' || a.type === 'waiver')
  );
  const previousBalancePaise = Math.max(
    0,
    prevBills.reduce((s, b) => s + b.totalAmountPaise, 0) -
      prevPays.reduce((s, p) => s + p.amountPaise, 0) -
      prevAdjs.reduce((s, a) => s + a.amountPaise, 0)
  );

  const billId = generateId('bill');
  const dateCompact = params.billDateIso.slice(0, 10).replace(/-/g, '');
  const seq = String(params.existingBills.length + 1).padStart(4, '0');
  const billNumber = `BILL-${dateCompact}-${seq}`;

  const bill: Bill = {
    id: billId,
    shopId: params.shop.id,
    shopOwnerUid: params.shop.ownerUid,
    customerId: params.customer.id,
    customerName: params.customer.fullName,
    billNumber,
    billDateIso: params.billDateIso,
    items: calc.items,
    subtotalPaise: calc.subtotalPaise,
    discountPaise: calc.discountPaise,
    totalAmountPaise: calc.totalAmountPaise,
    paidAmountPaise: calc.paidAmountPaise,
    outstandingPaise: calc.outstandingPaise,
    paymentStatus: calc.paymentStatus,
    notes: (params.notes || '').trim().slice(0, 300),
    isReversed: false,
    createdByUid: params.actor.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  let initialPaymentDoc: Payment | null = null;
  if (calc.paidAmountPaise > 0) {
    const payId = generateId('pay');
    const paySeq = String(params.existingPayments.length + 1).padStart(4, '0');
    initialPaymentDoc = {
      id: payId,
      shopId: params.shop.id,
      shopOwnerUid: params.shop.ownerUid,
      customerId: params.customer.id,
      customerName: params.customer.fullName,
      paymentNumber: `PAY-${dateCompact}-${paySeq}`,
      amountPaise: calc.paidAmountPaise,
      paymentDateIso: params.billDateIso,
      method: params.initialPaymentMethod || 'cash',
      upiRef: '',
      notes: `Initial payment on ${billNumber}`,
      allocations: [
        {
          billId,
          billNumber,
          allocatedPaise: calc.paidAmountPaise,
        },
      ],
      isReversed: false,
      createdByUid: params.actor.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
  }

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'shops', params.shop.id, 'bills', billId), bill);

    if (initialPaymentDoc) {
      batch.set(
        doc(db, 'shops', params.shop.id, 'payments', initialPaymentDoc.id),
        initialPaymentDoc
      );
    }

    // Schedule automated 1-hour (or shop-configured) reminder if balance remains unpaid
    if (calc.outstandingPaise > 0 && params.shop.autoRemindersEnabled) {
      const jobId = generateId('rem');
      const delayMs = Math.max(1, params.shop.reminderDelayMinutes || 60) * 60 * 1000;
      const scheduledFor = new Date(new Date(params.billDateIso).getTime() + delayMs);
      const job: ReminderJob = {
        id: jobId,
        shopId: params.shop.id,
        shopOwnerUid: params.shop.ownerUid,
        customerId: params.customer.id,
        billId,
        scheduledForIso: scheduledFor.toISOString(),
        status: 'scheduled',
        attemptCount: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      batch.set(doc(db, 'shops', params.shop.id, 'reminderJobs', jobId), job);
    }

    // Save products into shop catalog for faster repeat entry
    for (const item of calc.items.slice(0, 10)) {
      const slug = item.name.toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 40);
      if (slug) {
        const prodId = `prod_${slug}`;
        batch.set(doc(db, 'shops', params.shop.id, 'products', prodId), {
          id: prodId,
          shopId: params.shop.id,
          shopOwnerUid: params.shop.ownerUid,
          name: item.name,
          defaultUnit: item.unit,
          defaultPricePaise: item.unitPricePaise,
          createdAt: serverTimestamp(),
        });
      }
    }

    const auditId = generateId('aud');
    batch.set(doc(db, 'shops', params.shop.id, 'auditLogs', auditId), {
      id: auditId,
      shopId: params.shop.id,
      shopOwnerUid: params.shop.ownerUid,
      actorUid: params.actor.uid,
      actorEmail: params.actor.email,
      actorRole: params.actor.role,
      action: 'BILL_CREATED',
      entityType: 'bill',
      entityId: billId,
      summary: `Created ${billNumber} for ${params.customer.fullName} (Total ₹${(calc.totalAmountPaise / 100).toFixed(2)}, Outstanding ₹${(calc.outstandingPaise / 100).toFixed(2)})`,
      createdAt: serverTimestamp(),
    });

    await batch.commit();

    // Update customer's revocable ledger snapshot
    const updatedBills = [bill, ...params.existingBills];
    const updatedPayments = initialPaymentDoc
      ? [initialPaymentDoc, ...params.existingPayments]
      : params.existingPayments;

    await syncCustomerLedgerShare({
      shop: params.shop,
      customer: params.customer,
      bills: updatedBills,
      payments: updatedPayments,
      adjustments: params.existingAdjustments,
    });

    // Trigger WhatsApp Notification
    let whatsappResult:
      | { deliveryStatus: string; waMeUrl: string; failureReason?: string }
      | undefined;

    if (params.customer.whatsappConsent) {
      const currentOutstandingPaise = previousBalancePaise + calc.outstandingPaise;
      const res = await sendWhatsAppNotificationApi({
        recipientPhone: params.customer.whatsappNumber || params.customer.mobile,
        customerName: params.customer.fullName,
        shopName: params.shop.name,
        messageType: 'new_bill',
        relatedEntityType: 'bill',
        relatedEntityId: billId,
        billDateIso: params.billDateIso,
        items: calc.items,
        totalBillPaise: calc.totalAmountPaise,
        previousBalancePaise,
        currentOutstandingPaise,
        ledgerUrl: getLedgerUrl(params.customer.ledgerShareToken),
        simulateFailure: params.simulateWhatsAppFailure,
      });

      const logId = generateId('msg');
      const msgLog: MessageLog = {
        id: logId,
        shopId: params.shop.id,
        shopOwnerUid: params.shop.ownerUid,
        customerId: params.customer.id,
        customerName: params.customer.fullName,
        recipientPhone: params.customer.whatsappNumber || params.customer.mobile,
        messageType: 'new_bill',
        templateName: res.templateName,
        messageBody: res.messageBody,
        relatedEntityType: 'bill',
        relatedEntityId: billId,
        mode: res.mode,
        deliveryStatus: res.deliveryStatus,
        failureReason: res.failureReason || '',
        whatsappMessageId: res.whatsappMessageId || '',
        attemptCount: res.attemptCount,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      await setDoc(doc(db, 'shops', params.shop.id, 'messageLogs', logId), msgLog);
      whatsappResult = {
        deliveryStatus: res.deliveryStatus,
        waMeUrl: res.waMeUrl,
        failureReason: res.failureReason,
      };
    }

    return { bill, whatsappResult };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `shops/${params.shop.id}/bills/${billId}`);
  }
}

export async function recordPaymentWithWorkflow(params: {
  shop: Shop;
  actor: UserProfile;
  customer: Customer;
  amountPaise: number;
  paymentDateIso: string;
  method: PaymentMethod;
  upiRef?: string;
  notes?: string;
  manualAllocations?: Array<{ billId: string; allocatedPaise: number }>;
  existingBills: Bill[];
  existingPayments: Payment[];
  existingAdjustments: LedgerAdjustment[];
  existingReminderJobs: ReminderJob[];
  simulateWhatsAppFailure?: boolean;
}): Promise<{
  payment: Payment;
  previousOutstandingPaise: number;
  remainingOutstandingPaise: number;
  whatsappResult?: { deliveryStatus: string; waMeUrl: string; failureReason?: string };
}> {
  const customerOpenBills = params.existingBills.filter(
    (b) => b.customerId === params.customer.id && !b.isReversed && b.outstandingPaise > 0
  );

  // Authoritative backend allocation
  const allocationResult = await allocatePaymentApi({
    amountPaise: params.amountPaise,
    openBills: customerOpenBills.map((b) => ({
      id: b.id,
      billNumber: b.billNumber,
      billDateIso: b.billDateIso,
      totalAmountPaise: b.totalAmountPaise,
      paidAmountPaise: b.paidAmountPaise,
      outstandingPaise: b.outstandingPaise,
    })),
    manualAllocations: params.manualAllocations,
  });

  const validCustBills = params.existingBills.filter(
    (b) => b.customerId === params.customer.id && !b.isReversed
  );
  const validCustPays = params.existingPayments.filter(
    (p) => p.customerId === params.customer.id && !p.isReversed
  );
  const validCustAdjs = params.existingAdjustments.filter(
    (a) => a.customerId === params.customer.id && (a.type === 'credit_note' || a.type === 'waiver')
  );

  const previousOutstandingPaise = Math.max(
    0,
    validCustBills.reduce((s, b) => s + b.totalAmountPaise, 0) -
      validCustPays.reduce((s, p) => s + p.amountPaise, 0) -
      validCustAdjs.reduce((s, a) => s + a.amountPaise, 0)
  );
  const remainingOutstandingPaise = Math.max(0, previousOutstandingPaise - allocationResult.amountPaise);

  const paymentId = generateId('pay');
  const dateCompact = params.paymentDateIso.slice(0, 10).replace(/-/g, '');
  const seq = String(params.existingPayments.length + 1).padStart(4, '0');
  const paymentNumber = `PAY-${dateCompact}-${seq}`;

  const payment: Payment = {
    id: paymentId,
    shopId: params.shop.id,
    shopOwnerUid: params.shop.ownerUid,
    customerId: params.customer.id,
    customerName: params.customer.fullName,
    paymentNumber,
    amountPaise: allocationResult.amountPaise,
    paymentDateIso: params.paymentDateIso,
    method: params.method,
    upiRef: (params.upiRef || '').trim().slice(0, 100),
    notes: (params.notes || '').trim().slice(0, 300),
    allocations: allocationResult.allocations,
    isReversed: false,
    createdByUid: params.actor.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'shops', params.shop.id, 'payments', paymentId), payment);

    const updatedBillsMap = new Map(allocationResult.updatedBills.map((ub) => [ub.id, ub]));

    for (const ub of allocationResult.updatedBills) {
      batch.update(doc(db, 'shops', params.shop.id, 'bills', ub.id), {
        paidAmountPaise: ub.paidAmountPaise,
        outstandingPaise: ub.outstandingPaise,
        paymentStatus: ub.paymentStatus,
        updatedAt: serverTimestamp(),
      });

      // Scenario 4 & Business Rule 9: Paid bills must never receive an unpaid reminder
      if (ub.outstandingPaise === 0) {
        const jobsToSkip = params.existingReminderJobs.filter(
          (j) => j.billId === ub.id && j.status === 'scheduled'
        );
        for (const job of jobsToSkip) {
          batch.update(doc(db, 'shops', params.shop.id, 'reminderJobs', job.id), {
            status: 'skipped_paid',
            updatedAt: serverTimestamp(),
          });
        }
      }
    }

    const auditId = generateId('aud');
    batch.set(doc(db, 'shops', params.shop.id, 'auditLogs', auditId), {
      id: auditId,
      shopId: params.shop.id,
      shopOwnerUid: params.shop.ownerUid,
      actorUid: params.actor.uid,
      actorEmail: params.actor.email,
      actorRole: params.actor.role,
      action: 'PAYMENT_RECORDED',
      entityType: 'payment',
      entityId: paymentId,
      summary: `Recorded ${paymentNumber} of ₹${(payment.amountPaise / 100).toFixed(2)} via ${payment.method.toUpperCase()} for ${params.customer.fullName}. Remaining balance: ₹${(remainingOutstandingPaise / 100).toFixed(2)}`,
      createdAt: serverTimestamp(),
    });

    await batch.commit();

    const nextBills = params.existingBills.map((b) => {
      const upd = updatedBillsMap.get(b.id);
      return upd ? { ...b, ...upd } : b;
    });

    await syncCustomerLedgerShare({
      shop: params.shop,
      customer: params.customer,
      bills: nextBills,
      payments: [payment, ...params.existingPayments],
      adjustments: params.existingAdjustments,
    });

    // Send WhatsApp Partial or Full Payment Confirmation
    let whatsappResult:
      | { deliveryStatus: string; waMeUrl: string; failureReason?: string }
      | undefined;

    if (params.customer.whatsappConsent) {
      const messageType = remainingOutstandingPaise === 0 ? 'full_payment' : 'partial_payment';
      const res = await sendWhatsAppNotificationApi({
        recipientPhone: params.customer.whatsappNumber || params.customer.mobile,
        customerName: params.customer.fullName,
        shopName: params.shop.name,
        messageType,
        relatedEntityType: 'payment',
        relatedEntityId: paymentId,
        paymentDateIso: params.paymentDateIso,
        previousBalancePaise: previousOutstandingPaise,
        amountReceivedPaise: payment.amountPaise,
        remainingOutstandingPaise,
        simulateFailure: params.simulateWhatsAppFailure,
      });

      const logId = generateId('msg');
      const msgLog: MessageLog = {
        id: logId,
        shopId: params.shop.id,
        shopOwnerUid: params.shop.ownerUid,
        customerId: params.customer.id,
        customerName: params.customer.fullName,
        recipientPhone: params.customer.whatsappNumber || params.customer.mobile,
        messageType,
        templateName: res.templateName,
        messageBody: res.messageBody,
        relatedEntityType: 'payment',
        relatedEntityId: paymentId,
        mode: res.mode,
        deliveryStatus: res.deliveryStatus,
        failureReason: res.failureReason || '',
        whatsappMessageId: res.whatsappMessageId || '',
        attemptCount: res.attemptCount,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      await setDoc(doc(db, 'shops', params.shop.id, 'messageLogs', logId), msgLog);
      whatsappResult = {
        deliveryStatus: res.deliveryStatus,
        waMeUrl: res.waMeUrl,
        failureReason: res.failureReason,
      };
    }

    return {
      payment,
      previousOutstandingPaise,
      remainingOutstandingPaise,
      whatsappResult,
    };
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.WRITE,
      `shops/${params.shop.id}/payments/${paymentId}`
    );
  }
}

export async function reverseBillWithAudit(params: {
  shop: Shop;
  actor: UserProfile;
  bill: Bill;
  customer?: Customer;
  reason: string;
  allBills: Bill[];
  allPayments: Payment[];
  allAdjustments: LedgerAdjustment[];
  allReminderJobs: ReminderJob[];
}): Promise<void> {
  if (params.bill.isReversed) return;
  const cleanReason = params.reason.trim().slice(0, 300) || 'Authorized bill reversal';

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'shops', params.shop.id, 'bills', params.bill.id), {
      isReversed: true,
      reversalReason: cleanReason,
      outstandingPaise: 0,
      updatedAt: serverTimestamp(),
    });

    // Cancel any scheduled reminders for this reversed bill
    for (const job of params.allReminderJobs.filter(
      (j) => j.billId === params.bill.id && j.status === 'scheduled'
    )) {
      batch.update(doc(db, 'shops', params.shop.id, 'reminderJobs', job.id), {
        status: 'cancelled',
        updatedAt: serverTimestamp(),
      });
    }

    const auditId = generateId('aud');
    batch.set(doc(db, 'shops', params.shop.id, 'auditLogs', auditId), {
      id: auditId,
      shopId: params.shop.id,
      shopOwnerUid: params.shop.ownerUid,
      actorUid: params.actor.uid,
      actorEmail: params.actor.email,
      actorRole: params.actor.role,
      action: 'BILL_REVERSED',
      entityType: 'bill',
      entityId: params.bill.id,
      summary: `Reversed ${params.bill.billNumber}: ${cleanReason}`,
      createdAt: serverTimestamp(),
    });

    await batch.commit();

    if (params.customer) {
      const nextBills = params.allBills.map((b) =>
        b.id === params.bill.id ? { ...b, isReversed: true, outstandingPaise: 0 } : b
      );
      await syncCustomerLedgerShare({
        shop: params.shop,
        customer: params.customer,
        bills: nextBills,
        payments: params.allPayments,
        adjustments: params.allAdjustments,
      });
    }
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.UPDATE,
      `shops/${params.shop.id}/bills/${params.bill.id}`
    );
  }
}

export async function reversePaymentWithAudit(params: {
  shop: Shop;
  actor: UserProfile;
  payment: Payment;
  customer?: Customer;
  reason: string;
  allBills: Bill[];
  allPayments: Payment[];
  allAdjustments: LedgerAdjustment[];
}): Promise<void> {
  if (params.payment.isReversed) return;
  const cleanReason = params.reason.trim().slice(0, 300) || 'Authorized payment reversal';

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'shops', params.shop.id, 'payments', params.payment.id), {
      isReversed: true,
      reversalReason: cleanReason,
      updatedAt: serverTimestamp(),
    });

    // Re-open allocated bills cleanly
    const nextBills = params.allBills.map((b) => {
      const alloc = params.payment.allocations.find((a) => a.billId === b.id);
      if (!alloc || b.isReversed) return b;
      const newPaid = Math.max(0, b.paidAmountPaise - alloc.allocatedPaise);
      const newOut = Math.max(0, b.totalAmountPaise - newPaid);
      const newStatus = newOut === 0 ? 'paid' : newPaid > 0 ? 'partial' : 'unpaid';
      batch.update(doc(db, 'shops', params.shop.id, 'bills', b.id), {
        paidAmountPaise: newPaid,
        outstandingPaise: newOut,
        paymentStatus: newStatus,
        updatedAt: serverTimestamp(),
      });
      return { ...b, paidAmountPaise: newPaid, outstandingPaise: newOut, paymentStatus: newStatus as Bill['paymentStatus'] };
    });

    const auditId = generateId('aud');
    batch.set(doc(db, 'shops', params.shop.id, 'auditLogs', auditId), {
      id: auditId,
      shopId: params.shop.id,
      shopOwnerUid: params.shop.ownerUid,
      actorUid: params.actor.uid,
      actorEmail: params.actor.email,
      actorRole: params.actor.role,
      action: 'PAYMENT_REVERSED',
      entityType: 'payment',
      entityId: params.payment.id,
      summary: `Reversed ${params.payment.paymentNumber}: ${cleanReason}`,
      createdAt: serverTimestamp(),
    });

    await batch.commit();

    if (params.customer) {
      const nextPayments = params.allPayments.map((p) =>
        p.id === params.payment.id ? { ...p, isReversed: true } : p
      );
      await syncCustomerLedgerShare({
        shop: params.shop,
        customer: params.customer,
        bills: nextBills,
        payments: nextPayments,
        adjustments: params.allAdjustments,
      });
    }
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.UPDATE,
      `shops/${params.shop.id}/payments/${params.payment.id}`
    );
  }
}

export async function sendManualBillReminder(params: {
  shop: Shop;
  customer: Customer;
  bill: Bill;
  simulateFailure?: boolean;
}) {
  if (params.bill.isReversed || params.bill.outstandingPaise <= 0) {
    throw new Error('Cannot send unpaid reminder for a settled or reversed bill.');
  }
  const res = await sendWhatsAppNotificationApi({
    recipientPhone: params.customer.whatsappNumber || params.customer.mobile,
    customerName: params.customer.fullName,
    shopName: params.shop.name,
    messageType: 'reminder',
    relatedEntityType: 'bill',
    relatedEntityId: params.bill.id,
    billDateIso: params.bill.billDateIso,
    currentOutstandingPaise: params.bill.outstandingPaise,
    ledgerUrl: getLedgerUrl(params.customer.ledgerShareToken),
    simulateFailure: params.simulateFailure,
  });

  const logId = generateId('msg');
  const logDoc: MessageLog = {
    id: logId,
    shopId: params.shop.id,
    shopOwnerUid: params.shop.ownerUid,
    customerId: params.customer.id,
    customerName: params.customer.fullName,
    recipientPhone: params.customer.whatsappNumber || params.customer.mobile,
    messageType: 'reminder',
    templateName: res.templateName,
    messageBody: res.messageBody,
    relatedEntityType: 'bill',
    relatedEntityId: params.bill.id,
    mode: res.mode,
    deliveryStatus: res.deliveryStatus,
    failureReason: res.failureReason || '',
    whatsappMessageId: res.whatsappMessageId || '',
    attemptCount: res.attemptCount,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'shops', params.shop.id, 'messageLogs', logId), logDoc);
    return res;
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.CREATE,
      `shops/${params.shop.id}/messageLogs/${logId}`
    );
  }
}

export async function evaluateDueReminders(params: {
  shop: Shop;
  reminderJobs: ReminderJob[];
  customers: Customer[];
  forceRunAllScheduled?: boolean;
  simulateFailure?: boolean;
}): Promise<{ sent: number; skippedPaid: number; failed: number }> {
  const nowIso = new Date().toISOString();
  const dueJobs = params.reminderJobs.filter(
    (j) =>
      j.status === 'scheduled' &&
      (params.forceRunAllScheduled || j.scheduledForIso <= nowIso)
  );

  let sent = 0;
  let skippedPaid = 0;
  let failed = 0;

  for (const job of dueJobs) {
    // Business Rule 8 & 9: Always recheck live bill balance right before sending!
    const billSnap = await getDoc(doc(db, 'shops', params.shop.id, 'bills', job.billId));
    const liveBill = billSnap.exists() ? (billSnap.data() as Bill) : null;

    if (!liveBill || liveBill.isReversed || liveBill.outstandingPaise <= 0) {
      await updateDoc(doc(db, 'shops', params.shop.id, 'reminderJobs', job.id), {
        status: 'skipped_paid',
        updatedAt: serverTimestamp(),
      });
      skippedPaid++;
      continue;
    }

    const customer = params.customers.find((c) => c.id === job.customerId);
    if (!customer || !customer.whatsappConsent) {
      await updateDoc(doc(db, 'shops', params.shop.id, 'reminderJobs', job.id), {
        status: 'cancelled',
        lastError: 'Customer missing or WhatsApp consent disabled',
        updatedAt: serverTimestamp(),
      });
      continue;
    }

    const res = await sendWhatsAppNotificationApi({
      recipientPhone: customer.whatsappNumber || customer.mobile,
      customerName: customer.fullName,
      shopName: params.shop.name,
      messageType: 'reminder',
      relatedEntityType: 'bill',
      relatedEntityId: liveBill.id,
      billDateIso: liveBill.billDateIso,
      currentOutstandingPaise: liveBill.outstandingPaise,
      ledgerUrl: getLedgerUrl(customer.ledgerShareToken),
      simulateFailure: params.simulateFailure,
    });

    const logId = generateId('msg');
    await setDoc(doc(db, 'shops', params.shop.id, 'messageLogs', logId), {
      id: logId,
      shopId: params.shop.id,
      shopOwnerUid: params.shop.ownerUid,
      customerId: customer.id,
      customerName: customer.fullName,
      recipientPhone: customer.whatsappNumber || customer.mobile,
      messageType: 'reminder',
      templateName: res.templateName,
      messageBody: res.messageBody,
      relatedEntityType: 'bill',
      relatedEntityId: liveBill.id,
      mode: res.mode,
      deliveryStatus: res.deliveryStatus,
      failureReason: res.failureReason || '',
      whatsappMessageId: res.whatsappMessageId || '',
      attemptCount: res.attemptCount,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    if (res.deliveryStatus === 'failed' || res.deliveryStatus === 'pending_retry') {
      await updateDoc(doc(db, 'shops', params.shop.id, 'reminderJobs', job.id), {
        status: 'failed',
        attemptCount: job.attemptCount + 1,
        lastError: (res.failureReason || 'Delivery failed').slice(0, 300),
        updatedAt: serverTimestamp(),
      });
      failed++;
    } else {
      await updateDoc(doc(db, 'shops', params.shop.id, 'reminderJobs', job.id), {
        status: 'sent',
        attemptCount: job.attemptCount + 1,
        updatedAt: serverTimestamp(),
      });
      sent++;
    }
  }

  return { sent, skippedPaid, failed };
}

export async function retryMessageLog(params: {
  shop: Shop;
  log: MessageLog;
  simulateFailure?: boolean;
}) {
  const res = await sendWhatsAppNotificationApi({
    recipientPhone: params.log.recipientPhone,
    customerName: params.log.customerName,
    shopName: params.shop.name,
    messageType: params.log.messageType,
    relatedEntityType: params.log.relatedEntityType,
    relatedEntityId: params.log.relatedEntityId,
    simulateFailure: params.simulateFailure,
  });

  try {
    await updateDoc(doc(db, 'shops', params.shop.id, 'messageLogs', params.log.id), {
      mode: res.mode,
      deliveryStatus: res.deliveryStatus,
      failureReason: res.failureReason || '',
      whatsappMessageId: res.whatsappMessageId || '',
      attemptCount: params.log.attemptCount + res.attemptCount,
      updatedAt: serverTimestamp(),
    });
    return res;
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.UPDATE,
      `shops/${params.shop.id}/messageLogs/${params.log.id}`
    );
  }
}

export async function submitCustomerDispute(params: {
  share: LedgerShare;
  reportedByUid: string;
  entityType: 'bill' | 'payment';
  entityId: string;
  entityRef: string;
  reason: string;
}): Promise<void> {
  const disputeId = generateId('disp');
  const dispute: Dispute = {
    id: disputeId,
    shopId: params.share.shopId,
    shopOwnerUid: params.share.shopOwnerUid,
    customerId: params.share.customerId,
    customerName: params.share.customerName,
    entityType: params.entityType,
    entityId: params.entityId,
    entityRef: params.entityRef,
    reason: params.reason.trim().slice(0, 600),
    status: 'open',
    reportedByUid: params.reportedByUid,
    ledgerShareToken: params.share.shareToken,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'shops', params.share.shopId, 'disputes', disputeId), dispute);
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.CREATE,
      `shops/${params.share.shopId}/disputes/${disputeId}`
    );
  }
}

export async function resolveDispute(params: {
  shop: Shop;
  actor: UserProfile;
  dispute: Dispute;
  status: DisputeStatus;
  resolutionNotes: string;
}): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'shops', params.shop.id, 'disputes', params.dispute.id), {
      status: params.status,
      resolutionNotes: params.resolutionNotes.trim().slice(0, 500),
      updatedAt: serverTimestamp(),
    });
    const auditId = generateId('aud');
    batch.set(doc(db, 'shops', params.shop.id, 'auditLogs', auditId), {
      id: auditId,
      shopId: params.shop.id,
      shopOwnerUid: params.shop.ownerUid,
      actorUid: params.actor.uid,
      actorEmail: params.actor.email,
      actorRole: params.actor.role,
      action: 'DISPUTE_UPDATED',
      entityType: 'dispute',
      entityId: params.dispute.id,
      summary: `Marked dispute on ${params.dispute.entityRef} as ${params.status}: ${params.resolutionNotes}`,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.UPDATE,
      `shops/${params.shop.id}/disputes/${params.dispute.id}`
    );
  }
}

export async function writeAuditLog(params: {
  shop: Shop;
  actor: UserProfile;
  action: string;
  entityType: string;
  entityId: string;
  summary: string;
}): Promise<void> {
  const auditId = generateId('aud');
  const entry: AuditLog = {
    id: auditId,
    shopId: params.shop.id,
    shopOwnerUid: params.shop.ownerUid,
    actorUid: params.actor.uid,
    actorEmail: params.actor.email,
    actorRole: params.actor.role,
    action: params.action,
    entityType: params.entityType,
    entityId: params.entityId,
    summary: params.summary.slice(0, 500),
    createdAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'shops', params.shop.id, 'auditLogs', auditId), entry);
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.CREATE,
      `shops/${params.shop.id}/auditLogs/${auditId}`
    );
  }
}

// ---------------------------------------------------------
// Super Admin Operations
// ---------------------------------------------------------
export async function adminUpdateShopStatusAndPlan(params: {
  shop: Shop;
  actor: UserProfile;
  status: ShopStatus;
  plan: SubscriptionPlan;
}): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'shops', params.shop.id), {
      status: params.status,
      plan: params.plan,
      updatedAt: serverTimestamp(),
    });

    const subsSnap = await getDocs(
      query(collection(db, 'subscriptions'), where('shopId', '==', params.shop.id))
    );
    const feeMap: Record<SubscriptionPlan, number> = {
      starter: 0,
      growth: 49900,
      enterprise: 149900,
    };
    subsSnap.forEach((s) => {
      batch.update(s.ref, {
        plan: params.plan,
        monthlyFeePaise: feeMap[params.plan],
        status: params.status === 'active' ? 'active' : 'cancelled',
        updatedAt: serverTimestamp(),
      });
    });

    const auditId = generateId('aud');
    batch.set(doc(db, 'shops', params.shop.id, 'auditLogs', auditId), {
      id: auditId,
      shopId: params.shop.id,
      shopOwnerUid: params.shop.ownerUid,
      actorUid: params.actor.uid,
      actorEmail: params.actor.email,
      actorRole: 'super_admin',
      action: 'ADMIN_SHOP_UPDATED',
      entityType: 'shop',
      entityId: params.shop.id,
      summary: `Super Admin updated ${params.shop.name} status to ${params.status} and plan to ${params.plan}`,
      createdAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `shops/${params.shop.id}`);
  }
}

export async function adminUpdateSubscription(params: {
  subscription: Subscription;
  plan: SubscriptionPlan;
  status: Subscription['status'];
}): Promise<void> {
  const feeMap: Record<SubscriptionPlan, number> = {
    starter: 0,
    growth: 49900,
    enterprise: 149900,
  };
  try {
    await updateDoc(doc(db, 'subscriptions', params.subscription.id), {
      plan: params.plan,
      monthlyFeePaise: feeMap[params.plan],
      status: params.status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.UPDATE,
      `subscriptions/${params.subscription.id}`
    );
  }
}

export async function adminSavePlatformSettings(
  actor: UserProfile,
  settings: Omit<PlatformSetting, 'id' | 'updatedByUid' | 'updatedAt'>
): Promise<void> {
  try {
    await setDoc(doc(db, 'platformSettings', 'global'), {
      id: 'global',
      ...settings,
      updatedByUid: actor.uid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'platformSettings/global');
  }
}
