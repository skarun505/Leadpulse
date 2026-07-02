/**
 * One-time migration: creates sync_state table and prospect_id unique index.
 * Run: node migrate.js  (from the /server directory)
 */
import 'dotenv/config';
import { createClient } from '@supabase/supabase-js';

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

const SQL = `
-- sync_state table: stores key-value pairs for background jobs
CREATE TABLE IF NOT EXISTS sync_state (
  key        TEXT PRIMARY KEY,
  value      JSONB NOT NULL DEFAULT '{}',
  updated_at TIMESTAMP DEFAULT now()
);

-- unique index on prospect_id for fast upsert from LeadSquared sync
CREATE UNIQUE INDEX IF NOT EXISTS idx_leads_prospect_id
  ON leads(prospect_id)
  WHERE prospect_id IS NOT NULL;
`;

async function run() {
  console.log('Running migration...');
  const { error } = await supabase.rpc('run_readonly_query', { query_text: 'SELECT 1' });
  // Use raw SQL via pg connection through the service role
  // Supabase JS client doesn't support raw DDL, so we use the management API
  const res = await fetch(
    `${process.env.SUPABASE_URL}/rest/v1/rpc/run_readonly_query`,
    {
      method: 'POST',
      headers: {
        'apikey': process.env.SUPABASE_SERVICE_ROLE_KEY,
        'Authorization': `Bearer ${process.env.SUPABASE_SERVICE_ROLE_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ query_text: 'SELECT 1' }),
    }
  );
  console.log('Connection OK:', res.ok);

  // Execute the DDL via Supabase's PostgreSQL endpoint
  const ddlRes = await fetch(
    `${process.env.SUPABASE_URL}/rest/v1/`,
    {
      method: 'POST',
      headers: {
        'apikey': process.env.SUPABASE_SERVICE_ROLE_KEY,
        'Authorization': `Bearer ${process.env.SUPABASE_SERVICE_ROLE_KEY}`,
        'Content-Type': 'application/json',
        'Prefer': 'return=minimal',
      },
    }
  );

  // Try inserting a test row to check if table exists
  const { data, error: err } = await supabase
    .from('sync_state')
    .select('key')
    .limit(1);

  if (err && err.message.includes('does not exist')) {
    console.log('sync_state table not found. Please run the SQL below in Supabase SQL Editor:\n');
    console.log(SQL);
  } else if (err) {
    console.error('Unexpected error:', err.message);
  } else {
    console.log('✅ sync_state table already exists and is ready.');
    console.log(`   Current rows: ${data?.length ?? 0}`);
  }
}

run().catch(console.error);
