-- Controlled Legacy Ownership Migration for Canonical Cynthia Martin
-- Safe, idempotent, preserves historical originalAgent when already set.
-- Does NOT modify source Google Sheets.

UPDATE public."GMerged_Leads"
SET "agent" = 'Cynthia Martin',
    "db_updated_at" = now()
WHERE lower(trim(coalesce("agent", ''))) IN (
  'cynthia mabilin martin',
  'cynthia m. martin',
  'cynthia m martin'
);

UPDATE public."Landing_Page_Leads"
SET "agent" = 'Cynthia Martin',
    "db_updated_at" = now()
WHERE lower(trim(coalesce("agent", ''))) IN (
  'cynthia mabilin martin',
  'cynthia m. martin',
  'cynthia m martin'
);

UPDATE public."Aftersales_Tracker"
SET "agent" = 'Cynthia Martin',
    "db_updated_at" = now()
WHERE lower(trim(coalesce("agent", ''))) IN (
  'cynthia mabilin martin',
  'cynthia m. martin',
  'cynthia m martin'
);
