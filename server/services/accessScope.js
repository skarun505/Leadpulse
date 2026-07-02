// server/services/accessScope.js
// Call at the start of every data endpoint to get the user's allowed banks + owners
// Then inject these as WHERE clauses into every Supabase query
// Empty arrays = no restriction = sees everything (admin/CEO)

import { createClient } from '@supabase/supabase-js';

const adminClient = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

/**
 * Get the access scope for a user.
 * Returns { banks: string[], owners: string[] }
 * Empty arrays = no restriction (admin / CEO sees everything)
 */
export async function getUserScope(userId) {
  const [{ data: bankRows }, { data: ownerRows }] = await Promise.all([
    adminClient.from('user_bank_access').select('bank_name').eq('user_id', userId),
    adminClient.from('user_owner_access').select('owner_name').eq('user_id', userId),
  ]);

  return {
    banks:  bankRows?.map(r => r.bank_name)  || [],
    owners: ownerRows?.map(r => r.owner_name) || [],
  };
}

/**
 * Apply scope filters to a Supabase query builder.
 * Call this on any query that touches the leads table.
 */
export function applyScope(query, scope) {
  if (scope.banks.length  > 0) query = query.in('bank_name',  scope.banks);
  if (scope.owners.length > 0) query = query.in('owner_name', scope.owners);
  return query;
}

/**
 * Get a plain description of the scope for display.
 */
export function scopeDescription(scope) {
  if (scope.banks.length === 0 && scope.owners.length === 0) {
    return 'All banks · All owners (full access)';
  }
  const banksStr  = scope.banks.length  > 0 ? scope.banks.join(', ')  : 'All banks';
  const ownersStr = scope.owners.length > 0 ? scope.owners.join(', ') : 'All owners';
  return `${banksStr} · ${ownersStr}`;
}
