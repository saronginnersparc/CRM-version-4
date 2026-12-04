-- supabase_schema_parity.sql
-- Idempotent: aligns Supabase public tables with the Master CRM Google Sheet tab headers
-- (sheet 1C3sigfsBohetQv8RjgZAuwNutvqK6TQHYieIEy7imjU). Safe to re-run. Adds only; never drops or alters data.
-- Run in Supabase SQL Editor (project vrghumdniniprisqrvan).

-- ===== GMerged_Leads =====
CREATE TABLE IF NOT EXISTS public."GMerged_Leads" (_sheet_row bigint, db_created_at timestamptz DEFAULT now(), db_updated_at timestamptz DEFAULT now());
ALTER TABLE public."GMerged_Leads"
  ADD COLUMN IF NOT EXISTS "id" text,
  ADD COLUMN IF NOT EXISTS "name" text,
  ADD COLUMN IF NOT EXISTS "contact" text,
  ADD COLUMN IF NOT EXISTS "email" text,
  ADD COLUMN IF NOT EXISTS "temperature" text,
  ADD COLUMN IF NOT EXISTS "source" text,
  ADD COLUMN IF NOT EXISTS "stage" text,
  ADD COLUMN IF NOT EXISTS "budget" text,
  ADD COLUMN IF NOT EXISTS "employment" text,
  ADD COLUMN IF NOT EXISTS "financing" text,
  ADD COLUMN IF NOT EXISTS "salaryRange" text,
  ADD COLUMN IF NOT EXISTS "civilStatus" text,
  ADD COLUMN IF NOT EXISTS "location" text,
  ADD COLUMN IF NOT EXISTS "property" text,
  ADD COLUMN IF NOT EXISTS "agent" text,
  ADD COLUMN IF NOT EXISTS "lastContact" text,
  ADD COLUMN IF NOT EXISTS "notes" text,
  ADD COLUMN IF NOT EXISTS "dpPaid" text,
  ADD COLUMN IF NOT EXISTS "dpProgress" text,
  ADD COLUMN IF NOT EXISTS "createdAt" text,
  ADD COLUMN IF NOT EXISTS "created_time" text,
  ADD COLUMN IF NOT EXISTS "ad_id" text,
  ADD COLUMN IF NOT EXISTS "ad_name" text,
  ADD COLUMN IF NOT EXISTS "adset_id" text,
  ADD COLUMN IF NOT EXISTS "adset_name" text,
  ADD COLUMN IF NOT EXISTS "campaign_id" text,
  ADD COLUMN IF NOT EXISTS "campaign_name" text,
  ADD COLUMN IF NOT EXISTS "form_id" text,
  ADD COLUMN IF NOT EXISTS "form_name" text,
  ADD COLUMN IF NOT EXISTS "is_organic" text,
  ADD COLUMN IF NOT EXISTS "platform" text,
  ADD COLUMN IF NOT EXISTS "what_is_your_full_name?" text,
  ADD COLUMN IF NOT EXISTS "what_is_your_phone_number?" text,
  ADD COLUMN IF NOT EXISTS "what_is_your_email_address?" text,
  ADD COLUMN IF NOT EXISTS "what_is_your_preffered_monthly_budget???????" text,
  ADD COLUMN IF NOT EXISTS "inbox_url" text,
  ADD COLUMN IF NOT EXISTS "lead_status" text,
  ADD COLUMN IF NOT EXISTS "full_name" text,
  ADD COLUMN IF NOT EXISTS "phone_number" text,
  ADD COLUMN IF NOT EXISTS "Company Name (Chat)" text,
  ADD COLUMN IF NOT EXISTS "Job Title (Chat)" text,
  ADD COLUMN IF NOT EXISTS "Source Sheet" text,
  ADD COLUMN IF NOT EXISTS "Lead Source Page" text,
  ADD COLUMN IF NOT EXISTS "followUpDate" text,
  ADD COLUMN IF NOT EXISTS "createRequestId" text,
  ADD COLUMN IF NOT EXISTS "stageEnteredAt" text,
  ADD COLUMN IF NOT EXISTS "originalAgent" text,
  ADD COLUMN IF NOT EXISTS _sheet_row bigint,
  ADD COLUMN IF NOT EXISTS db_created_at timestamptz DEFAULT now(),
  ADD COLUMN IF NOT EXISTS db_updated_at timestamptz DEFAULT now();

-- ===== Agents =====
CREATE TABLE IF NOT EXISTS public."Agents" (_sheet_row bigint, db_created_at timestamptz DEFAULT now(), db_updated_at timestamptz DEFAULT now());
ALTER TABLE public."Agents"
  ADD COLUMN IF NOT EXISTS "name" text,
  ADD COLUMN IF NOT EXISTS "role" text,
  ADD COLUMN IF NOT EXISTS "team" text,
  ADD COLUMN IF NOT EXISTS "email" text,
  ADD COLUMN IF NOT EXISTS "contact" text,
  ADD COLUMN IF NOT EXISTS "birthDate" text,
  ADD COLUMN IF NOT EXISTS "dateJoined" text,
  ADD COLUMN IF NOT EXISTS "status" text,
  ADD COLUMN IF NOT EXISTS _sheet_row bigint,
  ADD COLUMN IF NOT EXISTS db_created_at timestamptz DEFAULT now(),
  ADD COLUMN IF NOT EXISTS db_updated_at timestamptz DEFAULT now();

