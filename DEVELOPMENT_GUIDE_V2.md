# LeadPulse — Development Guide v2.0
### Multi-bank lead analytics SaaS · Revised plan based on actual LeadSquared schema

**Product:** LeadPulse by Subix
**Stack:** React + Vite + Tailwind · Node.js + Express · Supabase (Postgres + Auth) · Gemini API
**Core model:** Admin uploads LeadSquared Excel (daily/weekly/monthly) → auto-upsert by Opportunity Id → role-free configurable dashboards

---

## 1. What changed from v1

| v1 (old plan) | v2 (this guide) |
|---|---|
| Column mapping wizard (Gemini) | Fixed schema — all 25 banks use same LeadSquared columns |
| INSERT only on upload | UPSERT by Opportunity Id — re-uploads update existing rows |
| Hard-coded role system (admin/bank_viewer/counselor) | Admin creates logins and configures access (banks + owners) per user |
| Generic stage names | Exact stage/sub-stage values from real data |
| 3 banks assumed | 25 banks supported from day one |

---

## 2. The 25 Banks (Opportunity Event Names)

```javascript
// src/constants/banks.js — use everywhere in UI dropdowns and DB filters
export const BANKS = [
  "Aditya Birla Capital",
  "AXIS Bank",
  "Bandhan Bank",
  "Cross Sell",
  "DCB",
  "Equitas Small Finance",
  "Federal Bank",
  "HDFC Bank",
  "Himalaya",
  "ICICI Bank",
  "IDFC First",
  "Indusind",
  "Jana Bank",
  "Kotak Bank",
  "Mahindra Finance",
  "Niva Bupa",
  "SBI General",
  "Short Term Program",
  "Sompo General Insurance",
  "Sundaram Finance",
  "TATA AIG",
  "Test",
  "TMB",
  "Ujjivan Bank",
  "WILP"
];

export const STAGES = [
  "Prospect",
  "Attempting to Contact",
  "Warm (Needs More Time)",
  "Cold (Heard Everything one Sided)",
  "Hot (Interested)",
  "Rejected (Not Eligible)",
  "Dropped (Not Interested)",
  "Closed Lost (Invalid Lead)",
  "L1 Schedule",
  "L1 Absent",
  "L1 Select",
  "L2 Schedule",
  "L2 Absent",
  "L2 Select",
  "Follow Up"
];

export const SUB_STAGES = [
  "RNR",
  "Switch Off / Not Reachable",
  "Disconnected the Call",
  "No Response",
  "Asked to Call Back",
  "Not Interested in Paid Program/ After pitching",
  "Language Barrier/ Poor Communication",
  "Currently Pursuing Degree",
  "Bureau Discrepancy",
  "CIBIL Issues /Invalid Documents",
  "Already in Job",
  "Did Not enquire",
  "State or Gender Issue",
  "Percentage Issues"
];
```

---

## 3. Unified Database Schema

Run this in the **Supabase SQL editor** before anything else.

