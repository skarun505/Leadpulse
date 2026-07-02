import { GoogleGenerativeAI } from '@google/generative-ai';
import { supabase } from '../supabaseClient.js';
import 'dotenv/config';

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);

/**
 * Scores all open, unscored leads for a given bank using Gemini.
 * @param {string} bankName
 */
export async function scoreLeadsBatch(bankName) {
  const { data: leads, error } = await supabase
    .from('leads')
    .select('opportunity_id, stage, sub_stage, source_medium, state, payment_status, created_on, modified_on')
    .eq('bank_name', bankName)
    .eq('status', 'Open')
    .is('health_score', null);

  if (error || !leads || leads.length === 0) {
    console.log(`[ScoreLeads] No unscored leads for ${bankName}`);
    return;
  }

  const model = genAI.getGenerativeModel({ model: 'gemini-2.5-flash' });

  for (let i = 0; i < leads.length; i += 20) {
    if (i > 0) {
      // Respect 15 RPM limit on Gemini free tier
      await new Promise(resolve => setTimeout(resolve, 4200));
    }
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

Return ONLY a JSON array, same order as input, each item: { "opportunity_id": "string", "score": 0-100, "reason": "one short sentence" }
No markdown, no explanation.

Leads:
${JSON.stringify(batch.map(l => ({
  opportunity_id: l.opportunity_id, stage: l.stage, sub_stage: l.sub_stage,
  source: l.source_medium, state: l.state,
  payment: l.payment_status,
  days_since_update: Math.floor((Date.now() - new Date(l.modified_on)) / 86400000),
})))}
`;

    try {
      const result = await model.generateContent(prompt);
      const text = result.response.text().replace(/```json|```/g, '').trim();
      const scores = JSON.parse(text);

      for (const s of scores) {
        await supabase.from('leads').update({
          health_score: s.score,
          health_reason: s.reason,
          score_updated_at: new Date().toISOString(),
        }).eq('opportunity_id', s.opportunity_id);
      }
      console.log(`[ScoreLeads] Scored batch ${i / 20 + 1} for ${bankName}`);
    } catch (err) {
      console.error(`[ScoreLeads] Failed batch ${i / 20 + 1} for ${bankName}:`, err.message);
    }
  }
}
