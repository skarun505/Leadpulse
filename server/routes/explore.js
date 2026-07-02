import express from 'express';
import { supabase } from '../supabaseClient.js';
import { requireAuth } from '../middleware/auth.js';
import { getUserScope, applyScope } from '../services/accessScope.js';

const router = express.Router();

/**
 * GET /api/explore/pivot
 *
 * Query params:
 *   rows      - field for pivot rows   (stage | sub_stage | owner_name | bank_name | state | month | week)
 *   cols      - field for pivot columns (same options as rows)
 *   values    - aggregation            (count | sum_score | avg_score)
 *   bank      - bank_name filter       (or 'all')
 *   stage     - stage filter           (or '')
 *   owner     - owner_name filter      (or '')
 *   from      - ISO date string        (created_on >=)
 *   to        - ISO date string        (created_on <=)
 *
 * Returns: flat array of { row_label, col_label, value }
 */
router.get('/explore/pivot', requireAuth, async (req, res) => {
  try {
    const scope = await getUserScope(req.user.id);
    const {
      rows  = 'stage',
      cols  = 'owner_name',
      values = 'count',
      bank,
      stage,
      owner,
      from,
      to,
    } = req.query;

    // Allowed column names (whitelist to prevent SQL injection)
    const ALLOWED_FIELDS = {
      stage:            'stage',
      sub_stage:        'sub_stage',
      owner_name:       'owner_name',
      bank_name:        'bank_name',
      state:            'state',
      city:             'city',
      payment_status:   'payment_status',
      source_name:      'source_name',
      source_campaign:  'source_campaign',
      month:      "TO_CHAR(created_on, 'YYYY-MM')",
      week:       "TO_CHAR(DATE_TRUNC('week', created_on), 'YYYY-MM-DD')",
    };

    const ALLOWED_AGGREGATES = {
      count:     'COUNT(*)',
      sum_score: 'SUM(health_score)',
      avg_score: 'ROUND(AVG(health_score)::numeric, 1)',
    };

    const rowExpr = ALLOWED_FIELDS[rows];
    const colExpr = ALLOWED_FIELDS[cols];
    const aggExpr = ALLOWED_AGGREGATES[values];

    if (!rowExpr || !colExpr || !aggExpr) {
      return res.status(400).json({ error: 'Invalid rows/cols/values parameter' });
    }

    // Simple SQL literal escaper to prevent SQL injection
    const escapeSql = (val) => "'" + String(val).replace(/'/g, "''") + "'";

    // Build WHERE conditions
    const conditions = [];

    if (bank && bank !== 'all' && (scope.banks.length === 0 || scope.banks.includes(bank))) {
      conditions.push(`bank_name = ${escapeSql(bank)}`);
    } else if (scope.banks.length > 0) {
      conditions.push(`bank_name IN (${scope.banks.map(escapeSql).join(', ')})`);
    }
    if (owner && owner !== '' && (scope.owners.length === 0 || scope.owners.includes(owner))) {
      conditions.push(`owner_name = ${escapeSql(owner)}`);
    } else if (scope.owners.length > 0) {
      conditions.push(`owner_name IN (${scope.owners.map(escapeSql).join(', ')})`);
    }
    if (stage && stage !== '') conditions.push(`stage = ${escapeSql(stage)}`);
    if (from) conditions.push(`created_on >= ${escapeSql(from)}`);
    if (to) conditions.push(`created_on <= ${escapeSql(to)}`);

    const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const sql = `
      SELECT
        COALESCE(${rowExpr}, 'Unknown') AS row_label,
        COALESCE(${colExpr}, 'Unknown') AS col_label,
        ${aggExpr} AS value
      FROM leads
      ${where}
      GROUP BY 1, 2
      ORDER BY 1, 2
    `;

    const { data, error } = await supabase.rpc('run_readonly_query', { query_text: sql.trim() });
    if (error) return res.status(500).json({ error: error.message });

    res.json(Array.isArray(data) ? data : []);
  } catch (err) {
    console.error('[Explore Pivot]', err);
    res.status(500).json({ error: err.message });
  }
});

/**
 * GET /api/explore/fields
 * Returns distinct values for each filterable dimension (for dropdown population)
 */
router.get('/explore/fields', requireAuth, async (req, res) => {
  try {
    const scope = await getUserScope(req.user.id);

    const scopedQuery = (col) => applyScope(
      supabase.from('leads').select(col).not(col, 'is', null).limit(500),
      scope
    );

    const [banks, stages, owners] = await Promise.all([
      scopedQuery('bank_name'),
      scopedQuery('stage'),
      scopedQuery('owner_name'),
    ]);

    const unique = (rows, key) => [...new Set(rows.map(r => r[key]).filter(Boolean))].sort();

    res.json({
      banks:  unique(banks.data  || [], 'bank_name'),
      stages: unique(stages.data || [], 'stage'),
      owners: unique(owners.data || [], 'owner_name'),
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * GET /api/explore/drill?rows=stage&rowVal=Prospect&cols=owner_name&colVal=Arjun&bank=all
 * Returns raw leads for a clicked pivot cell
 */
router.get('/explore/drill', requireAuth, async (req, res) => {
  try {
    const scope = await getUserScope(req.user.id);
    const { rows, rowVal, cols, colVal, bank, from, to } = req.query;

    const FIELD_COLS = {
      stage: 'stage', sub_stage: 'sub_stage', owner_name: 'owner_name',
      bank_name: 'bank_name', state: 'state',
    };

    let query = supabase
      .from('leads')
      .select('id, lead_name, phone, owner_name, stage, sub_stage, bank_name, state, health_score, created_on')
      .order('created_on', { ascending: false })
      .limit(200);

    query = applyScope(query, scope);
    if (FIELD_COLS[rows] && rowVal && rowVal !== 'Unknown') query = query.eq(FIELD_COLS[rows], rowVal);
    if (FIELD_COLS[cols] && colVal && colVal !== 'Unknown') query = query.eq(FIELD_COLS[cols], colVal);
    if (bank && bank !== 'all' && (scope.banks.length === 0 || scope.banks.includes(bank))) {
      query = query.eq('bank_name', bank);
    }
    if (from) query = query.gte('created_on', from);
    if (to)   query = query.lte('created_on', to);

    const { data, error } = await query;
    if (error) return res.status(500).json({ error: error.message });

    res.json(data || []);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