-- ===== Agent_Accounts =====
CREATE TABLE IF NOT EXISTS public."Agent_Accounts" (_sheet_row bigint, db_created_at timestamptz DEFAULT now(), db_updated_at timestamptz DEFAULT now());
ALTER TABLE public."Agent_Accounts"
  ADD COLUMN IF NOT EXISTS "id" text,
  ADD COLUMN IF NOT EXISTS "name" text,
  ADD COLUMN IF NOT EXISTS "username" text,
  ADD COLUMN IF NOT EXISTS "email" text,
  ADD COLUMN IF NOT EXISTS "phone" text,
  ADD COLUMN IF NOT EXISTS "pin" text,
  ADD COLUMN IF NOT EXISTS "role" text,
  ADD COLUMN IF NOT EXISTS "status" text,
  ADD COLUMN IF NOT EXISTS "createdAt" text,
  ADD COLUMN IF NOT EXISTS _sheet_row bigint,
  ADD COLUMN IF NOT EXISTS db_created_at timestamptz DEFAULT now(),
  ADD COLUMN IF NOT EXISTS db_updated_at timestamptz DEFAULT now();

-- ===== Admin_Accounts =====
CREATE TABLE IF NOT EXISTS public."Admin_Accounts" (_sheet_row bigint, db_created_at timestamptz DEFAULT now(), db_updated_at timestamptz DEFAULT now());
ALTER TABLE public."Admin_Accounts"
  ADD COLUMN IF NOT EXISTS "id" text,
  ADD COLUMN IF NOT EXISTS "name" text,
  ADD COLUMN IF NOT EXISTS "username" text,
  ADD COLUMN IF NOT EXISTS "email" text,
  ADD COLUMN IF NOT EXISTS "phone" text,
  ADD COLUMN IF NOT EXISTS "pin" text,
  ADD COLUMN IF NOT EXISTS "role" text,
  ADD COLUMN IF NOT EXISTS "status" text,
  ADD COLUMN IF NOT EXISTS "createdAt" text,
  ADD COLUMN IF NOT EXISTS _sheet_row bigint,
  ADD COLUMN IF NOT EXISTS db_created_at timestamptz DEFAULT now(),
  ADD COLUMN IF NOT EXISTS db_updated_at timestamptz DEFAULT now();

-- ===== Project Models =====
CREATE TABLE IF NOT EXISTS public."Project Models" (_sheet_row bigint, db_created_at timestamptz DEFAULT now(), db_updated_at timestamptz DEFAULT now());
ALTER TABLE public."Project Models"
  ADD COLUMN IF NOT EXISTS "project" text,
  ADD COLUMN IF NOT EXISTS "houseModel" text,
  ADD COLUMN IF NOT EXISTS _sheet_row bigint,
  ADD COLUMN IF NOT EXISTS db_created_at timestamptz DEFAULT now(),
  ADD COLUMN IF NOT EXISTS db_updated_at timestamptz DEFAULT now();

-- ===== Support Reports =====
CREATE TABLE IF NOT EXISTS public."Support Reports" (_sheet_row bigint, db_created_at timestamptz DEFAULT now(), db_updated_at timestamptz DEFAULT now());
ALTER TABLE public."Support Reports"
  ADD COLUMN IF NOT EXISTS "Report ID" text,
  ADD COLUMN IF NOT EXISTS "Timestamp" text,
  ADD COLUMN IF NOT EXISTS "Agent / User" text,
  ADD COLUMN IF NOT EXISTS "Phone Number" text,
  ADD COLUMN IF NOT EXISTS "Email" text,
  ADD COLUMN IF NOT EXISTS "Category / Module" text,
  ADD COLUMN IF NOT EXISTS "Specific Issue" text,
  ADD COLUMN IF NOT EXISTS "Priority" text,
  ADD COLUMN IF NOT EXISTS "Description" text,
  ADD COLUMN IF NOT EXISTS "Browser & System" text,
  ADD COLUMN IF NOT EXISTS "Status" text,
  ADD COLUMN IF NOT EXISTS "Admin Notes" text,
  ADD COLUMN IF NOT EXISTS "Reporter Account" text,
  ADD COLUMN IF NOT EXISTS _sheet_row bigint,
  ADD COLUMN IF NOT EXISTS db_created_at timestamptz DEFAULT now(),
  ADD COLUMN IF NOT EXISTS db_updated_at timestamptz DEFAULT now();

