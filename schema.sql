-- ============================================================
-- LeadPulse V2 — Schema (run in Supabase SQL Editor)
-- Apply ADDITIONS only — do not drop existing leads table
-- Run sections in order: tables first, then indexes, then RPCs
-- ============================================================

-- ============================================================
-- USER MANAGEMENT
-- ============================================================

CREATE TABLE IF NOT EXISTS user_profiles (
  id            UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name     TEXT,
  email         TEXT,
  is_admin      BOOLEAN DEFAULT FALSE,
  created_by    UUID REFERENCES auth.users(id),
  created_at    TIMESTAMP DEFAULT NOW()
);

-- Which banks this user can see (empty = all banks = admin/CEO view)
CREATE TABLE IF NOT EXISTS user_bank_access (
  id        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id   UUID REFERENCES user_profiles(id) ON DELETE CASCADE,
  bank_name TEXT NOT NULL,
  UNIQUE(user_id, bank_name)
);

-- Which owner names this user can see (empty = all owners for their banks)
CREATE TABLE IF NOT EXISTS user_owner_access (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID REFERENCES user_profiles(id) ON DELETE CASCADE,
  owner_name  TEXT NOT NULL,
  UNIQUE(user_id, owner_name)
);

-- ============================================================
-- UPLOADS LOG
-- ============================================================

CREATE TABLE IF NOT EXISTS uploads (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  bank_name     TEXT NOT NULL,
  file_name     TEXT,
  period_type   TEXT,              -- 'daily' | 'weekly' | 'monthly'
  period_label  TEXT,              -- e.g. '2026-06-25', 'Week 26', 'June 2026'
  total_rows    INT,
  new_rows      INT,               -- inserted (new opportunity_id)
  updated_rows  INT,               -- updated (existing opportunity_id)
  uploaded_by   TEXT,              -- user email
  uploaded_at   TIMESTAMP DEFAULT NOW()
);

-- ============================================================
-- STAGE HISTORY — for time-in-stage and bottleneck reports
-- ============================================================

DROP TABLE IF EXISTS stage_history CASCADE;

CREATE TABLE IF NOT EXISTS stage_history (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  opportunity_id  TEXT REFERENCES leads(opportunity_id) ON DELETE CASCADE,
  from_stage      TEXT,
  to_stage        TEXT,
  from_sub_stage  TEXT,
  to_sub_stage    TEXT,
  changed_at      TIMESTAMP DEFAULT NOW(),
  detected_on_upload UUID REFERENCES uploads(id)
);

-- ============================================================
-- FOLLOW-UPS
-- ============================================================

DROP TABLE IF EXISTS follow_ups CASCADE;

CREATE TABLE IF NOT EXISTS follow_ups (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  opportunity_id  TEXT REFERENCES leads(opportunity_id) ON DELETE CASCADE,
  scheduled_at    TIMESTAMP NOT NULL,
  note            TEXT,
  created_by      UUID REFERENCES auth.users(id),
  completed       BOOLEAN DEFAULT FALSE,
  completed_at    TIMESTAMP,
  created_at      TIMESTAMP DEFAULT NOW()
);

-- ============================================================
-- TARGETS
-- ============================================================

CREATE TABLE IF NOT EXISTS targets (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  bank_name           TEXT NOT NULL,
  owner_name          TEXT,         -- NULL = bank-level target
  month               DATE NOT NULL, -- first day of month: 2026-06-01
  target_leads        INT,
  target_conversions  INT,
  created_at          TIMESTAMP DEFAULT NOW(),
  UNIQUE(bank_name, owner_name, month)
);

-- ============================================================
-- DIGESTS
-- ============================================================

CREATE TABLE IF NOT EXISTS digests (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sent_at     TIMESTAMP DEFAULT NOW(),
  period_type TEXT,   -- 'daily' | 'weekly'
  content     TEXT,   -- full generated summary
  banks       TEXT[]  -- which banks were included
);

-- ============================================================
-- INDEXES & CONSTRAINTS (skip if already exist)
-- ============================================================

-- Make sure opportunity_id is unique so UPSERT works
DO $$ 
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'leads_opportunity_id_key') THEN
    ALTER TABLE leads ADD CONSTRAINT leads_opportunity_id_key UNIQUE (opportunity_id);
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_leads_bank      ON leads(bank_name);
CREATE INDEX IF NOT EXISTS idx_leads_stage     ON leads(stage);
CREATE INDEX IF NOT EXISTS idx_leads_owner     ON leads(owner_name);
CREATE INDEX IF NOT EXISTS idx_leads_status    ON leads(status);
CREATE INDEX IF NOT EXISTS idx_leads_payment   ON leads(payment_status);
CREATE INDEX IF NOT EXISTS idx_leads_created   ON leads(created_on);
CREATE INDEX IF NOT EXISTS idx_leads_modified  ON leads(modified_on);
CREATE INDEX IF NOT EXISTS idx_leads_batch     ON leads(batch_no);
CREATE INDEX IF NOT EXISTS idx_sh_opp_id       ON stage_history(opportunity_id);
CREATE INDEX IF NOT EXISTS idx_followups_opp   ON follow_ups(opportunity_id);
CREATE INDEX IF NOT EXISTS idx_followups_sched ON follow_ups(scheduled_at);

