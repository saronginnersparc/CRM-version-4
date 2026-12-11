# CRM Data Architecture Migration Roadmap

**Repository:** `CRM-version-4` (Inner SPARC CRM)  
**Primary Operational Database:** Supabase (`vrghumdniniprisqrvan`)  
**Historical / Backup Spreadsheet:** `Copy of Inner SPARC CRM Database for CRM4` (`1eT-gxpbOPESLgJ2eWhOp_UWKu2ZsDYdDmyd1oWKndcc`)  
**Last Updated:** 2026-12-11  

---

## 1. Objective

- **Why Supabase egress must be reduced:** A production egress audit (`2.06 GB / 5 GB` used on the Free plan) confirmed that `99%+` of egress comes from Database/PostgREST traffic—specifically full-table `GMerged_Leads` (`17,084` rows, `~15.25 MB`) scans for Admin Dashboard, Admin Leads, Reports, Support Bot, Messenger dedupe `select=*`, and Full Re-Sync runs.
- **Why Google Sheets remains useful:** The backup spreadsheet (`1eT-gxpbOPESLgJ2eWhOp_UWKu2ZsDYdDmyd1oWKndcc`) already holds the full historical record set (`GMerged_Leads` and operational mirror tabs) and serves as a zero-Supabase-egress archive, audit backup, and read-only fallback.
- **Why Direct Google Sheets API is being introduced:** Using the official Google Sheets API v4 from Vercel server-side code enables targeted, narrow-range, column-projected, read-only historical lookups (`batchGet`, ID-first lookup, cached header maps) without routing historical reads through Apps Script web app limits.
- **Why Apps Script is not being removed immediately:** The existing Apps Script mirror writer (`MIRROR_BRIDGE_WEBAPP_URL`) is battle-tested and actively maintains the `Supabase → Google Sheets` backup. Retaining it during early phases ensures zero disruption to backups while the Direct Google Sheets API client is verified.

---

## 2. Current Architecture

```text
CRM Browser ──→ Vercel (/api/rpc) ──→ Supabase (vrghumdniniprisqrvan)

Supabase ──→ Vercel Mirror Engine (lib/mirror.js)
         ──→ Apps Script Bridge (MIRROR_BRIDGE_WEBAPP_URL)
         ──→ Google Sheets (1eT-gxpbOPESLgJ2eWhOp_UWKu2ZsDYdDmyd1oWKndcc)
```

- **Backup Spreadsheet ID:** `1eT-gxpbOPESLgJ2eWhOp_UWKu2ZsDYdDmyd1oWKndcc`
- **Backup Spreadsheet Title:** `Copy of Inner SPARC CRM Database for CRM4`

---

## 3. Target Architecture

```text
                 ┌───────────────────────┐
                 │       Supabase        │
                 │  live / current hot   │
                 └───────────▲───────────┘
                             │
Browser / CRM ──→ Vercel API (Data Router)
                             │
                             ▼
                 ┌───────────────────────┐
                 │     Google Sheets     │
                 │ archive / history     │
                 └───────────────────────┘
```

- **Supabase:** Current/live operational data (hot retention window).
- **Google Sheets:** Full historical/archive/backup data.
- **Vercel:** Application backend and data router (`/api/rpc`).
- **Direct Google Sheets API:** Preferred server-side interface for historical reads, search, and long-range reporting.
- **Apps Script:** Temporary retained mirror writer/backup safety path until Direct Google Sheets API is proven stable.

---

## 4. Data Ownership Rules

### Supabase Owns
- Current leads & active leads
- New writes, edits, transfers, and workflow state
- Messenger operational data (`Page_Message_Leads` / `GMerged_Leads` / `Facebook_Post_Log` configs & checkpoints)
- Lead ownership & assignments
- Agent records (`Agents`), Agent Accounts (`Agent_Accounts`), Admin Accounts (`Admin_Accounts`)
- Landing Page leads (`Landing_Page_Leads`) & Recruitment leads (`Recruitment_Leads`)
- Current dashboards and operational reporting

### Google Sheets Owns / Supports
- Historical archive & backup
- Old closed/inactive leads outside the hot retention window
- Long-range historical reporting
- Read-only fallback lookup when records are not retained in Supabase

---

## 5. Write Rules

- **All live CRM writes MUST go to Supabase first.**
- Do **NOT** silently write only to Google Sheets if Supabase fails.
- Google Sheets is **NOT** an emergency live-write replacement.
- If a required Supabase write fails, return a clear error to the caller.

---

## 6. Read Rules

- **Current / live query:** Supabase
- **Historical lookup:** Google Sheets (via server-side Direct Google Sheets API)
- **Unknown lead search:** Supabase first → if not found / outside hot scope → Google Sheets fallback (read-only, tagged `source: "google_sheets_archive"`)

---

## 7. Full Migration Phases

### PHASE 0 — Architecture Documentation
- Document complete roadmap, ownership, write/read rules, security, and rollback in `docs/CRM_DATA_ARCHITECTURE_ROADMAP.md`.

### PHASE 1 — Direct Google Sheets API Foundation
- Service-account compatible server-side client (`lib/google-sheets.js`)
- Server-side only, **read-only** (`https://www.googleapis.com/auth/spreadsheets.readonly`)
- Lightweight health/connectivity test (`GMerged_Leads` header/sample check)
- Gated by `DIRECT_SHEETS_API_ENABLED` and IT-only authentication
- No production Sheet writes; Apps Script untouched