-- ===== Aftersales_Tracker =====
CREATE TABLE IF NOT EXISTS public."Aftersales_Tracker" (_sheet_row bigint, db_created_at timestamptz DEFAULT now(), db_updated_at timestamptz DEFAULT now());
ALTER TABLE public."Aftersales_Tracker"
  ADD COLUMN IF NOT EXISTS "id" text,
  ADD COLUMN IF NOT EXISTS "leadId" text,
  ADD COLUMN IF NOT EXISTS "buyerName" text,
  ADD COLUMN IF NOT EXISTS "project" text,
  ADD COLUMN IF NOT EXISTS "houseModel" text,
  ADD COLUMN IF NOT EXISTS "agent" text,
  ADD COLUMN IF NOT EXISTS "clientReferenceCode" text,
  ADD COLUMN IF NOT EXISTS "currentStep" text,
  ADD COLUMN IF NOT EXISTS "step1Status" text,
  ADD COLUMN IF NOT EXISTS "step1Date" text,
  ADD COLUMN IF NOT EXISTS "step1Notes" text,
  ADD COLUMN IF NOT EXISTS "step1Files" text,
  ADD COLUMN IF NOT EXISTS "step2Status" text,
  ADD COLUMN IF NOT EXISTS "step2Date" text,
  ADD COLUMN IF NOT EXISTS "step2Notes" text,
  ADD COLUMN IF NOT EXISTS "step2Files" text,
  ADD COLUMN IF NOT EXISTS "step3Status" text,
  ADD COLUMN IF NOT EXISTS "step3Date" text,
  ADD COLUMN IF NOT EXISTS "step3Notes" text,
  ADD COLUMN IF NOT EXISTS "step3Files" text,
  ADD COLUMN IF NOT EXISTS "step4Status" text,
  ADD COLUMN IF NOT EXISTS "step4Date" text,
  ADD COLUMN IF NOT EXISTS "step4Notes" text,
  ADD COLUMN IF NOT EXISTS "step6Files" text,
  ADD COLUMN IF NOT EXISTS "folderId" text,
  ADD COLUMN IF NOT EXISTS "overallStatus" text,
  ADD COLUMN IF NOT EXISTS "step5Date" text,
  ADD COLUMN IF NOT EXISTS "folderUrl" text,
  ADD COLUMN IF NOT EXISTS "createdAt" text,
  ADD COLUMN IF NOT EXISTS "step4Files" text,
  ADD COLUMN IF NOT EXISTS "step5Status" text,
  ADD COLUMN IF NOT EXISTS "step5Notes" text,
  ADD COLUMN IF NOT EXISTS "step5Files" text,
  ADD COLUMN IF NOT EXISTS "step6Status" text,
  ADD COLUMN IF NOT EXISTS "step6Date" text,
  ADD COLUMN IF NOT EXISTS "step6Notes" text,
  ADD COLUMN IF NOT EXISTS "portalStageId" text,
  ADD COLUMN IF NOT EXISTS "portalStageLabel" text,
  ADD COLUMN IF NOT EXISTS "accountStatus" text,
  ADD COLUMN IF NOT EXISTS "buyerPortalDeleted" text,
  ADD COLUMN IF NOT EXISTS "portalSyncedAt" text,
  ADD COLUMN IF NOT EXISTS _sheet_row bigint,
  ADD COLUMN IF NOT EXISTS db_created_at timestamptz DEFAULT now(),
  ADD COLUMN IF NOT EXISTS db_updated_at timestamptz DEFAULT now();

