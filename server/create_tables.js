/**
 * Creates the sync_state table and prospect_id unique index via Supabase SQL.
 * Run: node create_tables.js  (from /server directory)
 */
import 'dotenv/config';

const SUPABASE_URL = process.env.SUPABASE_URL;
const SERVICE_KEY  = process.env.SUPABASE_SERVICE_ROLE_KEY;

const statements = [
  `CREATE TABLE IF NOT EXISTS sync_state (
    key        TEXT PRIMARY KEY,
    value      JSONB NOT NULL DEFAULT '{}',
    updated_at TIMESTAMP DEFAULT now()
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS idx_leads_prospect_id
    ON leads(prospect_id)
    WHERE prospect_id IS NOT NULL`,
];

for (const sql of statements) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/run_readonly_query`, {
    method: 'POST',
    headers: {
      'apikey': SERVICE_KEY,
      'Authorization': `Bearer ${SERVICE_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ query_text: sql }),
  });

  // DDL via run_readonly_query will fail because it checks for SELECT only —
  // so we use the pg endpoint directly
  console.log('rpc status:', res.status, await res.text().catch(() => ''));
}

// Try the direct SQL endpoint (available to service role)
const pgRes = await fetch(`${SUPABASE_URL}/pg/query`, {
  method: 'POST',
  headers: {
    'apikey': SERVICE_KEY,
    'Authorization': `Bearer ${SERVICE_KEY}`,
    'Content-Type': 'application/json',
  },
  body: JSON.stringify({ query: statements.join(';\n') }),
});

console.log('pg/query status:', pgRes.status, await pgRes.text().catch(() => ''));
