# Inner SPARC Lead Center (`CRM-version-4`)

Production web CRM hosted on Vercel (`crm-version4.vercel.app`), backed by **Supabase** (`vrghumdniniprisqrvan`) and a **writable Copy/Backup Google Spreadsheet** via the Copy CRM Apps Script bridge.

---

## Architecture Overview

1. **Frontend & App Shell (`Index.html`, `Styles.html`, `Javascript.html`, `public/`):**
   - Rendered by [api/app.js](api/app.js), which resolves `<?!= include('...') ?>` partials from root and `modules/<feature>/` and injects the `google.script.run` -> `/api/rpc` bridge.
   - Installable as a **PWA** (`public/manifest.json`, `public/sw.js`, `public/icon-192.png`, `public/icon-512.png`, `public/apple-touch-icon.png`) with safe-zone padded icons, a sidebar **`Install Inner SPARC App`** button, accurate iOS (`iPhone`/`iPad`/`MacIntel` touch) vs Android vs Messenger/FB in-app browser detection (Android `Go to Chrome` intent; iOS `x-safari-https://` direct Safari launch with `/?install=1` + 700ms fallback), **`Show Guide`** button + debounced `checkIosInstallTrigger()` on iOS Safari (zero `localStorage` lockout, highlights bottom Share `⎋` pointer), automatic Android stale-flag cleanup when `beforeinstallprompt` fires outside standalone mode, network-first `/api/` bypass, and a top-center high-contrast **"New CRM update available" (`Update Now` / `Later`)** service worker update banner.
2. **Backend RPC Layer (`api/rpc.js`):**
   - Serverless Node.js RPC dispatcher handling Leads (with in-flight `createRequestId` lock + 30s fingerprint duplicate-lead guard in `addLeadForSession`), Agent/Admin/`IT` PIN login + email PIN reset (`loginWithPin`, `requestPinResetCode`, `confirmPinReset`, `submitPinResetRequest` checking Supabase + Primary Mirror Sheet `1eT-gxpbOPESLgJ2eWhOp_UWKu2ZsDYdDmyd1oWKndcc`), Unassigned pagination, Messenger Inbox (including `extractContactFromMessages`, **`Save Contact to Leads`**, and background batch `autoCaptureMessengerContactsBatch` for Agents & Admins), Conversation Tags, Facebook Page Posts, Email Campaigns, Aftersales, Calendar Notes, GA4 Analytics, User Accounts, All Agents directory, resumable mirror sync, and the IT mirror monitor and raffle leaderboard. The monitor reads verified mirror state from the dedicated bridge. The leaderboard reads activity from the spreadsheet.
   - Uses short-lived in-memory caching (`10s–120s`) invalidated on writes, plus non-blocking background mirroring to the Backup Spreadsheet.
3. **Database & Backup Storage:**
   - **Supabase (`vrghumdniniprisqrvan`):** Live CRM operational tables (`GMerged_Leads`, `Aftersales_Tracker`, `Lead_Activities`, `Admin_Accounts`, `Agent_Accounts`, `FB_Page_Access`, `Facebook_Post_Log`, etc.).
   - **Copy / Backup Spreadsheet (`1eT-gxpbOPESLgJ2eWhOp_UWKu2ZsDYdDmyd1oWKndcc`):** The shared bridge serves existing archive and account lookup actions. The local mirror candidate targets a separately pinned staging workbook.

---

## Database & Spreadsheet Connections

