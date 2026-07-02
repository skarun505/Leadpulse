// server/routes/reports.js — V2
// All data routes are auth-protected and scope-filtered

import express from 'express';
import { supabase } from '../supabaseClient.js';
import { naturalLanguageQuery } from '../services/nlQuery.js';
import { scoreLeadsBatch } from '../services/scoreLeads.js';
import { requireAuth, requireAdmin } from '../middleware/auth.js';
import { getUserScope, applyScope } from '../services/accessScope.js';

const router = express.Router();

// ── Me / Scope ───────────────────────────────────────────────────────────────

/**
 * GET /api/me/scope
 * Returns the logged-in user's access scope: { banks, owners, isAdmin }
 */
router.get('/me/scope', requireAuth, async (req, res) => {
  try {
    const scope = await getUserScope(req.user.id);

    // Also fetch is_admin flag
    const { data: profile } = await supabase
      .from('user_profiles')
      .select('is_admin, full_name')
      .eq('id', req.user.id)
      .single();

    res.json({
      ...scope,
      isAdmin:  profile?.is_admin  ?? false,
      fullName: profile?.full_name ?? req.user.email,
      email:    req.user.email,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── Stage Counts ─────────────────────────────────────────────────────────────

/**
 * GET /api/reports/stage-counts?bank=&owner=&from=&to=
 */
router.get('/reports/stage-counts', requireAuth, async (req, res) => {
  try {
    const scope = await getUserScope(req.user.id);
    const { bank, owner, from: dateFrom, to: dateTo } = req.query;

    // Bank filter: use query param if within scope, else use scope
    const effectiveBank = bank && bank !== 'all'
      ? (scope.banks.length === 0 || scope.banks.includes(bank) ? bank : null)
      : null;
    const effectiveOwner = owner || (scope.owners.length === 1 ? scope.owners[0] : null);

    const { data, error } = await supabase.rpc('get_stage_counts', {
      p_bank:      effectiveBank,
      p_owner:     effectiveOwner,
      p_date_from: dateFrom || null,
      p_date_to:   dateTo   || null,
    });
    if (error) return res.status(500).json({ error: error.message });
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── Bank Overview (CEO / overview view) ──────────────────────────────────────

/**
 * GET /api/reports/bank-overview?from=&to=
 */
router.get('/reports/bank-overview', requireAuth, async (req, res) => {
  try {
    const scope = await getUserScope(req.user.id);
    const { from: dateFrom, to: dateTo } = req.query;

    const { data, error } = await supabase.rpc('get_bank_overview', {
      p_date_from: dateFrom || null,
      p_date_to:   dateTo   || null,
    });
    if (error) return res.status(500).json({ error: error.message });

    // Filter by scope if not admin
    const filtered = scope.banks.length > 0
      ? data.filter(r => scope.banks.includes(r.bank_name))
      : data;

    res.json(filtered);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── Owner Scorecard ───────────────────────────────────────────────────────────

/**
 * GET /api/reports/owner-scorecard?bank=&from=&to=
 */
router.get('/reports/owner-scorecard', requireAuth, async (req, res) => {
  try {
    const scope = await getUserScope(req.user.id);
    const { bank, from: dateFrom, to: dateTo } = req.query;

    const effectiveBank = bank && bank !== 'all'
      ? (scope.banks.length === 0 || scope.banks.includes(bank) ? bank : null)
      : null;

    const { data, error } = await supabase.rpc('get_owner_scorecard', {
      p_bank:      effectiveBank,
      p_date_from: dateFrom || null,
      p_date_to:   dateTo   || null,
    });
    if (error) return res.status(500).json({ error: error.message });

    // Filter by owner scope
    const filtered = scope.owners.length > 0
      ? data.filter(r => scope.owners.includes(r.owner_name))
      : data;

    res.json(filtered);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── Calling Quality ───────────────────────────────────────────────────────────

/**
 * GET /api/reports/calling-quality?bank=&from=&to=
 */
router.get('/reports/calling-quality', requireAuth, async (req, res) => {
  try {
    const scope = await getUserScope(req.user.id);
    const { bank, from: dateFrom, to: dateTo } = req.query;

    const effectiveBank = bank && bank !== 'all'
      ? (scope.banks.length === 0 || scope.banks.includes(bank) ? bank : null)
      : null;

    const { data, error } = await supabase.rpc('get_calling_quality', {
      p_bank:      effectiveBank,
      p_date_from: dateFrom || null,
      p_date_to:   dateTo   || null,
    });
    if (error) return res.status(500).json({ error: error.message });

    const filtered = scope.owners.length > 0
      ? data.filter(r => scope.owners.includes(r.owner_name))
      : data;

    res.json(filtered);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── Bottlenecks ───────────────────────────────────────────────────────────────

/**
 * GET /api/reports/bottlenecks?bank=&days=7
 */
router.get('/reports/bottlenecks', requireAuth, async (req, res) => {
  try {
    const scope = await getUserScope(req.user.id);
    const { bank, days = 7 } = req.query;

    const effectiveBank = bank && bank !== 'all'
      ? (scope.banks.length === 0 || scope.banks.includes(bank) ? bank : null)
      : null;

    const { data, error } = await supabase.rpc('get_bottlenecks', {
      p_bank: effectiveBank,
      p_days: parseInt(days),
    });
    if (error) return res.status(500).json({ error: error.message });
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── State Counts ─────────────────────────────────────────────────────────────

/**
 * GET /api/reports/state-counts?bank=&metric=leads|conversions|rnr_rate
 */
router.get('/reports/state-counts', requireAuth, async (req, res) => {
  try {
    const scope = await getUserScope(req.user.id);
    const { bank, metric = 'leads' } = req.query;

    let query = supabase.from('leads').select('state, payment_status, sub_stage');
    query = applyScope(query, scope);
    if (bank && bank !== 'all' && (scope.banks.length === 0 || scope.banks.includes(bank))) {
      query = query.eq('bank_name', bank);
    }

    const { data: leads } = await query;
    const stateMap = {};
    (leads || []).forEach(l => {
      const s = l.state || 'Unknown';
      const m = stateMap[s] || { total: 0, paid: 0, rnr: 0 };
      m.total++;
      if (l.payment_status === 'Paid') m.paid++;
      if (l.sub_stage?.toLowerCase().includes('rnr')) m.rnr++;
      stateMap[s] = m;
    });

    const total = Object.values(stateMap).reduce((s, m) => s + m.total, 0);
    const result = Object.entries(stateMap).map(([state, m]) => ({
      state,
      value: metric === 'conversions' ? m.paid : metric === 'rnr_rate' ? +(m.rnr / m.total).toFixed(2) : m.total,
      pct:   +(m.total / total).toFixed(2),
    })).sort((a, b) => b.value - a.value);

    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── Source Effectiveness ──────────────────────────────────────────────────────

/**
 * GET /api/reports/source-effectiveness?bank=&from=&to=
 */
router.get('/reports/source-effectiveness', requireAuth, async (req, res) => {
  try {
    const scope = await getUserScope(req.user.id);
    const { bank, from: dateFrom, to: dateTo } = req.query;

    let query = supabase.from('leads').select('source_name, payment_status, created_on');
    query = applyScope(query, scope);
    if (bank && bank !== 'all' && (scope.banks.length === 0 || scope.banks.includes(bank))) {
      query = query.eq('bank_name', bank);
    }
    if (dateFrom) query = query.gte('created_on', dateFrom);
    if (dateTo)   query = query.lte('created_on', dateTo + 'T23:59:59');

    const { data, error } = await query;
    if (error) return res.status(500).json({ error: error.message });

    const sourceMap = {};
    (data || []).forEach(l => {
      const s = l.source_name || 'Direct / Unknown';
      const m = sourceMap[s] || { total_leads: 0, paid_leads: 0 };
      m.total_leads++;
      if (l.payment_status === 'Paid') m.paid_leads++;
      sourceMap[s] = m;
    });

    const result = Object.entries(sourceMap)
      .map(([source_name, m]) => ({
        source_name,
        total_leads: m.total_leads,
        paid_leads: m.paid_leads,
        conversion_rate: m.total_leads > 0 ? Math.round((m.paid_leads / m.total_leads) * 100) : 0,
      }))
      .sort((a, b) => b.paid_leads - a.paid_leads || b.total_leads - a.total_leads)
      .slice(0, 15);

    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── Actuals (for Target Tracker) ─────────────────────────────────────────────

/**
 * GET /api/reports/actuals?bank=&month=YYYY-MM
 */
router.get('/reports/actuals', requireAuth, async (req, res) => {
  try {
    const scope = await getUserScope(req.user.id);
    const { bank, month } = req.query;
    const [year, mon] = month
      ? String(month).split('-').map(Number)
      : [new Date().getFullYear(), new Date().getMonth() + 1];

    const monthStart = new Date(year, mon - 1, 1).toISOString();
    const monthEnd   = new Date(year, mon, 0, 23, 59, 59).toISOString();

    let query = supabase
      .from('leads')
      .select('owner_name, bank_name, payment_status, modified_on')
      .gte('modified_on', monthStart)
      .lte('modified_on', monthEnd)
      .not('owner_name', 'is', null);

    query = applyScope(query, scope);
    if (bank && bank !== 'all' && (scope.banks.length === 0 || scope.banks.includes(bank))) {
      query = query.eq('bank_name', bank);
    }

    const { data, error } = await query;
    if (error) return res.status(500).json({ error: error.message });

    const ownerMap = {};
    (data || []).forEach(l => {
      const o = ownerMap[l.owner_name] || { owner_name: l.owner_name, bank_name: l.bank_name, actual_leads: 0, actual_conversions: 0 };
      o.actual_leads++;
      if (l.payment_status === 'Paid') o.actual_conversions++;
      ownerMap[l.owner_name] = o;
    });

    res.json(Object.values(ownerMap).sort((a, b) => b.actual_leads - a.actual_leads));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── Pivot ─────────────────────────────────────────────────────────────────────

/**
 * GET /api/reports/pivot?bank=
 */
router.get('/reports/pivot', requireAuth, async (req, res) => {
  try {
    const scope = await getUserScope(req.user.id);
    const { bank } = req.query;

    let query = supabase.from('leads').select('stage, sub_stage, owner_name');
    query = applyScope(query, scope);
    if (bank && bank !== 'all') query = query.eq('bank_name', bank);

    const { data: leads, error } = await query;
    if (error) return res.status(500).json({ error: error.message });

    const ownersSet = new Set();
    const pivot = {};

    (leads || []).forEach(l => {
      const stage = l.stage || '(blank)';
      const sub   = l.sub_stage || '(blank)';
      const owner = l.owner_name || 'Unknown';
      ownersSet.add(owner);

      if (!pivot[stage]) pivot[stage] = { _total: 0, _owners: {}, subStages: {} };
      pivot[stage]._total++;
      pivot[stage]._owners[owner] = (pivot[stage]._owners[owner] || 0) + 1;

      if (!pivot[stage].subStages[sub]) pivot[stage].subStages[sub] = { _total: 0, _owners: {} };
      pivot[stage].subStages[sub]._total++;
      pivot[stage].subStages[sub]._owners[owner] = (pivot[stage].subStages[sub]._owners[owner] || 0) + 1;
    });

    res.json({ owners: Array.from(ownersSet).sort(), pivot });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── Banks list ────────────────────────────────────────────────────────────────

/**
 * GET /api/banks — returns distinct bank names visible to this user
 */
router.get('/banks', requireAuth, async (req, res) => {
  try {
    const scope = await getUserScope(req.user.id);

    if (scope.banks.length > 0) {
      // Scoped user — return only their banks
      return res.json(scope.banks.sort());
    }

    // Admin — return all distinct from DB
    const { data, error } = await supabase
      .from('leads')
      .select('bank_name')
      .order('bank_name');
    if (error) return res.status(500).json({ error: error.message });
    res.json([...new Set(data.map(r => r.bank_name).filter(Boolean))]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── Leads list ────────────────────────────────────────────────────────────────

/**
 * GET /api/leads?stage=&bank=&owner=&page=1&limit=20&sort=&order=&notCalled=&duplicatesOnly=
 */
router.get('/leads', requireAuth, async (req, res) => {
  try {
    const scope = await getUserScope(req.user.id);
    const {
      stage, bank, owner, page = 1, limit = 20,
      sort = 'uploaded_at', order = 'desc',
      duplicatesOnly, notCalled, q,
    } = req.query;

    const pageNum  = parseInt(String(page));
    const limitNum = parseInt(String(limit));
    const from = (pageNum - 1) * limitNum;
    const to   = from + limitNum - 1;

    let query = supabase
      .from('leads')
      .select(
        'opportunity_id, lead_name, owner_name, stage, sub_stage, bank_name, batch_no, ' +
        'source_name, created_on, payment_status, health_score, health_reason, is_duplicate, phone, email',
        { count: 'exact' }
      )
      .order(sort, { ascending: order === 'asc' })
      .range(from, to);

    query = applyScope(query, scope);
    if (stage && stage !== 'all') query = query.eq('stage', stage);
    if (bank  && bank  !== 'all' && (scope.banks.length === 0 || scope.banks.includes(bank))) {
      query = query.eq('bank_name', bank);
    }
    if (owner) query = query.eq('owner_name', owner);
    if (q && String(q).trim()) {
      const term = String(q).trim().replace(/[%,]/g, '');
      query = query.or(
        `lead_name.ilike.%${term}%,owner_name.ilike.%${term}%,phone.ilike.%${term}%,email.ilike.%${term}%,opportunity_id.ilike.%${term}%`
      );
    }
    if (duplicatesOnly === 'true') query = query.eq('is_duplicate', true);
    if (notCalled === 'true') {
      query = query.or('outbound_attempts.is.null,outbound_attempts.eq.0').eq('stage', 'Prospect');
    }

    const { data, error, count } = await query;
    if (error) return res.status(500).json({ error: error.message });
    res.json({ leads: data, total: count, page: pageNum, limit: limitNum });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── Lead detail ───────────────────────────────────────────────────────────────

/**
 * GET /api/leads/:opportunityId
 */
router.get('/leads/:opportunityId', requireAuth, async (req, res) => {
  try {
    const scope = await getUserScope(req.user.id);
    let query = supabase
      .from('leads')
      .select('*')
      .eq('opportunity_id', req.params.opportunityId)
      .single();

    const { data, error } = await query;
    if (error) return res.status(404).json({ error: 'Lead not found' });

    // Scope check
    if (scope.banks.length > 0 && !scope.banks.includes(data.bank_name)) {
      return res.status(403).json({ error: 'Access denied' });
    }
    if (scope.owners.length > 0 && !scope.owners.includes(data.owner_name)) {
      return res.status(403).json({ error: 'Access denied' });
    }

    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * PATCH /api/leads/:opportunityId
 * Body: { stage, sub_stage, comment, notes }
 */
router.patch('/leads/:opportunityId', requireAuth, async (req, res) => {
  try {
    const scope = await getUserScope(req.user.id);
    const { stage, sub_stage, comment, notes } = req.body;

    // Fetch current lead to detect stage change and verify scope
    const { data: current, error: fetchErr } = await supabase
      .from('leads')
      .select('opportunity_id, stage, sub_stage, bank_name, owner_name')
      .eq('opportunity_id', req.params.opportunityId)
      .single();

    if (fetchErr || !current) return res.status(404).json({ error: 'Lead not found' });
    if (scope.banks.length  > 0 && !scope.banks.includes(current.bank_name))  return res.status(403).json({ error: 'Access denied' });
    if (scope.owners.length > 0 && !scope.owners.includes(current.owner_name)) return res.status(403).json({ error: 'Access denied' });

    // Update lead
    const updates = { last_synced_at: new Date().toISOString() };
    if (stage     !== undefined) updates.stage     = stage;
    if (sub_stage !== undefined) updates.sub_stage = sub_stage;
    if (comment   !== undefined) updates.comment   = comment;
    if (notes     !== undefined) updates.notes     = notes;

    const { data: updated, error } = await supabase
      .from('leads')
      .update(updates)
      .eq('opportunity_id', req.params.opportunityId)
      .select()
      .single();
    if (error) return res.status(500).json({ error: error.message });

    // Log stage change if stage or sub_stage changed
    if (stage !== undefined && (current.stage !== stage || current.sub_stage !== sub_stage)) {
      await supabase.from('stage_history').insert({
        opportunity_id: req.params.opportunityId,
        from_stage:     current.stage,
        to_stage:       stage,
        from_sub_stage: current.sub_stage,
        to_sub_stage:   sub_stage,
        changed_at:     new Date().toISOString(),
      });
    }

    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * GET /api/leads/:opportunityId/history
 */
router.get('/leads/:opportunityId/history', requireAuth, async (req, res) => {
  try {
    const scope = await getUserScope(req.user.id);

    const { data: lead, error: leadErr } = await supabase
      .from('leads')
      .select('bank_name, owner_name')
      .eq('opportunity_id', req.params.opportunityId)
      .single();
    if (leadErr || !lead) return res.status(404).json({ error: 'Lead not found' });
    if (scope.banks.length  > 0 && !scope.banks.includes(lead.bank_name))   return res.status(403).json({ error: 'Access denied' });
    if (scope.owners.length > 0 && !scope.owners.includes(lead.owner_name)) return res.status(403).json({ error: 'Access denied' });

    const { data, error } = await supabase
      .from('stage_history')
      .select('*')
      .eq('opportunity_id', req.params.opportunityId)
      .order('changed_at', { ascending: true });
    if (error) return res.status(500).json({ error: error.message });
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── Priority Leads ────────────────────────────────────────────────────────────

/**
 * GET /api/leads/priority?bank=&limit=10
 */
router.get('/leads/priority', requireAuth, async (req, res) => {
  try {
    const scope = await getUserScope(req.user.id);
    const { bank, limit = 10 } = req.query;

    let query = supabase
      .from('leads')
      .select('opportunity_id, lead_name, phone, owner_name, stage, sub_stage, health_score, health_reason, bank_name, state')
      .eq('status', 'Open')
      .not('health_score', 'is', null)
      .order('health_score', { ascending: false })
      .limit(parseInt(limit));

    query = applyScope(query, scope);
    if (bank && bank !== 'all') query = query.eq('bank_name', bank);

    const { data, error } = await query;
    if (error) return res.status(500).json({ error: error.message });
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── Follow-ups ────────────────────────────────────────────────────────────────

router.get('/follow-ups/today', requireAuth, async (req, res) => {
  try {
    const todayStart = new Date(); todayStart.setHours(0,  0,  0,   0);
    const todayEnd   = new Date(); todayEnd.setHours(23, 59, 59, 999);
    const { data, error } = await supabase
      .from('follow_ups')
      .select('id, scheduled_at, note, completed, lead:leads(opportunity_id, lead_name, phone, bank_name, stage)')
      .gte('scheduled_at', todayStart.toISOString())
      .lte('scheduled_at', todayEnd.toISOString())
      .eq('completed', false)
      .order('scheduled_at');
    if (error) return res.status(500).json({ error: error.message });
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/follow-ups/missed', requireAuth, async (req, res) => {
  try {
    const todayStart = new Date(); todayStart.setHours(0, 0, 0, 0);
    const { data, error } = await supabase
      .from('follow_ups')
      .select('id, scheduled_at, note, completed, lead:leads(opportunity_id, lead_name, phone, bank_name, stage)')
      .lt('scheduled_at', todayStart.toISOString())
      .eq('completed', false)
      .order('scheduled_at');
    if (error) return res.status(500).json({ error: error.message });
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/follow-ups', requireAuth, async (req, res) => {
  try {
    const { opportunity_id, scheduled_at, note } = req.body;
    const { data, error } = await supabase
      .from('follow_ups')
      .insert({ opportunity_id, scheduled_at, note, created_by: req.user.id })
      .select()
      .single();
    if (error) return res.status(500).json({ error: error.message });
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.patch('/follow-ups/:id/complete', requireAuth, async (req, res) => {
  try {
    const { data, error } = await supabase
      .from('follow_ups')
      .update({ completed: true, completed_at: new Date().toISOString() })
      .eq('id', req.params.id)
      .select()
      .single();
    if (error) return res.status(500).json({ error: error.message });
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── Targets ───────────────────────────────────────────────────────────────────

router.get('/targets', requireAuth, async (req, res) => {
  try {
    const { bank, month } = req.query;
    const monthDate = month
      ? `${month}-01`
      : `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}-01`;

    let query = supabase.from('targets').select('*').eq('month', monthDate);
    if (bank && bank !== 'all') query = query.eq('bank_name', bank);
    const { data, error } = await query;
    if (error) return res.status(500).json({ error: error.message });
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/targets', requireAuth, async (req, res) => {
  try {
    const { bank_name, owner_name, month, target_leads, target_conversions } = req.body;
    const monthDate = month
      ? `${month}-01`
      : `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}-01`;

    const { data, error } = await supabase
      .from('targets')
      .upsert(
        { bank_name, owner_name: owner_name || null, month: monthDate, target_leads, target_conversions },
        { onConflict: 'bank_name,owner_name,month' }
      )
      .select()
      .single();
    if (error) return res.status(500).json({ error: error.message });
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── NL Query ──────────────────────────────────────────────────────────────────

router.post('/nl-query', requireAuth, async (req, res) => {
  try {
    const scope = await getUserScope(req.user.id);
    const { question } = req.body;
    if (!question) return res.status(400).json({ error: 'question is required' });
    const result = await naturalLanguageQuery(question, scope);
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── Score trigger ─────────────────────────────────────────────────────────────

router.post('/score/:bankName', requireAuth, requireAdmin, async (req, res) => {
  try {
    await scoreLeadsBatch(req.params.bankName);
    res.json({ success: true, message: `Scoring triggered for ${req.params.bankName}` });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── Upload history ────────────────────────────────────────────────────────────

router.get('/reports/uploads', requireAuth, async (req, res) => {
  try {
    const scope = await getUserScope(req.user.id);
    const { limit = 20 } = req.query;

    let query = supabase
      .from('uploads')
      .select('*')
      .order('uploaded_at', { ascending: false })
      .limit(parseInt(limit));

    if (scope.banks.length > 0) query = query.in('bank_name', scope.banks);

    const { data, error } = await query;
    if (error) return res.status(500).json({ error: error.message });
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
