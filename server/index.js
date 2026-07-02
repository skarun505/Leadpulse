// server/index.js — V2
import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { createClient } from '@supabase/supabase-js';

import uploadRouter  from './routes/upload.js';
import reportsRouter from './routes/reports.js';
import adminRouter   from './routes/admin.js';
import exploreRouter from './routes/explore.js';
import { startDigestCron, runDailyDigest } from './cron/digest.js';
import { requireAuth, requireAdmin } from './middleware/auth.js';

const app  = express();
const PORT = process.env.PORT || 5000;

app.use(cors({ origin: ['http://localhost:5173', 'http://localhost:4173'] }));
app.use(express.json({ limit: '10mb' }));

// ── Health check ─────────────────────────────────────────────────────────────
app.get('/api/health', (_req, res) => res.json({ status: 'ok', timestamp: new Date().toISOString() }));

// ── Routes ────────────────────────────────────────────────────────────────────
app.use('/api', uploadRouter);
app.use('/api', reportsRouter);
app.use('/api', adminRouter);
app.use('/api', exploreRouter);

// ── Manual digest trigger ─────────────────────────────────────────────────────
app.post('/api/digest/trigger', requireAuth, requireAdmin, async (_req, res) => {
  res.json({ status: 'running', message: 'Digest job started — check server logs' });
  setImmediate(() => runDailyDigest().catch(console.error));
});

// ── Crons ─────────────────────────────────────────────────────────────────────
startDigestCron();

// ── Admin bootstrap ───────────────────────────────────────────────────────────
// Creates the first admin user from ADMIN_EMAIL + ADMIN_PASSWORD env vars
// Runs once on server start; safe to re-run (idempotent)
async function bootstrapAdmin() {
  const { ADMIN_EMAIL, ADMIN_PASSWORD, SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY } = process.env;
  if (!ADMIN_EMAIL || !ADMIN_PASSWORD) return;

  try {
    const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

    // Check if user already exists
    const { data: existing } = await admin
      .from('user_profiles')
      .select('id')
      .eq('email', ADMIN_EMAIL)
      .single();

    if (existing) {
      console.log(`[Bootstrap] Admin already exists: ${ADMIN_EMAIL}`);
      return;
    }

    // Create auth user
    const { data: authUser, error: authErr } = await admin.auth.admin.createUser({
      email:         ADMIN_EMAIL,
      password:      ADMIN_PASSWORD,
      email_confirm: true,
      user_metadata: { full_name: 'Admin' },
    });

    if (authErr) {
      // User might exist in auth but not in profiles — try to upsert profile only
      console.warn(`[Bootstrap] Auth create warning: ${authErr.message}`);
      return;
    }

    await admin.from('user_profiles').upsert({
      id:        authUser.user.id,
      full_name: 'Admin',
      email:     ADMIN_EMAIL,
      is_admin:  true,
    });

    console.log(`[Bootstrap] ✅ Admin created: ${ADMIN_EMAIL}`);
  } catch (err) {
    console.error('[Bootstrap] Error:', err.message);
  }
}

bootstrapAdmin();

// ── Global error handler ──────────────────────────────────────────────────────
app.use((err, _req, res, _next) => {
  console.error(err.stack);
  res.status(500).json({ error: err.message });
});

app.listen(PORT, () => {
  console.log(`\n🚀 LeadPulse V2 server running on http://localhost:${PORT}\n`);
  console.log(`   Admin bootstrap: ${process.env.ADMIN_EMAIL ? process.env.ADMIN_EMAIL : 'not configured (set ADMIN_EMAIL + ADMIN_PASSWORD in server/.env)'}`);
  console.log(`   Daily digest cron: 8 AM IST\n`);
});
