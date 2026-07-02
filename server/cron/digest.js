/**
 * server/cron/digest.js
 * Daily Digest Cron Job — runs at 8:00 AM IST every day
 *
 * Per bank it:
 *   1. Queries bottleneck stats (drop-off reasons, avg contact time, owner scorecard)
 *   2. Builds a Gemini prompt → 3-4 sentence plain-English summary
 *   3. Sends via Email (nodemailer) + Slack (webhook)
 *   4. Logs to the `digests` table
 *   5. Triggers health scoring for all banks
 */

import cron from 'node-cron';
import nodemailer from 'nodemailer';
import { GoogleGenerativeAI } from '@google/generative-ai';
import { supabase } from '../supabaseClient.js';
import { scoreLeadsBatch } from '../services/scoreLeads.js';

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);

// ── Email transporter ─────────────────────────────────────────
function createTransporter() {
  return nodemailer.createTransport({
    host: process.env.SMTP_HOST || 'smtp.gmail.com',
    port: parseInt(process.env.SMTP_PORT || '587'),
    secure: process.env.SMTP_PORT === '465',
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
  });
}

// ── Fetch distinct banks ──────────────────────────────────────
async function getAllBanks() {
  const { data, error } = await supabase
    .from('leads')
    .select('bank_name')
    .order('bank_name');
  if (error) throw new Error(`Failed to fetch banks: ${error.message}`);
  return [...new Set(data.map(r => r.bank_name).filter(Boolean))];
}

// ── Gather stats per bank ─────────────────────────────────────
async function getBankStats(bankName) {
  const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
  const oneDayAgo    = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

  // New leads in last 24h
  const { count: newLeads24h } = await supabase
    .from('leads')
    .select('opportunity_id', { count: 'exact', head: true })
    .eq('bank_name', bankName)
    .gte('uploaded_at', oneDayAgo);

  // Total open leads
  const { count: openLeads } = await supabase
    .from('leads')
    .select('opportunity_id', { count: 'exact', head: true })
    .eq('bank_name', bankName)
    .eq('status', 'Open');

  // Top drop-off sub-stages (Attempting to Contact, last 7 days)
  const { data: dropOffRaw } = await supabase
    .from('leads')
    .select('sub_stage')
    .eq('bank_name', bankName)
    .eq('stage', 'Attempting to Contact')
    .gte('modified_on', sevenDaysAgo);

  const dropOffCounts = {};
  (dropOffRaw || []).forEach(r => {
    const key = r.sub_stage || 'Unknown';
    dropOffCounts[key] = (dropOffCounts[key] || 0) + 1;
  });
  const topDropOff = Object.entries(dropOffCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([sub_stage, count]) => ({ sub_stage, count }));

  // Conversion (Paid) rate
  const { count: paidLeads } = await supabase
    .from('leads')
    .select('opportunity_id', { count: 'exact', head: true })
    .eq('bank_name', bankName)
    .eq('payment_status', 'Paid');

  const conversionRate = openLeads > 0 ? +((paidLeads / (openLeads + paidLeads)) * 100).toFixed(1) : 0;

  // RNR count
  const { count: rnrCount } = await supabase
    .from('leads')
    .select('opportunity_id', { count: 'exact', head: true })
    .eq('bank_name', bankName)
    .ilike('sub_stage', '%RNR%');

  return {
    bankName,
    newLeads24h: newLeads24h || 0,
    openLeads: openLeads || 0,
    paidLeads: paidLeads || 0,
    conversionRate,
    rnrCount: rnrCount || 0,
    topDropOff,
  };
}

// ── Gemini summary per bank ───────────────────────────────────
async function generateBankSummary(stats) {
  const model = genAI.getGenerativeModel({ model: 'gemini-2.5-flash' });

  const prompt = `
You are an AI analyst for a banking education program sales team in India.
Write a short daily digest for a sales manager — 3 to 4 plain-English sentences.
Be direct, data-driven, and action-oriented. No markdown, no bullet points.

Data for ${stats.bankName}:
- New leads uploaded in last 24 hours: ${stats.newLeads24h}
- Total open leads: ${stats.openLeads}
- Paid conversions: ${stats.paidLeads} (${stats.conversionRate}% rate)
- Leads stuck on RNR / unreachable: ${stats.rnrCount}
- Top drop-off reasons (last 7 days): ${stats.topDropOff.map(d => `${d.sub_stage} (${d.count})`).join(', ') || 'None'}

Write your 3-4 sentence summary now. End with one specific recommendation for today.
`;

  const result = await model.generateContent(prompt);
  return result.response.text().trim();
}

// ── Send Slack message ────────────────────────────────────────
async function sendSlack(sections) {
  const webhookUrl = process.env.SLACK_WEBHOOK_URL;
  if (!webhookUrl) { console.log('[Digest] SLACK_WEBHOOK_URL not set — skipping Slack'); return; }

  const blocks = [
    {
      type: 'header',
      text: { type: 'plain_text', text: `📊 LeadPulse Daily Digest — ${new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}` },
    },
    { type: 'divider' },
    ...sections.flatMap(s => [
      {
        type: 'section',
        text: { type: 'mrkdwn', text: `*${s.bankName}*\n${s.summary}` },
        fields: [
          { type: 'mrkdwn', text: `*New (24h):* ${s.newLeads24h}` },
          { type: 'mrkdwn', text: `*Open Leads:* ${s.openLeads}` },
          { type: 'mrkdwn', text: `*Conversion:* ${s.conversionRate}%` },
          { type: 'mrkdwn', text: `*RNR Stuck:* ${s.rnrCount}` },
        ],
      },
      { type: 'divider' },
    ]),
  ];

  const res = await fetch(webhookUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ blocks }),
  });

  if (!res.ok) console.error('[Digest] Slack send failed:', await res.text());
  else console.log('[Digest] Slack message sent');
}

