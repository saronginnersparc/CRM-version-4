# Inner SPARC Lead Center (`CRM-version-4`)

Production web CRM hosted on Vercel (`crm-version4.vercel.app`), backed by **Supabase** (`vrghumdniniprisqrvan`) and a **writable Copy/Backup Google Spreadsheet** via the Copy CRM Apps Script bridge.

---

## Architecture Overview

1. **Frontend & App Shell (`Index.html`, `Styles.html`, `Javascript.html`, `public/`):**
   - Rendered by [api/app.js](api/app.js), which resolves `<?!= include('...') ?>` partials from root and `modules/<feature>/` and injects the `google.script.run` -> `/api/rpc` bridge.
   - Installable as a **PWA** (`public/manifest.json`, `public/sw.js`, `public/icon-192.png`, `public/icon-512.png`, `public/apple-touch-icon.png`) with safe-zone padded icons, a sidebar **`Install Inner SPARC App`** button, accurate iOS (`iPhone`/`iPad`/`MacIntel` touch) vs Android vs Messenger/FB in-app browser detection (Android `Go to Chrome` intent; iOS `x-safari-https://` direct Safari launch with `/?install=1` + 700ms fallback), **`Show Guide`** button + debounced `checkIosInstallTrigger()` on iOS Safari (zero `localStorage` lockout, highlights bottom Share `⎋` pointer), automatic Android stale-flag cleanup when `beforeinstallprompt` fires outside standalone mode, network-first `/api/` bypass, and a top-center high-contrast **"New CRM update available" (`Update Now` / `Later`)** service worker update banner.
2. **Backend RPC Layer (`api/rpc.js`):**
   - Serverless Node.js RPC dispatcher handling Leads (with in-flight `createRequestId` lock + 30s fingerprint duplicate-lead guard in `addLeadForSession`), Agent/Admin/`IT` PIN login + email PIN reset (`loginWithPin`, `requestPinResetCode`, `confirmPinReset`, `submitPinResetRequest` checking Supabase + Primary Mirror Sheet `1eT-gxpbOPESLgJ2eWhOp_UWKu2ZsDYdDmyd1oWKndcc`), Unassigned pagination, Messenger Inbox (including `extractContactFromMessages`, **`Save Contact to Leads`**, and background batch `autoCaptureMessengerContactsBatch` for Agents & Admins), Conversation Tags, Facebook Page Posts, Email Campaigns, Aftersales, Calendar Notes, GA4 Analytics, User Accounts, All Agents directory, **15-minute incremental Backup Sync** (`runIncrementalCopySync` + `/api/cron-sync`), and the zero-egress **`IT` System Monitor & Top 15 Raffle Leaderboard** (`getItSystemAndRaffleReport` reading `Lead_Activities` exclusively from `1eT-gxpbOPESLgJ2eWhOp_UWKu2ZsDYdDmyd1oWKndcc`).
   - Uses short-lived in-memory caching (`10s–120s`) invalidated on writes, plus non-blocking background mirroring to the Backup Spreadsheet.
3. **Database & Backup Storage:**
   - **Supabase (`vrghumdniniprisqrvan`):** Live CRM operational tables (`GMerged_Leads`, `Aftersales_Tracker`, `Lead_Activities`, `Admin_Accounts`, `Agent_Accounts`, `FB_Page_Access`, `Facebook_Post_Log`, etc.).
   - **Copy / Backup Spreadsheet (`1eT-gxpbOPESLgJ2eWhOp_UWKu2ZsDYdDmyd1oWKndcc`):** Writable archive & backup mirror accessed via `_copy_crm_bridge`. Every 15 minutes (`api/cron-sync.js` triggered by `modules/sync-automation/CopyBridgeAutoSync.js`), recently changed rows from `Admin_Accounts`, `Agent_Accounts`, `GMerged_Leads`, `Aftersales_Tracker`, and `Lead_Activities` are incrementally upserted with concurrency locks (`INCREMENTAL_CRON_SYNC_LOCK` + `LockService.getScriptLock()`). Older records archived out of Supabase remain searchable via Archive Search.

---

## Database & Spreadsheet Connections

