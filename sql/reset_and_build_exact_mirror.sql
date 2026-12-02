-- ============================================================================
-- Inner SPARC CRM v4 — Exact-Mirror Supabase Schema Reset & Build
-- Target Project: vrghumdniniprisqrvan
-- Source Sheet:   1eT-gxpbOPESLgJ2eWhOp_UWKu2ZsDYdDmyd1oWKndcc
--                 (Copy of Inner SPARC CRM Database BAYAS & KAEYLA)
--
-- Excluded tabs: *_BACKUP_*, *_Backup_*, Sheet27, _GMerged_Sync,
--   _GMerged_Primary_Imports, _CRM3_Landing_Imports, Aftersales_Portal_Cache
-- ============================================================================

-- ----------------------------------------------------------------------------
-- STEP A: CLEAN RESET (Drop old tables, views, and legacy v1/v2 clutter)
-- ----------------------------------------------------------------------------
DO $$
DECLARE
  r RECORD;
BEGIN
  FOR r IN (
    SELECT table_name
    FROM information_schema.views
    WHERE table_schema = 'public'
  ) LOOP
    EXECUTE format('DROP VIEW IF EXISTS public.%I CASCADE;', r.table_name);
  END LOOP;

  FOR r IN (
    SELECT tablename
    FROM pg_tables
    WHERE schemaname = 'public'
  ) LOOP
    EXECUTE format('DROP TABLE IF EXISTS public.%I CASCADE;', r.tablename);
  END LOOP;
END $$;

DROP SCHEMA IF EXISTS staging CASCADE;

-- ----------------------------------------------------------------------------
-- STEP B: EXACT TAB & COLUMN MIRROR + PRIMARY KEYS (29 Active Tables)
-- ----------------------------------------------------------------------------

-- 1. Core Leads Tables
CREATE TABLE public."GMerged_Leads" (
  "id" TEXT NOT NULL,
  "name" TEXT,
  "contact" TEXT,
  "email" TEXT,
  "temperature" TEXT,
  "source" TEXT,
  "stage" TEXT,
  "budget" TEXT,
  "employment" TEXT,
  "financing" TEXT,
  "salaryRange" TEXT,
  "civilStatus" TEXT,
  "location" TEXT,
  "property" TEXT,
  "agent" TEXT,
  "lastContact" TEXT,
  "notes" TEXT,
  "dpPaid" TEXT,
  "dpProgress" TEXT,
  "createdAt" TEXT,
  "created_time" TEXT,
  "ad_id" TEXT,
  "ad_name" TEXT,
  "adset_id" TEXT,
  "adset_name" TEXT,
  "campaign_id" TEXT,
  "campaign_name" TEXT,
  "form_id" TEXT,
  "form_name" TEXT,
  "is_organic" TEXT,
  "platform" TEXT,
  "what_is_your_full_name?" TEXT,
  "what_is_your_phone_number?" TEXT,
  "what_is_your_email_address?" TEXT,
  "what_is_your_preffered_monthly_budget?👇👇👇" TEXT,
  "inbox_url" TEXT,
  "lead_status" TEXT,
  "full_name" TEXT,
  "phone_number" TEXT,
  "Company Name (Chat)" TEXT,
  "Job Title (Chat)" TEXT,
  "Source Sheet" TEXT,
  "Lead Source Page" TEXT,
  "followUpDate" TEXT,
  "createRequestId" TEXT,
  "stageEnteredAt" TEXT,
  "originalAgent" TEXT,
  _sheet_row BIGINT,
  db_created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  db_updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT "GMerged_Leads_pkey" PRIMARY KEY ("id")
);