-- ===== Aftersales-DST =====
CREATE TABLE IF NOT EXISTS public."Aftersales-DST" (_sheet_row bigint, db_created_at timestamptz DEFAULT now(), db_updated_at timestamptz DEFAULT now());
ALTER TABLE public."Aftersales-DST"
  ADD COLUMN IF NOT EXISTS "id" text,
  ADD COLUMN IF NOT EXISTS "leadId" text,
  ADD COLUMN IF NOT EXISTS "buyerName" text,
  ADD COLUMN IF NOT EXISTS "project" text,
  ADD COLUMN IF NOT EXISTS "houseModel" text,
  ADD COLUMN IF NOT EXISTS "agent" text,
  ADD COLUMN IF NOT EXISTS "clientReferenceCode" text,
  ADD COLUMN IF NOT EXISTS "currentStep" text,
  ADD COLUMN IF NOT EXISTS "step1Status" text,
  ADD COLUMN IF NOT EXISTS "step1Date" text,
  ADD COLUMN IF NOT EXISTS "step1Notes" text,
  ADD COLUMN IF NOT EXISTS "step1Files" text,
  ADD COLUMN IF NOT EXISTS "step2Status" text,
  ADD COLUMN IF NOT EXISTS "step2Date" text,
  ADD COLUMN IF NOT EXISTS "step2Notes" text,
  ADD COLUMN IF NOT EXISTS "step2Files" text,
  ADD COLUMN IF NOT EXISTS "step3Status" text,
  ADD COLUMN IF NOT EXISTS "step3Date" text,
  ADD COLUMN IF NOT EXISTS "step3Notes" text,
  ADD COLUMN IF NOT EXISTS "step3Files" text,
  ADD COLUMN IF NOT EXISTS "step4Status" text,
  ADD COLUMN IF NOT EXISTS "step4Date" text,
  ADD COLUMN IF NOT EXISTS "step4Notes" text,
  ADD COLUMN IF NOT EXISTS "step4Files" text,
  ADD COLUMN IF NOT EXISTS "step5Status" text,
  ADD COLUMN IF NOT EXISTS "step5Date" text,
  ADD COLUMN IF NOT EXISTS "step5Notes" text,
  ADD COLUMN IF NOT EXISTS "step5Files" text,
  ADD COLUMN IF NOT EXISTS "step6Status" text,
  ADD COLUMN IF NOT EXISTS "step6Date" text,
  ADD COLUMN IF NOT EXISTS "step6Notes" text,
  ADD COLUMN IF NOT EXISTS "step6Files" text,
  ADD COLUMN IF NOT EXISTS "overallStatus" text,
  ADD COLUMN IF NOT EXISTS "folderId" text,
  ADD COLUMN IF NOT EXISTS "folderUrl" text,
  ADD COLUMN IF NOT EXISTS "createdAt" text,
  ADD COLUMN IF NOT EXISTS "CANCELLED" text,
  ADD COLUMN IF NOT EXISTS "Timestamp" text,
  ADD COLUMN IF NOT EXISTS "Reservation Date" text,
  ADD COLUMN IF NOT EXISTS "Buyer's Name" text,
  ADD COLUMN IF NOT EXISTS "Unit ID" text,
  ADD COLUMN IF NOT EXISTS "Total Contract Price" text,
  ADD COLUMN IF NOT EXISTS "Project" text,
  ADD COLUMN IF NOT EXISTS "Developer" text,
  ADD COLUMN IF NOT EXISTS "Sales Agent" text,
  ADD COLUMN IF NOT EXISTS "Sales Supervisor" text,
  ADD COLUMN IF NOT EXISTS "Sales Manager" text,
  ADD COLUMN IF NOT EXISTS "Team" text,
  ADD COLUMN IF NOT EXISTS "Source" text,
  ADD COLUMN IF NOT EXISTS "Buyer's Contact Number" text,
  ADD COLUMN IF NOT EXISTS "Buyer's Email Address" text,
  ADD COLUMN IF NOT EXISTS "CANCELLED AMOUNT" text,
  ADD COLUMN IF NOT EXISTS "ACTIVE SALES AMOUNT" text,
  ADD COLUMN IF NOT EXISTS "QUARTER" text,
  ADD COLUMN IF NOT EXISTS "Total Selling Price" text,
  ADD COLUMN IF NOT EXISTS "DP Term" text,
  ADD COLUMN IF NOT EXISTS "DEV TARGET" text,
  ADD COLUMN IF NOT EXISTS "DEVELOPER LOGO" text,
  ADD COLUMN IF NOT EXISTS "PROJECT LOGO" text,
  ADD COLUMN IF NOT EXISTS "SA PICTURE" text,
  ADD COLUMN IF NOT EXISTS "SS PICTURE" text,
  ADD COLUMN IF NOT EXISTS "SM PICTURE" text,
  ADD COLUMN IF NOT EXISTS "Financing Scheme" text,
  ADD COLUMN IF NOT EXISTS "Column 29" text,
  ADD COLUMN IF NOT EXISTS "Column 28" text,
  ADD COLUMN IF NOT EXISTS "Name from Portal" text,
  ADD COLUMN IF NOT EXISTS "Monthly Sales Target" text,
  ADD COLUMN IF NOT EXISTS "EMAIL_SENT" text,
  ADD COLUMN IF NOT EXISTS "Column 30" text,
  ADD COLUMN IF NOT EXISTS "sourceYear" text,
  ADD COLUMN IF NOT EXISTS "sourceRow" text,
  ADD COLUMN IF NOT EXISTS "sourceUrl" text,
  ADD COLUMN IF NOT EXISTS "saleStatus" text,
  ADD COLUMN IF NOT EXISTS "Canonical Name" text,
  ADD COLUMN IF NOT EXISTS "Aliases" text,
  ADD COLUMN IF NOT EXISTS "agentMatchStatus" text,
  ADD COLUMN IF NOT EXISTS "originalSalesAgent" text,
  ADD COLUMN IF NOT EXISTS _sheet_row bigint,
  ADD COLUMN IF NOT EXISTS db_created_at timestamptz DEFAULT now(),
  ADD COLUMN IF NOT EXISTS db_updated_at timestamptz DEFAULT now();

-- ===== Lead_Activities =====
CREATE TABLE IF NOT EXISTS public."Lead_Activities" (_sheet_row bigint, db_created_at timestamptz DEFAULT now(), db_updated_at timestamptz DEFAULT now());
ALTER TABLE public."Lead_Activities"
  ADD COLUMN IF NOT EXISTS "id" text,
  ADD COLUMN IF NOT EXISTS "leadId" text,
  ADD COLUMN IF NOT EXISTS "type" text,
  ADD COLUMN IF NOT EXISTS "description" text,
  ADD COLUMN IF NOT EXISTS "agent" text,
  ADD COLUMN IF NOT EXISTS "createdAt" text,
  ADD COLUMN IF NOT EXISTS _sheet_row bigint,
  ADD COLUMN IF NOT EXISTS db_created_at timestamptz DEFAULT now(),
  ADD COLUMN IF NOT EXISTS db_updated_at timestamptz DEFAULT now();