```sql
-- ============================================================
-- CORE LEADS TABLE
-- Primary key: opportunity_id (LeadSquared UUID — used for upsert)
-- ============================================================
CREATE TABLE leads (
  -- Identity
  opportunity_id          TEXT PRIMARY KEY,           -- Opportunity Id (upsert key)
  prospect_id             TEXT,                       -- Prospect Id
  lead_number             INT,                        -- Lead Number (sequential)
  application_number      TEXT,                       -- AXIS2662..., AXISRL260..., etc.
  lead_name               TEXT,
  email                   TEXT,
  alternate_email         TEXT,
  phone                   TEXT,
  alternate_phone         TEXT,
  gender                  TEXT,

  -- Program / Bank
  bank_name               TEXT NOT NULL,              -- Opportunity Event Name (one of 25 banks)
  program_name            TEXT,                       -- Opportunity Name (e.g. "AXIS Young Bankers Program")
  opportunity_event_id    INT,                        -- 12001, etc.
  batch_no                TEXT,
  new_batch_no            TEXT,

  -- Counselor assignment
  owner_id                TEXT,                       -- Owner (User ID)
  owner_name              TEXT,                       -- Owner (User Name)
  owner_email             TEXT,                       -- Owner (User Email)

  -- Funnel status (THE CORE)
  status                  TEXT,                       -- Open / Lost
  stage                   TEXT,
  sub_stage               TEXT,
  comment                 TEXT,                       -- counselor's note

  -- Source / Campaign
  source_name             TEXT,                       -- Source - Name
  source_campaign         TEXT,                       -- Source - Campaign
  source_medium           TEXT,                       -- Source - Medium
  source_term             TEXT,                       -- Source - Term (geography)
  source_content          TEXT,                       -- Source - Content / Referrer Name
  nurturing_source_name   TEXT,
  nurturing_source_medium TEXT,
  secondary_source_name   TEXT,
  secondary_source_medium TEXT,
  inbound_landing_number  TEXT,

  -- Application form progress
  app_form_status         TEXT,  -- Basic Lead → Personal Details → Education Details → Preview Completed → Payment Completed
  payment_status          TEXT,  -- Paid / Not Paid
  payment_date            DATE,
  invoice_number          TEXT,
  invoice_date            DATE,
  invoice_url             TEXT,

  -- Interview pipeline
  interview_date          DATE,
  assessment_l1_status    TEXT,  -- Scheduled / Absent / Select / Reject
  interview_l2_status     TEXT,
  faculty_status          TEXT,
  interview_l3_status     TEXT,
  ticket_status           TEXT,
  cd_status               TEXT,
  cd_payment_date         DATE,
  cd_payment_status       TEXT,
  l1_status_update_date   DATE,
  l2_status_update_date   DATE,
  l3_status_update_date   DATE,
  faculty_status_update_date DATE,

  -- Calling activity
  outbound_attempts       INT DEFAULT 0,              -- No of Outbound Attempt
  outbound_missed         INT DEFAULT 0,              -- No of Outbound missed Attempt
  total_outbound_attempts INT DEFAULT 0,
  first_call_at           TIMESTAMP,
  callback_scheduled_at   TIMESTAMP,
  rnr_count               INT DEFAULT 0,

  -- Lead profile (from application form)
  date_of_birth           DATE,
  state                   TEXT,                       -- App Form Fields - State
  city                    TEXT,
  current_state           TEXT,
  ug_stream               TEXT,
  ug_percentage           NUMERIC,
  ug_university           TEXT,
  pg_stream               TEXT,
  pg_percentage           NUMERIC,
  pg_university           TEXT,
  cibil_score             INT,
  cibil_report            TEXT,
  pan_number              TEXT,
  photo_url               TEXT,

  -- Funding
  funding_status          TEXT,
  funding_options         TEXT,
  rac_visited             BOOLEAN,
  rac_name                TEXT,

  -- Documents / Onboarding
  welcome_letter_sent     BOOLEAN,
  welcome_email_sent      BOOLEAN,
  offer_letter_url        TEXT,
  video_verification      TEXT,
  ai_interview_link       TEXT,
  notes                   TEXT,

  -- AI / computed fields (added by LeadPulse, not from CSV)
  health_score            INT,
  health_reason           TEXT,
  score_updated_at        TIMESTAMP,
  is_duplicate            BOOLEAN DEFAULT FALSE,
  duplicate_of_id         TEXT REFERENCES leads(opportunity_id),

  -- Timestamps
  created_on              TIMESTAMP,                  -- from LeadSquared
  modified_on             TIMESTAMP,                  -- from LeadSquared
  lead_created_on         TIMESTAMP,
  uploaded_at             TIMESTAMP DEFAULT NOW(),    -- when WE received this row
  last_synced_at          TIMESTAMP DEFAULT NOW(),    -- last upsert timestamp

  -- Raw backup
  raw_json                JSONB                       -- full original row, never lose data
);

-- Indexes for fast filtering (you'll filter by these constantly)
CREATE INDEX idx_leads_bank       ON leads(bank_name);
CREATE INDEX idx_leads_stage      ON leads(stage);
CREATE INDEX idx_leads_owner      ON leads(owner_name);
CREATE INDEX idx_leads_status     ON leads(status);
CREATE INDEX idx_leads_payment    ON leads(payment_status);
CREATE INDEX idx_leads_created    ON leads(created_on);
CREATE INDEX idx_leads_modified   ON leads(modified_on);
CREATE INDEX idx_leads_batch      ON leads(batch_no);

-- ============================================================
-- UPLOADS LOG — track every file upload
-- ============================================================
CREATE TABLE uploads (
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
-- USER ACCESS CONFIGURATION
-- Admin creates users and sets what they can see — no hard roles
-- ============================================================
CREATE TABLE user_profiles (
  id            UUID PRIMARY KEY REFERENCES auth.users(id),
  full_name     TEXT,
  email         TEXT,
  created_by    UUID REFERENCES auth.users(id),
  created_at    TIMESTAMP DEFAULT NOW()
);

-- Which banks this user can see (empty = all banks = admin/CEO view)
CREATE TABLE user_bank_access (
  id        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id   UUID REFERENCES user_profiles(id) ON DELETE CASCADE,
  bank_name TEXT NOT NULL,
  UNIQUE(user_id, bank_name)
);

-- Which owner names this user can see (empty = all owners for their banks)
CREATE TABLE user_owner_access (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID REFERENCES user_profiles(id) ON DELETE CASCADE,
  owner_name  TEXT NOT NULL,
  UNIQUE(user_id, owner_name)
);

-- ============================================================
-- STAGE HISTORY — for time-in-stage and bottleneck reports
-- ============================================================
CREATE TABLE stage_history (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  opportunity_id TEXT REFERENCES leads(opportunity_id),
  from_stage    TEXT,
  to_stage      TEXT,
  from_sub_stage TEXT,
  to_sub_stage  TEXT,
  changed_at    TIMESTAMP DEFAULT NOW(),
  detected_on_upload UUID REFERENCES uploads(id)
);

-- ============================================================
-- FOLLOW-UPS — counselor scheduled callbacks
-- ============================================================
CREATE TABLE follow_ups (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  opportunity_id  TEXT REFERENCES leads(opportunity_id),
  scheduled_at    TIMESTAMP NOT NULL,
  note            TEXT,
  created_by      UUID REFERENCES auth.users(id),
  completed       BOOLEAN DEFAULT FALSE,
  completed_at    TIMESTAMP,
  created_at      TIMESTAMP DEFAULT NOW()
);

-- ============================================================
-- TARGETS — monthly conversion targets per bank or per owner
-- ============================================================
CREATE TABLE targets (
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
-- DIGESTS — log of daily/weekly auto-generated summaries
-- ============================================================
CREATE TABLE digests (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sent_at     TIMESTAMP DEFAULT NOW(),
  period_type TEXT,   -- 'daily' | 'weekly'
  content     TEXT,   -- full generated summary
  banks       TEXT[]  -- which banks were included
);

-- ============================================================
-- SUPABASE RPC FUNCTIONS (run in SQL editor)
-- These power the dashboard without the backend needing to build
-- complex GROUP BY queries in application code
-- ============================================================

-- Stage counts (used by funnel dashboard)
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

-- Owner scorecard (used by manager/CEO view)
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

-- Drop-off bottlenecks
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

-- Bank-wise overview (used by CEO view)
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

-- Safe read-only query runner (for NL query feature)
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
```

