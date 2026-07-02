# Lead Analytics SaaS — Development Guide
### Build plan for Google AI Studio (Antigravity) + Cursor/Windsurf — using Supabase

**Project:** Multi-bank lead reporting & funnel analytics tool (replaces manual LeadSquared CSV + Excel pivot workflow)
**Owner:** Arunkumar Sathishkumar / Subix
**Stack:** React + Vite + Tailwind (frontend) · Node.js + Express (backend) · Supabase (Postgres DB + Auth + Row Level Security) · Gemini API (smart column mapping)

---

## 1. How to use this guide

Each phase below has:
1. A **goal** — what this phase delivers
2. A **schema/code block** — paste-ready starting code
3. An **AI Studio prompt** — paste this directly into Google AI Studio (Antigravity) or Cursor to generate/scaffold that phase

Build phases in order. Each phase is independently usable — don't wait for the full app before testing.

---

## 2. Unified Database Schema (build this first, every phase depends on it)

```sql
-- core leads table — every bank's CSV maps into this one table
CREATE TABLE leads (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  bank_name TEXT NOT NULL,              -- 'Mahindra Finance', 'AXIS', etc.
  batch_no TEXT,                        -- 'Batch 09', 'Batch 62'
  prospect_id TEXT,                     -- original CRM prospect id
  opportunity_id TEXT,
  lead_name TEXT,
  email TEXT,
  phone TEXT,
  owner_name TEXT,
  owner_email TEXT,
  status TEXT,                          -- Open / Lost
  stage TEXT,                           -- Prospect / Attempting to Contact / Warm / Cold / Rejected / Dropped / Hot
  sub_stage TEXT,                       -- RNR / Switch Off / Asked to Call Back / etc.
  source_medium TEXT,
  source_campaign TEXT,
  state TEXT,
  city TEXT,
  gender TEXT,
  payment_status TEXT,                  -- Paid / Not Paid
  application_form_status TEXT,
  created_on TIMESTAMP,
  modified_on TIMESTAMP,
  raw_json JSONB,                       -- full original row, for fields not yet mapped
  uploaded_at TIMESTAMP DEFAULT now()
);

CREATE INDEX idx_leads_bank ON leads(bank_name);
CREATE INDEX idx_leads_stage ON leads(stage);
CREATE INDEX idx_leads_owner ON leads(owner_name);
CREATE INDEX idx_leads_created ON leads(created_on);

-- tracks each CSV upload, and the column mapping used
CREATE TABLE uploads (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  bank_name TEXT NOT NULL,
  file_name TEXT,
  row_count INT,
  column_mapping JSONB,                 -- { "Lead Name": "lead_name", "Stage": "stage", ... }
  uploaded_by TEXT,
  uploaded_at TIMESTAMP DEFAULT now()
);

-- stage transition log — powers the bottleneck / time-in-stage report
CREATE TABLE stage_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_id UUID REFERENCES leads(id),
  from_stage TEXT,
  to_stage TEXT,
  changed_at TIMESTAMP DEFAULT now()
);
```

---

## 3. Phase 1 — CSV Upload + Column Mapping Wizard

**Goal:** Drag-and-drop any bank's CSV, auto-suggest column mapping (using Gemini), let user confirm, then insert into `leads`.

### Backend mapping helper (Node.js)

```javascript
// server/services/mapColumns.js
import { GoogleGenerativeAI } from "@google/generative-ai";

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);

const TARGET_FIELDS = [
  "lead_name", "email", "phone", "owner_name", "owner_email",
  "status", "stage", "sub_stage", "source_medium", "source_campaign",
  "state", "city", "gender", "payment_status",
  "application_form_status", "created_on", "modified_on", "batch_no"
];

export async function suggestColumnMapping(csvHeaders) {
  const model = genAI.getGenerativeModel({ model: "gemini-2.0-flash" });

  const prompt = `
You are mapping a CRM export's CSV column headers to a fixed target schema.
Target fields: ${TARGET_FIELDS.join(", ")}

CSV headers:
${csvHeaders.join("\n")}

Return ONLY a JSON object mapping each CSV header to the best matching target field,
or null if there's no good match. No explanation, no markdown formatting.
`;

  const result = await model.generateContent(prompt);
  const text = result.response.text().replace(/```json|```/g, "").trim();
  return JSON.parse(text);
}
```

### CSV import route

