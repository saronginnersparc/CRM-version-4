# New Laptop Setup and Recovery Guide (Inner SPARC CRM & CMS)

This document is the permanent technical handover and recovery reference for reconstructing the **Inner SPARC CRM (`CRM-version-4`)**, its **Apps Script Copy Bridge**, and the separate **Inner SPARC CMS Staging** projects on a completely new laptop—without depending on any old-laptop local folders or manually copied `.env` files.

---

## 1. System Overview

The Inner SPARC CRM (`CRM-version-4`) is a web application hosted on Vercel, backed by Supabase as the primary operational database, and mirrored/archived to Google Sheets via a Google Apps Script Web App bridge and Direct Google Sheets API v4.

```text
CRM UI / Browser
   │
   ▼
Vercel (/api/app, /api/rpc, /api/cron-sync)
   ├──► Supabase (vrghumdniniprisqrvan) ── Primary operational database (live writes & hot data)
   ├──► Direct Google Sheets API v4 (lib/google-sheets.js) ── Read-only historical lookups
   └──► Apps Script Copy Bridge (MIRROR_BRIDGE_WEBAPP_URL / COPY_BRIDGE_WEBAPP_URL)
           └──► Google Sheets Backup/Mirror (1eT-gxpbOPESLgJ2eWhOp_UWKu2ZsDYdDmyd1oWKndcc)
```

### Responsibility Boundaries

| Layer | Responsibility | Source of Truth |
|---|---|---|
| **Source Code (CRM4)** | Frontend HTML/JS/CSS (`Index.html`, `modules/`), Vercel serverless endpoints (`api/`), mirror & Sheets libs (`lib/`) | GitHub (`saronginnersparc/CRM-version-4`, `main` branch) |
| **Runtime Environment & Secrets** | API keys, database service keys, bridge URLs & secrets, OAuth/Meta tokens | **Vercel** Project Environment Variables |
| **Primary Operational Database** | Live leads (`GMerged_Leads`), aftersales, activities, accounts, Messenger/Facebook configs | **Supabase** (`vrghumdniniprisqrvan`) |
| **Backup / Archive & Mirror** | Historical archive, fallback lookup, incremental mirror target | **Google Sheets** (`1eT-gxpbOPESLgJ2eWhOp_UWKu2ZsDYdDmyd1oWKndcc`) |
| **Apps Script Copy Bridge** | `doPost`/`doGet` bridge for `Supabase -> Google Sheets` mirror writes, backup search/transfer, and Buyer Portal actions | **Google Apps Script** (`19GjTvNBBY4xYpOMLWbuSBjKIletUpMjjCOiWj8VNd7cbtl8y23wkPMju`) |
| **CMS (Finance Admin & Agent Portal)** | Separate Google Apps Script + Google Sheets projects for commission/finance management | **Google Apps Script** & **Google Sheets** (separate from CRM4) |

---

## 2. Source of Truth

- **GitHub Repository:** `https://github.com/saronginnersparc/CRM-version-4.git`
- **Branch:** `main` (latest `origin/main` is the single source of truth for CRM4 source code).
- Always perform a **fresh `git clone`** on a new laptop.
- **Do NOT** restore old source snapshots or old laptop folders over a fresh clone.

---

## 3. New Laptop Requirements

Install the following tools on the new laptop:

- **Git**
- **Node.js** and **npm** (LTS recommended)
- **Vercel CLI** (`npm install -g vercel`)
- **Google `clasp`** (`npm install -g @google/clasp`) — required only when maintaining Apps Script bridge or CMS projects
- **IDE / Editor:** VS Code or Antigravity
  - *Note:* If the local desktop version of Antigravity is unsupported on the machine, **Antigravity Web** can be used instead.

---

## 4. CRM New-Laptop Starter Procedure

Run the following steps on the new laptop (works identically on Windows PowerShell/Git Bash and macOS/Linux):

1. **Clone the repository and install dependencies:**
   ```bash
   git clone https://github.com/saronginnersparc/CRM-version-4.git
   cd CRM-version-4
   npm ci
   ```

2. **Authenticate with Vercel, link the project, and pull environment variables:**
   ```bash
   vercel login
   vercel link
   vercel env pull .env.local
   ```

3. **Verify `.env.local` is ignored by Git:**
   ```bash
   git check-ignore -v .env.local
   ```
   *(Expected: `.gitignore:6:.env.*	.env.local`)*

4. **Run tests / local development:**
   - Run the offline mirror test suite (defined in `package.json`):
     ```bash
     npm test
     ```
     *(Runs `node --test tests/mirror.test.js`. Note: `tests/mirror.test.js` expects a sibling Apps Script checkout at `../CRM-version-4-appscript-bridge/current-head`.)*
   - Run the Vercel app locally:
     ```bash
     vercel dev
     ```

   *(Examples of workspace paths: Windows `C:\Users\<username>\Projects\CRM-version-4`, macOS `~/Projects/CRM-version-4`.)*

