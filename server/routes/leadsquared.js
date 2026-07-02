import express from 'express';
import { runSync, fetchFieldMetadata, getLastSyncState } from '../services/leadsquaredSync.js';

const router = express.Router();

// Track if a sync is already running (avoid parallel syncs)
let syncRunning = false;
let lastSyncResult = null;

/**
 * GET /api/leadsquared/status
 * Returns sync status and last sync info
 */
router.get('/leadsquared/status', async (req, res) => {
  try {
    const state = await getLastSyncState();
    res.json({
      running: syncRunning,
      lastSync: state,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * GET /api/leadsquared/fields
 * Returns the raw field metadata from LeadSquared so you can see actual field names
 */
router.get('/leadsquared/fields', async (req, res) => {
  try {
    const fields = await fetchFieldMetadata();
    res.json(fields);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * POST /api/leadsquared/sync
 * Triggers a sync. Body: { mode: 'full' | 'incremental' }
 * Uses SSE to stream progress back to the client.
 */
router.post('/leadsquared/sync', async (req, res) => {
  if (syncRunning) {
    return res.status(409).json({ error: 'A sync is already running. Please wait.' });
  }

  const mode = req.body?.mode || 'incremental';

  // Use Server-Sent Events for live progress
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  const send = (data) => {
    res.write(`data: ${JSON.stringify(data)}\n\n`);
  };

  syncRunning = true;
  send({ type: 'start', mode });

  try {
    const result = await runSync({
      mode,
      onProgress: (pages, total) => {
        send({ type: 'progress', pages, total });
      },
    });

    lastSyncResult = result;
    send({ type: 'done', ...result });
  } catch (err) {
    console.error('[LSQ Sync Route]', err);
    send({ type: 'error', message: err.message });
  } finally {
    syncRunning = false;
    res.end();
  }
});

export default router;