```javascript
// server/routes/upload.js
import express from "express";
import multer from "multer";
import { parse } from "csv-parse/sync";
import { suggestColumnMapping } from "../services/mapColumns.js";
import { supabase } from "../supabaseClient.js";

const router = express.Router();
const upload = multer({ storage: multer.memoryStorage() });

// step 1: upload file, get suggested mapping back for user to confirm
router.post("/upload/preview", upload.single("file"), async (req, res) => {
  const csvText = req.file.buffer.toString("utf-8");
  const records = parse(csvText, { columns: true, skip_empty_lines: true, bom: true });
  const headers = Object.keys(records[0]);
  const mapping = await suggestColumnMapping(headers);
  res.json({ headers, mapping, sampleRows: records.slice(0, 5), totalRows: records.length });
});

// step 2: user confirms mapping, bulk insert into Supabase
router.post("/upload/confirm", upload.single("file"), async (req, res) => {
  const { bankName, batchNo, mapping } = JSON.parse(req.body.meta);
  const csvText = req.file.buffer.toString("utf-8");
  const records = parse(csvText, { columns: true, skip_empty_lines: true, bom: true });

  const rowsToInsert = records.map((row) => {
    const mapped = { bank_name: bankName, raw_json: row };
    for (const [csvCol, targetField] of Object.entries(mapping)) {
      if (targetField) mapped[targetField] = row[csvCol] || null;
    }
    if (batchNo) mapped.batch_no = batchNo;
    return mapped;
  });

  const { data, error } = await supabase.from("leads").insert(rowsToInsert).select("id");
  if (error) return res.status(500).json({ error: error.message });

  await supabase.from("uploads").insert({
    bank_name: bankName,
    row_count: records.length,
    column_mapping: mapping,
    uploaded_by: req.body.uploadedBy || "system",
  });

  res.json({ success: true, inserted: data.length });
});

export default router;
```

### Supabase client setup

```javascript
// server/supabaseClient.js
import { createClient } from "@supabase/supabase-js";

export const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY // server-side only, never expose to frontend
);
```

### 🔹 AI Studio / Antigravity prompt — Phase 1

```
Build a Node.js + Express backend using Supabase (Postgres) as the database, via the
@supabase/supabase-js client with a service role key (server-side only).

Requirements:
1. POST /upload/preview — accepts a CSV file via multipart form, parses headers and first 5 rows,
   and calls Gemini API to suggest a column mapping to this target schema:
   lead_name, email, phone, owner_name, owner_email, status, stage, sub_stage,
   source_medium, source_campaign, state, city, gender, payment_status,
   application_form_status, created_on, modified_on, batch_no
2. Return the suggested mapping as JSON so a frontend can render an editable mapping table.
3. POST /upload/confirm — accepts the same CSV plus a user-confirmed mapping object,
   bank name, and batch number, then bulk inserts rows into a `leads` table using
   supabase.from("leads").insert([...]), storing the original row as JSONB in a
   raw_json column for fields not yet mapped.
4. Also insert a record into an `uploads` table logging the mapping used, row count, and timestamp.
5. Use the csv-parse and multer libraries. Handle UTF-8 BOM headers (the source CSVs start with a
   byte-order-mark on the first column).
6. Add basic error handling — if the Supabase insert returns an error, respond with a 500 and
   the error message, without inserting the uploads log row.

Use the following PostgreSQL schema (created directly in the Supabase SQL editor) as the target: [paste Section 2 schema here]
```

---

## 4. Phase 2 — Stage Flow Dashboard (React frontend)

**Goal:** Visual funnel like the diagram we discussed — boxes per stage, sized by count, colored by health, clickable to filter the lead table below.

### React component skeleton

```jsx
// src/components/StageFunnel.jsx
import { useEffect, useState } from "react";

const STAGE_COLOR = {
  "Prospect": "bg-blue-100 border-blue-400 text-blue-900",
  "Attempting to Contact": "bg-blue-100 border-blue-400 text-blue-900",
  "Warm (Needs More Time)": "bg-amber-100 border-amber-400 text-amber-900",
  "Cold (Heard Everything one Sided)": "bg-amber-100 border-amber-400 text-amber-900",
  "Hot (Interested)": "bg-green-100 border-green-400 text-green-900",
  "Rejected (Not Eligible)": "bg-red-100 border-red-400 text-red-900",
  "Dropped (Not Interested)": "bg-red-100 border-red-400 text-red-900",
};

export default function StageFunnel({ bankFilter, onStageClick }) {
  const [counts, setCounts] = useState([]);

  useEffect(() => {
    fetch(`/api/reports/stage-counts?bank=${bankFilter || "all"}`)
      .then(r => r.json())
      .then(setCounts);
  }, [bankFilter]);

  const total = counts.reduce((sum, c) => sum + c.count, 0);

  return (
    <div className="grid grid-cols-3 gap-4 p-4">
      {counts.map(({ stage, count }) => (
        <button
          key={stage}
          onClick={() => onStageClick(stage)}
          className={`rounded-lg border p-4 text-left transition hover:shadow-md ${STAGE_COLOR[stage] || "bg-gray-100 border-gray-300"}`}
        >
          <div className="text-sm font-medium">{stage}</div>
          <div className="text-2xl font-semibold">{count}</div>
          <div className="text-xs opacity-70">{((count / total) * 100).toFixed(1)}% of total</div>
        </button>
      ))}
    </div>
  );
}
```

### Backend report endpoint

```javascript
// server/routes/reports.js
router.get("/reports/stage-counts", async (req, res) => {
  const { bank } = req.query;

  let query = supabase
    .from("leads")
    .select("stage", { count: "exact" });

  if (bank && bank !== "all") query = query.eq("bank_name", bank);

  // Supabase JS doesn't do GROUP BY directly — use an RPC (Postgres function) for aggregation
  const { data, error } = await supabase.rpc("get_stage_counts", { p_bank: bank === "all" ? null : bank });
  if (error) return res.status(500).json({ error: error.message });
  res.json(data); // [{ stage, count }, ...]
});
```