-- ============================================================
-- RPC: get_stage_counts
-- ============================================================

CREATE OR REPLACE FUNCTION get_stage_counts(
  p_bank TEXT DEFAULT NULL,
  p_owner TEXT DEFAULT NULL,
  p_date_from DATE DEFAULT NULL,
  p_date_to DATE DEFAULT NULL
)
RETURNS TABLE(stage TEXT, count BIGINT, pct NUMERIC) AS $$
  WITH totals AS (
    SELECT COUNT(*) AS total FROM leads
    WHERE (p_bank IS NULL OR bank_name = p_bank)
      AND (p_owner IS NULL OR owner_name = p_owner)
      AND (p_date_from IS NULL OR created_on::date >= p_date_from)
      AND (p_date_to IS NULL OR created_on::date <= p_date_to)
  )
  SELECT
    l.stage,
    COUNT(*) AS count,
    ROUND(COUNT(*) * 100.0 / NULLIF(t.total, 0), 1) AS pct
  FROM leads l, totals t
  WHERE (p_bank IS NULL OR l.bank_name = p_bank)
    AND (p_owner IS NULL OR l.owner_name = p_owner)
    AND (p_date_from IS NULL OR l.created_on::date >= p_date_from)
    AND (p_date_to IS NULL OR l.created_on::date <= p_date_to)
  GROUP BY l.stage, t.total
  ORDER BY count DESC;
$$ LANGUAGE SQL STABLE;

-- ============================================================
-- RPC: get_owner_scorecard
-- ============================================================

CREATE OR REPLACE FUNCTION get_owner_scorecard(
  p_bank TEXT DEFAULT NULL,
  p_date_from DATE DEFAULT NULL,
  p_date_to DATE DEFAULT NULL
)
RETURNS TABLE(
  owner_name TEXT,
  total_leads BIGINT,
  open_leads BIGINT,
  lost_leads BIGINT,
  paid_leads BIGINT,
  rnr_count BIGINT,
  rnr_rate NUMERIC,
  conversion_rate NUMERIC
) AS $$
  SELECT
    owner_name,
    COUNT(*) AS total_leads,
    COUNT(*) FILTER (WHERE status = 'Open') AS open_leads,
    COUNT(*) FILTER (WHERE status = 'Lost') AS lost_leads,
    COUNT(*) FILTER (WHERE payment_status = 'Paid') AS paid_leads,
    COUNT(*) FILTER (WHERE sub_stage = 'RNR') AS rnr_count,
    ROUND(COUNT(*) FILTER (WHERE sub_stage = 'RNR') * 100.0 / NULLIF(COUNT(*), 0), 1) AS rnr_rate,
    ROUND(COUNT(*) FILTER (WHERE payment_status = 'Paid') * 100.0 / NULLIF(COUNT(*), 0), 1) AS conversion_rate
  FROM leads
  WHERE (p_bank IS NULL OR bank_name = p_bank)
    AND (p_date_from IS NULL OR created_on::date >= p_date_from)
    AND (p_date_to IS NULL OR created_on::date <= p_date_to)
  GROUP BY owner_name
  ORDER BY total_leads DESC;
$$ LANGUAGE SQL STABLE;

-- ============================================================
-- RPC: get_bottlenecks
-- ============================================================

CREATE OR REPLACE FUNCTION get_bottlenecks(
  p_bank TEXT DEFAULT NULL,
  p_days INT DEFAULT 7
)
RETURNS TABLE(sub_stage TEXT, count BIGINT, pct NUMERIC) AS $$
  WITH total AS (
    SELECT COUNT(*) AS n FROM leads
    WHERE (p_bank IS NULL OR bank_name = p_bank)
      AND modified_on >= NOW() - (p_days || ' days')::interval
      AND sub_stage IS NOT NULL AND sub_stage != ''
  )
  SELECT
    l.sub_stage,
    COUNT(*) AS count,
    ROUND(COUNT(*) * 100.0 / NULLIF(t.n, 0), 1) AS pct
  FROM leads l, total t
  WHERE (p_bank IS NULL OR l.bank_name = p_bank)
    AND l.modified_on >= NOW() - (p_days || ' days')::interval
    AND l.sub_stage IS NOT NULL AND l.sub_stage != ''
  GROUP BY l.sub_stage, t.n
  ORDER BY count DESC
  LIMIT 10;
$$ LANGUAGE SQL STABLE;

-- ============================================================
-- RPC: get_bank_overview
-- ============================================================