CREATE TABLE public."Leads" (
  _sheet_row BIGINT NOT NULL,
  "id" TEXT,
  "name" TEXT,
  "contact" TEXT,
  "email" TEXT,
  "temperature" TEXT,
  "source" TEXT,
  "stage" TEXT,
  "budget" TEXT,
  "employment" TEXT,
  "financing" TEXT,
  "salaryRange" TEXT,
  "civilStatus" TEXT,
  "location" TEXT,
  "property" TEXT,
  "agent" TEXT,
  "lastContact" TEXT,
  "notes" TEXT,
  "dpPaid" TEXT,
  "dpProgress" TEXT,
  "createdAt" TEXT,
  "created_time" TEXT,
  "ad_id" TEXT,
  "ad_name" TEXT,
  "adset_id" TEXT,
  "adset_name" TEXT,
  "campaign_id" TEXT,
  "campaign_name" TEXT,
  "form_id" TEXT,
  "form_name" TEXT,
  "is_organic" TEXT,
  "platform" TEXT,
  "what_is_your_full_name?" TEXT,
  "what_is_your_phone_number?" TEXT,
  "what_is_your_email_address?" TEXT,
  "what_is_your_preffered_monthly_budget?👇👇👇" TEXT,
  "inbox_url" TEXT,
  "lead_status" TEXT,
  "full_name" TEXT,
  "phone_number" TEXT,
  db_created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  db_updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT "Leads_pkey" PRIMARY KEY (_sheet_row)
);

CREATE TABLE public."Page_Message_Leads" (
  _sheet_row BIGINT NOT NULL,
  "id" TEXT,
  "name" TEXT,
  "contact" TEXT,
  "email" TEXT,
  "temperature" TEXT,
  "source" TEXT,
  "stage" TEXT,
  "budget" TEXT,
  "employment" TEXT,
  "financing" TEXT,
  "salaryRange" TEXT,
  "civilStatus" TEXT,
  "location" TEXT,
  "property" TEXT,
  "agent" TEXT,
  "lastContact" TEXT,
  "notes" TEXT,
  "dpPaid" TEXT,
  "dpProgress" TEXT,
  "createdAt" TEXT,
  "created_time" TEXT,
  "ad_id" TEXT,
  "ad_name" TEXT,
  "adset_id" TEXT,
  "adset_name" TEXT,
  "campaign_id" TEXT,
  "campaign_name" TEXT,
  "form_id" TEXT,
  "form_name" TEXT,
  "is_organic" TEXT,
  "platform" TEXT,
  "what_is_your_full_name?" TEXT,
  "what_is_your_phone_number?" TEXT,
  "what_is_your_email_address?" TEXT,
  "what_is_your_preffered_monthly_budget?👇👇👇" TEXT,
  "inbox_url" TEXT,
  "lead_status" TEXT,
  "full_name" TEXT,
  "phone_number" TEXT,
  "Company Name (Chat)" TEXT,
  "Job Title (Chat)" TEXT,
  "Source Sheet" TEXT,
  "Lead Source Page" TEXT,
  "followUpDate" TEXT,
  "createRequestId" TEXT,
  db_created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  db_updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT "Page_Message_Leads_pkey" PRIMARY KEY (_sheet_row)
);

CREATE TABLE public."Chat_Leads" (
  _sheet_row BIGINT NOT NULL,
  "id" TEXT,
  "name" TEXT,
  "contact" TEXT,
  "email" TEXT,
  "full_name" TEXT,
  "phone_number" TEXT,
  "Company Name (Chat)" TEXT,
  "Job Title (Chat)" TEXT,
  "stage" TEXT,
  "agent" TEXT,
  "lastContact" TEXT,
  "source" TEXT,
  "Lead Source Page" TEXT,
  "createdAt" TEXT,
  "notes" TEXT,
  db_created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  db_updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT "Chat_Leads_pkey" PRIMARY KEY (_sheet_row)
);