```sql
-- create this once in the Supabase SQL editor — RPC function for fast GROUP BY aggregation
create or replace function get_stage_counts(p_bank text default null)
returns table(stage text, count bigint) as $$
  select stage, count(*)
  from leads
  where p_bank is null or bank_name = p_bank
  group by stage
  order by count desc;
$$ language sql stable;
```

### 🔹 AI Studio / Antigravity prompt — Phase 2

```
Build a React + Vite + Tailwind dashboard page called StageFunnel.

Requirements:
1. Fetch stage counts from GET /api/reports/stage-counts?bank={bankName|all}
   which returns [{ stage: string, count: number }, ...]
2. Render each stage as a clickable card in a responsive grid, showing the stage name,
   the count, and percentage of total leads.
3. Color-code cards: blue for active/in-progress stages (Prospect, Attempting to Contact),
   amber for nurture stages (Warm, Cold), green for Hot/converted, red for Rejected/Dropped.
4. On card click, call an onStageClick(stage) prop so the parent page can filter a lead table below.
5. Add a top filter bar with a dropdown to filter by bank_name (fetched from GET /api/banks),
   and a date range picker that re-fetches counts.
6. Add a second component below: a sortable, paginated lead table that fetches
   GET /api/leads?stage={stage}&bank={bank}&page={n} and shows lead_name, owner_name,
   sub_stage, created_on, payment_status.
7. Use Tailwind only, no external UI library. Keep it clean and minimal.
```

---

## 5. Phase 3 — Bottleneck / Drop-off Report

**Goal:** Compute time-in-stage and rank sub-stage drop-off reasons automatically.

### SQL for drop-off ranking

```sql
-- biggest leak reasons this week, per bank
SELECT bank_name, sub_stage, COUNT(*) as lead_count
FROM leads
WHERE stage = 'Attempting to Contact'
  AND modified_on >= NOW() - INTERVAL '7 days'
GROUP BY bank_name, sub_stage
ORDER BY lead_count DESC
LIMIT 10;
```

```sql
-- average time spent before first stage change (proxy for time-to-contact)
SELECT bank_name,
  AVG(EXTRACT(EPOCH FROM (modified_on - created_on)) / 3600) as avg_hours_to_first_update
FROM leads
GROUP BY bank_name;
```

### 🔹 AI Studio / Antigravity prompt — Phase 3

```
Build a Node.js Express route GET /api/reports/bottlenecks?bank={bankName}&days={n}

It should return JSON like:
{
  "topDropOffReasons": [{ "sub_stage": "RNR", "count": 22 }, ...],
  "avgHoursToFirstContact": 14.2,
  "ownerScorecard": [
    { "owner_name": "Bantupalli Sravan Kumar", "totalLeads": 113, "rnrRate": 0.31, "conversionRate": 0.08 }
  ]
}

Use the Supabase JS client (with the service role key) and Postgres RPC functions for the
aggregation queries against the `leads` table (schema provided). Compute:
1. Top 10 sub_stage values by count where stage = 'Attempting to Contact', within the last {days} days
2. Average hours between created_on and modified_on across all leads for that bank
3. Per-owner: total leads, % of their leads currently in an RNR/unreachable sub_stage,
   and % with payment_status = 'Paid' (conversion rate)

Then build a React component BottleneckReport.jsx that renders this as:
- A ranked horizontal bar list of drop-off reasons
- A single stat card showing avg hours to first contact
- A sortable table of the owner scorecard, sortable by any column
```

---

## 6. Phase 4 — Daily Digest (the differentiator)

**Goal:** Auto-generated plain-English summary, emailed/Slacked daily.

### 🔹 AI Studio / Antigravity prompt — Phase 4

```
Build a Node.js cron job (using node-cron) that runs daily at 8 AM IST.

It should:
1. Query the bottleneck report logic from Phase 3 for every distinct bank_name in the leads table.
2. For each bank, compute: total new leads in last 24h, RNR rate change vs previous 7-day average,
   payment conversion rate change vs previous 7-day average, and the single largest sub_stage
   drop-off reason.
3. Pass these stats into the Gemini API with a prompt asking it to write a short, plain-English
   3-4 sentence summary per bank, e.g. "Mahindra Batch 09: 22 leads stuck on RNR for 2+ days,
   up from 15 last week. Payment conversion dropped from 22% to 19%. Recommend prioritizing
   re-attempts on RNR leads today."
4. Send the combined summary across all banks via:
   - Email (use nodemailer with a simple HTML template), and
   - Slack webhook (use SLACK_WEBHOOK_URL env var), formatted as a Slack message with one
     section per bank.
5. Log each digest sent into a `digests` table (id, sent_at, content, recipients) for history.

Provide the full cron job file, the Gemini prompt template used for summarization,
and the digests table schema.
```

---

## 7. Phase 5 — LeadSquared API Live Sync

### 🔹 AI Studio / Antigravity prompt — Phase 5