---

## 4. Phase 1 — Excel Upload + Auto-Upsert

**Goal:** Drag and drop the LeadSquared export (Excel or CSV) → system reads all rows → upserts by `Opportunity Id` → inserts new leads, updates changed leads, logs what changed.

### Column mapping (fixed — no wizard needed)

```javascript
// server/services/columnMap.js
// LeadSquared export columns → our DB columns
// This is FIXED based on the actual export format — no Gemini needed for mapping

export const COLUMN_MAP = {
  "Prospect Id":                          "prospect_id",
  "Lead Name":                            "lead_name",
  "Email Address":                        "email",
  "Email":                                "alternate_email",
  "Phone Number":                         "phone",
  "Alternate Phone Number":               "alternate_phone",
  "Gender":                               "gender",
  "Opportunity Id":                       "opportunity_id",
  "Opportunity Name":                     "program_name",
  "Opportunity Event Name":               "bank_name",
  "Opportunity Event":                    "opportunity_event_id",
  "Batch No":                             "batch_no",
  "New Batch No":                         "new_batch_no",
  "Application Number":                   "application_number",
  "Lead Number":                          "lead_number",
  "Owner (User Name)":                    "owner_name",
  "Owner (User Email)":                   "owner_email",
  "Owner (User ID)":                      "owner_id",
  "Status":                               "status",
  "Stage":                                "stage",
  "Sub stage":                            "sub_stage",
  "Comment":                              "comment",
  "Notes":                                "notes",
  "Source - Name":                        "source_name",
  "Source - Campaign":                    "source_campaign",
  "Source - Medium":                      "source_medium",
  "Source - Term":                        "source_term",
  "Source - Content / Referrer Name":     "source_content",
  "Nurturing set - Source Name":          "nurturing_source_name",
  "Nurturing set - Source Medium":        "nurturing_source_medium",
  "Secondary Source - Secondary Name":    "secondary_source_name",
  "Secondary Source - Secondary Medium":  "secondary_source_medium",
  "Inbound Landing Number":               "inbound_landing_number",
  "Form status - Application form status":"app_form_status",
  "Form status - Payment status":         "payment_status",
  "Payment Date":                         "payment_date",
  "Payment Receipt - Invoice Number":     "invoice_number",
  "Payment Receipt - Invoice Date":       "invoice_date",
  "Payment Receipt - File URL":           "invoice_url",
  "Form status - Interview Date":         "interview_date",
  "Form status - Assessment L1 Status":   "assessment_l1_status",
  "Form status - Interview L2 Status":    "interview_l2_status",
  "Form status - Faculty Status":         "faculty_status",
  "Form status - Interview L3 Status":    "interview_l3_status",
  "Form status - Ticket Status":          "ticket_status",
  "Form status - CD Status":              "cd_status",
  "CD Payment - CD Payment Date":         "cd_payment_date",
  "CD Payment - CD Payment Status":       "cd_payment_status",
  "Status Update Tracking - L1 Status Update Date": "l1_status_update_date",
  "Status Update Tracking - L2 Status Update Date": "l2_status_update_date",
  "Status Update Tracking - L3 Status Update Date": "l3_status_update_date",
  "Status Update Tracking - Faculty Status Update Date": "faculty_status_update_date",
  "Last Activity - No of Outbound Attempt":       "outbound_attempts",
  "Last Activity - No of Outbound missed Attempt":"outbound_missed",
  "Last Activity - Total Outbound Attempts":      "total_outbound_attempts",
  "Last Activity - First Call":                   "first_call_at",
  "Last Activity - Call Back Date and Time":      "callback_scheduled_at",
  "RNR Count":                            "rnr_count",
  "App Form Fields - Date of Birth":      "date_of_birth",
  "App Form Fields - State":              "state",
  "App Form Fields - City":               "city",
  "App Form Fields - Current State":      "current_state",
  "App Form Fields - UG Stream":          "ug_stream",
  "App Form Fields - UG Percentage/CGPA":"ug_percentage",
  "App Form Fields - UG University":      "ug_university",
  "App Form Fields - PG Stream":          "pg_stream",
  "App Form Fields - PG Percentage/CGPA":"pg_percentage",
  "App Form Fields - PG University":      "pg_university",
  "App Form Fields - Cibil Score":        "cibil_score",
  "App Form Fields - Cibil Report":       "cibil_report",
  "App Form Fields - Pan Number":         "pan_number",
  "App Form Fields - Photo":              "photo_url",
  "Funding status - Funding status":      "funding_status",
  "Funding status - Funding Options":     "funding_options",
  "Funding status - Have you visited RAC?":"rac_visited",
  "Funding status - Name of the RAC":     "rac_name",
  "ABYB Welcome Email sent":              "welcome_email_sent",
  "Video Verification - Video Verification":"video_verification",
  "Created On":                           "created_on",
  "Modified On":                          "modified_on",
  "Lead Created On":                      "lead_created_on"
};
```

