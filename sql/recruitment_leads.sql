-- Dedicated Recruitment_Leads storage (separate from GMerged_Leads, Landing_Page_Leads, and Aftersales_Tracker)
CREATE TABLE IF NOT EXISTS public."Recruitment_Leads" (
  _sheet_row bigint NOT NULL,
  db_created_at timestamptz DEFAULT now(),
  db_updated_at timestamptz DEFAULT now(),
  "id" text PRIMARY KEY,
  "name" text NOT NULL,
  "email" text NOT NULL,
  "phone" text DEFAULT '',
  "assignedAgent" text NOT NULL,
  "recruitmentSource" text NOT NULL,
  "sourceSpreadsheet" text NOT NULL,
  "sourceTab" text NOT NULL,
  "sourceRow" bigint,
  "dateSubmitted" text,
  "status" text DEFAULT 'New',
  "importedAt" text,
  "createRequestId" text UNIQUE NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_recruitment_leads_agent
  ON public."Recruitment_Leads" ("assignedAgent");

CREATE INDEX IF NOT EXISTS idx_recruitment_leads_req_id
  ON public."Recruitment_Leads" ("createRequestId");
