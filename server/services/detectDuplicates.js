import { supabase } from '../supabaseClient.js';

/**
 * Detects and flags duplicate leads based on phone number normalization.
 * Runs after a CSV bulk insert.
 * @param {string[]} newLeadIds - UUIDs of newly inserted leads
 */
export async function detectAndFlagDuplicates(newLeadIds) {
  if (!newLeadIds || newLeadIds.length === 0) return [];

  const { data: newLeads } = await supabase
    .from('leads')
    .select('id, phone, bank_name, lead_name')
    .in('id', newLeadIds)
    .not('phone', 'is', null);

  if (!newLeads || newLeads.length === 0) return [];

  const duplicateDetails = [];

  for (const lead of newLeads) {
    if (!lead.phone) continue;
    const cleanPhone = lead.phone.replace(/\D/g, '').slice(-10);
    if (cleanPhone.length < 7) continue;

    const { data: existing } = await supabase
      .from('leads')
      .select('id, bank_name')
      .neq('id', lead.id)
      .ilike('phone', `%${cleanPhone}`)
      .limit(1);

    if (existing && existing.length > 0) {
      await supabase.from('leads').update({
        is_duplicate: true,
        duplicate_of_id: existing[0].id,
        duplicate_bank: existing[0].bank_name,
      }).eq('id', lead.id);

      duplicateDetails.push({
        leadName: lead.lead_name,
        phone: lead.phone,
        existingBank: existing[0].bank_name,
      });
    }
  }

  return duplicateDetails;
}