```
Build a Node.js service that syncs leads directly from the LeadSquared API instead of manual CSV upload.

Requirements:
1. Use LeadSquared's REST API (Leads.Get / Opportunity APIs) with an access key + secret key
   stored in env vars per bank account (since each bank may use a different LeadSquared account
   or the same account filtered by Opportunity Event).
2. Build a sync function syncLeadsFromAPI(bankName, opportunityEventId) that:
   - Fetches all leads modified since the last successful sync (store last_synced_at per bank
     in a `sync_state` table)
   - Maps the LeadSquared API response fields to our existing `leads` table schema
     (same target fields as the CSV mapping in Phase 1)
   - Upserts each lead by prospect_id + opportunity_id (update if exists, insert if new)
   - Logs stage transitions into `stage_history` when the stage value changes from the
     previously stored value
3. Expose this as both a manual POST /api/sync/:bankName endpoint and a node-cron job
   running every 30 minutes for all configured banks.
4. Handle API rate limits with exponential backoff retry.

Provide the sync_state table schema, the sync service code, and the cron scheduler.
```

---

## 8. Phase 6 — Roles & Access (Supabase Auth + Row Level Security)

**Goal:** Three roles, enforced at the database level so even a bug in your API code can't leak another bank's data.

- `admin` — full access to all banks and settings
- `bank_viewer` — read-only access scoped to one `bank_name`
- `counselor` — read-only access scoped to `bank_name` AND `owner_name`

### Store role + scope on the user

```sql
-- extend Supabase's built-in auth.users with a profile table holding role + scope
create table profiles (
  id uuid references auth.users(id) primary key,
  role text not null default 'counselor',  -- 'admin' | 'bank_viewer' | 'counselor'
  bank_name text,                          -- null for admin
  owner_name text,                         -- only set for counselor role
  created_at timestamp default now()
);

-- auto-create a profile row whenever a new user signs up
create function handle_new_user() returns trigger as $$
begin
  insert into public.profiles (id, role) values (new.id, 'counselor');
  return new;
end;
$$ language plpgsql security definer;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure handle_new_user();
```

### Row Level Security policies on `leads`

```sql
alter table leads enable row level security;

-- admins see everything
create policy "admin_full_access" on leads
  for select using (
    exists (select 1 from profiles where id = auth.uid() and role = 'admin')
  );

-- bank_viewer sees only their assigned bank
create policy "bank_viewer_scoped" on leads
  for select using (
    exists (
      select 1 from profiles
      where id = auth.uid() and role = 'bank_viewer' and profiles.bank_name = leads.bank_name
    )
  );

-- counselor sees only their own leads within their bank
create policy "counselor_scoped" on leads
  for select using (
    exists (
      select 1 from profiles
      where id = auth.uid() and role = 'counselor'
        and profiles.bank_name = leads.bank_name
        and profiles.owner_name = leads.owner_name
    )
  );
```

With RLS on, a counselor's Supabase client query for `leads` automatically returns only their own rows — no `WHERE` clause needed in your application code, and no risk of a missed filter leaking data.

### React AuthGuard

```jsx
// src/components/AuthGuard.jsx
import { useEffect, useState } from "react";
import { Navigate } from "react-router-dom";
import { supabase } from "../supabaseClient";

export default function AuthGuard({ children, requireRole }) {
  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState(null);

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data: { session } }) => {
      if (!session) return setLoading(false);
      const { data } = await supabase
        .from("profiles")
        .select("*")
        .eq("id", session.user.id)
        .single();
      setProfile(data);
      setLoading(false);
    });
  }, []);

  if (loading) return null;
  if (!profile) return <Navigate to="/login" replace />;
  if (requireRole && profile.role !== requireRole) return <Navigate to="/" replace />;

  return children;
}
```

### 🔹 AI Studio / Antigravity prompt — Phase 6

```
Add Supabase Authentication to this existing React + Express app, with three roles stored in a
`profiles` table: admin, bank_viewer (scoped to one bank_name), and counselor (scoped to
bank_name AND owner_name).

Requirements:
1. Use @supabase/supabase-js on the frontend for email/password login and session management.
2. Create a `profiles` table linked to auth.users with columns: role, bank_name, owner_name.
   Add a Postgres trigger that auto-creates a profile row (default role 'counselor') whenever
   a new user signs up.
3. Enable Row Level Security on the `leads` table with three policies: admins see all rows,
   bank_viewers see only rows matching their profile's bank_name, and counselors see only rows
   matching both their bank_name and owner_name. Do this at the database level, not in
   application code, so the React frontend can query Supabase directly using the
   authenticated user's session without a custom backend filter.
4. Provide an admin-only page that lists all users and lets an admin update a user's role,
   bank_name, and owner_name in the profiles table (admins bypass RLS using the service role
   key on a protected backend route, since regular users should not be able to edit their
   own role).
5. Provide a React AuthGuard wrapper component that redirects to /login if there is no
   active Supabase session, optionally restricting a route to a specific required role.

Provide the full SQL (profiles table, trigger, RLS policies), the Supabase client setup
for both frontend (anon key) and backend (service role key), and the AuthGuard component.
```

