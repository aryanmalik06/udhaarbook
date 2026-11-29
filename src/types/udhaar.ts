export type UserRole = 'shopkeeper' | 'super_admin' | 'customer';
export type ShopStatus = 'active' | 'suspended' | 'inactive';
export type SubscriptionPlan = 'starter' | 'growth' | 'enterprise';
export type PaymentMethod = 'cash' | 'upi' | 'bank_transfer' | 'other';
export type PaymentStatus = 'unpaid' | 'partial' | 'paid';
export type MessageType = 'new_bill' | 'reminder' | 'partial_payment' | 'full_payment';
export type MessageMode = 'live' | 'demo' | 'manual_share';
export type DeliveryStatus = 'queued' | 'sent' | 'delivered' | 'pending_retry' | 'failed' | 'demo_only';
export type DisputeStatus = 'open' | 'under_review' | 'resolved' | 'rejected';

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  role: UserRole;
  activeShopId?: string;
  phone?: string;
  status: 'active' | 'suspended';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Shop {
  id: string;
  ownerUid: string;
  ownerEmail: string;
  name: string;
  category: string;
  phone: string;
  whatsappPhone?: string;
  address?: string;
  city?: string;
  gstin?: string;
  status: ShopStatus;
  plan: SubscriptionPlan;
  reminderDelayMinutes: number;
  followUpIntervalHours: number;
  autoRemindersEnabled: boolean;
  whatsappMode: 'live' | 'demo';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Customer {
  id: string;
  shopId: string;
  shopOwnerUid: string;
  customerCode: string;
  fullName: string;
  mobile: string;
  whatsappNumber: string;
  email?: string;
  address?: string;
  ledgerShareToken: string;
  ledgerLinkRevoked: boolean;
  whatsappConsent: boolean;
  status: 'active' | 'archived';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Product {
  id: string;
  shopId: string;
  shopOwnerUid: string;
  name: string;
  defaultUnit: string;
  defaultPricePaise: number;
  createdAt?: unknown;
}

export interface BillItem {
  name: string;
  quantity: number;
  unit: string;
  unitPricePaise: number;
  totalPricePaise: number;
}

export interface Bill {
  id: string;
  shopId: string;
  shopOwnerUid: string;
  customerId: string;
  customerName: string;
  billNumber: string;
  billDateIso: string;
  items: BillItem[];
  subtotalPaise: number;
  discountPaise: number;
  totalAmountPaise: number;
  paidAmountPaise: number;
  outstandingPaise: number;
  paymentStatus: PaymentStatus;
  notes?: string;
  isReversed: boolean;
  reversalReason?: string;
  createdByUid: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PaymentAllocation {
  billId: string;
  billNumber: string;
  allocatedPaise: number;
}

export interface Payment {
  id: string;
  shopId: string;
  shopOwnerUid: string;
  customerId: string;
  customerName: string;
  paymentNumber: string;
  amountPaise: number;
  paymentDateIso: string;
  method: PaymentMethod;
  upiRef?: string;
  notes?: string;
  allocations: PaymentAllocation[];
  isReversed: boolean;
  reversalReason?: string;
  createdByUid: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface LedgerAdjustment {
  id: string;
  shopId: string;
  shopOwnerUid: string;
  customerId: string;
  billId?: string;
  type: 'credit_note' | 'waiver' | 'reversal' | 'correction';
  amountPaise: number;
  reason: string;
  createdByUid: string;
  createdAt?: unknown;
}

export interface ReminderJob {
  id: string;
  shopId: string;
  shopOwnerUid: string;
  customerId: string;
  billId: string;
  scheduledForIso: string;
  status: 'scheduled' | 'sent' | 'skipped_paid' | 'cancelled' | 'failed';
  attemptCount: number;
  lastError?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface MessageLog {
  id: string;
  shopId: string;
  shopOwnerUid: string;
  customerId: string;
  customerName: string;
  recipientPhone: string;
  messageType: MessageType;
  templateName: string;
  messageBody: string;
  relatedEntityType: 'bill' | 'payment';
  relatedEntityId: string;
  mode: MessageMode;
  deliveryStatus: DeliveryStatus;
  failureReason?: string;
  whatsappMessageId?: string;
  attemptCount: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Dispute {
  id: string;
  shopId: string;
  shopOwnerUid: string;
  customerId: string;
  customerName: string;
  entityType: 'bill' | 'payment';
  entityId: string;
  entityRef: string;
  reason: string;
  status: DisputeStatus;
  resolutionNotes?: string;
  reportedByUid: string;
  ledgerShareToken?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AuditLog {
  id: string;
  shopId: string;
  shopOwnerUid: string;
  actorUid: string;
  actorEmail: string;
  actorRole: UserRole;
  action: string;
  entityType: string;
  entityId: string;
  summary: string;
  createdAt?: unknown;
}

export interface Subscription {
  id: string;
  shopId: string;
  shopOwnerUid: string;
  shopName: string;
  plan: SubscriptionPlan;
  monthlyFeePaise: number;
  status: 'active' | 'past_due' | 'cancelled';
  renewsAtIso: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PlatformSetting {
  id: string;
  defaultReminderMinutes: number;
  maxRetryAttempts: number;
  whatsappApiVersion: string;
  supportEmail: string;
  maintenanceMode: boolean;
  updatedByUid: string;
  updatedAt?: unknown;
}

export interface LedgerShareBillSummary {
  id: string;
  billNumber: string;
  billDateIso: string;
  items: BillItem[];
  subtotalPaise: number;
  discountPaise: number;
  totalAmountPaise: number;
  paidAmountPaise: number;
  outstandingPaise: number;
  paymentStatus: PaymentStatus;
  isReversed: boolean;
}

export interface LedgerSharePaymentSummary {
  id: string;
  paymentNumber: string;
  paymentDateIso: string;
  amountPaise: number;
  method: PaymentMethod;
  upiRef?: string;
  isReversed: boolean;
}

export interface LedgerShare {
  shareToken: string;
  shopId: string;
  shopOwnerUid: string;
  shopName: string;
  shopPhone?: string;
  shopAddress?: string;
  customerId: string;
  customerCode: string;
  customerName: string;
  customerMobile: string;
  revoked: boolean;
  totalCreditPaise: number;
  totalPaidPaise: number;
  totalAdjustedPaise: number;
  outstandingPaise: number;
  bills: LedgerShareBillSummary[];
  payments: LedgerSharePaymentSummary[];
  updatedAt?: unknown;
}