### Upload + Upsert route

```javascript
// server/routes/upload.js
import express from "express";
import multer from "multer";
import * as XLSX from "xlsx";
import { supabase } from "../supabaseClient.js";
import { COLUMN_MAP } from "../services/columnMap.js";

const router = express.Router();
const upload = multer({ storage: multer.memoryStorage() });

router.post("/upload", upload.single("file"), async (req, res) => {
  const { bankName, periodType, periodLabel, uploadedBy } = req.body;

  // Parse Excel or CSV
  const workbook = XLSX.read(req.file.buffer, { type: "buffer", cellDates: true });
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  const rawRows = XLSX.utils.sheet_to_json(sheet, { defval: null });

  if (!rawRows.length) return res.status(400).json({ error: "Empty file" });

  // Map columns to DB schema
  const mappedRows = rawRows.map(row => {
    const mapped = { raw_json: row };
    for (const [excelCol, dbCol] of Object.entries(COLUMN_MAP)) {
      const val = row[excelCol];
      mapped[dbCol] = val === "" ? null : val;
    }
    // Override bank_name from the upload form if provided (safer than relying on Excel column)
    if (bankName) mapped.bank_name = bankName;
    mapped.last_synced_at = new Date().toISOString();
    return mapped;
  });

  // Filter rows that have a valid opportunity_id (skip blank rows)
  const validRows = mappedRows.filter(r => r.opportunity_id);

  // Get existing opportunity_ids from DB to diff new vs updated
  const uploadedIds = validRows.map(r => r.opportunity_id);
  const { data: existing } = await supabase
    .from("leads")
    .select("opportunity_id, stage, sub_stage")
    .in("opportunity_id", uploadedIds);

  const existingMap = new Map((existing || []).map(r => [r.opportunity_id, r]));
  const newRows = validRows.filter(r => !existingMap.has(r.opportunity_id));
  const updatedRows = validRows.filter(r => existingMap.has(r.opportunity_id));

  // Detect stage changes for stage_history
  const stageChanges = [];
  for (const row of updatedRows) {
    const prev = existingMap.get(row.opportunity_id);
    if (prev.stage !== row.stage || prev.sub_stage !== row.sub_stage) {
      stageChanges.push({
        opportunity_id: row.opportunity_id,
        from_stage: prev.stage,
        to_stage: row.stage,
        from_sub_stage: prev.sub_stage,
        to_sub_stage: row.sub_stage
      });
    }
  }

  // Upsert all rows (insert new, update existing)
  const CHUNK = 500; // Supabase limit per request
  for (let i = 0; i < validRows.length; i += CHUNK) {
    const chunk = validRows.slice(i, i + CHUNK);
    const { error } = await supabase
      .from("leads")
      .upsert(chunk, { onConflict: "opportunity_id" });
    if (error) return res.status(500).json({ error: error.message, chunk: i });
  }

  // Log stage changes
  if (stageChanges.length > 0) {
    await supabase.from("stage_history").insert(stageChanges);
  }

  // Log the upload
  const { data: uploadLog } = await supabase
    .from("uploads")
    .insert({
      bank_name: bankName,
      file_name: req.file.originalname,
      period_type: periodType,
      period_label: periodLabel,
      total_rows: validRows.length,
      new_rows: newRows.length,
      updated_rows: updatedRows.length,
      uploaded_by: uploadedBy
    })
    .select()
    .single();

  res.json({
    success: true,
    total: validRows.length,
    new: newRows.length,
    updated: updatedRows.length,
    stageChanges: stageChanges.length,
    uploadId: uploadLog?.id
  });
});

export default router;
```

### 🔹 AI Studio prompt — Phase 1