-- ===== Lead_Assignment_History =====
CREATE TABLE IF NOT EXISTS public."Lead_Assignment_History" (_sheet_row bigint, db_created_at timestamptz DEFAULT now(), db_updated_at timestamptz DEFAULT now());
ALTER TABLE public."Lead_Assignment_History"
  ADD COLUMN IF NOT EXISTS "timestamp" text,
  ADD COLUMN IF NOT EXISTS "leadId" text,
  ADD COLUMN IF NOT EXISTS "leadName" text,
  ADD COLUMN IF NOT EXISTS "action" text,
  ADD COLUMN IF NOT EXISTS "previousAgent" text,
  ADD COLUMN IF NOT EXISTS "newAgent" text,
  ADD COLUMN IF NOT EXISTS "performedBy" text,
  ADD COLUMN IF NOT EXISTS "performedByEmail" text,
  ADD COLUMN IF NOT EXISTS _sheet_row bigint,
  ADD COLUMN IF NOT EXISTS db_created_at timestamptz DEFAULT now(),
  ADD COLUMN IF NOT EXISTS db_updated_at timestamptz DEFAULT now();

-- ===== Lead_Transfer_Requests =====
CREATE TABLE IF NOT EXISTS public."Lead_Transfer_Requests" (_sheet_row bigint, db_created_at timestamptz DEFAULT now(), db_updated_at timestamptz DEFAULT now());
ALTER TABLE public."Lead_Transfer_Requests"
  ADD COLUMN IF NOT EXISTS "requestId" text,
  ADD COLUMN IF NOT EXISTS "token" text,
  ADD COLUMN IF NOT EXISTS "leadId" text,
  ADD COLUMN IF NOT EXISTS "leadName" text,
  ADD COLUMN IF NOT EXISTS "fromAgent" text,
  ADD COLUMN IF NOT EXISTS "toAgent" text,
  ADD COLUMN IF NOT EXISTS "requesterEmail" text,
  ADD COLUMN IF NOT EXISTS "destinationEmail" text,
  ADD COLUMN IF NOT EXISTS "requestedAt" text,
  ADD COLUMN IF NOT EXISTS "expiresAt" text,
  ADD COLUMN IF NOT EXISTS "status" text,
  ADD COLUMN IF NOT EXISTS "decidedAt" text,
  ADD COLUMN IF NOT EXISTS "decisionByEmail" text,
  ADD COLUMN IF NOT EXISTS "decisionReason" text,
  ADD COLUMN IF NOT EXISTS "reminder5SentAt" text,
  ADD COLUMN IF NOT EXISTS "reminder10SentAt" text,
  ADD COLUMN IF NOT EXISTS "expiredNotifiedAt" text,
  ADD COLUMN IF NOT EXISTS "requesterName" text,
  ADD COLUMN IF NOT EXISTS "project" text,
  ADD COLUMN IF NOT EXISTS "houseModel" text,
  ADD COLUMN IF NOT EXISTS _sheet_row bigint,
  ADD COLUMN IF NOT EXISTS db_created_at timestamptz DEFAULT now(),
  ADD COLUMN IF NOT EXISTS db_updated_at timestamptz DEFAULT now();

-- ===== Agent_Calendar_Notes =====
CREATE TABLE IF NOT EXISTS public."Agent_Calendar_Notes" (_sheet_row bigint, db_created_at timestamptz DEFAULT now(), db_updated_at timestamptz DEFAULT now());
ALTER TABLE public."Agent_Calendar_Notes"
  ADD COLUMN IF NOT EXISTS "agentEmail" text,
  ADD COLUMN IF NOT EXISTS "date" text,
  ADD COLUMN IF NOT EXISTS "note" text,
  ADD COLUMN IF NOT EXISTS "updatedAt" text,
  ADD COLUMN IF NOT EXISTS "noteId" text,
  ADD COLUMN IF NOT EXISTS "noteTime" text,
  ADD COLUMN IF NOT EXISTS "createdAt" text,
  ADD COLUMN IF NOT EXISTS "reminderSentAt" text,
  ADD COLUMN IF NOT EXISTS "reminder24hSentAt" text,
  ADD COLUMN IF NOT EXISTS "reminder3hSentAt" text,
  ADD COLUMN IF NOT EXISTS "doneAt" text,
  ADD COLUMN IF NOT EXISTS _sheet_row bigint,
  ADD COLUMN IF NOT EXISTS db_created_at timestamptz DEFAULT now(),
  ADD COLUMN IF NOT EXISTS db_updated_at timestamptz DEFAULT now();

