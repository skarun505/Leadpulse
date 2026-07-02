/**
 * Creates sync_state table via Supabase Management API SQL endpoint.
 * Requires a Supabase Personal Access Token (PAT).
 * Run: node create_tables_mgmt.js
 */
import 'dotenv/config';

// Extract project ref from URL: https://XXXXX.supabase.co
const projectRef = (process.env.SUPABASE_URL || '')
  .replace('https://', '')
  .replace('.supabase.co', '')
  .split('.')[0];

const PAT = process.env.SUPABASE_PAT; // optional personal access token

if (!projectRef) {
  console.error('Cannot determine project ref from SUPABASE_URL');
  process.exit(1);
}

console.log(`Project ref: ${projectRef}`);

const sql = `
CREATE TABLE IF NOT EXISTS sync_state (
  key        TEXT PRIMARY KEY,
  value      JSONB NOT NULL DEFAULT '{}',
  updated_at TIMESTAMP DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_leads_prospect_id
  ON leads(prospect_id)
  WHERE prospect_id IS NOT NULL;
`;

// Try the SQL endpoint with service role key
const res = await fetch(
  `https://api.supabase.com/v1/projects/${projectRef}/database/query`,
  {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${PAT || process.env.SUPABASE_SERVICE_ROLE_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ query: sql }),
  }
);

const text = await res.text();
console.log(`Management API status: ${res.status}`);
console.log(text);

if (!res.ok) {
  console.log('\n⚠️  Could not run migration automatically.\n');
  console.log('Please run this SQL manually in your Supabase SQL Editor:');
  console.log('https://supabase.com/dashboard/project/' + projectRef + '/sql/new\n');
  console.log(sql);
}