```
Build a Node.js + Express file upload endpoint using Supabase for a lead analytics system.

The endpoint POST /api/upload accepts:
- An Excel (.xlsx) or CSV file via multipart form
- bankName (text), periodType ('daily'|'weekly'|'monthly'), periodLabel (text), uploadedBy (email)

Processing steps:
1. Parse the file using the 'xlsx' (SheetJS) library with cellDates: true.
2. Map each row's columns to DB fields using the COLUMN_MAP object (provided separately —
   it maps 80+ LeadSquared column names to snake_case DB column names).
3. Filter rows that have a non-null Opportunity Id — this is the upsert key.
4. Query Supabase for existing rows with matching opportunity_ids to classify rows as
   new (opportunity_id not in DB) vs updated (already exists).
5. For updated rows, detect if the stage or sub_stage value has changed compared to the
   current DB value — if so, create a record in the stage_history table.
6. Upsert all valid rows into the leads table using supabase.from("leads").upsert(rows,
   { onConflict: "opportunity_id" }), processing in chunks of 500 rows to respect Supabase limits.
7. Insert stage change records into stage_history.
8. Log the upload in the uploads table with new_rows, updated_rows, total_rows counts.
9. Return a JSON summary: { success, total, new, updated, stageChanges, uploadId }.

Use the schema provided in Section 3 of the development guide. Handle errors gracefully —
if any chunk fails, return which chunk failed and the error message. Never crash on a
single bad row; skip rows with null opportunity_id silently.
```

---

## 5. Phase 2 — Admin Panel: User Creation & Access Config

**Goal:** Admin creates login credentials for team leads, managers, CEOs, counselors — and configures exactly which banks and owners each login can see. No hard roles — it's all configuration.

### How access works

```
Admin creates a user → assigns bank access (which of the 25 banks they can see)
                     → optionally assigns owner access (which counselors' data they can see)

Examples:
- CEO login           → no bank restrictions, no owner restrictions → sees everything
- Manager login       → banks: [AXIS Bank, HDFC Bank] → sees all counselors for those 2 banks
- Team Lead login     → banks: [AXIS Bank] → owners: [Ashwini M R, Murapala Karthik] → sees only those 2
- Counselor login     → banks: [AXIS Bank] → owners: [Ashwini M R] → sees only their own leads
```

### Admin route: create user

```javascript
// server/routes/admin.js
import { createClient } from "@supabase/supabase-js";

// Service role client — bypasses RLS, admin only
const adminClient = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

// POST /api/admin/users — create a new user with configured access
router.post("/admin/users", requireAdminToken, async (req, res) => {
  const { fullName, email, password, bankAccess = [], ownerAccess = [] } = req.body;

  // 1. Create Supabase auth user
  const { data: authUser, error: authError } = await adminClient.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: fullName }
  });
  if (authError) return res.status(400).json({ error: authError.message });

  const userId = authUser.user.id;

  // 2. Create profile row
  await adminClient.from("user_profiles").insert({
    id: userId,
    full_name: fullName,
    email,
    created_by: req.adminUserId
  });

  // 3. Insert bank access rows (empty = all banks)
  if (bankAccess.length > 0) {
    await adminClient.from("user_bank_access").insert(
      bankAccess.map(b => ({ user_id: userId, bank_name: b }))
    );
  }

  // 4. Insert owner access rows (empty = all owners within their banks)
  if (ownerAccess.length > 0) {
    await adminClient.from("user_owner_access").insert(
      ownerAccess.map(o => ({ user_id: userId, owner_name: o }))
    );
  }

  res.json({ success: true, userId, email });
});

// GET /api/admin/users — list all users and their access config
router.get("/admin/users", requireAdminToken, async (req, res) => {
  const { data: profiles } = await adminClient.from("user_profiles").select(`
    id, full_name, email, created_at,
    user_bank_access(bank_name),
    user_owner_access(owner_name)
  `);
  res.json(profiles);
});

// PATCH /api/admin/users/:id — update access config
router.patch("/admin/users/:id", requireAdminToken, async (req, res) => {
  const { bankAccess, ownerAccess } = req.body;
  const userId = req.params.id;

  // Replace bank and owner access entirely
  await adminClient.from("user_bank_access").delete().eq("user_id", userId);
  await adminClient.from("user_owner_access").delete().eq("user_id", userId);

  if (bankAccess?.length > 0) {
    await adminClient.from("user_bank_access").insert(
      bankAccess.map(b => ({ user_id: userId, bank_name: b }))
    );
  }
  if (ownerAccess?.length > 0) {
    await adminClient.from("user_owner_access").insert(
      ownerAccess.map(o => ({ user_id: userId, owner_name: o }))
    );
  }

  res.json({ success: true });
});
```

### Access scope resolver (used on EVERY data query)

```javascript
// server/services/accessScope.js
// Call this at the start of every data endpoint to get the user's allowed banks + owners
// Then inject these as WHERE clauses into every Supabase query

export async function getUserScope(userId, supabaseClient) {
  const [{ data: bankRows }, { data: ownerRows }] = await Promise.all([
    supabaseClient.from("user_bank_access").select("bank_name").eq("user_id", userId),
    supabaseClient.from("user_owner_access").select("owner_name").eq("user_id", userId)
  ]);

  return {
    banks: bankRows?.map(r => r.bank_name) || [],   // [] = all banks
    owners: ownerRows?.map(r => r.owner_name) || [] // [] = all owners
  };
}

// Apply scope to any Supabase query builder
export function applyScope(query, scope) {
  if (scope.banks.length > 0) query = query.in("bank_name", scope.banks);
  if (scope.owners.length > 0) query = query.in("owner_name", scope.owners);
  return query;
}
```