| Connection / Resource | ID / Tab GID | Access | Used For |
|---|---|---|---|
| **Supabase Project** | `vrghumdniniprisqrvan` | Read / Write (no new tables) | Live CRM tables: `GMerged_Leads`, `Aftersales_Tracker`, `Lead_Activities`, `Admin_Accounts`, `Agent_Accounts`, `Agents`, `Agent_Calendar_Notes`, `FB_Page_Access`, `Facebook_Post_Log`, `Landing_Page_Leads`, `Lead_Transfer_Requests` |
| **Primary Mirror / Bridge Spreadsheet** | `1eT-gxpbOPESLgJ2eWhOp_UWKu2ZsDYdDmyd1oWKndcc` (`gid=596312028` overview; `gid=1654474071` = `Agent_Accounts`; `gid=994607094` = `Lead_Activities` `[id, leadId, type, description, agent, createdAt, _sheet_row, author]`; `Admin_Accounts`, `GMerged_Leads`, `Aftersales_Tracker`) | Read / Write (via `COPY_BRIDGE_WEBAPP_URL` / `BUYER_PORTAL_BRIDGE_URL`) | Sole active spreadsheet paired with Supabase: backup mirror & archive, fallback account/PIN lookup, and **zero-egress** data source for `IT` System Monitor (`SYS_CRON_SYNC`, `SYS_MSG_AUTOCAPTURE`, `Last Synced` timestamp) & **1 CRM Entry = 1 Raffle Draw** Top 15 leaderboard |
| **All Agents Spreadsheet** | `1iW7QBTdePbT05Id-Dk7scd5vDKe0pO29x7702E7Vtjk` (`All Agents`, `gid=0`) | **STRICTLY READ-ONLY** | Read-only directory feed for `getAllAgents` (`gviz` query) |
| **Buyer's Portal Spreadsheet** | `1IAVKGT3ZG2mi5dHTyneWPD6iAMerZjJKdGb21qn8Zho` | **STRICTLY READ-ONLY / UNTOUCHED** | Buyer Portal bridge reference (`BUYER_PORTAL_SPREADSHEET_ID`) |

*(Note: The old Main Lead Center spreadsheet is retired and never accessed by `CRM-version-4`.)*

---

## Strictly Read-Only Guardrails

**NEVER modify, write to, or run `clasp push` / `clasp deploy` on any of the following:**
- **Old Main Lead Center Apps Script / Spreadsheet** (retired)
- **Buyer's Portal Apps Script & Spreadsheets** (`1IAVKGT3ZG2mi5dHTyneWPD6iAMerZjJKdGb21qn8Zho`)
- **All Agents Spreadsheet (`All Agents` tab, `gid=0`):** `1iW7QBTdePbT05Id-Dk7scd5vDKe0pO29x7702E7Vtjk`

Also **do not add new Supabase tables** without explicit approval.

---

## Folder & File Directory