-- ===== Client Email Threads =====
CREATE TABLE IF NOT EXISTS public."Client Email Threads" (_sheet_row bigint, db_created_at timestamptz DEFAULT now(), db_updated_at timestamptz DEFAULT now());
ALTER TABLE public."Client Email Threads"
  ADD COLUMN IF NOT EXISTS "Lead ID" text,
  ADD COLUMN IF NOT EXISTS "Lead Name" text,
  ADD COLUMN IF NOT EXISTS "Client Email" text,
  ADD COLUMN IF NOT EXISTS "Agent Email" text,
  ADD COLUMN IF NOT EXISTS "Thread ID" text,
  ADD COLUMN IF NOT EXISTS "Subject" text,
  ADD COLUMN IF NOT EXISTS "Sent At" text,
  ADD COLUMN IF NOT EXISTS "Last Client Reply At" text,
  ADD COLUMN IF NOT EXISTS "Unread" text,
  ADD COLUMN IF NOT EXISTS _sheet_row bigint,
  ADD COLUMN IF NOT EXISTS db_created_at timestamptz DEFAULT now(),
  ADD COLUMN IF NOT EXISTS db_updated_at timestamptz DEFAULT now();

-- ===== Client Email Messages =====
CREATE TABLE IF NOT EXISTS public."Client Email Messages" (_sheet_row bigint, db_created_at timestamptz DEFAULT now(), db_updated_at timestamptz DEFAULT now());
ALTER TABLE public."Client Email Messages"
  ADD COLUMN IF NOT EXISTS "Thread ID" text,
  ADD COLUMN IF NOT EXISTS "Message ID" text,
  ADD COLUMN IF NOT EXISTS "Direction" text,
  ADD COLUMN IF NOT EXISTS "From" text,
  ADD COLUMN IF NOT EXISTS "Body" text,
  ADD COLUMN IF NOT EXISTS "Timestamp" text,
  ADD COLUMN IF NOT EXISTS _sheet_row bigint,
  ADD COLUMN IF NOT EXISTS db_created_at timestamptz DEFAULT now(),
  ADD COLUMN IF NOT EXISTS db_updated_at timestamptz DEFAULT now();

-- ===== Email Campaigns =====
CREATE TABLE IF NOT EXISTS public."Email Campaigns" (_sheet_row bigint, db_created_at timestamptz DEFAULT now(), db_updated_at timestamptz DEFAULT now());
ALTER TABLE public."Email Campaigns"
  ADD COLUMN IF NOT EXISTS "Campaign ID" text,
  ADD COLUMN IF NOT EXISTS "Created At" text,
  ADD COLUMN IF NOT EXISTS "Created By" text,
  ADD COLUMN IF NOT EXISTS "Subject" text,
  ADD COLUMN IF NOT EXISTS "Recipient Mode" text,
  ADD COLUMN IF NOT EXISTS "Recipient Value" text,
  ADD COLUMN IF NOT EXISTS "Headline" text,
  ADD COLUMN IF NOT EXISTS "Greeting" text,
  ADD COLUMN IF NOT EXISTS "Body HTML" text,
  ADD COLUMN IF NOT EXISTS "Signoff" text,
  ADD COLUMN IF NOT EXISTS "Status" text,
  ADD COLUMN IF NOT EXISTS "Scheduled For" text,
  ADD COLUMN IF NOT EXISTS "Sent At" text,
  ADD COLUMN IF NOT EXISTS "Recipient Count" text,
  ADD COLUMN IF NOT EXISTS "Success Count" text,
  ADD COLUMN IF NOT EXISTS "Failure Count" text,
  ADD COLUMN IF NOT EXISTS _sheet_row bigint,
  ADD COLUMN IF NOT EXISTS db_created_at timestamptz DEFAULT now(),
  ADD COLUMN IF NOT EXISTS db_updated_at timestamptz DEFAULT now();

-- ===== Email Send Log =====
CREATE TABLE IF NOT EXISTS public."Email Send Log" (_sheet_row bigint, db_created_at timestamptz DEFAULT now(), db_updated_at timestamptz DEFAULT now());
ALTER TABLE public."Email Send Log"
  ADD COLUMN IF NOT EXISTS "Timestamp" text,
  ADD COLUMN IF NOT EXISTS "Campaign ID" text,
  ADD COLUMN IF NOT EXISTS "Email" text,
  ADD COLUMN IF NOT EXISTS "Display Name" text,
  ADD COLUMN IF NOT EXISTS "Status" text,
  ADD COLUMN IF NOT EXISTS "Error" text,
  ADD COLUMN IF NOT EXISTS "Tracking ID" text,
  ADD COLUMN IF NOT EXISTS "Opened At" text,
  ADD COLUMN IF NOT EXISTS "Open Count" text,
  ADD COLUMN IF NOT EXISTS "Last Opened At" text,
  ADD COLUMN IF NOT EXISTS _sheet_row bigint,
  ADD COLUMN IF NOT EXISTS db_created_at timestamptz DEFAULT now(),
  ADD COLUMN IF NOT EXISTS db_updated_at timestamptz DEFAULT now();

