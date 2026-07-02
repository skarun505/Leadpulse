// src/hooks/useScope.ts
// Fetches the logged-in user's access scope from /api/me/scope
// Returns { banks, owners, isAdmin, fullName, email, loading }

import { useState, useEffect } from 'react';
import { supabase } from '../supabaseClient';

export interface Scope {
  banks:    string[];
  owners:   string[];
  isAdmin:  boolean;
  fullName: string;
  email:    string;
}

export interface UseScopeResult extends Scope {
  loading: boolean;
  error:   string | null;
  refetch: () => void;
}

export function useScope(): UseScopeResult {
  const [scope,   setScope]   = useState<Scope>({ banks: [], owners: [], isAdmin: false, fullName: '', email: '' });
  const [loading, setLoading] = useState(true);
  const [error,   setError]   = useState<string | null>(null);
  const [tick,    setTick]    = useState(0);

  useEffect(() => {
    let cancelled = false;
    async function fetchScope() {
      setLoading(true);
      setError(null);
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (!session) { setLoading(false); return; }

        const res = await fetch('/api/me/scope', {
          headers: { Authorization: `Bearer ${session.access_token}` },
        });
        if (!res.ok) throw new Error(await res.text());
        const data = await res.json();
        if (!cancelled) setScope(data);
      } catch (err: any) {
        if (!cancelled) setError(err.message);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    fetchScope();
    return () => { cancelled = true; };
  }, [tick]);

  return { ...scope, loading, error, refetch: () => setTick(t => t + 1) };
}
