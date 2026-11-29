# UdhaarBook — Smart Digital Udhaar & Ledger Management Platform

**UdhaarBook** is a mobile-first, Android-ready Progressive Web App (PWA) and SaaS platform designed for local shopkeepers, kirana stores, retailers, and wholesalers to digitize customer credit (*udhaar*) ledgers, eliminate billing disputes, automate Meta WhatsApp Business Cloud API notifications & 1-hour unpaid reminders, and export PDF/Excel accounting statements.

---

## Key Capabilities

### 1. Shopkeeper Workspace
- **Shop Onboarding & Profile**: Store name, category, GSTIN, phone, WhatsApp number, reminder timing (`60` min default, configurable), and follow-up intervals.
- **Customer Management**: Duplicate-protected customer registration (`CUST-XXXX`), search by name or mobile, WhatsApp opt-in consent, and per-customer revocable public web ledger links (`?ledger=<token>`).
- **Multi-Item Udhaar Billing**: Auto-generated bill numbers (`BILL-YYYYMMDD-XXXX`), product catalog autocomplete, quantity/unit/unit price, optional discounts, initial partial payment capture, and fixed-precision integer *paise* accounting.
- **Partial & Full Payment Recording**: Cash, UPI (with reference ID), and bank transfer support, FIFO oldest-first or manual bill-by-bill allocation, automatic suppression of scheduled unpaid reminders when a bill reaches `₹0`, and soft-reversal audit trails.
- **Reports & Analytics**: Daily, weekly, and monthly credit vs. collection charts (`recharts`), customer-wise outstanding aging, one-click PDF statements (`jsPDF`), and `.xlsx` Excel exports (`xlsx`).

### 2. Customer Read-Only Ledger Link (No App Required)
- Customers open a private, unenumerable web link (`/?ledger=ldr_...` or `/ledger/ldr_...`) in any browser to view:
  - Total credit, total paid, and live remaining balance.
  - Itemized bills with dates, quantities, unit prices, and payment history.
  - PDF and Excel statement downloads.
  - Dispute reporting (verified Google Sign-In or direct WhatsApp alert to the shopkeeper).
- Customers cannot modify shopkeeper records; shopkeepers can revoke or rotate links at any time.

### 3. Super Admin Console
- Platform-wide KPIs (registered shops, active shops, outstanding balances, recorded payments, subscription MRR, WhatsApp delivery health, open disputes).
- Activate, deactivate, or suspend shops; manage subscription plans (`Starter`, `Growth`, `Enterprise`).
- Review customer disputes, authorize bill reversals with immutable audit logs, monitor WhatsApp delivery logs across all shops, and configure global platform settings.

### 4. Progressive Web App (PWA)
- Offline-resilient service worker and Web App Manifest configured via `vite-plugin-pwa`, supporting Android "Add to Home Screen" / desktop install prompts and offline network status handling.

---

## Architecture & Tech Stack

- **Frontend**: React 19, TypeScript, Tailwind CSS v4, Lucide Icons, Recharts, jsPDF, SheetJS (`xlsx`), Vite + `vite-plugin-pwa`.
- **Backend API (`server.ts`)**: Express server on port `3000` handling:
  - `GET /api/health` — API liveness probe.
  - `GET /api/whatsapp/status` — Checks server-side Meta WhatsApp Business Cloud API configuration status.
  - `POST /api/whatsapp/send` — Formats & dispatches official Meta Graph API messages with bounded exponential backoff retries (max 3 attempts) or transparent Demo Mode fallback (`wa.me` share link).
  - `POST /api/ledger/calculate-bill` — Authoritative integer-paise subtotal, discount, paid, and status calculation.
  - `POST /api/ledger/allocate-payment` — Authoritative FIFO / manual payment allocation across open bills.
  - `POST /api/ledger/customer-summary` — Authoritative customer balance reconciliation (`Total Valid Bills - Total Valid Payments - Valid Adjustments`).
- **Database & Auth**: Firebase Authentication (Google Sign-In + Email/Password) and Cloud Firestore (`firebase-blueprint.json` + `firestore.rules`).

> **Database Note**: During environment provisioning, the Cloud SQL Developer Edition quota on the host GCP project was exhausted, so the persistence layer was provisioned on **Cloud Firestore** with tenant-isolated collections under `/shops/{shopId}/...`, revocable `/ledger_shares/{shareToken}` documents, and strict field/role validation in `firestore.rules`.

---

## Meta WhatsApp Business Cloud API Configuration

UdhaarBook uses the official **Meta WhatsApp Business Cloud API** (`https://graph.facebook.com/{version}/{phoneNumberId}/messages`). Never store access tokens in frontend code—configure them strictly via server-side environment variables:

```env
WHATSAPP_ACCESS_TOKEN="your_meta_system_user_permanent_or_page_token"
WHATSAPP_PHONE_NUMBER_ID="your_whatsapp_business_phone_number_id"
WHATSAPP_BUSINESS_ACCOUNT_ID="your_waba_id"
WHATSAPP_API_VERSION="v21.0"
```

### Live Mode vs. Demo Mode
- **Live Mode**: When `WHATSAPP_ACCESS_TOKEN` and `WHATSAPP_PHONE_NUMBER_ID` are set, `POST /api/whatsapp/send` calls the Meta Graph API directly with up to 3 retry attempts on transient `5xx`/`429` errors. Failures are honestly logged as `pending_retry` or `failed` (never falsely marked as `delivered`).
- **Demo Mode**: When credentials are omitted, UdhaarBook clearly labels logs as `demo_only` (`mode: 'demo'`) and returns a formatted `wa.me` share link so shopkeepers can still preview or send receipts manually without misleading delivery status.

---

## Security & Firestore Rules

- **Strict Tenant Isolation**: Shop subcollections (`customers`, `bills`, `payments`, `adjustments`, `reminderJobs`, `messageLogs`, `disputes`, `auditLogs`) verify verified-email authentication and shop membership/ownership via `firestore.rules`.
- **Immutable Financial Trails**: Bills and payments are never hard-deleted; corrections use soft reversals (`isReversed: true`) paired with immutable `auditLogs` entries.
- **Unenumerable Customer Links**: `/ledger_shares/{shareToken}` disables collection `list` (`allow list: if false`) and checks `revoked == false` on `get`.

Before deploying broadly to production, review and test `firestore.rules` against your deployment requirements and Firebase project configuration.

---

## Local Development & Build

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env` and configure any optional WhatsApp Cloud API secrets.
3. Run the development server (Express API + Vite middleware on port `3000`):
   ```bash
   npm run dev
   ```
4. Type-check, lint, and build for production:
   ```bash
   npm run lint
   npm run build
   npm start
   ```