-- ===== Email Open Log =====
CREATE TABLE IF NOT EXISTS public."Email Open Log" (_sheet_row bigint, db_created_at timestamptz DEFAULT now(), db_updated_at timestamptz DEFAULT now());
ALTER TABLE public."Email Open Log"
  ADD COLUMN IF NOT EXISTS "Timestamp" text,
  ADD COLUMN IF NOT EXISTS "Tracking ID" text,
  ADD COLUMN IF NOT EXISTS "Campaign ID" text,
  ADD COLUMN IF NOT EXISTS "Email" text,
  ADD COLUMN IF NOT EXISTS _sheet_row bigint,
  ADD COLUMN IF NOT EXISTS db_created_at timestamptz DEFAULT now(),
  ADD COLUMN IF NOT EXISTS db_updated_at timestamptz DEFAULT now();

-- ===== Page_Message_Leads =====
CREATE TABLE IF NOT EXISTS public."Page_Message_Leads" (_sheet_row bigint, db_created_at timestamptz DEFAULT now(), db_updated_at timestamptz DEFAULT now());
ALTER TABLE public."Page_Message_Leads"
  ADD COLUMN IF NOT EXISTS "id" text,
  ADD COLUMN IF NOT EXISTS "name" text,
  ADD COLUMN IF NOT EXISTS "contact" text,
  ADD COLUMN IF NOT EXISTS "email" text,
  ADD COLUMN IF NOT EXISTS "temperature" text,
  ADD COLUMN IF NOT EXISTS "source" text,
  ADD COLUMN IF NOT EXISTS "stage" text,
  ADD COLUMN IF NOT EXISTS "budget" text,
  ADD COLUMN IF NOT EXISTS "employment" text,
  ADD COLUMN IF NOT EXISTS "financing" text,
  ADD COLUMN IF NOT EXISTS "salaryRange" text,
  ADD COLUMN IF NOT EXISTS "civilStatus" text,
  ADD COLUMN IF NOT EXISTS "location" text,
  ADD COLUMN IF NOT EXISTS "property" text,
  ADD COLUMN IF NOT EXISTS "agent" text,
  ADD COLUMN IF NOT EXISTS "lastContact" text,
  ADD COLUMN IF NOT EXISTS "notes" text,
  ADD COLUMN IF NOT EXISTS "dpPaid" text,
  ADD COLUMN IF NOT EXISTS "dpProgress" text,
  ADD COLUMN IF NOT EXISTS "createdAt" text,
  ADD COLUMN IF NOT EXISTS "created_time" text,
  ADD COLUMN IF NOT EXISTS "ad_id" text,
  ADD COLUMN IF NOT EXISTS "ad_name" text,
  ADD COLUMN IF NOT EXISTS "adset_id" text,
  ADD COLUMN IF NOT EXISTS "adset_name" text,
  ADD COLUMN IF NOT EXISTS "campaign_id" text,
  ADD COLUMN IF NOT EXISTS "campaign_name" text,
  ADD COLUMN IF NOT EXISTS "form_id" text,
  ADD COLUMN IF NOT EXISTS "form_name" text,
  ADD COLUMN IF NOT EXISTS "is_organic" text,
  ADD COLUMN IF NOT EXISTS "platform" text,
  ADD COLUMN IF NOT EXISTS "what_is_your_full_name?" text,
  ADD COLUMN IF NOT EXISTS "what_is_your_phone_number?" text,
  ADD COLUMN IF NOT EXISTS "what_is_your_email_address?" text,
  ADD COLUMN IF NOT EXISTS "what_is_your_preffered_monthly_budget???????" text,
  ADD COLUMN IF NOT EXISTS "inbox_url" text,
  ADD COLUMN IF NOT EXISTS "lead_status" text,
  ADD COLUMN IF NOT EXISTS "full_name" text,
  ADD COLUMN IF NOT EXISTS "phone_number" text,
  ADD COLUMN IF NOT EXISTS "Company Name (Chat)" text,
  ADD COLUMN IF NOT EXISTS "Job Title (Chat)" text,
  ADD COLUMN IF NOT EXISTS "Source Sheet" text,
  ADD COLUMN IF NOT EXISTS "Lead Source Page" text,
  ADD COLUMN IF NOT EXISTS "followUpDate" text,
  ADD COLUMN IF NOT EXISTS "createRequestId" text,
  ADD COLUMN IF NOT EXISTS "stageEnteredAt" text,
  ADD COLUMN IF NOT EXISTS "originalAgent" text,
  ADD COLUMN IF NOT EXISTS _sheet_row bigint,
  ADD COLUMN IF NOT EXISTS db_created_at timestamptz DEFAULT now(),
  ADD COLUMN IF NOT EXISTS db_updated_at timestamptz DEFAULT now();