---

## 5. Environment Variables

**Vercel is the source of truth for CRM runtime environment variables.**  
No manual `.env` transfer from an old laptop is required. Always regenerate `.env.local` using:

```bash
vercel env pull .env.local
```

### Expected Environment Variable Names (Verified in `api/` and `lib/`)

Never store or commit actual values in Git, Markdown, or AI chats.

**Supabase:**
- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY`
- `SUPABASE_SERVICE_KEY`
- `SUPABASE_ACCESS_TOKEN`
- `SUPABASE_MANAGEMENT_TOKEN`

**Google Sheets & Mirror / Backup:**
- `BACKUP_SPREADSHEET_ID`
- `GOOGLE_SHEETS_BACKUP_SPREADSHEET_ID`
- `MIRROR_SPREADSHEET_ID`
- `AY_SOURCE_SPREADSHEET_ID`
- `BACKUP_MIRROR_DISABLED`
- `DIRECT_SHEETS_API_ENABLED`
- `HOT_DATA_RETENTION_DAYS`
- `GOOGLE_SERVICE_ACCOUNT_JSON`
- `GOOGLE_SHEETS_SERVICE_ACCOUNT_EMAIL`
- `GOOGLE_SHEETS_PRIVATE_KEY`

**Apps Script Bridges & Cron:**
- `COPY_BRIDGE_WEBAPP_URL`
- `BACKUP_BRIDGE_URL`
- `MIRROR_BRIDGE_WEBAPP_URL`
- `MIRROR_BRIDGE_SECRET`
- `COPY_BRIDGE_SECRET`
- `BUYER_PORTAL_BRIDGE_URL`
- `BUYER_PORTAL_WEBAPP_URL`
- `BUYER_PORTAL_SPREADSHEET_ID`
- `BUYER_PORTAL_BRIDGE_SECRET`
- `ANALYTICS_BRIDGE_WEBAPP_URL`
- `ANALYTICS_BRIDGE_SECRET`
- `CRON_SECRET`

**Facebook / Meta / Messenger:**
- `FACEBOOK_API_VERSION`
- `FACEBOOK_PAGES_JSON`
- `FACEBOOK_APP_ID`
- `FACEBOOK_APP_SECRET`
- `META_APP_ID`
- `META_APP_SECRET`
- `META_PARENT_USER_TOKEN`
- `META_SYSTEM_USER_TOKEN`
- `META_WEBHOOK_VERIFY_TOKEN`
- `MESSENGER_WEBHOOK_VERIFY_TOKEN`
- `MESSENGER_RETRY_BASE_MS`

**Analytics, AI Support Bot & Web Push:**
- `GA4_PROPERTY_ID`
- `GA4_SERVICE_ACCOUNT_JSON`
- `GROQ_API_KEY`
- `SUPPORT_BOT_MODEL`
- `WEB_PUSH_VAPID_PRIVATE_KEY`
- `WEB_PUSH_VAPID_PUBLIC_KEY`
- `WEB_PUSH_VAPID_SUBJECT`

### Security Rules for Environment Variables
- **`.env.local` MUST NEVER be committed** to Git.
- **Do NOT paste production secrets** into AI chats or documentation.
- **Do NOT manually transfer `.env.local`** between laptops when `vercel env pull .env.local` can regenerate it cleanly from Vercel.

---

## 6. Supabase

- **Supabase Project Reference:** `vrghumdniniprisqrvan`
- **Role:** Primary operational database holding live/recent CRM tables (`GMerged_Leads`, `Aftersales_Tracker`, `Lead_Activities`, `Admin_Accounts`, `Agent_Accounts`, `Agents`, `Agent_Calendar_Notes`, `FB_Page_Access`, `Facebook_Post_Log`, `Landing_Page_Leads`, `Lead_Transfer_Requests`).
- **Recovery Rule:** All Supabase credentials (`SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_SERVICE_KEY`) needed by the local CRM runtime must be recovered via `vercel env pull .env.local`, not copied manually from an old laptop.
- Do not store database passwords, service-role keys, or access tokens in repository files.

---

## 7. Google Sheets / Mirror Architecture

Verified architecture in `origin/main`:

- **Primary Operational Table / Sheet:** `GMerged_Leads` (live in Supabase; mirrored to Google Sheets for backup/archive).
- **Backup / Mirror Spreadsheet:** `1eT-gxpbOPESLgJ2eWhOp_UWKu2ZsDYdDmyd1oWKndcc` (`Copy of Inner SPARC CRM Database for CRM4`).
- **Mirror Engine (`lib/mirror.js`):** Orchestrates `mirrorControl` and `mirrorUpsertRows` calls to `MIRROR_BRIDGE_WEBAPP_URL` authenticated with `MIRROR_BRIDGE_SECRET`.
- **Cron Sync (`api/cron-sync.js`):** Configured in `vercel.json` (`/api/cron-sync`, schedule `0 0 * * *`), invoking `runIncrementalCopySync()` to mirror recent Supabase updates to Google Sheets.
- **RPC Sync (`api/rpc.js`):** Exposes `runIncrementalCopySync`, `syncToBackupSpreadsheet`, and `mirrorControl` status/control actions for manual sync and IT mirror monitoring.
- **Direct Google Sheets API v4 (`lib/google-sheets.js`):** Read-only historical lookup client introduced to reduce Supabase egress on historical queries without routing reads through Apps Script.
- **Google Sheets Backup Role:** Serves as historical archive, audit backup, and read-only fallback for inactive/closed records outside the Supabase hot retention window.
- **Unresolved Item:** `PRODUCTION BRIDGE DEPLOYMENT MAPPING REQUIRES VERIFICATION` (see Section 8).

---

## 8. Apps Script Copy Bridge

### Purpose & Classification
- **Classification:** `REQUIRED_FOR_CRM_RUNTIME`
- **Verified Script ID:** `19GjTvNBBY4xYpOMLWbuSBjKIletUpMjjCOiWj8VNd7cbtl8y23wkPMju`
- **Relationship with CRM4 & Vercel APIs:** CRM4's Vercel endpoints (`/api/rpc` and `/api/cron-sync`) depend on the deployed Apps Script bridge web app for:
  - `Supabase -> Google Sheets` mirror/backup writes (`mirrorUpsertRows` -> `dbMirrorUpsertRows_` in `DatabaseStorage.js`)
  - Spreadsheet database transfer & backup search (`transferToSpreadsheetDatabase`, `searchBackupSpreadsheet`, `pullNewRowsAllTabsFromMainSheet`, `upsertFbPageAccess`, `sendBridgeEmailBatch`)
  - Buyer Portal bridge actions (`createBuyerAccount`, `ensureBuyerMilestones`, `getBuyerCaseData`, `uploadFile`, `removeFile`, `replaceFile`, `approveMilestone`, `requestMilestoneRevision`, `approveDownpaymentMonth`, `requestDownpaymentMonthRevision`, `updateDownpaymentTerm` via the `BuyerPortal` library `1O7rc3ZzJHIYeEc5lNM39Gxz3qm6FFm5EU9bosCI2q7qcecpgYGgK7lMi`)
- **Verified Entry Points:**
  - `doGet(e)` (`Code.js`)
  - `doPost(e)` (`MessengerServer.js`), which routes `envelope.action` requests to `handleBuyerPortalBridgePost_(e)` (`Code.js`)
- **Deployment Mapping Status:**
  - **PRODUCTION BRIDGE DEPLOYMENT MAPPING REQUIRES VERIFICATION**
  - Local files on the old laptop did not contain a verified mapping of which active Apps Script deployment URL (`AKfycb...`) is configured in Vercel's `COPY_BRIDGE_WEBAPP_URL`, `BACKUP_BRIDGE_URL`, `MIRROR_BRIDGE_WEBAPP_URL`, or `BUYER_PORTAL_BRIDGE_URL`.
  - Also note: the old-laptop `_copy_crm_bridge` snapshot handled `mirrorUpsertRows` in `handleBuyerPortalBridgePost_`, whereas `origin/main` (`lib/mirror.js` and `tests/mirror.test.js`) also expects `mirrorControl` on the mirror bridge and looks for `../CRM-version-4-appscript-bridge/current-head` during `npm test`.

### Recovery Pattern (Optional for Normal CRM Dev; Required for Bridge Maintenance)
Normal CRM4 frontend/API development does **not** require cloning the Apps Script bridge locally. When bridge maintenance is needed, recover the source directly from Google Apps Script:

```bash
npm install -g @google/clasp
clasp login
mkdir crm-apps-script-bridge
cd crm-apps-script-bridge
clasp clone 19GjTvNBBY4xYpOMLWbuSBjKIletUpMjjCOiWj8VNd7cbtl8y23wkPMju
```

---

## 9. CMS Staging Recovery

The Inner SPARC CMS projects are **completely separate** from `CRM-version-4`. Each Apps Script project must live in its own directory with its own `.clasp.json` file. **Never merge Script IDs.**

### Finance Admin Staging
- **Script ID:** `1XgQ-KP1uB7chvE9wUuFTpKbf2-zYWI-TZM7A0XYHdyzSXY23EpdQYT9u`
- **Staging Spreadsheet ID:** `17OTs8DfDytCTYTMur9NFHMrMfzq0bbbdMKJqblQl49s`
- **Staging Commission Slips Drive Folder ID:** `16mlLVvQowNQnp4lA4yNWVqgzKgjsCCJk`
- **Recovery:**
  ```bash
  mkdir cms-finance-admin-staging
  cd cms-finance-admin-staging
  clasp clone 1XgQ-KP1uB7chvE9wUuFTpKbf2-zYWI-TZM7A0XYHdyzSXY23EpdQYT9u
  ```

### Agent Portal Staging
- **Script ID:** `118xw8roycyy_ECeUvK0BGZvdMH-wPPqPUmYLYpDIuA5kwLXWujra78Ne`
- **Staging Database Spreadsheet ID:** `1lklTMbvjoT5WT8mv9vXiDSfXv7DQXCXKlwUEhKYQxho`
- **Recovery:**
  ```bash
  mkdir cms-agent-portal-staging
  cd cms-agent-portal-staging
  clasp clone 118xw8roycyy_ECeUvK0BGZvdMH-wPPqPUmYLYpDIuA5kwLXWujra78Ne
  ```

---

## 10. Production Safety

> **PRODUCTION — DO NOT MODIFY WITHOUT EXPLICIT AUTHORIZATION**

Never run `clasp push`, `clasp deploy`, or write test data to the following production resources:

- **Live Agent Portal Apps Script:** `1tcSbiWrXcfbWKvpjpMgyd8x9zAnFhMiHtyKt-MNY-VQ-LZF6_s3hvTU7`
- **Live Commission Monitor / Finance Production Apps Script:** `1uQmE2PkhPUcPDkJfmHAqAxhwkZmbgCMv346XWmg48ddZeDIIvX6K6BIY`
- **Finance Production Sheet (`Inner SPARC CMS`):** `17woAyRfBJgQMhZ_SYarjKZwRNpO_2xlV49sQmzHrF6c`
- **All Agents Spreadsheet (Strictly Read-Only):** `1iW7QBTdePbT05Id-Dk7scd5vDKe0pO29x7702E7Vtjk`
- **Buyer's Portal Spreadsheet (Strictly Read-Only):** `1IAVKGT3ZG2mi5dHTyneWPD6iAMerZjJKdGb21qn8Zho`

---

## 11. CMS Development Policy

Follow this workflow for all CMS staging development:

```text
edit -> tests -> clasp push -> HEAD -> Test Deployment /dev
```

- **Do NOT** create a new immutable Apps Script version for every fix.
- **Do NOT** run `clasp deploy` unless explicitly requested for:
  - a stable checkpoint
  - a release candidate
  - a stakeholder release
  - a production deployment
- **Reason:** Google Apps Script enforces a finite project version limit.

---

## 12. First-Day Checklist on a New Laptop

### CRM (`CRM-version-4`)
- [ ] Clone `https://github.com/saronginnersparc/CRM-version-4.git` (`main`)
- [ ] Run `npm ci`
- [ ] Run `vercel login` and `vercel link`
- [ ] Run `vercel env pull .env.local`
- [ ] Verify `git check-ignore -v .env.local` confirms `.env.local` is ignored
- [ ] Run locally (`vercel dev`) and test Supabase/API reads
- [ ] Do **not** trigger production syncs during initial setup

