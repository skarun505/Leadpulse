-- ============================================================
-- LeadPulse V2 — Column migration (run in Supabase SQL Editor)
-- Purely additive: brings the live `leads`/`uploads`/`digests` tables
-- up to the full column set specified in DEVELOPMENT_GUIDE_V2.md
-- Section 3. Safe to re-run (all statements are IF NOT EXISTS / OR REPLACE).
--
-- Why this is needed: the live `leads` table only has the ~30 columns
-- from the original v1 build. server/services/columnMap.js already maps
-- ~85 LeadSquared export columns to v2 field names, but server/routes/upload.js
-- silently dropped anything not in a small hardcoded whitelist because most
-- of these columns didn't exist yet. This migration adds them so uploads
-- actually persist calling activity, interview pipeline, app-form progress,
-- and lead-profile fields instead of losing them.
-- ============================================================

-- ── leads: identity / program fields ───────────────────────────
ALTER TABLE leads
  ADD COLUMN IF NOT EXISTS alternate_email  TEXT,
  ADD COLUMN IF NOT EXISTS alternate_phone  TEXT,
  ADD COLUMN IF NOT EXISTS lead_number      INT,
  ADD COLUMN IF NOT EXISTS application_number TEXT,
  ADD COLUMN IF NOT EXISTS program_name     TEXT,
  ADD COLUMN IF NOT EXISTS opportunity_event_id INT,
  ADD COLUMN IF NOT EXISTS new_batch_no     TEXT,
  ADD COLUMN IF NOT EXISTS owner_id         TEXT,
  ADD COLUMN IF NOT EXISTS comment          TEXT,
  ADD COLUMN IF NOT EXISTS notes            TEXT;

-- ── leads: source / campaign ────────────────────────────────────
ALTER TABLE leads
  ADD COLUMN IF NOT EXISTS source_name              TEXT,
  ADD COLUMN IF NOT EXISTS source_term              TEXT,
  ADD COLUMN IF NOT EXISTS source_content            TEXT,
  ADD COLUMN IF NOT EXISTS nurturing_source_name     TEXT,
  ADD COLUMN IF NOT EXISTS nurturing_source_medium   TEXT,
  ADD COLUMN IF NOT EXISTS secondary_source_name     TEXT,
  ADD COLUMN IF NOT EXISTS secondary_source_medium   TEXT,
  ADD COLUMN IF NOT EXISTS inbound_landing_number    TEXT;

-- ── leads: payment / application form progress ──────────────────
ALTER TABLE leads
  ADD COLUMN IF NOT EXISTS payment_date     DATE,
  ADD COLUMN IF NOT EXISTS invoice_number   TEXT,
  ADD COLUMN IF NOT EXISTS invoice_date     DATE,
  ADD COLUMN IF NOT EXISTS invoice_url      TEXT;

-- ── leads: interview pipeline ────────────────────────────────────
ALTER TABLE leads
  ADD COLUMN IF NOT EXISTS interview_date              DATE,
  ADD COLUMN IF NOT EXISTS assessment_l1_status         TEXT,
  ADD COLUMN IF NOT EXISTS interview_l2_status          TEXT,
  ADD COLUMN IF NOT EXISTS faculty_status                TEXT,
  ADD COLUMN IF NOT EXISTS interview_l3_status          TEXT,
  ADD COLUMN IF NOT EXISTS ticket_status                 TEXT,
  ADD COLUMN IF NOT EXISTS cd_status                     TEXT,
  ADD COLUMN IF NOT EXISTS cd_payment_date               DATE,
  ADD COLUMN IF NOT EXISTS cd_payment_status             TEXT,
  ADD COLUMN IF NOT EXISTS l1_status_update_date         DATE,
  ADD COLUMN IF NOT EXISTS l2_status_update_date         DATE,
  ADD COLUMN IF NOT EXISTS l3_status_update_date         DATE,
  ADD COLUMN IF NOT EXISTS faculty_status_update_date    DATE;

-- ── leads: calling activity ──────────────────────────────────────
ALTER TABLE leads
  ADD COLUMN IF NOT EXISTS outbound_attempts       INT DEFAULT 0,
  ADD COLUMN IF NOT EXISTS outbound_missed         INT DEFAULT 0,
  ADD COLUMN IF NOT EXISTS total_outbound_attempts INT DEFAULT 0,
  ADD COLUMN IF NOT EXISTS first_call_at           TIMESTAMP,
  ADD COLUMN IF NOT EXISTS callback_scheduled_at   TIMESTAMP,
  ADD COLUMN IF NOT EXISTS rnr_count               INT DEFAULT 0;