-- ===== Landing_Page_Leads =====
CREATE TABLE IF NOT EXISTS public."Landing_Page_Leads" (_sheet_row bigint, db_created_at timestamptz DEFAULT now(), db_updated_at timestamptz DEFAULT now());
ALTER TABLE public."Landing_Page_Leads"
  ADD COLUMN IF NOT EXISTS "id" text,
  ADD COLUMN IF NOT EXISTS "name" text,
  ADD COLUMN IF NOT EXISTS "contact" text,
  ADD COLUMN IF NOT EXISTS "email" text,
  ADD COLUMN IF NOT EXISTS "temperature" text,
  ADD COLUMN IF NOT EXISTS "source" text,
  ADD COLUMN IF NOT EXISTS "stage" text,
  ADD COLUMN IF NOT EXISTS "budget" text,
  ADD COLUMN IF NOT EXISTS "location" text,
  ADD COLUMN IF NOT EXISTS "property" text,
  ADD COLUMN IF NOT EXISTS "agent" text,
  ADD COLUMN IF NOT EXISTS "notes" text,
  ADD COLUMN IF NOT EXISTS "createdAt" text,
  ADD COLUMN IF NOT EXISTS "sourcesheet" text,
  ADD COLUMN IF NOT EXISTS "leadSourcePage" text,
  ADD COLUMN IF NOT EXISTS "createRequestId" text,
  ADD COLUMN IF NOT EXISTS "stageEnteredAt" text,
  ADD COLUMN IF NOT EXISTS "originalAgent" text,
  ADD COLUMN IF NOT EXISTS "queueStatus" text,
  ADD COLUMN IF NOT EXISTS "primaryId" text,
  ADD COLUMN IF NOT EXISTS "sourceRow" text,
  ADD COLUMN IF NOT EXISTS _sheet_row bigint,
  ADD COLUMN IF NOT EXISTS db_created_at timestamptz DEFAULT now(),
  ADD COLUMN IF NOT EXISTS db_updated_at timestamptz DEFAULT now();

-- ===== Nurture Automation =====
CREATE TABLE IF NOT EXISTS public."Nurture Automation" (_sheet_row bigint, db_created_at timestamptz DEFAULT now(), db_updated_at timestamptz DEFAULT now());
ALTER TABLE public."Nurture Automation"
  ADD COLUMN IF NOT EXISTS "Enrollment Key" text,
  ADD COLUMN IF NOT EXISTS "Lead ID" text,
  ADD COLUMN IF NOT EXISTS "Client Name" text,
  ADD COLUMN IF NOT EXISTS "Client Email" text,
  ADD COLUMN IF NOT EXISTS "Agent Email" text,
  ADD COLUMN IF NOT EXISTS "Welcome Sent At" text,
  ADD COLUMN IF NOT EXISTS "Next Email Number" text,
  ADD COLUMN IF NOT EXISTS "Next Send At" text,
  ADD COLUMN IF NOT EXISTS "Status" text,
  ADD COLUMN IF NOT EXISTS "Last Nurture Sent At" text,
  ADD COLUMN IF NOT EXISTS "Last Nurture Subject" text,
  ADD COLUMN IF NOT EXISTS "Reply Detected At" text,
  ADD COLUMN IF NOT EXISTS "Notes" text,
  ADD COLUMN IF NOT EXISTS _sheet_row bigint,
  ADD COLUMN IF NOT EXISTS db_created_at timestamptz DEFAULT now(),
  ADD COLUMN IF NOT EXISTS db_updated_at timestamptz DEFAULT now();

-- ===== Sparky Knowledge =====
CREATE TABLE IF NOT EXISTS public."Sparky Knowledge" (_sheet_row bigint, db_created_at timestamptz DEFAULT now(), db_updated_at timestamptz DEFAULT now());
ALTER TABLE public."Sparky Knowledge"
  ADD COLUMN IF NOT EXISTS "Category" text,
  ADD COLUMN IF NOT EXISTS "Question" text,
  ADD COLUMN IF NOT EXISTS "Response" text,
  ADD COLUMN IF NOT EXISTS "Role" text,
  ADD COLUMN IF NOT EXISTS _sheet_row bigint,
  ADD COLUMN IF NOT EXISTS db_created_at timestamptz DEFAULT now(),
  ADD COLUMN IF NOT EXISTS db_updated_at timestamptz DEFAULT now();

-- ===== FB_Page_Access =====
CREATE TABLE IF NOT EXISTS public."FB_Page_Access" (
  page_id text PRIMARY KEY,
  page_name text,
  assigned_agents jsonb NOT NULL DEFAULT '[]'::jsonb,
  updated_at timestamptz DEFAULT now(),
  updated_by text
);
ALTER TABLE public."FB_Page_Access" ENABLE ROW LEVEL SECURITY;
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'FB_Page_Access' AND policyname = 'service_role_all_fb_page_access'
  ) THEN
    CREATE POLICY service_role_all_fb_page_access ON public."FB_Page_Access"
      FOR ALL TO service_role USING (true) WITH CHECK (true);
  END IF;
END $$;
GRANT ALL ON TABLE public."FB_Page_Access" TO service_role;

NOTIFY pgrst, 'reload schema';