CREATE OR REPLACE FUNCTION get_bank_overview(
  p_date_from DATE DEFAULT NULL,
  p_date_to DATE DEFAULT NULL
)
RETURNS TABLE(
  bank_name TEXT,
  total_leads BIGINT,
  open_leads BIGINT,
  paid_leads BIGINT,
  rnr_leads BIGINT,
  conversion_rate NUMERIC,
  rnr_rate NUMERIC
) AS $$
  SELECT
    bank_name,
    COUNT(*) AS total_leads,
    COUNT(*) FILTER (WHERE status = 'Open') AS open_leads,
    COUNT(*) FILTER (WHERE payment_status = 'Paid') AS paid_leads,
    COUNT(*) FILTER (WHERE sub_stage = 'RNR') AS rnr_leads,
    ROUND(COUNT(*) FILTER (WHERE payment_status = 'Paid') * 100.0 / NULLIF(COUNT(*), 0), 1) AS conversion_rate,
    ROUND(COUNT(*) FILTER (WHERE sub_stage = 'RNR') * 100.0 / NULLIF(COUNT(*), 0), 1) AS rnr_rate
  FROM leads
  WHERE (p_date_from IS NULL OR created_on::date >= p_date_from)
    AND (p_date_to IS NULL OR created_on::date <= p_date_to)
  GROUP BY bank_name
  ORDER BY total_leads DESC;
$$ LANGUAGE SQL STABLE;

-- ============================================================
-- RPC: get_calling_quality
-- ============================================================

CREATE OR REPLACE FUNCTION get_calling_quality(
  p_bank TEXT DEFAULT NULL,
  p_date_from DATE DEFAULT NULL,
  p_date_to DATE DEFAULT NULL
)
RETURNS TABLE(
  owner_name TEXT,
  total_leads BIGINT,
  avg_outbound_attempts NUMERIC,
  avg_rnr_count NUMERIC,
  leads_never_called BIGINT,
  leads_called_today BIGINT,
  conversion_rate NUMERIC
) AS $$
  SELECT
    owner_name,
    COUNT(*) AS total_leads,
    ROUND(AVG(NULLIF(CAST(raw_json->>'Last Activity - No of Outbound Attempt' AS NUMERIC), 0)), 1) AS avg_outbound_attempts,
    ROUND(AVG(NULLIF(CAST(raw_json->>'RNR Count' AS NUMERIC), 0)), 1) AS avg_rnr_count,
    COUNT(*) FILTER (WHERE (raw_json->>'Last Activity - No of Outbound Attempt' IS NULL OR CAST(raw_json->>'Last Activity - No of Outbound Attempt' AS NUMERIC) = 0)
                    AND stage = 'Prospect') AS leads_never_called,
    COUNT(*) FILTER (WHERE (raw_json->>'Last Activity - First Call') IS NOT NULL AND CAST(raw_json->>'Last Activity - First Call' AS TIMESTAMP)::date = CURRENT_DATE) AS leads_called_today,
    ROUND(COUNT(*) FILTER (WHERE payment_status = 'Paid') * 100.0 / NULLIF(COUNT(*), 0), 1)
      AS conversion_rate
  FROM leads
  WHERE (p_bank IS NULL OR bank_name = p_bank)
    AND (p_date_from IS NULL OR created_on::date >= p_date_from)
    AND (p_date_to IS NULL OR created_on::date <= p_date_to)
  GROUP BY owner_name
  ORDER BY total_leads DESC;
$$ LANGUAGE SQL STABLE;

-- ============================================================
-- RPC: run_readonly_query (NL Query feature)
-- ============================================================

CREATE OR REPLACE FUNCTION run_readonly_query(query_text TEXT)
RETURNS JSONB AS $$
DECLARE result JSONB;
BEGIN
  IF lower(query_text) ~ '^\s*(insert|update|delete|drop|alter|truncate|create)' THEN
    RAISE EXCEPTION 'Only SELECT queries are allowed';
  END IF;
  EXECUTE 'SELECT jsonb_agg(row_to_json(t)) FROM (' || query_text || ') t' INTO result;
  RETURN COALESCE(result, '[]'::jsonb);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ============================================================
-- ADMIN BOOTSTRAP FUNCTION
-- Creates or updates the admin profile for the first admin user
-- Call this after creating the admin user in Supabase Auth
-- Usage: SELECT bootstrap_admin('admin@example.com');
-- ============================================================

CREATE OR REPLACE FUNCTION bootstrap_admin(p_email TEXT)
RETURNS TEXT AS $$
DECLARE
  v_user_id UUID;
BEGIN
  -- Find the auth user by email
  SELECT id INTO v_user_id
  FROM auth.users
  WHERE email = p_email
  LIMIT 1;

  IF v_user_id IS NULL THEN
    RETURN 'ERROR: No auth user found with email ' || p_email;
  END IF;

  -- Upsert profile with is_admin = true
  INSERT INTO user_profiles (id, full_name, email, is_admin)
  VALUES (v_user_id, 'Admin', p_email, TRUE)
  ON CONFLICT (id) DO UPDATE SET is_admin = TRUE, email = p_email;

  RETURN 'SUCCESS: Admin profile set for ' || p_email;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
