// server/routes/admin.js
// Admin-only routes: user creation, access config, user management
// All routes require requireAuth + requireAdmin middleware

import express from 'express';
import { createClient } from '@supabase/supabase-js';
import { requireAuth, requireAdmin } from '../middleware/auth.js';

const router = express.Router();

// Service role client — bypasses RLS, admin only
const adminClient = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

// ── User list ────────────────────────────────────────────────────────────────

/**
 * GET /api/admin/users
 * Returns all users with their bank and owner access config
 */
router.get('/admin/users', requireAuth, requireAdmin, async (req, res) => {
  try {
    const { data: profiles, error } = await adminClient
      .from('user_profiles')
      .select(`
        id, full_name, email, is_admin, created_at,
        user_bank_access(bank_name),
        user_owner_access(owner_name)
      `)
      .order('created_at', { ascending: false });

    if (error) return res.status(500).json({ error: error.message });
    res.json(profiles);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── Create user ──────────────────────────────────────────────────────────────

/**
 * POST /api/admin/users
 * Body: { fullName, email, password, bankAccess: [], ownerAccess: [], isAdmin: false }
 */
router.post('/admin/users', requireAuth, requireAdmin, async (req, res) => {
  const { fullName, email, password, bankAccess = [], ownerAccess = [], isAdmin = false } = req.body;

  if (!email || !password) {
    return res.status(400).json({ error: 'email and password are required' });
  }

  try {
    // 1. Create Supabase auth user
    const { data: authUser, error: authError } = await adminClient.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name: fullName },
    });
    if (authError) return res.status(400).json({ error: authError.message });

    const userId = authUser.user.id;

    // 2. Create profile
    const { error: profileError } = await adminClient
      .from('user_profiles')
      .insert({
        id:         userId,
        full_name:  fullName,
        email,
        is_admin:   isAdmin,
        created_by: req.user.id,
      });
    if (profileError) return res.status(500).json({ error: profileError.message });

    // 3. Insert bank access (empty = sees all banks)
    if (bankAccess.length > 0) {
      await adminClient
        .from('user_bank_access')
        .insert(bankAccess.map(b => ({ user_id: userId, bank_name: b })));
    }

    // 4. Insert owner access (empty = sees all owners in their banks)
    if (ownerAccess.length > 0) {
      await adminClient
        .from('user_owner_access')
        .insert(ownerAccess.map(o => ({ user_id: userId, owner_name: o })));
    }

    res.json({ success: true, userId, email });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── Update user access ───────────────────────────────────────────────────────

/**
 * PATCH /api/admin/users/:id
 * Body: { bankAccess: [], ownerAccess: [], isAdmin?: boolean }
 * Replaces bank/owner access entirely (delete+insert pattern)
 */
router.patch('/admin/users/:id', requireAuth, requireAdmin, async (req, res) => {
  const { bankAccess, ownerAccess, isAdmin } = req.body;
  const userId = req.params.id;

  try {
    // Replace bank access
    await adminClient.from('user_bank_access').delete().eq('user_id', userId);
    if (bankAccess?.length > 0) {
      await adminClient.from('user_bank_access').insert(
        bankAccess.map(b => ({ user_id: userId, bank_name: b }))
      );
    }

    // Replace owner access
    await adminClient.from('user_owner_access').delete().eq('user_id', userId);
    if (ownerAccess?.length > 0) {
      await adminClient.from('user_owner_access').insert(
        ownerAccess.map(o => ({ user_id: userId, owner_name: o }))
      );
    }

    // Optionally update is_admin
    if (isAdmin !== undefined) {
      await adminClient
        .from('user_profiles')
        .update({ is_admin: isAdmin })
        .eq('id', userId);
    }

    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── Delete user ──────────────────────────────────────────────────────────────

/**
 * DELETE /api/admin/users/:id
 */
router.delete('/admin/users/:id', requireAuth, requireAdmin, async (req, res) => {
  const userId = req.params.id;
  try {
    // Delete auth user (cascades to profile via ON DELETE CASCADE)
    const { error } = await adminClient.auth.admin.deleteUser(userId);
    if (error) return res.status(500).json({ error: error.message });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── Get distinct owner names (for admin access config UI) ────────────────────

/**
 * GET /api/admin/owners?bank=BankName
 * Returns distinct owner_name values for the given bank
 */
router.get('/admin/owners', requireAuth, requireAdmin, async (req, res) => {
  try {
    const { bank } = req.query;
    let query = adminClient.from('leads').select('owner_name').not('owner_name', 'is', null);
    if (bank && bank !== 'all') query = query.eq('bank_name', bank);
    const { data, error } = await query;
    if (error) return res.status(500).json({ error: error.message });
    const unique = [...new Set(data.map(r => r.owner_name))].sort();
    res.json(unique);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