---

## 9. Enhancement — AI Lead Health Score (Gemini-powered, per lead)

**Goal:** Every lead gets an auto-computed score (0–100) predicting likelihood to convert, based on its stage, sub-stage, source, time-since-contact, and state. Replaces guesswork on "which leads to call today."

### Schema addition

```sql
ALTER TABLE leads ADD COLUMN health_score INT DEFAULT NULL;
ALTER TABLE leads ADD COLUMN health_reason TEXT DEFAULT NULL;
ALTER TABLE leads ADD COLUMN score_updated_at TIMESTAMP DEFAULT NULL;
```

### Scoring service

```javascript
// server/services/scoreLeads.js
import { GoogleGenerativeAI } from "@google/generative-ai";
import { supabase } from "../supabaseClient.js";

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);

export async function scoreLeadsBatch(bankName) {
  const { data: leads } = await supabase
    .from("leads")
    .select("id, stage, sub_stage, source_medium, state, payment_status, created_on, modified_on")
    .eq("bank_name", bankName)
    .eq("status", "Open")
    .is("health_score", null);

  if (!leads || leads.length === 0) return;

  const model = genAI.getGenerativeModel({ model: "gemini-2.0-flash" });

  // batch in groups of 20 to stay within token limits
  for (let i = 0; i < leads.length; i += 20) {
    const batch = leads.slice(i, i + 20);

    const prompt = `
You are a lead quality scorer for a banking education program sales team in India.
Score each lead from 0 to 100 based on likelihood to convert (pay for the program).

Scoring rules:
- Stage: Hot=85+, Warm=60-84, Prospect=40-60, Attempting to Contact=20-50, Cold=10-30
- Sub-stage penalty: RNR -15, Switch Off -20, Not Interested after pitching -25
- Source bonus: organic/referral +10, paid social +0, job platform +5
- State bonus: metro states (Karnataka, Maharashtra, Telangana) +5
- Time since last update > 5 days: -10 per extra day stale (max -20)
- Payment completed: score = 100

Return ONLY a JSON array, same order as input, each item: { "id": "uuid", "score": 0-100, "reason": "one short sentence" }
No markdown, no explanation.

Leads:
${JSON.stringify(batch.map(l => ({
  id: l.id, stage: l.stage, sub_stage: l.sub_stage,
  source: l.source_medium, state: l.state,
  payment: l.payment_status,
  days_since_update: Math.floor((Date.now() - new Date(l.modified_on)) / 86400000)
})))}
`;

    const result = await model.generateContent(prompt);
    const text = result.response.text().replace(/```json|```/g, "").trim();
    const scores = JSON.parse(text);

    for (const s of scores) {
      await supabase.from("leads").update({
        health_score: s.score,
        health_reason: s.reason,
        score_updated_at: new Date().toISOString()
      }).eq("id", s.id);
    }
  }
}
```

### 🔹 AI Studio prompt — Enhancement 1 (Health Score)

```
Add an AI lead health scoring system to the existing Node.js + Supabase lead analytics app.

Requirements:
1. Add health_score (INT 0-100), health_reason (TEXT), score_updated_at (TIMESTAMP) columns to `leads`.
2. Build a service scoreLeadsBatch(bankName) that:
   - Fetches all open, unscored leads for a bank from Supabase
   - Batches them in groups of 20 and sends each batch to Gemini API with a prompt that scores
     each lead based on: stage, sub_stage, source_medium, state, payment_status, and days since
     last update. Higher score = more likely to convert.
   - Parses the JSON response and upserts health_score, health_reason, score_updated_at back to Supabase.
3. Expose POST /api/score/:bankName to trigger scoring manually.
4. Run scoreLeadsBatch for all banks as part of the existing daily cron job (Phase 4).
5. In the React dashboard, add a "Score" badge on each lead card (green 70+, amber 40-69, red <40)
   and a "Sort by health score" option in the lead table.
6. Add a "Today's Priority Leads" section on the dashboard home — top 10 uncontacted leads
   sorted by health_score descending, so counselors know exactly who to call first.

Use Gemini 2.0 Flash model. Handle JSON parse errors gracefully with a try/catch and skip
failed batches without crashing the job.
```

---

## 10. Enhancement — Natural Language Query Interface ("Ask the Data")

**Goal:** Instead of building filters, the user types a plain question like "How many RNR leads does Axis have this week?" and the app answers instantly using Gemini + Supabase RPC.

### How it works

```javascript
// server/services/nlQuery.js
import { GoogleGenerativeAI } from "@google/generative-ai";
import { supabase } from "../supabaseClient.js";

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);

const SCHEMA_CONTEXT = `
Table: leads
Columns: id, bank_name, batch_no, lead_name, email, phone, owner_name, status,
stage, sub_stage, source_medium, state, city, gender, payment_status,
health_score, created_on, modified_on

Common stage values: 'Prospect', 'Attempting to Contact', 'Warm (Needs More Time)',
'Cold (Heard Everything one Sided)', 'Hot (Interested)', 'Rejected (Not Eligible)',
'Dropped (Not Interested)'