| Connection / Resource | ID / Tab GID | Access | Used For |
|---|---|---|---|
| **Supabase Project** | `vrghumdniniprisqrvan` | Read / Write (no new tables) | Live CRM tables: `GMerged_Leads`, `Aftersales_Tracker`, `Lead_Activities`, `Admin_Accounts`, `Agent_Accounts`, `Agents`, `Agent_Calendar_Notes`, `FB_Page_Access`, `Facebook_Post_Log`, `Landing_Page_Leads`, `Lead_Transfer_Requests` |
| **Primary Mirror / Bridge Spreadsheet** | `1eT-gxpbOPESLgJ2eWhOp_UWKu2ZsDYdDmyd1oWKndcc` (`gid=596312028` overview; `gid=1654474071` = `Agent_Accounts`; `gid=994607094` = `Lead_Activities` `[id, leadId, type, description, agent, createdAt, _sheet_row, author]`; `Admin_Accounts`, `GMerged_Leads`, `Aftersales_Tracker`) | Read / Write (via `COPY_BRIDGE_WEBAPP_URL` / `BUYER_PORTAL_BRIDGE_URL`) | Legacy archive, fallback account/PIN lookup, and CRM activity data. The staging mirror has a separate destination and progress store. |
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
| `api/cron-sync.js` | Scheduled Messenger capture and resumable automatic mirror windows |
| `lib/mirror.js`, `tests/mirror.test.js` | Staging mirror protocol, source paging, checkpoint rules and offline integration tests |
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

### Staging mirror candidate

The enabled tables are `GMerged_Leads` and `Aftersales_Tracker`, both keyed by text `id` and required for this staging scope. The Apps Script writer allowlists CRM columns from the local table definitions. Staging needs existing tabs with matching headers, unique IDs, and a source that reliably advances its update timestamp. Formula cells take precedence over incoming fields. An unknown source column or missing header fails verification. The other eight audited tables have explicit disabled policies.

The Vercel mirror client uses `MIRROR_BRIDGE_WEBAPP_URL`, `MIRROR_BRIDGE_SECRET` and `MIRROR_SPREADSHEET_ID`. The staging Apps Script project expects matching Script Properties for the secret and spreadsheet ID. It refuses the known production mirror ID. Mirror requests have no fallback to the shared buyer/backup URLs. Use a fixture Supabase source and an isolated script project and workbook for staging. No database migration is required.

Each automatic window captures its upper bound once, starts with a full baseline, then overlaps its last verified bound by five minutes. It orders by the database timestamp and exact text ID, retains timestamp precision in its cursor, and covers creation-only rows in a second pass. Each invocation processes up to six 25-row pages within its time budget. A subsequent invocation resumes a pending window. The scheduler frequency determines baseline catch-up time. The repository defines a daily Vercel cron and includes an optional 15-minute trigger installer.

The `mirrorControl` action stores window cursors, watermarks and the latest automatic/manual reports in destination-scoped Script Properties. A lease covers the source read and write, and Apps Script checks the owner under a script lock before writing or saving progress. The checkpoint advances only upon exhaustion of the required group. Optional coverage has its own watermark. State starts fresh for the staging workbook. The old shared checkpoint and historical activity entries supply no verification evidence.

`mirrorUpsertRows` returns run, batch, workbook and tab identities, plus per-table input, inserted, updated, unchanged, rejected and error fields. Counts reflect verified outcomes. A rejected row may need replay after an interrupted write. On receipt loss the next verified attempt can report an already-applied write as unchanged. The monitor distinguishes a verified completion, a sample, a pending window, an error, lease contention, and unavailable status.

The IT sample and the cron force option inspect at most one nonempty page per enabled table. Manual samples never set the verified timestamp. The storage and inbox manual controls can page to exhaustion and verify a required window independently of the automatic cursor. Background writes use the same fenced writer and strict receipt, with outstanding coverage recovered by the scheduled window.

Run the offline suite with `node --test tests/mirror.test.js` from the CRM checkout. It loads the local sibling Apps Script candidate and uses in-memory source, workbook, and progress fixtures.

---

## Maintenance Rule (For Future Interns & AI Assistants)

- **Always keep documentation in sync with code:** Every future code edit **must** also update the top-of-file description comment on each modified file and update this `README.md` (Architecture Overview / Folder & File Directory) so future interns and AI assistants can immediately understand what changed and why.
