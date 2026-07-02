/**
 * LeadSquared Sync Service
 * Pulls leads from LeadSquared API and upserts into Supabase.
 *
 * Endpoints used:
 *   POST /v2/LeadManagement.svc/Leads.Get   — search with filter + pagination
 *   GET  /v2/LeadManagement.svc/Leads.GetMetaData — discover field names
 *
 * Sync modes:
 *   full  — pulls all leads ever (CreatedOn > 2000-01-01), paginated
 *   incr  — pulls only leads modified since last sync timestamp
 */

import fetch from 'node-fetch';
import { supabase } from '../supabaseClient.js';

const HOST       = process.env.LSQ_HOST       || 'https://in21.leadsquared.com';
const ACCESS_KEY = process.env.LSQ_ACCESS_KEY  || '';
const SECRET_KEY = process.env.LSQ_SECRET_KEY  || '';
const PAGE_SIZE  = 1000;

// ── Field mapping: LeadSquared schema name → our Supabase column ──────────────
// We try several common naming conventions; the first non-empty value wins.
const FIELD_MAP = {
  lead_name:     ['mx_Name', 'FirstName', 'ProspectID'],
  phone:         ['Phone', 'mx_Phone', 'MobileNumber'],
  email:         ['EmailAddress', 'Email', 'mx_Email'],
  owner_name:    ['OwnerIdName', 'SalesOwnerName', 'mx_Owner'],
  owner_email:   ['OwnerIdEmail', 'SalesOwnerEmail'],
  stage:         ['mx_Stage', 'mx_Lead_Stage', 'Stage', 'LeadStage', 'mx_loan_stage', 'ProspectStage'],
  sub_stage:     ['mx_Sub_Stage', 'mx_SubStage', 'SubStage', 'mx_sub_stage'],
  state:         ['mx_State', 'State', 'ProspectState'],
  city:          ['mx_City', 'City', 'ProspectCity'],
  bank_name:     ['mx_Bank_Name', 'mx_BankName', 'mx_Bank', 'BankName', 'Source'],
  source_medium: ['Source', 'mx_Source', 'ProspectSource'],
  payment_status:['mx_Payment_Status', 'mx_PaymentStatus'],
  status:        ['ProspectStage', 'Status'],
};

// Columns to request from LeadSquared API
const LSQ_COLUMNS = [
  'ProspectID', 'FirstName', 'LastName', 'EmailAddress', 'Phone',
  'mx_Name', 'mx_Phone',
  'OwnerIdName', 'OwnerIdEmail', 'SalesOwnerName',
  'mx_Stage', 'mx_Lead_Stage', 'mx_loan_stage', 'ProspectStage',
  'mx_Sub_Stage', 'mx_SubStage',
  'mx_State', 'mx_City',
  'mx_Bank_Name', 'mx_BankName', 'mx_Bank', 'Source',
  'mx_Payment_Status',
  'CreatedOn', 'ModifiedOn',
].join(',');

/** Pick the first truthy value from the lead row using a list of candidate keys */
function pick(row, keys) {
  for (const k of keys) {
    if (row[k] !== undefined && row[k] !== null && row[k] !== '') return row[k];
  }
  return null;
}

/** Convert a raw LeadSquared lead row to our Supabase row shape */
function mapLead(row) {
  const firstName = row.FirstName || '';
  const lastName  = row.LastName  || '';
  const nameFromParts = [firstName, lastName].filter(Boolean).join(' ');

  return {
    prospect_id:    row.ProspectID || null,
    lead_name:      pick(row, FIELD_MAP.lead_name) || nameFromParts || null,
    email:          pick(row, FIELD_MAP.email)          || null,
    phone:          pick(row, FIELD_MAP.phone)          || null,
    owner_name:     pick(row, FIELD_MAP.owner_name)     || null,
    owner_email:    pick(row, FIELD_MAP.owner_email)    || null,
    stage:          pick(row, FIELD_MAP.stage)          || null,
    sub_stage:      pick(row, FIELD_MAP.sub_stage)      || null,
    state:          pick(row, FIELD_MAP.state)          || null,
    city:           pick(row, FIELD_MAP.city)           || null,
    bank_name:      pick(row, FIELD_MAP.bank_name)      || 'LeadSquared',
    source_medium:  pick(row, FIELD_MAP.source_medium)  || null,
    payment_status: pick(row, FIELD_MAP.payment_status) || null,
    status:         pick(row, FIELD_MAP.status)         || null,
    created_on:     row.CreatedOn  ? new Date(row.CreatedOn).toISOString()  : null,
    modified_on:    row.ModifiedOn ? new Date(row.ModifiedOn).toISOString() : null,
    raw_json:       row,
  };
}