Common sub_stage values: 'RNR', 'Switch Off / Not Reachable', 'Asked to Call Back',
'Not Interested in Paid Program/ After pitching'

Common bank_name values: 'Mahindra Finance', 'AXIS'
payment_status values: 'Paid', 'Not Paid' (or empty)
`;

export async function naturalLanguageQuery(question, userRole, userBankName) {
  const model = genAI.getGenerativeModel({ model: "gemini-2.0-flash" });

  // Add role-based restriction to the prompt so it never queries outside the user's scope
  const scopeClause = userRole === "admin"
    ? ""
    : `IMPORTANT: Always add WHERE bank_name = '${userBankName}' to restrict results.`;

  const prompt = `
You are a SQL generator for a PostgreSQL leads database.
${SCHEMA_CONTEXT}
${scopeClause}

Generate a single read-only SELECT query (no INSERT/UPDATE/DELETE) to answer this question:
"${question}"

Rules:
- Return ONLY a JSON object: { "sql": "SELECT ...", "explanation": "one sentence what this returns" }
- No markdown. No explanation outside the JSON.
- Use simple aggregations (COUNT, AVG, GROUP BY). No subquery nesting beyond 2 levels.
- If the question cannot be answered from this schema, return { "sql": null, "explanation": "reason" }
`;

  const result = await model.generateContent(prompt);
  const parsed = JSON.parse(result.response.text().replace(/```json|```/g, "").trim());

  if (!parsed.sql) return { answer: null, explanation: parsed.explanation };

  // Execute the generated SQL via a Supabase RPC wrapper for safety
  const { data, error } = await supabase.rpc("run_readonly_query", { query_text: parsed.sql });
  if (error) return { answer: null, explanation: `Query error: ${error.message}` };

  return { answer: data, explanation: parsed.explanation, sql: parsed.sql };
}
```

```sql
-- Supabase SQL editor: safe read-only query runner (restricted to SELECT only)
create or replace function run_readonly_query(query_text text)
returns jsonb as $$
declare
  result jsonb;
begin
  if lower(query_text) ~ '^\s*(insert|update|delete|drop|alter|truncate|create)' then
    raise exception 'Only SELECT queries are allowed';
  end if;
  execute 'select jsonb_agg(row_to_json(t)) from (' || query_text || ') t' into result;
  return coalesce(result, '[]'::jsonb);
end;
$$ language plpgsql security definer;
```

### 🔹 AI Studio prompt — Enhancement 2 (NL Query)

```
Add a natural language query interface to the React dashboard called "Ask the Data".

Requirements:
1. A search-bar-style input at the top of the dashboard. User types a plain English question,
   presses Enter or clicks Ask.
2. Backend POST /api/nl-query accepts { question, userRole, userBankName }, uses Gemini to
   convert the question into a safe SELECT SQL query against the `leads` table schema
   (schema provided), then executes it via a Supabase Postgres function run_readonly_query()
   that rejects any non-SELECT query.
3. Return { answer: [...rows], explanation: "what this query returns", sql: "..." } to the frontend.
4. The React component renders:
   - The explanation as a subtitle
   - The answer as a compact auto-generated table (column headers from first row's keys)
   - A small "View SQL" toggle that shows the generated SQL for transparency
   - A history of the last 5 questions asked (stored in React state, not DB)
5. If Gemini returns sql: null, show the explanation as an error message.
6. Add scope restriction: if userRole !== 'admin', always inject AND bank_name = '{userBankName}'
   into the generated SQL before running it, so users cannot query outside their access.

Example questions the system should handle:
- "How many RNR leads does Axis have this week?"
- "Which counselor has the highest conversion rate?"
- "Show me all Hot leads from Karnataka"
- "How many leads came from Instagram this month?"
```

---

## 11. Enhancement — Duplicate Lead Detection on Upload

**Goal:** When a CSV is uploaded, automatically flag leads whose phone number already exists in the database (same or different bank), so counselors don't call the same person twice from two different programs.

### Schema addition

```sql
ALTER TABLE leads ADD COLUMN is_duplicate BOOLEAN DEFAULT FALSE;
ALTER TABLE leads ADD COLUMN duplicate_of_id UUID REFERENCES leads(id) DEFAULT NULL;
ALTER TABLE leads ADD COLUMN duplicate_bank TEXT DEFAULT NULL;
```

### Duplicate check service

```javascript
// server/services/detectDuplicates.js
import { supabase } from "../supabaseClient.js";

export async function detectAndFlagDuplicates(newLeadIds) {
  // fetch newly inserted leads
  const { data: newLeads } = await supabase
    .from("leads")
    .select("id, phone, bank_name")
    .in("id", newLeadIds)
    .not("phone", "is", null);

  for (const lead of newLeads) {
    const cleanPhone = lead.phone.replace(/\D/g, "").slice(-10); // normalize to last 10 digits

    // find any existing lead with the same phone, different id
    const { data: existing } = await supabase
      .from("leads")
      .select("id, bank_name")
      .neq("id", lead.id)
      .ilike("phone", `%${cleanPhone}`)
      .limit(1);

    if (existing && existing.length > 0) {
      await supabase.from("leads").update({
        is_duplicate: true,
        duplicate_of_id: existing[0].id,
        duplicate_bank: existing[0].bank_name
      }).eq("id", lead.id);
    }
  }
}
```