CREATE TABLE public."Landing_Page_Leads" (
  _sheet_row BIGINT NOT NULL,
  "id" TEXT,
  "name" TEXT,
  "contact" TEXT,
  "email" TEXT,
  "temperature" TEXT,
  "source" TEXT,
  "stage" TEXT,
  "budget" TEXT,
  "location" TEXT,
  "property" TEXT,
  "agent" TEXT,
  "notes" TEXT,
  "createdAt" TEXT,
  "sourcesheet" TEXT,
  "leadSourcePage" TEXT,
  "createRequestId" TEXT,
  "stageEnteredAt" TEXT,
  "originalAgent" TEXT,
  "queueStatus" TEXT,
  "primaryId" TEXT,
  "sourceRow" TEXT,
  db_created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  db_updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT "Landing_Page_Leads_pkey" PRIMARY KEY (_sheet_row)
);

-- 2. Users & Agents Tables
CREATE TABLE public."Agents" (
  "email" TEXT NOT NULL,
  "name" TEXT,
  "role" TEXT,
  "team" TEXT,
  "contact" TEXT,
  "birthDate" TEXT,
  "dateJoined" TEXT,
  "status" TEXT,
  _sheet_row BIGINT,
  db_created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  db_updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT "Agents_pkey" PRIMARY KEY ("email")
);

CREATE TABLE public."Agent_Accounts" (
  "email" TEXT NOT NULL,
  "id" TEXT,
  "name" TEXT,
  "username" TEXT,
  "phone" TEXT,
  "pin" TEXT,
  "role" TEXT,
  "status" TEXT,
  "createdAt" TEXT,
  _sheet_row BIGINT,
  db_created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  db_updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT "Agent_Accounts_pkey" PRIMARY KEY ("email")
);

CREATE TABLE public."Admin_Accounts" (
  "email" TEXT NOT NULL,
  "id" TEXT,
  "name" TEXT,
  "username" TEXT,
  "phone" TEXT,
  "pin" TEXT,
  "role" TEXT,
  "status" TEXT,
  "createdAt" TEXT,
  _sheet_row BIGINT,
  db_created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  db_updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT "Admin_Accounts_pkey" PRIMARY KEY ("email")
);

CREATE TABLE public."Users" (
  _sheet_row BIGINT NOT NULL,
  "id" TEXT,
  "name" TEXT,
  "email" TEXT,
  "username" TEXT,
  "phone" TEXT,
  "role" TEXT,
  "status" TEXT,
  "createdAt" TEXT,
  db_created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  db_updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT "Users_pkey" PRIMARY KEY (_sheet_row)
);

-- 3. CRM Workflows Tables
CREATE TABLE public."Lead_Activities" (
  _sheet_row BIGINT NOT NULL,
  "id" TEXT,
  "leadId" TEXT,
  "type" TEXT,
  "description" TEXT,
  "author" TEXT,
  "createdAt" TEXT,
  db_created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  db_updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT "Lead_Activities_pkey" PRIMARY KEY (_sheet_row)
);

CREATE TABLE public."Lead_Assignment_History" (
  _sheet_row BIGINT NOT NULL,
  "timestamp" TEXT,
  "leadId" TEXT,
  "leadName" TEXT,
  "action" TEXT,
  "previousAgent" TEXT,
  "newAgent" TEXT,
  "performedBy" TEXT,
  "performedByEmail" TEXT,
  db_created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  db_updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT "Lead_Assignment_History_pkey" PRIMARY KEY (_sheet_row)
);

CREATE TABLE public."Lead_Transfer_Requests" (
  _sheet_row BIGINT NOT NULL,
  "requestId" TEXT,
  "token" TEXT,
  "leadId" TEXT,
  "leadName" TEXT,
  "fromAgent" TEXT,
  "toAgent" TEXT,
  "requesterEmail" TEXT,
  "destinationEmail" TEXT,
  "requestedAt" TEXT,
  "expiresAt" TEXT,
  "status" TEXT,
  "decidedAt" TEXT,
  "decisionByEmail" TEXT,
  "decisionReason" TEXT,
  "reminder5SentAt" TEXT,
  "reminder10SentAt" TEXT,
  "expiredNotifiedAt" TEXT,
  "requesterName" TEXT,
  "project" TEXT,
  "houseModel" TEXT,
  db_created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  db_updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT "Lead_Transfer_Requests_pkey" PRIMARY KEY (_sheet_row)
);

