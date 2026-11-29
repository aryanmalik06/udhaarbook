# UdhaarBook Security Specification & Payload-First TDD

## 1. Data Invariants
1. **Shop Isolation**: Every customer, product, bill, payment, adjustment, reminderJob, messageLog, dispute, and auditLog belongs strictly to a single `/shops/{shopId}` parent document. Only the shop owner (`ownerUid`), an active member in `/shops/{shopId}/members/{uid}`, or a verified Super Admin may read or mutate shop records.
2. **Identity & Privilege Protection**: Users cannot self-assign `role: 'super_admin'` on profile creation or update. Only the verified Super Admin (`aryanmalik6502@gmail.com` with `email_verified == true` or `/admins/{uid}`) may access `/platformSettings`, manage all `/shops`, or resolve disputes across shops.
3. **Immutable Audit Trail**: Documents in `/shops/{shopId}/auditLogs/{logId}` are strictly append-only (`allow update, delete: if false;`) and require `createdAt == request.time`.
4. **No Silent Financial Deletion**: Bills and payments cannot be deleted via client writes (`allow delete: if false;` on bills, payments, adjustments). Reversals are recorded by setting `isReversed: true` with `reversalReason` alongside a corresponding `auditLogs` entry.
5. **Fixed-Precision Integers**: All monetary amounts (`*Paise`) are validated as numbers `>= 0` (and `totalAmountPaise >= 0`, `amountPaise > 0` for payments).
6. **Temporal Integrity**: All `createdAt` fields must equal `request.time` on create and remain immutable on update. All `updatedAt` fields must equal `request.time`.
7. **Revocable Ledger Links**: `/ledger_shares/{shareToken}` explicitly denies `allow list` (`if false`) to prevent enumeration. Single-document `get` requires a valid `>= 16` char alphanumeric token and `resource.data.revoked == false`.

## 2. The "Dirty Dozen" Adversarial Payloads (Expected: PERMISSION_DENIED)
1. **Privilege Escalation on User Create**: Creating `/users/{uid}` with `role: "super_admin"`.
2. **Role Mutation on User Update**: Updating `/users/{uid}` `role` from `"shopkeeper"` to `"super_admin"`.
3. **Unverified Email Write**: Creating a shop or bill when `request.auth.token.email_verified == false`.
4. **Cross-Shop Customer Read**: Shopkeeper B attempting `get` or `list` on `/shops/shopA/customers`.
5. **Cross-Shop Bill Creation**: Shopkeeper B attempting to create a bill in `/shops/shopA/bills` with `shopOwnerUid: uidB`.
6. **Shadow Field Injection**: Creating a customer with an extra undeclared field `isVerified: true` (blocked by `keys().hasOnly()`).
7. **ID Poisoning (1.5KB Document ID)**: Creating `/shops/shopA/bills/<2000_char_string>` (blocked by `isValidId()`).
8. **Silent Financial Deletion**: Shopkeeper attempting `deleteDoc` on `/shops/shopA/bills/bill1` or `/shops/shopA/payments/pay1`.
9. **Audit Log Tampering**: Any user attempting `update` or `delete` on `/shops/shopA/auditLogs/log1`.
10. **Client Timestamp Forgery**: Creating a bill with `createdAt` backdated to 2020 instead of `request.time`.
11. **Ledger Share Enumeration**: Anonymous or authenticated user attempting `list` on `/ledger_shares`.
12. **Revoked Ledger Share Read**: Reading `/ledger_shares/{token}` where `revoked == true`.
