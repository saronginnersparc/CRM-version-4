-- supabase_cleanup_inactive.sql
-- Safe preview + cleanup for Inactive records in BOTH Aftersales_Tracker and GMerged_Leads.
-- Run the SELECT previews first in Supabase SQL Editor (project vrghumdniniprisqrvan)
-- before running the DELETE statements.

-- ============================================================
-- 1. AFTERSALES_TRACKER: Preview & Delete Inactive / Unlinked
-- ============================================================
-- Condition: missing/blank clientReferenceCode OR accountStatus = 'INACTIVE' OR buyerPortalDeleted = 'true'
SELECT id, "leadId", "buyerName", project, agent, "clientReferenceCode", "portalStageLabel", "accountStatus"
FROM public."Aftersales_Tracker"
WHERE COALESCE(TRIM("clientReferenceCode"), '') = ''
   OR UPPER(COALESCE("accountStatus", '')) = 'INACTIVE'
   OR LOWER(COALESCE("buyerPortalDeleted"::text, '')) = 'true';

DELETE FROM public."Aftersales_Tracker"
WHERE COALESCE(TRIM("clientReferenceCode"), '') = ''
   OR UPPER(COALESCE("accountStatus", '')) = 'INACTIVE'
   OR LOWER(COALESCE("buyerPortalDeleted"::text, '')) = 'true';

-- ============================================================
-- 2. GMERGED_LEADS: Preview & Delete Inactive / Archived Leads
-- ============================================================
-- Condition: lead_status is 'inactive', 'archived', or 'deleted' (case-insensitive)
SELECT id, name, contact, email, stage, agent, lead_status
FROM public."GMerged_Leads"
WHERE LOWER(COALESCE(TRIM(lead_status), '')) IN ('inactive', 'archived', 'deleted');

DELETE FROM public."GMerged_Leads"
WHERE LOWER(COALESCE(TRIM(lead_status), '')) IN ('inactive', 'archived', 'deleted');