-- ── leads: profile (from application form) ───────────────────────
ALTER TABLE leads
  ADD COLUMN IF NOT EXISTS date_of_birth    DATE,
  ADD COLUMN IF NOT EXISTS current_state    TEXT,
  ADD COLUMN IF NOT EXISTS ug_stream        TEXT,
  ADD COLUMN IF NOT EXISTS ug_percentage    NUMERIC,
  ADD COLUMN IF NOT EXISTS ug_university    TEXT,
  ADD COLUMN IF NOT EXISTS pg_stream        TEXT,
  ADD COLUMN IF NOT EXISTS pg_percentage    NUMERIC,
  ADD COLUMN IF NOT EXISTS pg_university    TEXT,
  ADD COLUMN IF NOT EXISTS cibil_score      INT,
  ADD COLUMN IF NOT EXISTS cibil_report     TEXT,
  ADD COLUMN IF NOT EXISTS pan_number       TEXT,
  ADD COLUMN IF NOT EXISTS photo_url        TEXT;

-- ── leads: funding / onboarding ──────────────────────────────────
ALTER TABLE leads
  ADD COLUMN IF NOT EXISTS funding_status     TEXT,
  ADD COLUMN IF NOT EXISTS funding_options    TEXT,
  ADD COLUMN IF NOT EXISTS rac_visited        BOOLEAN,
  ADD COLUMN IF NOT EXISTS rac_name           TEXT,
  ADD COLUMN IF NOT EXISTS welcome_email_sent BOOLEAN,
  ADD COLUMN IF NOT EXISTS video_verification TEXT;

-- ── leads: timestamps ─────────────────────────────────────────────
ALTER TABLE leads
  ADD COLUMN IF NOT EXISTS lead_created_on TIMESTAMP,
  ADD COLUMN IF NOT EXISTS last_synced_at  TIMESTAMP DEFAULT NOW();

-- ── uploads: period tracking + row diff counts ────────────────────
-- (server/routes/upload.js already writes these; the live table was
-- missing them, which made every insert error out and silently skip
-- stage_history logging)
ALTER TABLE uploads
  ADD COLUMN IF NOT EXISTS period_type   TEXT,
  ADD COLUMN IF NOT EXISTS period_label  TEXT,
  ADD COLUMN IF NOT EXISTS total_rows    INT,
  ADD COLUMN IF NOT EXISTS new_rows      INT,
  ADD COLUMN IF NOT EXISTS updated_rows  INT;

-- ── digests: period + bank tracking ───────────────────────────────
ALTER TABLE digests
  ADD COLUMN IF NOT EXISTS period_type TEXT,
  ADD COLUMN IF NOT EXISTS banks       TEXT[];

-- ── drop stale get_stage_counts(text) overload ────────────────────
-- Leftover from an earlier version; the app only ever calls the
-- 4-argument version (p_bank, p_owner, p_date_from, p_date_to). Having
-- both risks "could not choose the best candidate function" errors.
DROP FUNCTION IF EXISTS get_stage_counts(text);

-- ── recreate get_calling_quality against the real columns ─────────
-- Previously worked around the missing outbound_attempts/rnr_count/
-- first_call_at columns by pulling them out of raw_json. Now that
-- those columns exist and uploads populate them, use them directly.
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
    ROUND(AVG(NULLIF(outbound_attempts, 0)), 1) AS avg_outbound_attempts,
    ROUND(AVG(NULLIF(rnr_count, 0)), 1) AS avg_rnr_count,
    COUNT(*) FILTER (WHERE (outbound_attempts = 0 OR outbound_attempts IS NULL)
                    AND stage = 'Prospect') AS leads_never_called,
    COUNT(*) FILTER (WHERE first_call_at::date = CURRENT_DATE) AS leads_called_today,
    ROUND(COUNT(*) FILTER (WHERE payment_status = 'Paid') * 100.0 / NULLIF(COUNT(*), 0), 1)
      AS conversion_rate
  FROM leads
  WHERE (p_bank IS NULL OR bank_name = p_bank)
    AND (p_date_from IS NULL OR created_on::date >= p_date_from)
    AND (p_date_to IS NULL OR created_on::date <= p_date_to)
  GROUP BY owner_name
  ORDER BY total_leads DESC;
$$ LANGUAGE SQL STABLE;

-- ── new indexes for the columns the calling-quality / follow-up
--    features now filter on ──────────────────────────────────────
CREATE INDEX IF NOT EXISTS idx_leads_first_call ON leads(first_call_at);