CREATE TABLE public."Agent_Calendar_Notes" (
  _sheet_row BIGINT NOT NULL,
  "agentEmail" TEXT,
  "date" TEXT,
  "note" TEXT,
  "updatedAt" TEXT,
  "noteId" TEXT,
  "noteTime" TEXT,
  "createdAt" TEXT,
  "reminderSentAt" TEXT,
  "reminder24hSentAt" TEXT,
  "reminder3hSentAt" TEXT,
  "doneAt" TEXT,
  db_created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  db_updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT "Agent_Calendar_Notes_pkey" PRIMARY KEY (_sheet_row)
);

CREATE TABLE public."Aftersales_Tracker" (
  "id" TEXT NOT NULL,
  "leadId" TEXT,
  "buyerName" TEXT,
  "project" TEXT,
  "houseModel" TEXT,
  "agent" TEXT,
  "clientReferenceCode" TEXT,
  "currentStep" TEXT,
  "step1Status" TEXT,
  "step1Date" TEXT,
  "step1Notes" TEXT,
  "step1Files" TEXT,
  "step2Status" TEXT,
  "step2Date" TEXT,
  "step2Notes" TEXT,
  "step2Files" TEXT,
  "step3Status" TEXT,
  "step3Date" TEXT,
  "step3Notes" TEXT,
  "step3Files" TEXT,
  "step4Status" TEXT,
  "step4Date" TEXT,
  "step4Notes" TEXT,
  "step4Files" TEXT,
  "step5Status" TEXT,
  "step5Date" TEXT,
  "step5Notes" TEXT,
  "step5Files" TEXT,
  "step6Status" TEXT,
  "step6Date" TEXT,
  "step6Notes" TEXT,
  "step6Files" TEXT,
  "overallStatus" TEXT,
  "folderId" TEXT,
  "folderUrl" TEXT,
  "createdAt" TEXT,
  "portalStageId" TEXT,
  "portalStageLabel" TEXT,
  "accountStatus" TEXT,
  "buyerPortalDeleted" TEXT,
  "portalSyncedAt" TEXT,
  _sheet_row BIGINT,
  db_created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  db_updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT "Aftersales_Tracker_pkey" PRIMARY KEY ("id")
);

CREATE TABLE public."Aftersales-DST" (
  _sheet_row BIGINT NOT NULL,
  "id" TEXT,
  "leadId" TEXT,
  "buyerName" TEXT,
  "project" TEXT,
  "houseModel" TEXT,
  "agent" TEXT,
  "clientReferenceCode" TEXT,
  "currentStep" TEXT,
  "overallStatus" TEXT,
  "createdAt" TEXT,
  db_created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  db_updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT "Aftersales-DST_pkey" PRIMARY KEY (_sheet_row)
);

CREATE TABLE public."Project Models" (
  _sheet_row BIGINT NOT NULL,
  "project" TEXT,
  "houseModel" TEXT,
  db_created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  db_updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT "Project Models_pkey" PRIMARY KEY (_sheet_row)
);

-- 4. Email & Nurture Tables
CREATE TABLE public."Email Campaigns" (
  "Campaign ID" TEXT NOT NULL,
  "Created At" TEXT,
  "Created By" TEXT,
  "Subject" TEXT,
  "Recipient Mode" TEXT,
  "Recipient Value" TEXT,
  "Headline" TEXT,
  "Greeting" TEXT,
  "Body HTML" TEXT,
  "Signoff" TEXT,
  "Status" TEXT,
  "Scheduled For" TEXT,
  "Sent At" TEXT,
  "Recipient Count" TEXT,
  "Success Count" TEXT,
  "Failure Count" TEXT,
  _sheet_row BIGINT,
  db_created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  db_updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT "Email Campaigns_pkey" PRIMARY KEY ("Campaign ID")
);