| Folder / File | Role |
|---|---|
| `api/app.js` | Vercel SSR shell endpoint resolving `Index.html` and `modules/**/*.html` includes |
| `api/rpc.js` | Main serverless RPC API for Supabase (with duplicate-lead creation guard & `runIncrementalCopySync`), Meta Graph API, GA4, and bridge calls |
| `api/cron-sync.js` | Scheduled sync HTTP endpoint: runs `autoCaptureMessengerContactsBatch` (`Messenger -> GMerged_Leads`) + `runIncrementalCopySync` (`Supabase -> Copy/Bridge Spreadsheet 1eT-gxpbOPESLgJ2eWhOp_UWKu2ZsDYdDmyd1oWKndcc`) |
| `public/` | PWA assets (`manifest.json`, `sw.js`, `icon-192.png`, `icon-512.png`, `apple-touch-icon.png`) |
| `Index.html`, `Styles.html`, `Javascript.html` | Root CRM shell, global styles, sidebar (`Install Inner SPARC App` button), iOS/Android/Messenger PWA install modal (`Show Guide` + `checkIosInstallTrigger`, `x-safari-https://` redirect, `Go to Chrome`, & Android stale-flag cleanup), top-center `"Update Now"` SW banner, and shared client helpers |
| `vercel.json`, `package.json` | Vercel routing, function `maxDuration`, `includeFiles`, and Node config |
| `supabase_schema_parity.sql`, `supabase_cleanup_inactive.sql` | Idempotent Supabase schema parity & cleanup SQL scripts |
| `modules/leads/` | Leads table/board UI (`Leads.html`, `Leads.js.html`) and Apps Script sync refs (`LandingPageSync.js`, `SupabaseLeads.js`) |
| `modules/aftersales/` | Aftersales pipeline & Downpayment Tracker UI (`Aftersales.html`, `Aftersales.js.html`, `DPTracker.html`, `DPTracker.js.html`) |
| `modules/calendar/` | Agent Calendar UI (`AgentCalendar.html`) and Apps Script ref (`Calendar.js`) |
| `modules/messenger-post/` | Messenger Inbox (`Inbox.html`, with **`Save Contact to Leads`** PH phone/email capture into `GMerged_Leads`), FB Page Post composer (`Post.html`), and Apps Script refs (`MessengerServer.js`, `PostServer.js`) |
| `modules/email/` | Email Campaigns UI (`EmailCampaigner.html`) and Apps Script refs (`ClientMail.js`, `EmailCampaign.js`, `NurtureEmails.js`) |
| `modules/analytics-storage/` | GA4 Analytics (`GoogleAnalytics*.html`), Database & Storage (`DatabaseStorage*.html`), `Reports.html`, `Privacy.html`, `DataDeletion.html` |
| `modules/profile-support/` | User Profile (`Profile.html`), Sparky AI bot (`SupportBot.html`), and Technical Reports (`TechReports*.html`) |
| `modules/sync-automation/` | Apps Script reference files (`Code.js`, `GMergedSync.js`, `NurtureAutomation.js`, `Utils.js`, `appsscript.json`) and `CopyBridgeAutoSync.js` (15-min `everyMinutes(15)` trigger with `LockService` for Copy/Bridge only) |

### 15-Minute Incremental Auto-Sync Setup (Copy/Bridge Only)
1. Open the Apps Script project attached to **`1eT-gxpbOPESLgJ2eWhOp_UWKu2ZsDYdDmyd1oWKndcc`** (never Main Lead Center or Buyer's Portal).
2. Add [modules/sync-automation/CopyBridgeAutoSync.js](modules/sync-automation/CopyBridgeAutoSync.js), optionally set `CRON_SECRET` in Script Properties (matching Vercel env), and run `setup15MinCopySyncTrigger()` once to enable the `everyMinutes(15)` schedule.
3. `vercel.json` includes a daily `0 0 * * *` cron entry for `/api/cron-sync` (compatible with Vercel Hobby; on Vercel Pro you can change it to `*/15 * * * *`, or point `cron-job.org` / `CopyBridgeAutoSync.js` to `https://crm-version4.vercel.app/api/cron-sync` every 15 minutes).
4. **Required Vercel Env Vars for Mirror Writes:** Ensure `COPY_BRIDGE_WEBAPP_URL` (or `BUYER_PORTAL_BRIDGE_URL`) is set to the deployed Copy/Bridge Apps Script Web App URL in Vercel Environment Variables (`SYS_CRON_SYNC` logs a clear error in the IT System Monitor if missing). `mirrorUpsertRows` sends core tables (`GMerged_Leads`, `Aftersales_Tracker`, `Lead_Activities` — including the `SYS_CRON_SYNC` execution row atomically so `Last Synced` updates immediately) and also attempts extra tables (`Admin_Accounts`, `Agent_Accounts` `gid=1654474071`, `Agents`, `FB_Page_Access`, `Agent_Calendar_Notes`, `Landing_Page_Leads`, `Lead_Transfer_Requests`). Note: `_copy_crm_bridge` `DB_MIRROR_ALLOWED_TABLES_` must include any extra table names for the bridge to write them (otherwise `bridgeNotice` surfaces the skipped table cleanly without blocking core sync). Clicking **Run Sync Now** or calling `/api/cron-sync?force=1` runs `force: true` (`full-snapshot` up to 150 recent rows per table).

---

## Maintenance Rule (For Future Interns & AI Assistants)

- **Always keep documentation in sync with code:** Every future code edit **must** also update the top-of-file description comment on each modified file and update this `README.md` (Architecture Overview / Folder & File Directory) so future interns and AI assistants can immediately understand what changed and why.