### Apps Script Copy Bridge (Only if Maintaining Bridge)
- [ ] Install `clasp` (`npm install -g @google/clasp`) and run `clasp login`
- [ ] Clone verified bridge Script ID (`19GjTvNBBY4xYpOMLWbuSBjKIletUpMjjCOiWj8VNd7cbtl8y23wkPMju`) into a separate folder
- [ ] Verify Vercel bridge deployment URL mapping (`PRODUCTION BRIDGE DEPLOYMENT MAPPING REQUIRES VERIFICATION`)
- [ ] Do **not** push or deploy during initial recovery

### CMS Staging (Only if Maintaining CMS)
- [ ] Clone Finance Admin Staging (`1XgQ-KP1uB7chvE9wUuFTpKbf2-zYWI-TZM7A0XYHdyzSXY23EpdQYT9u`) into its own folder
- [ ] Clone Agent Portal Staging (`118xw8roycyy_ECeUvK0BGZvdMH-wPPqPUmYLYpDIuA5kwLXWujra78Ne`) into its own folder
- [ ] Verify each `.clasp.json` points only to its staging Script ID
- [ ] Run tests and use Test Deployment `/dev`
- [ ] Make **no** production modifications

---

## 13. Recovery Principle

A new laptop must always be reconstructable solely from cloud sources of truth:

- **GitHub** for CRM source code
- **Vercel** for CRM runtime environment variables
- **Supabase** for the primary operational database
- **Google Apps Script + `clasp`** for bridge and CMS source code
- **Google Sheets** for staging, archive, and backup data

Old-laptop local folders and snapshots are disposable and must **never** be treated as permanent sources of truth.