CREATE TABLE public."Email Send Log" (
  _sheet_row BIGINT NOT NULL,
  "Timestamp" TEXT,
  "Campaign ID" TEXT,
  "Email" TEXT,
  "Display Name" TEXT,
  "Status" TEXT,
  "Error" TEXT,
  "Tracking ID" TEXT,
  "Opened At" TEXT,
  "Open Count" TEXT,
  "Last Opened At" TEXT,
  db_created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  db_updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT "Email Send Log_pkey" PRIMARY KEY (_sheet_row)
);

CREATE TABLE public."Email Open Log" (
  _sheet_row BIGINT NOT NULL,
  "Timestamp" TEXT,
  "Tracking ID" TEXT,
  "Campaign ID" TEXT,
  "Email" TEXT,
  db_created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  db_updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT "Email Open Log_pkey" PRIMARY KEY (_sheet_row)
);

CREATE TABLE public."Client Email Threads" (
  "Thread ID" TEXT NOT NULL,
  "Lead ID" TEXT,
  "Lead Name" TEXT,
  "Client Email" TEXT,
  "Agent Email" TEXT,
  "Subject" TEXT,
  "Sent At" TEXT,
  "Last Client Reply At" TEXT,
  "Unread" TEXT,
  _sheet_row BIGINT,
  db_created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  db_updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT "Client Email Threads_pkey" PRIMARY KEY ("Thread ID")
);

CREATE TABLE public."Client Email Messages" (
  _sheet_row BIGINT NOT NULL,
  "Thread ID" TEXT,
  "Message ID" TEXT,
  "Direction" TEXT,
  "From" TEXT,
  "Body" TEXT,
  "Timestamp" TEXT,
  db_created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  db_updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT "Client Email Messages_pkey" PRIMARY KEY (_sheet_row)
);

CREATE TABLE public."Nurture Automation" (
  _sheet_row BIGINT NOT NULL,
  "Enrollment Key" TEXT,
  "Lead ID" TEXT,
  "Client Name" TEXT,
  "Client Email" TEXT,
  "Agent Email" TEXT,
  "Welcome Sent At" TEXT,
  "Next Email Number" TEXT,
  "Next Send At" TEXT,
  "Status" TEXT,
  "Last Nurture Sent At" TEXT,
  "Last Nurture Subject" TEXT,
  "Reply Detected At" TEXT,
  "Notes" TEXT,
  db_created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  db_updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT "Nurture Automation_pkey" PRIMARY KEY (_sheet_row)
);

CREATE TABLE public."Buyer Follow-up Log" (
  _sheet_row BIGINT NOT NULL,
  "Send Key" TEXT,
  "Project" TEXT,
  "Step" TEXT,
  "Subject" TEXT,
  "Attempted At" TEXT,
  "Status" TEXT,
  "Finished At" TEXT,
  db_created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  db_updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT "Buyer Follow-up Log_pkey" PRIMARY KEY (_sheet_row)
);

CREATE TABLE public."Buyer Follow-up Approval" (
  _sheet_row BIGINT NOT NULL,
  "Approve" TEXT,
  "Project" TEXT,
  "Source tab" TEXT,
  "Source row" TEXT,
  "Next follow-up" TEXT,
  "Review status" TEXT,
  "Review key" TEXT,
  "Lead Name" TEXT,
  "Email" TEXT,
  db_created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  db_updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT "Buyer Follow-up Approval_pkey" PRIMARY KEY (_sheet_row)
);

CREATE TABLE public."Buyer Follow-up Open Rates" (
  _sheet_row BIGINT NOT NULL,
  "Tracking ID" TEXT,
  db_created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  db_updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT "Buyer Follow-up Open Rates_pkey" PRIMARY KEY (_sheet_row)
);