Call `detectAndFlagDuplicates(insertedIds)` right after the bulk insert in the `/upload/confirm` route.

### 🔹 AI Studio prompt — Enhancement 3 (Duplicate Detection)

```
Add a duplicate lead detection system to the CSV upload flow.

Requirements:
1. Add three columns to the `leads` table: is_duplicate (BOOLEAN), duplicate_of_id (UUID FK to leads.id),
   duplicate_bank (TEXT).
2. After the bulk CSV insert in POST /upload/confirm, run a duplicate check function that:
   - Fetches all newly inserted lead IDs and their phone numbers
   - Normalizes each phone to its last 10 digits (strip non-digits)
   - Queries the `leads` table for any other lead with a matching normalized phone
   - If found, marks the new lead as is_duplicate=true, sets duplicate_of_id and duplicate_bank
3. After upload completes, return a summary in the API response:
   { inserted: 77, duplicates: 5, duplicateDetails: [{ leadName, phone, existingBank }] }
4. In the React upload confirmation screen, show a "Duplicate Warning" panel listing duplicate
   leads with their name, phone, and which bank already has them — with an option to either
   keep them or delete them before confirming the upload.
5. In the main lead table, show a "DUP" badge on duplicate leads, and add a filter
   "Show duplicates only" to the filter bar.
```

---

## 12. Enhancement — Counselor Follow-up Scheduler

**Goal:** Counselors log a "next call date" on every RNR/Warm lead. The system reminds them at the right time instead of relying on memory or a separate Excel tracker.

### Schema addition

```sql
CREATE TABLE follow_ups (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_id UUID REFERENCES leads(id) NOT NULL,
  scheduled_at TIMESTAMP NOT NULL,
  note TEXT,
  created_by UUID REFERENCES auth.users(id),
  completed BOOLEAN DEFAULT FALSE,
  completed_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT now()
);

CREATE INDEX idx_followups_scheduled ON follow_ups(scheduled_at);
CREATE INDEX idx_followups_lead ON follow_ups(lead_id);
```

### 🔹 AI Studio prompt — Enhancement 4 (Follow-up Scheduler)

```
Add a follow-up scheduling system to the lead analytics app.

Requirements:
1. Add a `follow_ups` table (schema provided) linked to the `leads` table.
   Apply Supabase RLS so counselors can only see their own follow-ups.
2. In the lead detail view (clicking any lead opens a slide-over panel), add:
   - A "Schedule Follow-up" button
   - A date-time picker and optional note field
   - A list of past follow-ups for that lead with status (completed/pending)
3. On the dashboard home page, add a "Today's Follow-ups" widget showing all follow-ups
   scheduled for today for the logged-in user, sorted by time. Each item shows:
   lead name, phone number (click to copy), bank name, the note, and a "Mark Done" button.
4. A "Missed Follow-ups" section below it showing follow-ups from past days that are still
   not completed — sorted oldest first.
5. Backend: POST /api/follow-ups (create), PATCH /api/follow-ups/:id/complete (mark done),
   GET /api/follow-ups/today (for the widget).
6. Daily cron job (add to the existing Phase 4 cron): at 8 AM, include each counselor's
   follow-up count for the day in the digest. If a counselor has 5+ follow-ups today,
   flag it as "heavy day" in the summary.

This replaces the current practice of counselors maintaining a separate Excel sheet for
call-back tracking.
```

---

## 13. Enhancement — Geographic Heatmap by State

**Goal:** Visualize where leads are coming from on an India state map — helps identify which states are producing quality leads vs junk, and guides ad targeting decisions.

### 🔹 AI Studio prompt — Enhancement 5 (Heatmap)

```
Build a geographic heatmap component for the React lead analytics dashboard.

Requirements:
1. Fetch GET /api/reports/state-counts?bank={bank}&metric={leads|conversions|rnr_rate}
   which returns [{ state: "TAMIL NADU", value: 20, pct: 0.26 }, ...]
2. Render an SVG-based India state map (use the publicly available India GeoJSON from
   https://raw.githubusercontent.com/markmarkoh/datamaps/master/src/js/data/ind.json
   or equivalent) with each state shaded by value intensity (light to dark, one color per
   bank's brand color, e.g. blue for Axis, orange for Mahindra).
3. Hovering a state shows a tooltip: state name, lead count, conversion count, RNR rate.
4. A toggle at the top switches between three metrics: Total Leads, Converted (Paid), RNR Rate.
5. Add a "bank" filter dropdown so the map reflects one bank or all banks combined.
6. Below the map, show a ranked table of top 10 states by the selected metric.

This component will live on a dedicated "Geography" tab in the dashboard.
```

---

## 14. Enhancement — Target & Quota Tracking

**Goal:** Set monthly conversion targets per counselor or per bank. Track live progress vs target. Makes performance reviews instant — no more pulling CSV and counting manually.