### 🔹 AI Studio prompt — Phase 2

```
Build an Admin Panel in React + Tailwind for a multi-bank lead analytics SaaS called LeadPulse.

The admin panel is accessible only to users whose auth token is verified as admin
(checked server-side via a requireAdminToken middleware).

Features:
1. User list page — shows all users (from GET /api/admin/users) with their name, email,
   assigned banks, assigned owners, and a created date. Table with Edit and Delete actions.

2. Create user modal — form with: Full Name, Email, Password (auto-generated toggle),
   Bank Access (multi-select checkboxes from a list of 25 bank names — provided as a constant),
   Owner Access (text input tags — type an owner name and press Enter to add).
   "No bank restriction" checkbox means this user sees all banks (CEO/admin).
   "No owner restriction" checkbox means this user sees all owners in their assigned banks.

3. Edit user modal — same form, pre-filled, allows changing access config (calls PATCH /api/admin/users/:id).
   Cannot change email or password from here (security — use Supabase dashboard for that).

4. Access config is described to the admin in plain English below the form:
   "This user will see: AXIS Bank, HDFC Bank · Owners: Ashwini M R, Murapala Karthik"
   or "This user will see: All banks · All owners (full access)"

5. Every data API endpoint on the backend must call getUserScope(userId) to get the user's
   allowed banks + owners, then apply those as WHERE filters to every Supabase query using
   the applyScope() helper — so access control happens server-side, not client-side.

Provide the React admin panel component, the Node.js admin routes, the getUserScope service,
and the applyScope helper.
```

---

## 6. Phase 3 — Dashboard Views

Each view is the same dashboard — different data scope based on the logged-in user's access config.
There are no separate "role" pages — the dashboard adapts to what the user can see.

### View types (auto-detected from access config)

```javascript
// src/hooks/useViewType.js
// Determines what kind of view to show based on user's scope

export function useViewType(scope) {
  if (scope.banks.length === 0 && scope.owners.length === 0)
    return "overview";       // CEO / Admin — all banks, all owners

  if (scope.banks.length > 0 && scope.owners.length === 0)
    return "bank_manager";   // Manager — specific banks, all owners within

  if (scope.banks.length > 0 && scope.owners.length > 0)
    return "team_lead";      // Team lead / counselor — specific banks + specific owners

  return "custom";
}
```

### Dashboard sections per view type

```
Overview (CEO/Admin):
├── Bank comparison cards (all 25 banks — total leads, conversion rate, RNR rate)
├── Top performing banks this week
├── Bottom performing banks (needs attention)
├── Overall funnel (stage counts across all banks)
├── Total conversions (Paid) today / this week / this month
└── Upload log (last 10 uploads across all banks)

Bank Manager view:
├── Bank selector (their assigned banks only)
├── Stage funnel for selected bank
├── Owner scorecard table (all counselors in that bank)
├── Source/campaign breakdown
├── Bottleneck report (top 5 drop-off reasons)
└── Day/week/month toggle for all metrics

Team Lead view:
├── Stage funnel filtered to their owners only
├── Per-owner breakdown (switchable tabs like the HDFC widget we built)
├── RNR leads list (their team's, needs callback)
├── Today's follow-ups for their team
└── Conversion progress vs target

Counselor view:
├── My leads today (filtered to just their name)
├── My stage breakdown
├── My follow-ups scheduled
├── My conversion count vs target
└── Priority leads (sorted by health_score)
```

### 🔹 AI Studio prompt — Phase 3

```
Build the main dashboard page for LeadPulse in React + Vite + Tailwind.

The dashboard is a single page that adapts its layout based on the logged-in user's access scope,
which comes from GET /api/me/scope returning { banks: [], owners: [] }.

Layout rules:
- Empty banks + empty owners → show "Overview" layout (all banks comparison)
- Non-empty banks + empty owners → show "Bank Manager" layout (bank-specific funnel + owner scorecards)
- Non-empty banks + non-empty owners → show "Team" layout (per-owner breakdown)

Components needed:
1. BankComparisonGrid — fetches GET /api/reports/bank-overview?from={date}&to={date}
   (returns [{ bank_name, total_leads, paid_leads, rnr_leads, conversion_rate, rnr_rate }])
   Shows each bank as a card with total, conversion%, RNR%. Color green if conversion > 10%,
   amber 5-10%, red < 5%.

2. StageFunnel — fetches GET /api/reports/stage-counts?bank={bank}&owner={owner}&from={date}&to={date}
   via Supabase RPC get_stage_counts(). Shows stage bars sized by % with color coding.

3. OwnerScorecard — fetches GET /api/reports/owner-scorecard?bank={bank}&from={date}&to={date}
   via Supabase RPC get_owner_scorecard(). Renders a sortable table: owner name, total leads,
   paid (conversion%), RNR rate, open leads.

4. BottleneckReport — fetches GET /api/reports/bottlenecks?bank={bank}&days={7|30}
   via Supabase RPC get_bottlenecks(). Ranked bar list of top drop-off sub_stage reasons.

5. DateRangeFilter — a row of quick buttons: Today / This Week / This Month / Custom Range.
   Updates all components simultaneously via shared React state (no page reload).

6. BankSelector — dropdown of the user's accessible banks (from their scope). If scope.banks
   is empty, shows all 25 banks. Selecting a bank filters all dashboard components.

Connect all components to the backend routes using fetch() with the Authorization header
(Bearer token from Supabase auth session).
```