-- 5. Support & Social Logs Tables
CREATE TABLE public."Support Reports" (
  _sheet_row BIGINT NOT NULL,
  "Report ID" TEXT,
  "Timestamp" TEXT,
  "Agent / User" TEXT,
  "Phone Number" TEXT,
  "Email" TEXT,
  "Category / Module" TEXT,
  "Specific Issue" TEXT,
  "Priority" TEXT,
  "Description" TEXT,
  "Browser & System" TEXT,
  "Status" TEXT,
  "Admin Notes" TEXT,
  "Reporter Account" TEXT,
  db_created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  db_updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT "Support Reports_pkey" PRIMARY KEY (_sheet_row)
);

CREATE TABLE public."Sparky Knowledge" (
  _sheet_row BIGINT NOT NULL,
  "Category" TEXT,
  "Question" TEXT,
  "Response" TEXT,
  "Role" TEXT,
  db_created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  db_updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT "Sparky Knowledge_pkey" PRIMARY KEY (_sheet_row)
);

CREATE TABLE public."Facebook_Post_Log" (
  _sheet_row BIGINT NOT NULL,
  "submission" TEXT,
  db_created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  db_updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT "Facebook_Post_Log_pkey" PRIMARY KEY (_sheet_row)
);

CREATE TABLE public."Facebook_Reply_Log" (
  _sheet_row BIGINT NOT NULL,
  "reply" TEXT,
  db_created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  db_updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT "Facebook_Reply_Log_pkey" PRIMARY KEY (_sheet_row)
);

-- ----------------------------------------------------------------------------
-- STEP C: FOREIGN KEYS (NOT VALID for legacy data compatibility) & INDEXES
-- ----------------------------------------------------------------------------

-- Foreign Keys
ALTER TABLE public."Lead_Activities"
  ADD CONSTRAINT "fk_lead_activities_lead"
  FOREIGN KEY ("leadId") REFERENCES public."GMerged_Leads"("id")
  ON UPDATE CASCADE ON DELETE SET NULL NOT VALID;

ALTER TABLE public."Lead_Assignment_History"
  ADD CONSTRAINT "fk_lead_assignment_history_lead"
  FOREIGN KEY ("leadId") REFERENCES public."GMerged_Leads"("id")
  ON UPDATE CASCADE ON DELETE SET NULL NOT VALID;

ALTER TABLE public."Lead_Transfer_Requests"
  ADD CONSTRAINT "fk_lead_transfer_requests_lead"
  FOREIGN KEY ("leadId") REFERENCES public."GMerged_Leads"("id")
  ON UPDATE CASCADE ON DELETE SET NULL NOT VALID;

ALTER TABLE public."Aftersales_Tracker"
  ADD CONSTRAINT "fk_aftersales_tracker_lead"
  FOREIGN KEY ("leadId") REFERENCES public."GMerged_Leads"("id")
  ON UPDATE CASCADE ON DELETE SET NULL NOT VALID;

ALTER TABLE public."Aftersales-DST"
  ADD CONSTRAINT "fk_aftersales_dst_lead"
  FOREIGN KEY ("leadId") REFERENCES public."GMerged_Leads"("id")
  ON UPDATE CASCADE ON DELETE SET NULL NOT VALID;

ALTER TABLE public."Client Email Threads"
  ADD CONSTRAINT "fk_client_email_threads_lead"
  FOREIGN KEY ("Lead ID") REFERENCES public."GMerged_Leads"("id")
  ON UPDATE CASCADE ON DELETE SET NULL NOT VALID;

ALTER TABLE public."Client Email Messages"
  ADD CONSTRAINT "fk_client_email_messages_thread"
  FOREIGN KEY ("Thread ID") REFERENCES public."Client Email Threads"("Thread ID")
  ON UPDATE CASCADE ON DELETE SET NULL NOT VALID;