### PHASE 2 — Historical Google Sheets Search Layer
- Vercel searches specific Sheet records directly via `batchGet` / narrow ranges
- Exact ID-first search (`id`, `createRequestId`), cached header maps, no full workbook download to browser

### PHASE 3 — Hybrid CRM Search
- Supabase first → Google Sheets fallback
- Transport/response source metadata (`supabase` vs `google_sheets_archive`)
- Archived records read-only; deterministic duplicate protection

### PHASE 4 — Admin Supabase Egress Optimization
- Admin Leads server-side pagination (`30` rows/page)
- Admin Dashboard server-side aggregation (`< 5 KB` summary)
- Reports SQL-side filtering; eliminate broad `select=*` reads

### PHASE 5 — Raffle / Agent Activity Architecture
- Event/counter-based summaries instead of scanning all `GMerged_Leads`
- Small current summaries; historical activity log in Google Sheets where appropriate

### PHASE 6 — Historical Reporting
- Recent period from Supabase, older period from Google Sheets
- Server-side merge/aggregation with deterministic deduplication (`id` > `createRequestId` > secondary phone/email)

### PHASE 7 — Archive / Retention Preparation
- Configurable retention threshold (`HOT_DATA_RETENTION_DAYS = 90`)
- No automatic production deletion until separately approved
- Mandatory 8-point Google Sheets backup verification before any Supabase archival deletion

### PHASE 8 — Evaluate Apps Script Retirement
- Only after Direct Google Sheets API is proven stable in production:
  - Evaluate keeping Apps Script for mirror writes vs. moving mirror writes to Direct Google Sheets API vs. retaining both with explicit responsibilities.

---

## 8. Phase Status Table

| Phase | Description | Status |
|---|---|---|
| 0 | Architecture documentation | Complete |
| 1 | Direct Sheets API foundation | Blocked: Manual Google/Vercel Configuration Required |
| 2 | Historical Sheet search | Not Started |
| 3 | Hybrid fallback | Not Started |
| 4 | Admin egress optimization | Not Started |
| 5 | Raffle activity architecture | Not Started |
| 6 | Historical reporting | Not Started |
| 7 | Retention/archive | Not Started |
| 8 | Apps Script evaluation | Not Started |

---

## 9. Decisions Log

- **2026-12-11:** Created `docs/CRM_DATA_ARCHITECTURE_ROADMAP.md` as the single source of truth for the hybrid migration.
- **2026-12-11:** Apps Script mirror (`MIRROR_BRIDGE_WEBAPP_URL`) retained untouched during Phase 1 for backup safety.
- **2026-12-11:** Direct Google Sheets API begins strictly **read-only** using `https://www.googleapis.com/auth/spreadsheets.readonly`.
- **2026-12-11:** Service account credentials must remain server-side only (Vercel environment variables); never exposed to browser or committed to Git.
- **2026-12-11:** Supabase remains the authoritative write-first database.

---

## 10. Environment Variable Registry

> **Names and purposes only — NEVER store secret values here.**

| Variable Name | Purpose |
|---|---|
| `DIRECT_SHEETS_API_ENABLED` | Server-side feature flag (`true`/`false`) gating Direct Google Sheets API usage (default disabled/safe) |
| `GOOGLE_SHEETS_SERVICE_ACCOUNT_EMAIL` | Google Cloud Service Account email used for server-to-server OAuth2 authentication |
| `GOOGLE_SHEETS_PRIVATE_KEY` | Service Account RSA private key (multiline PEM, supports escaped `\n` in Vercel env vars) |
| `GOOGLE_SHEETS_BACKUP_SPREADSHEET_ID` | Target backup spreadsheet ID (falls back to `MIRROR_SPREADSHEET_ID` / `1eT-gxpbOPESLgJ2eWhOp_UWKu2ZsDYdDmyd1oWKndcc`) |

---

## 11. Security Rules

- Service account private key must reside **only** in server-side environment variables.
- Never expose `GOOGLE_SHEETS_PRIVATE_KEY` or `GOOGLE_SHEETS_SERVICE_ACCOUNT_EMAIL` to frontend HTML/JS or API responses.
- Never log private keys or full credential objects.
- Never commit service account JSON files or `.env` files to Git.
- Apply least privilege: share the backup spreadsheet with the service account using **Viewer** permission for Phase 1 (`spreadsheets.readonly` scope).
- Separate Production and Preview environment variables in Vercel where appropriate.

---

## 12. Rollback Strategy

If Direct Google Sheets API fails or is misconfigured:
1. Set `DIRECT_SHEETS_API_ENABLED=false` (or remove the variable).
2. Live CRM operations continue unaffected on Supabase.
3. Existing Apps Script mirror (`Supabase → Google Sheets`) remains completely intact.
4. Zero backup data is lost.

---

## 13. Verification Checklist

- **Phase 0:** `docs/CRM_DATA_ARCHITECTURE_ROADMAP.md` created with all 13 sections and zero secrets.
- **Phase 1:** `lib/google-sheets.js` implemented (read-only), IT-only diagnostic RPC added, unit tests pass with mocked Google APIs, Apps Script & production data untouched, live connectivity verified once env vars are configured.
- **Phase 2–8:** Pending explicit approval to proceed.
