-- Hybrid Data Architecture: Admin Dashboard Aggregation & Query Indexes
-- Safe, additive-only SQL. Does NOT delete or modify any lead rows.

-- 1. Recommended indexes for frequent GMerged_Leads filters & keyset pagination
CREATE INDEX IF NOT EXISTS idx_gmerged_leads_db_created_at_id
  ON "GMerged_Leads" (db_created_at DESC, id DESC);

CREATE INDEX IF NOT EXISTS idx_gmerged_leads_db_updated_at_id
  ON "GMerged_Leads" (db_updated_at ASC, id ASC);

CREATE INDEX IF NOT EXISTS idx_gmerged_leads_agent
  ON "GMerged_Leads" (agent);

CREATE INDEX IF NOT EXISTS idx_gmerged_leads_stage
  ON "GMerged_Leads" (stage);

CREATE INDEX IF NOT EXISTS idx_gmerged_leads_create_request_id
  ON "GMerged_Leads" ("createRequestId");

CREATE INDEX IF NOT EXISTS idx_gmerged_leads_contact
  ON "GMerged_Leads" (contact);

CREATE INDEX IF NOT EXISTS idx_gmerged_leads_email_lower
  ON "GMerged_Leads" (lower(email));

-- 2. Lightweight Admin Dashboard Aggregation RPC (returns < 5 KB JSON instead of 17,084 raw rows)
CREATE OR REPLACE FUNCTION public.crm_admin_dashboard_summary()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
AS $$
WITH active AS (
  SELECT
    id, name, contact, email, stage, temperature, budget, agent, property, source,
    lead_status, "createdAt", created_time, db_created_at
  FROM "GMerged_Leads"
  WHERE lead_status IS NULL
     OR lower(trim(lead_status)) NOT IN ('inactive', 'archived', 'deleted')
),
totals AS (
  SELECT
    count(*)::int AS total,
    coalesce(sum(nullif(regexp_replace(coalesce(budget, ''), '[^0-9.]', '', 'g'), '')::numeric), 0)::float8 AS budget,
    count(*) FILTER (WHERE agent IS NULL OR trim(agent) = '' OR lower(trim(agent)) = 'unassigned')::int AS unassigned_count
  FROM active
),
stages_agg AS (
  SELECT coalesce(jsonb_agg(jsonb_build_object('stage', st, 'count', cnt)), '[]'::jsonb) AS stages
  FROM (
    SELECT coalesce(trim(stage), '') AS st, count(*)::int AS cnt
    FROM active
    GROUP BY 1
  ) s
),
temps_agg AS (
  SELECT jsonb_build_array(
    jsonb_build_object('temperature', 'Hot',  'count', count(*) FILTER (WHERE trim(temperature) = 'Hot')::int),
    jsonb_build_object('temperature', 'Warm', 'count', count(*) FILTER (WHERE trim(temperature) = 'Warm')::int),
    jsonb_build_object('temperature', 'Cold', 'count', count(*) FILTER (WHERE trim(temperature) = 'Cold')::int)
  ) AS temperatures
  FROM active
),
recent_agg AS (
  SELECT coalesce(jsonb_agg(to_jsonb(r)), '[]'::jsonb) AS recent
  FROM (
    SELECT id, name, contact, email, stage, temperature, budget, agent, property, source,
           lead_status, "createdAt", created_time, db_created_at
    FROM active
    ORDER BY db_created_at DESC NULLS LAST, id DESC
    LIMIT 8
  ) r
),
timeline_agg AS (
  SELECT coalesce(jsonb_agg(jsonb_build_object('date', dt, 'count', cnt) ORDER BY dt), '[]'::jsonb) AS timeline
  FROM (
    SELECT left(coalesce(nullif(trim("createdAt"), ''), nullif(trim(created_time), ''), db_created_at::text), 10) AS dt,
           count(*)::int AS cnt
    FROM active
    GROUP BY 1
    HAVING left(coalesce(nullif(trim("createdAt"), ''), nullif(trim(created_time), ''), db_created_at::text), 10) ~ '^\d{4}-\d{2}-\d{2}$'
  ) t
)
SELECT jsonb_build_object(
  'total', totals.total,
  'budget', totals.budget,
  'unassignedCount', totals.unassigned_count,
  'stages', stages_agg.stages,
  'temperatures', temps_agg.temperatures,
  'recent', recent_agg.recent,
  'timeline', timeline_agg.timeline
)
FROM totals, stages_agg, temps_agg, recent_agg, timeline_agg;
$$;
