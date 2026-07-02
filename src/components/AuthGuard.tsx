// src/components/AuthGuard.tsx
// Wraps protected routes. Shows Login in place if no session.

import { useEffect, useState } from 'react';
import { supabase } from '../supabaseClient';
import Login from '../pages/Login';

interface AuthGuardProps {
  children: React.ReactNode;
  onAuthChange?: (session: any) => void;
}

export default function AuthGuard({ children, onAuthChange }: AuthGuardProps) {
  const [session, setSession] = useState<any>(undefined); // undefined = loading

  useEffect(() => {
    // Get initial session
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      onAuthChange?.(session);
    });

    // Listen for auth changes (login / logout)
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session);
      onAuthChange?.(session);
    });

    return () => subscription.unsubscribe();
  }, []);

  if (session === undefined) {
    // Still loading session
    return (
      <div style={{
        minHeight: '100vh', display: 'flex', alignItems: 'center',
        justifyContent: 'center', background: 'var(--bg)',
      }}>
        <div style={{ textAlign: 'center' }}>
          <div style={{ fontSize: 32, marginBottom: 12 }}>⚡</div>
          <p style={{ color: 'var(--text-dim)', fontSize: 13 }}>Loading…</p>
        </div>
      </div>
    );
  }

  if (!session) {
    // Not authenticated — show login in place (no router needed)
    return <Login />;
  }

  return <>{children}</>;
}