---

## 7. Phase 4 — Calling Quality Report

**Goal:** Per-owner calling quality breakdown — not just stage counts, but how many calls were made, RNR rate, avg call attempts before converting, and counselors who haven't called new Prospect leads today.

### SQL for calling quality

```sql
-- Calling quality per owner for a given bank and date range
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
  leads_never_called BIGINT,     -- outbound_attempts = 0 and stage = Prospect
  leads_called_today BIGINT,     -- first_call_at::date = today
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
```

### 🔹 AI Studio prompt — Phase 4

```
Build a "Calling Quality Report" page in React + Tailwind for LeadPulse.

This page is available to bank managers and above (users whose scope covers at least one bank).

Fetch GET /api/reports/calling-quality?bank={bank}&from={date}&to={date}
which uses the get_calling_quality() Postgres function.

Display:
1. A table of all owners with columns: Owner Name, Total Leads, Avg Outbound Attempts,
   Avg RNR Count, Leads Never Called (red badge if > 0), Leads Called Today, Conversion Rate.
   Sort by Total Leads descending by default. Click column header to sort by that column.

2. An "Attention Required" section above the table:
   - Any owner with Leads Never Called > 10: "X has Y leads not yet contacted"
   - Any owner with avg outbound attempts < 1 for the selected period: "X has very low calling activity"
   - Any owner with RNR rate > 50%: "X has high RNR — may need a different calling time"

3. A clickable row → expand to show individual leads for that owner in the selected stage,
   fetched from GET /api/leads?bank={bank}&owner={owner}&stage=Prospect&notCalled=true

4. Export button → downloads the current table as Excel using SheetJS.

This report replaces the manual pivot table your manager creates to track calling activity.
```

---

## 8. Phase 5 — Daily / Weekly Digest (Auto-generated)

```
Gemini-powered plain English summary, sent daily at 8 AM IST via email + Slack.
Covers all banks the admin configures for the digest.
```

### 🔹 AI Studio prompt — Phase 5

```
Build a Node.js daily digest system for LeadPulse using node-cron + Gemini API.

The cron job runs daily at 8 AM IST (2:30 AM UTC):

1. For each distinct bank_name in the leads table, fetch:
   - New leads added in last 24h (created_on >= now - 1 day)
   - Current open lead count
   - Paid conversions in last 24h
   - Top 3 sub_stage bottlenecks (by count from get_bottlenecks() RPC)
   - Owner with highest and lowest conversion rate this week

2. Send all stats for all banks to Gemini API with this system prompt:
   "You are a sales operations analyst summarizing daily lead performance for a
   banking education programs team in India. Write concise, professional 2-3 sentence
   summaries per bank. Flag problems clearly. Mention which counselor needs attention
   if their conversion rate is significantly below the bank average.
   Banks to summarize: [list]
   Stats: [JSON]
   Return ONLY a JSON array: [{ bank_name, summary, alert_level: 'ok'|'attention'|'urgent' }]"

3. Format as a single digest message and send via:
   - Email: nodemailer with HTML template (bank name as heading, summary below, alert level as color)
   - Slack: webhook POST with one section block per bank (🟢/🟡/🔴 emoji based on alert_level)

4. Log the digest in the digests table.

5. Also expose POST /api/digest/trigger (admin only) to manually trigger the digest
   for testing without waiting for the cron time.

Provide the full cron job, Gemini prompt template, email HTML template, Slack payload builder,
and the database log insert.
```

---

## 9. Phase 6 — Lead Detail View + Quick Stage Update

**Goal:** Click any lead in any table → slide-over panel showing complete lead history, all fields, and quick action buttons to update stage/sub-stage and schedule callbacks.

### 🔹 AI Studio prompt — Phase 6

```
Build a Lead Detail slide-over panel in React + Tailwind for LeadPulse.

When any lead row is clicked in any table, slide in a panel from the right showing:

1. Header: Lead name, phone (tap to call: tel: link), email, bank name, batch, application number.

2. Current status section: Stage badge, Sub-stage badge, Payment status badge,
   App form status progress bar (Basic Lead → Personal Details → Education Details →
   Preview Completed → Payment Completed).

3. Quick Update section (action buttons):
   - Stage dropdown (all stages from STAGES constant)
   - Sub-stage dropdown (filtered to relevant sub-stages for selected stage)
   - Notes text field
   - "Update" button → calls PATCH /api/leads/:opportunityId with new stage/sub_stage/comment
     which updates the DB and inserts a row into stage_history.

4. Schedule Follow-up section: date-time picker + note → calls POST /api/follow-ups.

5. Lead Profile section: DOB, State, City, Gender, UG details, CIBIL score.

6. Source section: Source name, medium, campaign, term (where this lead came from).

7. Activity Timeline: fetch from stage_history for this lead → render as a vertical timeline
   showing each stage change with date, from/to stage, and any note.

8. Calling stats: Outbound attempts, RNR count, first call date, last callback scheduled.

The panel uses React portal to render above all other content. Close on Escape key or
clicking outside. All updates call the backend which applies getUserScope() to verify the
user has access to this lead before allowing updates.
```