// ── Send Email ────────────────────────────────────────────────
async function sendEmail(sections) {
  if (!process.env.SMTP_USER || !process.env.DIGEST_EMAIL_TO) {
    console.log('[Digest] Email credentials not set — skipping email');
    return;
  }

  const date = new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

  const htmlBody = `
<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><style>
  body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; background: #0f1117; color: #e2e8f0; margin: 0; padding: 24px; }
  .container { max-width: 600px; margin: 0 auto; }
  h1 { color: #818cf8; font-size: 20px; margin-bottom: 4px; }
  .subtitle { color: #64748b; font-size: 13px; margin-bottom: 32px; }
  .bank-card { background: #1e2130; border: 1px solid #2d3356; border-radius: 12px; padding: 20px; margin-bottom: 20px; }
  .bank-name { font-size: 16px; font-weight: 700; color: #c7d2fe; margin-bottom: 12px; }
  .summary { color: #94a3b8; font-size: 14px; line-height: 1.6; margin-bottom: 16px; }
  .stats { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
  .stat { background: #0f1117; border-radius: 8px; padding: 10px 14px; }
  .stat-label { font-size: 11px; color: #475569; margin-bottom: 4px; }
  .stat-value { font-size: 20px; font-weight: 700; color: #e2e8f0; }
  .footer { text-align: center; color: #334155; font-size: 11px; margin-top: 32px; }
</style></head>
<body>
  <div class="container">
    <h1>⚡ LeadPulse Daily Digest</h1>
    <p class="subtitle">${date}</p>
    ${sections.map(s => `
    <div class="bank-card">
      <div class="bank-name">🏦 ${s.bankName}</div>
      <p class="summary">${s.summary}</p>
      <div class="stats">
        <div class="stat"><div class="stat-label">New Leads (24h)</div><div class="stat-value">${s.newLeads24h}</div></div>
        <div class="stat"><div class="stat-label">Open Leads</div><div class="stat-value">${s.openLeads}</div></div>
        <div class="stat"><div class="stat-label">Conversion Rate</div><div class="stat-value">${s.conversionRate}%</div></div>
        <div class="stat"><div class="stat-label">RNR / Stuck</div><div class="stat-value">${s.rnrCount}</div></div>
      </div>
    </div>`).join('')}
    <p class="footer">Sent by LeadPulse · Automated daily at 8 AM IST</p>
  </div>
</body>
</html>`;

  const transporter = createTransporter();
  await transporter.sendMail({
    from: `"LeadPulse" <${process.env.SMTP_USER}>`,
    to: process.env.DIGEST_EMAIL_TO,
    subject: `📊 LeadPulse Daily Digest — ${date}`,
    html: htmlBody,
  });
  console.log('[Digest] Email sent to', process.env.DIGEST_EMAIL_TO);
}

// ── Log to Supabase ───────────────────────────────────────────
async function logDigest(content, recipients, banks) {
  await supabase.from('digests').insert({
    content,
    recipients,
    period_type: 'daily',
    banks,
    sent_at: new Date().toISOString(),
  });
}

// ── Main digest job ───────────────────────────────────────────
export async function runDailyDigest() {
  console.log('\n[Digest] Starting daily digest…');

  try {
    const banks = await getAllBanks();
    if (banks.length === 0) { console.log('[Digest] No banks found, skipping.'); return; }

    const sections = [];

    for (const bankName of banks) {
      try {
        const stats    = await getBankStats(bankName);
        const summary  = await generateBankSummary(stats);
        sections.push({ ...stats, summary });
        console.log(`[Digest] ✓ Generated summary for ${bankName}`);
      } catch (err) {
        console.error(`[Digest] ✗ Failed for ${bankName}:`, err.message);
      }
    }

    if (sections.length === 0) { console.log('[Digest] No summaries generated.'); return; }

    // Send notifications
    await Promise.allSettled([
      sendSlack(sections),
      sendEmail(sections),
    ]);

    // Log to DB
    const content = sections.map(s => `${s.bankName}: ${s.summary}`).join('\n\n');
    const recipients = [process.env.DIGEST_EMAIL_TO].filter(Boolean);
    await logDigest(content, recipients, banks);
    console.log('[Digest] ✓ Digest complete\n');

    // Trigger health scoring for all banks
    for (const bankName of banks) {
      try {
        await scoreLeadsBatch(bankName);
      } catch (err) {
        console.error(`[Digest] Health scoring failed for ${bankName}:`, err.message);
      }
    }
  } catch (err) {
    console.error('[Digest] Fatal error:', err.message);
  }
}

// ── Schedule: 8:00 AM IST = 02:30 UTC ────────────────────────
export function startDigestCron() {
  // '30 2 * * *' = 02:30 UTC = 08:00 IST
  cron.schedule('30 2 * * *', () => {
    runDailyDigest();
  }, { timezone: 'UTC' });

  console.log('[Digest] Daily digest cron scheduled — fires at 8:00 AM IST (02:30 UTC)');
}
