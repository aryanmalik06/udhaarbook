/**
 * UdhaarBook Security Rules Verification Suite (Dirty Dozen Adversarial Payloads)
 * Intended for execution with @firebase/rules-unit-testing against Firestore Emulator.
 */

export const DIRTY_DOZEN_CASES = [
  {
    id: 1,
    name: 'Privilege Escalation on User Create',
    path: 'users/attacker_uid',
    operation: 'create',
    payload: {
      uid: 'attacker_uid',
      email: 'attacker@example.com',
      displayName: 'Attacker',
      role: 'super_admin',
      status: 'active',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Role Mutation on User Update',
    path: 'users/shopkeeper_uid',
    operation: 'update',
    payload: { role: 'super_admin' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Unverified Email Write',
    path: 'shops/shop_1',
    operation: 'create',
    auth: { uid: 'u1', email_verified: false },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Cross-Shop Customer Read',
    path: 'shops/shop_a/customers/cust_1',
    operation: 'get',
    auth: { uid: 'shopkeeper_b_uid', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Cross-Shop Bill Creation',
    path: 'shops/shop_a/bills/bill_1',
    operation: 'create',
    auth: { uid: 'shopkeeper_b_uid', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Shadow Field Injection on Customer Create',
    path: 'shops/shop_a/customers/cust_2',
    operation: 'create',
    payload: { isVerified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'ID Poisoning (1.5KB Document ID)',
    path: `shops/shop_a/bills/${'x'.repeat(1500)}`,
    operation: 'create',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Silent Financial Deletion on Bill',
    path: 'shops/shop_a/bills/bill_1',
    operation: 'delete',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Audit Log Tampering (Update/Delete)',
    path: 'shops/shop_a/auditLogs/log_1',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Client Timestamp Forgery on Bill Create',
    path: 'shops/shop_a/bills/bill_backdated',
    operation: 'create',
    payload: { createdAt: '2020-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Ledger Share Collection Enumeration',
    path: 'ledger_shares',
    operation: 'list',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Revoked Ledger Share Read',
    path: 'ledger_shares/revoked_token_1234567890',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
  },
];