---

## 10. Phase 7 — Supabase Auth + Login

```javascript
// src/supabaseClient.js (frontend — use ANON key only)
import { createClient } from "@supabase/supabase-js";
export const supabase = createClient(
  import.meta.env.VITE_SUPABASE_URL,
  import.meta.env.VITE_SUPABASE_ANON_KEY
);

// src/pages/Login.jsx
import { useState } from "react";
import { supabase } from "../supabaseClient";
import { useNavigate } from "react-router-dom";

export default function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const navigate = useNavigate();

  async function handleLogin() {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) return setError(error.message);
    navigate("/dashboard");
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50">
      <div className="bg-white p-8 rounded-xl shadow w-full max-w-sm">
        <h1 className="text-xl font-semibold mb-6">LeadPulse</h1>
        <input className="w-full border rounded px-3 py-2 mb-3 text-sm"
          placeholder="Email" value={email} onChange={e => setEmail(e.target.value)} />
        <input type="password" className="w-full border rounded px-3 py-2 mb-3 text-sm"
          placeholder="Password" value={password} onChange={e => setPassword(e.target.value)} />
        {error && <p className="text-red-500 text-xs mb-3">{error}</p>}
        <button onClick={handleLogin}
          className="w-full bg-gray-900 text-white py-2 rounded text-sm font-medium">
          Sign in
        </button>
      </div>
    </div>
  );
}

// src/components/AuthGuard.jsx
import { useEffect, useState } from "react";
import { Navigate } from "react-router-dom";
import { supabase } from "../supabaseClient";

export default function AuthGuard({ children }) {
  const [session, setSession] = useState(undefined);
  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => setSession(session));
  }, []);
  if (session === undefined) return null; // loading
  if (!session) return <Navigate to="/login" replace />;
  return children;
}
```

---

## 11. Enhancements (post-core build)

These all build on top of the core 7 phases.

| Enhancement | What it does | Priority |
|---|---|---|
| AI Lead Health Score | Gemini scores every open lead 0-100, counselors see priority call list | High |
| Duplicate Detection | Flags same phone across different banks on upload | High |
| Follow-up Scheduler | Counselors log next call date inside app, replaces side Excel tracker | High |
| Target & Quota Tracking | Monthly targets per owner/bank with live progress bars | Medium |
| Geographic Heatmap | India state map shaded by lead count / conversion | Medium |
| Natural Language Query | Type "How many RNR leads does AXIS have this week?" | Medium |
| Mobile PWA | Counselors update stage from phone in 2 taps | High |
| Export to Excel | One-click download of any filtered view as .xlsx | High |

Each enhancement has a full prompt in DEVELOPMENT_GUIDE v1 (Sections 9–15) — reuse those
prompts with the updated schema column names from this v2 guide.

---

## 12. Build order

| Step | Phase | Delivers |
|---|---|---|
| 1 | DB Schema (Section 3) | Foundation — run SQL in Supabase first |
| 2 | Phase 1 — Upload + Upsert | Your daily Excel upload workflow automated |
| 3 | Phase 7 — Login | Secure the app before sharing with anyone |
| 4 | Phase 2 — Admin user management | Create logins for your team |
| 5 | Phase 3 — Dashboard views | Replaces all manual pivot tables |
| 6 | Phase 4 — Calling quality report | Manager's daily review tool |
| 7 | Enhancement — Duplicate detection | Clean data from day one |
| 8 | Enhancement — Export to Excel | For client/manager reporting |
| 9 | Phase 5 — Daily digest | Proactive alerts — biggest time saver |
| 10 | Phase 6 — Lead detail + quick update | Counselors update in app, not Excel |
| 11 | Enhancement — Follow-up scheduler | Replace WhatsApp callback tracking |
| 12 | Enhancement — Health score | Priority call lists for counselors |
| 13 | Enhancement — Target tracking | Monthly performance vs quota |
| 14 | Enhancement — Mobile PWA | Counselors on phone, not desktop |
| 15 | Enhancement — NL query | Power user feature |

---

## 13. Notes for Arunkumar

- `Opportunity Id` is the spine of the entire system — it never changes in LeadSquared,
  so re-uploading the same lead updates it cleanly without duplicates.
- The `bank_name` field should ALWAYS come from `Opportunity Event Name` in the Excel, not
  typed manually — so cross-uploads from different programs auto-sort correctly.
- Keep `raw_json` on every row — LeadSquared adds new fields constantly. You'll never lose data.
- Use the Supabase service role key ONLY in your Node.js Express backend (.env). The React
  frontend uses only the anon key.
- The access config model (user_bank_access + user_owner_access tables) means you can give
  any person exactly the view they need without touching code — just update their access rows
  in the admin panel.
- Your Gemini API key from FinSense/ArogyaFit works here for health scoring and digest summaries.
