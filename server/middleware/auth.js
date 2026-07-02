// server/middleware/auth.js
// Validates Supabase JWT from Authorization: Bearer <token> header
// Attaches req.user = { id, email } for downstream use

import { createClient } from '@supabase/supabase-js';

// Use anon key to validate JWTs — safe for this purpose
const authClient = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_ANON_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY
);

/**
 * requireAuth — all data routes must pass this middleware.
 * Extracts the Supabase JWT from the Authorization header,
 * validates it, and attaches req.user.
 */
export async function requireAuth(req, res, next) {
  const authHeader = req.headers['authorization'];
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Missing or invalid Authorization header' });
  }

  const token = authHeader.slice(7);

  try {
    const { data: { user }, error } = await authClient.auth.getUser(token);
    if (error || !user) {
      return res.status(401).json({ error: 'Invalid or expired token' });
    }
    req.user = { id: user.id, email: user.email };
    req.token = token;
    next();
  } catch (err) {
    res.status(401).json({ error: 'Auth check failed: ' + err.message });
  }
}

/**
 * requireAdmin — checks is_admin flag on user_profiles.
 * Must be used AFTER requireAuth.
 */
export async function requireAdmin(req, res, next) {
  if (!req.user) return res.status(401).json({ error: 'Not authenticated' });

  try {
    const adminClient = createClient(
      process.env.SUPABASE_URL,
      process.env.SUPABASE_SERVICE_ROLE_KEY
    );
    const { data: profile } = await adminClient
      .from('user_profiles')
      .select('is_admin')
      .eq('id', req.user.id)
      .single();

    if (!profile?.is_admin) {
      return res.status(403).json({ error: 'Admin access required' });
    }
    req.isAdmin = true;
    next();
  } catch (err) {
    res.status(500).json({ error: 'Admin check failed: ' + err.message });
  }
}