ALTER TABLE public."Email Send Log"
  ADD CONSTRAINT "fk_email_send_log_campaign"
  FOREIGN KEY ("Campaign ID") REFERENCES public."Email Campaigns"("Campaign ID")
  ON UPDATE CASCADE ON DELETE SET NULL NOT VALID;

ALTER TABLE public."Email Open Log"
  ADD CONSTRAINT "fk_email_open_log_campaign"
  FOREIGN KEY ("Campaign ID") REFERENCES public."Email Campaigns"("Campaign ID")
  ON UPDATE CASCADE ON DELETE SET NULL NOT VALID;

ALTER TABLE public."Nurture Automation"
  ADD CONSTRAINT "fk_nurture_automation_lead"
  FOREIGN KEY ("Lead ID") REFERENCES public."GMerged_Leads"("id")
  ON UPDATE CASCADE ON DELETE SET NULL NOT VALID;

-- B-Tree Indexes on high-traffic filter/join columns
CREATE INDEX "idx_gmerged_leads_email" ON public."GMerged_Leads" ("email");
CREATE INDEX "idx_gmerged_leads_agent" ON public."GMerged_Leads" ("agent");
CREATE INDEX "idx_gmerged_leads_stage" ON public."GMerged_Leads" ("stage");
CREATE INDEX "idx_gmerged_leads_created_at" ON public."GMerged_Leads" ("createdAt");

CREATE INDEX "idx_lead_activities_lead_id" ON public."Lead_Activities" ("leadId");
CREATE INDEX "idx_lead_assignment_history_lead_id" ON public."Lead_Assignment_History" ("leadId");
CREATE INDEX "idx_lead_transfer_requests_lead_id" ON public."Lead_Transfer_Requests" ("leadId");
CREATE INDEX "idx_lead_transfer_requests_status" ON public."Lead_Transfer_Requests" ("status");

CREATE INDEX "idx_agent_calendar_notes_agent_date" ON public."Agent_Calendar_Notes" ("agentEmail", "date");

CREATE INDEX "idx_aftersales_tracker_lead_id" ON public."Aftersales_Tracker" ("leadId");
CREATE INDEX "idx_aftersales_dst_lead_id" ON public."Aftersales-DST" ("leadId");

CREATE INDEX "idx_email_campaigns_status" ON public."Email Campaigns" ("Status");
CREATE INDEX "idx_email_send_log_campaign_id" ON public."Email Send Log" ("Campaign ID");
CREATE INDEX "idx_email_send_log_email" ON public."Email Send Log" ("Email");
CREATE INDEX "idx_email_open_log_campaign_id" ON public."Email Open Log" ("Campaign ID");

CREATE INDEX "idx_client_email_threads_lead_id" ON public."Client Email Threads" ("Lead ID");
CREATE INDEX "idx_client_email_threads_client_email" ON public."Client Email Threads" ("Client Email");
CREATE INDEX "idx_client_email_threads_agent_email" ON public."Client Email Threads" ("Agent Email");
CREATE INDEX "idx_client_email_messages_thread_id" ON public."Client Email Messages" ("Thread ID");

CREATE INDEX "idx_nurture_automation_lead_id" ON public."Nurture Automation" ("Lead ID");
CREATE INDEX "idx_nurture_automation_status" ON public."Nurture Automation" ("Status");
CREATE INDEX "idx_nurture_automation_client_email" ON public."Nurture Automation" ("Client Email");

CREATE INDEX "idx_support_reports_status" ON public."Support Reports" ("Status");
CREATE INDEX "idx_support_reports_email" ON public."Support Reports" ("Email");

-- ----------------------------------------------------------------------------
-- STEP D: GRANTS FOR SUPABASE API ROLES (service_role & authenticated)
-- ----------------------------------------------------------------------------
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO authenticated;