### Schema addition

```sql
CREATE TABLE targets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  bank_name TEXT NOT NULL,
  owner_name TEXT,                  -- null means it's a bank-level target, not per-counselor
  month DATE NOT NULL,              -- store as first day of month: 2026-06-01
  target_leads INT,                 -- total leads expected
  target_conversions INT,           -- paid conversions expected
  created_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMP DEFAULT now(),
  UNIQUE(bank_name, owner_name, month)
);
```

### 🔹 AI Studio prompt — Enhancement 6 (Targets)

```
Add a Target and Quota Tracking module to the lead analytics SaaS.

Requirements:
1. Add a `targets` table (schema provided) with RLS: only admins can INSERT/UPDATE targets,
   all authenticated users can SELECT.
2. Admin page: a simple table showing all active targets (current month) for each bank/counselor,
   with editable number inputs for target_leads and target_conversions. Save on blur.
3. Dashboard widget "Performance vs Target" — for the current month, show per counselor:
   - Target conversions (from targets table)
   - Actual conversions (COUNT from leads where payment_status = 'Paid' and modified_on
     is in the current month)
   - Progress bar: actual / target, color green if >= 80%, amber 50-79%, red < 50%
   - Days remaining in month — project whether they'll hit target at current pace
4. Bank-level summary card at the top: total target vs total actual across all counselors for that bank.
5. Backend: GET /api/targets?bank={bank}&month={YYYY-MM} and POST /api/targets (admin only,
   uses service role key).
6. Expose this data in the daily digest (Phase 4 cron): include "Team is at X% of monthly
   target with Y days remaining" in the Gemini-generated summary.
```

---

## 15. Enhancement — Mobile-First Counselor View (PWA)

**Goal:** Counselors mostly work on mobile. Give them a stripped-down PWA (Progressive Web App) view — their leads for today, follow-ups, and a quick stage-update button. No need to open Excel or a full dashboard.

### 🔹 AI Studio prompt — Enhancement 7 (Mobile PWA)

```
Build a mobile-first Progressive Web App view of the lead analytics app for counselors.

Requirements:
1. A separate route /mobile (or subdomain) that loads a lightweight React layout
   optimized for 390px mobile screens.
2. Home screen shows three sections:
   - "Today's Follow-ups" — from the follow_ups table scheduled for today
   - "Priority Leads" — top 5 leads sorted by health_score descending, not yet contacted today
   - "My Stats" — their own conversion count vs target for the current month
3. Each lead card shows: name, phone (tap to call via tel: link), stage, sub_stage, health_score badge.
4. A "Quick Update" bottom sheet per lead — counselor taps a lead and sees action buttons:
   "Mark RNR", "Schedule Callback" (date-time picker), "Mark Interested", "Rejected" — each
   updates the stage/sub_stage in Supabase and logs to stage_history.
5. Add a PWA manifest and service worker (use Vite PWA plugin) so counselors can install
   the app to their home screen and it loads fast on slow networks.
6. No desktop nav, no charts, no filters — keep it ultra-minimal. The full dashboard is for
   admins and bank viewers on desktop.
```

---

## 16. Recommended build order (full enhanced roadmap)

| Priority | Phase | Ships |
|---|---|---|
| 1 | Phase 1 — CSV upload + mapping | Data in the system |
| 2 | Phase 2 — Stage funnel dashboard | Replaces Excel pivots |
| 3 | Phase 3 — Bottleneck report | Replaces manual analysis |
| 4 | Enhancement 3 — Duplicate detection | Clean data from day one |
| 5 | Phase 4 — Daily digest | Proactive alerts |
| 6 | Enhancement 1 — Health scoring | Prioritized call lists |
| 7 | Enhancement 4 — Follow-up scheduler | Replaces counselor Excel tracker |
| 8 | Enhancement 6 — Target tracking | Performance vs quota |
| 9 | Phase 6 — Supabase Auth + RLS | Multi-user go-live |
| 10 | Enhancement 7 — Mobile PWA | Counselors off WhatsApp |
| 11 | Enhancement 5 — Geo heatmap | Ad targeting insights |
| 12 | Enhancement 2 — NL query | Power user feature |
| 13 | Phase 5 — LeadSquared API sync | Full automation, no CSV |

---

## 17. Notes for you, Arunkumar

- Keep `raw_json` on every lead row — banks will keep adding new CRM fields. Promote to a proper column only when 2+ banks need it.
- Supabase free tier covers Postgres + Auth + RLS + Storage — no extra services needed while building.
- Your existing Gemini API key (from FinSense/ArogyaFit) works for all AI features here: column mapping, health scoring, NL query, and the daily digest.
- Keep `SUPABASE_SERVICE_ROLE_KEY` server-side only in Express `.env` — never in React frontend. Frontend uses the anon key with RLS doing the access control.
- Build Enhancement 3 (duplicate detection) early — the longer you wait, the more dirty data accumulates across banks.
- The Mobile PWA (Enhancement 7) is the biggest user adoption lever — if counselors can update lead status from their phone in 2 taps, they'll actually use the system instead of going back to WhatsApp tracking.