/** Fetch one page of leads from LeadSquared */
async function fetchPage(fromDate, pageIndex) {
  const url = `${HOST}/v2/LeadManagement.svc/Leads.Get?accessKey=${ACCESS_KEY}&secretKey=${SECRET_KEY}`;

  const body = {
    Parameter: {
      LookupName:  'CreatedOn',
      LookupValue: fromDate,
      SqlOperator: '>',
    },
    Columns: {
      Include_CSV: LSQ_COLUMNS,
    },
    Sorting: { ColumnName: 'CreatedOn', Direction: '1' },
    Paging:  { PageIndex: pageIndex, PageSize: PAGE_SIZE },
  };

  const res = await fetch(url, {
    method:  'POST',
    headers: { 'Content-Type': 'application/json' },
    body:    JSON.stringify(body),
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`LSQ API error ${res.status}: ${text}`);
  }

  const json = await res.json();
  // Response is an array of lead objects
  return Array.isArray(json) ? json : [];
}

/** Upsert a batch of mapped rows into Supabase */
async function upsertBatch(rows) {
  if (rows.length === 0) return 0;

  const { error, count } = await supabase
    .from('leads')
    .upsert(rows, {
      onConflict:       'prospect_id',
      ignoreDuplicates: false,
      count:            'exact',
    });

  if (error) throw new Error(`Supabase upsert error: ${error.message}`);
  return count || rows.length;
}

/** In-memory fallback when sync_state table doesn't exist yet */
let memoryState = {};

/** Persist sync state to Supabase (graceful fallback to memory if table missing) */
async function saveSyncState(state) {
  try {
    await supabase.from('sync_state').upsert(
      { key: 'lsq_sync', value: state, updated_at: new Date().toISOString() },
      { onConflict: 'key' }
    );
  } catch {
    // Table may not exist yet — store in memory
    memoryState['lsq_sync'] = state;
  }
}

async function getSyncState() {
  try {
    const { data, error } = await supabase
      .from('sync_state')
      .select('value')
      .eq('key', 'lsq_sync')
      .maybeSingle();
    if (error) throw error;
    return data?.value || memoryState['lsq_sync'] || null;
  } catch {
    return memoryState['lsq_sync'] || null;
  }
}

// ── Main public sync function ─────────────────────────────────────────────────

/**
 * Run a sync.
 * @param {Object} opts
 * @param {'full'|'incremental'} opts.mode  - full = from 2000-01-01, incremental = from last sync
 * @param {Function?} opts.onProgress       - called with (pagesLoaded, totalUpserted)
 * @returns {{ totalUpserted: number, pages: number, lastSyncedAt: string }}
 */
export async function runSync({ mode = 'incremental', onProgress } = {}) {
  const state = await getSyncState();

  let fromDate;
  if (mode === 'full') {
    fromDate = '2026-01-01 00:00:00';
  } else {
    // For incremental, start from the last sync time, or default to 2026 if first run
    fromDate = state?.lastSyncedAt || '2026-01-01 00:00:00';
  }

  console.log(`[LSQ Sync] mode=${mode}, fromDate=${fromDate}`);

  let pageIndex     = 1;
  let totalUpserted = 0;
  let hasMore       = true;

  while (hasMore) {
    const rawLeads = await fetchPage(fromDate, pageIndex);
    if (rawLeads.length === 0) { hasMore = false; break; }

    const mapped = rawLeads.map(mapLead);
    const count  = await upsertBatch(mapped);
    totalUpserted += count;
    pageIndex++;

    if (onProgress) onProgress(pageIndex - 1, totalUpserted);
    console.log(`[LSQ Sync] page ${pageIndex - 1}: +${count} (total ${totalUpserted})`);

    if (rawLeads.length < PAGE_SIZE) hasMore = false;

    // Small delay between pages to be kind to the API
    await new Promise(r => setTimeout(r, 300));
  }

  const lastSyncedAt = new Date().toISOString();
  await saveSyncState({ lastSyncedAt, totalUpserted, pages: pageIndex - 1, mode });

  return { totalUpserted, pages: pageIndex - 1, lastSyncedAt };
}

/** Fetch the field metadata from LeadSquared so we can show the actual field names */
export async function fetchFieldMetadata() {
  const url = `${HOST}/v2/LeadManagement.svc/LeadsMetaData.Get?accessKey=${ACCESS_KEY}&secretKey=${SECRET_KEY}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`LSQ metadata error ${res.status}`);
  return await res.json();
}

export async function getLastSyncState() {
  return getSyncState();
}
