// server/routes/upload.js  — V2
// Accepts Excel (.xlsx) or CSV via multipart form
// UPSERT by opportunity_id — never duplicates on re-upload
// Logs stage changes to stage_history, logs upload to uploads table

import express from 'express';
import multer from 'multer';
import * as XLSX from 'xlsx';
import { supabase } from '../supabaseClient.js';
import { COLUMN_MAP, coerceValue } from '../services/columnMap.js';
import { requireAuth } from '../middleware/auth.js';
import { detectAndFlagDuplicates } from '../services/detectDuplicates.js';

const router = express.Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 100 * 1024 * 1024 }, // 100 MB — large exports are common
});

/**
 * POST /api/upload
 * Body: multipart/form-data
 *   file       — .xlsx or .csv file
 *   bankName   — one of the 25 banks (optional override; normally in Excel)
 *   periodType — 'daily' | 'weekly' | 'monthly'
 *   periodLabel — '2026-06-25' | 'Week 26' | 'June 2026'
 *   uploadedBy — uploader email
 */
router.post('/upload', requireAuth, upload.single('file'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'No file uploaded' });

    const { bankName, periodType, periodLabel } = req.body;
    const uploadedBy = req.user?.email || req.body.uploadedBy || 'system';

    // ── Parse file ────────────────────────────────────────────────
    let rawRows;
    const filename = req.file.originalname.toLowerCase();

    if (filename.endsWith('.xlsx') || filename.endsWith('.xls')) {
      const wb = XLSX.read(req.file.buffer, { type: 'buffer', cellDates: true });
      const ws = wb.Sheets[wb.SheetNames[0]];
      rawRows = XLSX.utils.sheet_to_json(ws, { defval: null, raw: false });
    } else {
      // CSV fallback
      const { parse } = await import('csv-parse/sync');
      const text = req.file.buffer.toString('utf-8');
      rawRows = parse(text, { columns: true, skip_empty_lines: true, bom: true });
    }

    if (!rawRows || rawRows.length === 0) {
      return res.status(400).json({ error: 'File is empty or has no data rows' });
    }

    // All possible upsert targets — every dbCol that COLUMN_MAP can produce,
    // so a CSV/Excel export never silently loses a mapped field. Kept as an
    // explicit whitelist (rather than "map everything") so a typo'd or
    // renamed DB column fails loudly instead of erroring the whole upsert.
    const VALID_DB_COLUMNS = new Set(Object.values(COLUMN_MAP));

    // ── Map columns ───────────────────────────────────────────────
    const mappedRows = rawRows.map(row => {
      const mapped = { raw_json: row };
      for (const [excelCol, dbCol] of Object.entries(COLUMN_MAP)) {
        if (VALID_DB_COLUMNS.has(dbCol)) {
          const val = row[excelCol];
          mapped[dbCol] = coerceValue(dbCol, val);
        }
      }
      // Bank name from form overrides Excel column (safer for cross-program uploads)
      if (bankName) mapped.bank_name = bankName;
      mapped.uploaded_at = new Date().toISOString();
      return mapped;
    });

    // ── Filter: must have opportunity_id ─────────────────────────
    const validRows = mappedRows.filter(r => r.opportunity_id);
    if (validRows.length === 0) {
      return res.status(400).json({ error: 'No rows with a valid Opportunity Id found' });
    }

    // ── Diff: which are new vs existing ──────────────────────────
    const uploadedIds = validRows.map(r => r.opportunity_id);

    // Fetch in chunks of 1000 (Supabase .in() limit)
    const existingRows = [];
    for (let i = 0; i < uploadedIds.length; i += 1000) {
      const chunk = uploadedIds.slice(i, i + 1000);
      const { data } = await supabase
        .from('leads')
        .select('opportunity_id, stage, sub_stage')
        .in('opportunity_id', chunk);
      if (data) existingRows.push(...data);
    }

    const existingMap = new Map(existingRows.map(r => [r.opportunity_id, r]));
    const newRows     = validRows.filter(r => !existingMap.has(r.opportunity_id));
    const updatedRows = validRows.filter(r =>  existingMap.has(r.opportunity_id));

    // ── Detect stage changes ──────────────────────────────────────
    const stageChanges = [];
    for (const row of updatedRows) {
      const prev = existingMap.get(row.opportunity_id);
      if (prev.stage !== row.stage || prev.sub_stage !== row.sub_stage) {
        stageChanges.push({
          opportunity_id: row.opportunity_id,
          from_stage:     prev.stage,
          to_stage:       row.stage,
          from_sub_stage: prev.sub_stage,
          to_sub_stage:   row.sub_stage,
          changed_at:     new Date().toISOString(),
        });
      }
    }

    // ── Upsert in chunks of 500 ───────────────────────────────────
    const CHUNK = 500;
    const upsertedIds = []; // { id, opportunity_id } for every row written this request
    for (let i = 0; i < validRows.length; i += CHUNK) {
      const chunk = validRows.slice(i, i + CHUNK);
      const { data, error } = await supabase
        .from('leads')
        .upsert(chunk, { onConflict: 'opportunity_id' })
        .select('id, opportunity_id');
      if (error) {
        return res.status(500).json({
          error: error.message,
          failedChunk: Math.floor(i / CHUNK),
          hint: error.hint,
        });
      }
      if (data) upsertedIds.push(...data);
    }

    // ── Log the upload ────────────────────────────────────────────
    const { data: uploadLog, error: uploadLogError } = await supabase
      .from('uploads')
      .insert({
        bank_name:    bankName || (validRows[0]?.bank_name ?? 'Unknown'),
        file_name:    req.file.originalname,
        period_type:  periodType || null,
        period_label: periodLabel || null,
        total_rows:   validRows.length,
        new_rows:     newRows.length,
        updated_rows: updatedRows.length,
        uploaded_by:  uploadedBy,
      })
      .select()
      .single();
    if (uploadLogError) {
      console.error('[Upload V2] Failed to log upload:', uploadLogError.message);
    }

    // ── Log stage changes (attach upload id) ──────────────────────
    if (stageChanges.length > 0) {
      const tagged = stageChanges.map(sc => ({
        ...sc,
        detected_on_upload: uploadLog?.id ?? null,
      }));
      const { error: historyError } = await supabase.from('stage_history').insert(tagged);
      if (historyError) console.error('[Upload V2] Failed to log stage_history:', historyError.message);
    }

    // ── Duplicate detection on newly-inserted leads only ───────────
    const newOppIds = new Set(newRows.map(r => r.opportunity_id));
    const newLeadIds = upsertedIds.filter(r => newOppIds.has(r.opportunity_id)).map(r => r.id);
    let duplicateDetails = [];
    if (newLeadIds.length > 0) {
      try {
        duplicateDetails = await detectAndFlagDuplicates(newLeadIds);
      } catch (err) {
        console.error('[Upload V2] Duplicate detection failed:', err.message);
      }
    }

    // ── Respond ───────────────────────────────────────────────────
    res.json({
      success:      true,
      total:        validRows.length,
      new:          newRows.length,
      updated:      updatedRows.length,
      stageChanges: stageChanges.length,
      uploadId:     uploadLog?.id,
      duplicates:   duplicateDetails.length,
      duplicateDetails,
    });

  } catch (err) {
    console.error('[Upload V2]', err);
    res.status(500).json({ error: err.message });
  }
});

/**
 * GET /api/uploads — list recent upload history
 */
router.get('/uploads', requireAuth, async (req, res) => {
  try {
    const { bank, limit = 20 } = req.query;
    let query = supabase
      .from('uploads')
      .select('*')
      .order('uploaded_at', { ascending: false })
      .limit(parseInt(limit));
    if (bank && bank !== 'all') query = query.eq('bank_name', bank);
    const { data, error } = await query;
    if (error) return res.status(500).json({ error: error.message });
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
