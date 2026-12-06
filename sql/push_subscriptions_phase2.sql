-- Phase 2 PWA Web Push Subscriptions Schema
-- Run manually in Supabase SQL Editor.

CREATE TABLE IF NOT EXISTS public."Push_Subscriptions" (
  id TEXT PRIMARY KEY,
  user_email TEXT NOT NULL,
  endpoint TEXT NOT NULL UNIQUE,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  user_agent TEXT NOT NULL DEFAULT '',
  device_label TEXT NOT NULL DEFAULT '',
  permission_state TEXT NOT NULL DEFAULT 'granted',
  platform TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_used_at TIMESTAMPTZ,
  revoked_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_push_subs_user_email
  ON public."Push_Subscriptions" (user_email);

CREATE INDEX IF NOT EXISTS idx_push_subs_user_active
  ON public."Push_Subscriptions" (user_email, revoked_at)
  WHERE revoked_at IS NULL;

GRANT ALL PRIVILEGES ON TABLE public."Push_Subscriptions" TO service_role;
