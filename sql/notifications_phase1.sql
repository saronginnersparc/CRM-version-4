-- Phase 1 CRM Notification Center Schema
-- Apply in Supabase SQL Editor if not yet created.

CREATE TABLE IF NOT EXISTS public."Notifications" (
  id TEXT PRIMARY KEY,
  recipient_email TEXT NOT NULL,
  recipient_role TEXT NOT NULL DEFAULT 'Agent',
  type TEXT NOT NULL,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  entity_type TEXT NOT NULL DEFAULT '',
  entity_id TEXT NOT NULL DEFAULT '',
  action_target TEXT NOT NULL DEFAULT '',
  priority TEXT NOT NULL DEFAULT 'normal',
  dedupe_key TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  read_at TIMESTAMPTZ,
  seen_at TIMESTAMPTZ,
  actor_email TEXT NOT NULL DEFAULT '',
  actor_name TEXT NOT NULL DEFAULT '',
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb
);

CREATE INDEX IF NOT EXISTS idx_notifications_recipient_created
  ON public."Notifications" (recipient_email, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_notifications_recipient_unread
  ON public."Notifications" (recipient_email, read_at)
  WHERE read_at IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_notifications_dedupe_key
  ON public."Notifications" (dedupe_key)
  WHERE dedupe_key IS NOT NULL AND dedupe_key <> '';

GRANT ALL PRIVILEGES ON TABLE public."Notifications" TO service_role;
