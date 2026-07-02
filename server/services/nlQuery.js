import { GoogleGenerativeAI } from '@google/generative-ai';
import { supabase } from '../supabaseClient.js';
import 'dotenv/config';

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);

const SCHEMA_CONTEXT = `
Table: leads
Columns: id, bank_name, batch_no, lead_name, email, phone, owner_name, status,
stage, sub_stage, source_medium, state, city, gender, payment_status,
health_score, created_on, modified_on, uploaded_at

Common stage values: 'Prospect', 'Attempting to Contact', 'Warm (Needs More Time)',
'Cold (Heard Everything one Sided)', 'Hot (Interested)', 'Rejected (Not Eligible)',
'Dropped (Not Interested)'

Common sub_stage values: 'RNR', 'Switch Off / Not Reachable', 'Asked to Call Back',
'Not Interested in Paid Program/ After pitching'

payment_status values: 'Paid', 'Not Paid'
`;

/**
 * Converts a natural language question into SQL, runs it safely, and returns results.
 * @param {string} question
 * @param {{ banks: string[], owners: string[] }} scope — empty banks/owners = unrestricted (admin)
 */
export async function naturalLanguageQuery(question, scope) {
  const model = genAI.getGenerativeModel({ model: 'gemini-2.5-flash' });

  const clauses = [];
  if (scope?.banks?.length > 0) {
    const banksList = scope.banks.map(b => `'${b.replace(/'/g, "''")}'`).join(', ');
    clauses.push(`bank_name IN (${banksList})`);
  }
  if (scope?.owners?.length > 0) {
    const ownersList = scope.owners.map(o => `'${o.replace(/'/g, "''")}'`).join(', ');
    clauses.push(`owner_name IN (${ownersList})`);
  }
  const scopeClause = clauses.length > 0
    ? `IMPORTANT: Always add WHERE ${clauses.join(' AND ')} to restrict results.`
    : '';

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
  let parsed;
  try {
    parsed = JSON.parse(result.response.text().replace(/```json|```/g, '').trim());
  } catch {
    return { answer: null, explanation: 'Gemini returned an unexpected response format. Try rephrasing your question.' };
  }

  if (!parsed.sql) return { answer: null, explanation: parsed.explanation };

  const { data, error } = await supabase.rpc('run_readonly_query', { query_text: parsed.sql });
  if (error) return { answer: null, explanation: `Query error: ${error.message}` };

  return { answer: data, explanation: parsed.explanation, sql: parsed.sql };
}
