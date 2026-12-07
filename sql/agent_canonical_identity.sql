-- Canonical Agent Identity Relationship Migration
-- Safe, additive, non-destructive. Does NOT modify source Google Sheets.

ALTER TABLE public."Agent_Accounts"
  ADD COLUMN IF NOT EXISTS "agentRosterId" text;

CREATE INDEX IF NOT EXISTS idx_agent_accounts_roster_id
  ON public."Agent_Accounts" ("agentRosterId");

ALTER TABLE public."Landing_Page_Leads"
  ADD COLUMN IF NOT EXISTS "agentId" text,
  ADD COLUMN IF NOT EXISTS "originalAgentId" text;

ALTER TABLE public."GMerged_Leads"
  ADD COLUMN IF NOT EXISTS "agentId" text,
  ADD COLUMN IF NOT EXISTS "originalAgentId" text;

CREATE INDEX IF NOT EXISTS idx_gmerged_leads_agent_id
  ON public."GMerged_Leads" ("agentId");

ALTER TABLE public."Aftersales_Tracker"
  ADD COLUMN IF NOT EXISTS "agentId" text;

CREATE INDEX IF NOT EXISTS idx_aftersales_tracker_agent_id
  ON public."Aftersales_Tracker" ("agentId");
