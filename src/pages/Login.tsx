// src/pages/Login.tsx
import { useState } from 'react';
import { supabase } from '../supabaseClient';

export default function Login() {
  const [email,    setEmail]    = useState('');
  const [password, setPassword] = useState('');
  const [error,    setError]    = useState('');
  const [loading,  setLoading]  = useState(false);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    setLoading(false);
    if (error) return setError(error.message);
    // AuthGuard / App will redirect automatically via onAuthStateChange
  }

  return (
    <div style={{
      minHeight: '100vh',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      background: 'var(--bg)',
      padding: 24,
      position: 'relative',
      overflow: 'hidden',
    }}>
      {/* Ambient glows */}
      <div style={{
        position: 'absolute', top: '10%', left: '10%',
        width: '40vw', height: '40vw',
        background: 'var(--accent-glow)', filter: 'blur(120px)',
        borderRadius: '50%', opacity: 0.4, pointerEvents: 'none',
      }} />
      <div style={{
        position: 'absolute', bottom: '10%', right: '10%',
        width: '30vw', height: '30vw',
        background: 'rgba(139,92,246,0.25)', filter: 'blur(100px)',
        borderRadius: '50%', opacity: 0.3, pointerEvents: 'none',
      }} />

      <div className="card animate-in" style={{
        maxWidth: 400, width: '100%',
        padding: '40px 36px',
        borderColor: 'rgba(99,102,241,0.25)',
        position: 'relative', zIndex: 1,
      }}>
        {/* Logo */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 36 }}>
          <div style={{
            width: 48, height: 48, borderRadius: 14,
            background: 'linear-gradient(135deg, #6366f1, #8b5cf6)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: 22, boxShadow: '0 8px 24px rgba(99,102,241,0.45)',
          }}>⚡</div>
          <div>
            <div className="gradient-text" style={{ fontSize: 24, fontWeight: 800, lineHeight: 1.2 }}>
              LeadPulse
            </div>
            <div style={{ fontSize: 11, color: 'var(--text-dim)', letterSpacing: '0.1em', marginTop: 2 }}>
              ANALYTICS · SUBIX
            </div>
          </div>
        </div>

        <h2 style={{ fontSize: 18, fontWeight: 700, marginBottom: 6, color: 'var(--text)' }}>
          Welcome back
        </h2>
        <p style={{ fontSize: 13, color: 'var(--text-muted)', marginBottom: 28 }}>
          Sign in to your LeadPulse workspace
        </p>

        <form onSubmit={handleLogin} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div>
            <label className="form-label">Email address</label>
            <input
              id="login-email"
              type="email"
              className="form-input"
              placeholder="you@company.com"
              value={email}
              onChange={e => setEmail(e.target.value)}
              required
              autoComplete="email"
            />
          </div>

          <div>
            <label className="form-label">Password</label>
            <input
              id="login-password"
              type="password"
              className="form-input"
              placeholder="••••••••"
              value={password}
              onChange={e => setPassword(e.target.value)}
              required
              autoComplete="current-password"
            />
          </div>

          {error && (
            <div className="alert alert-error">
              <span>⚠</span>
              <span>{error}</span>
            </div>
          )}

          <button
            id="login-submit"
            type="submit"
            className="btn btn-primary"
            disabled={loading}
            style={{
              width: '100%', justifyContent: 'center',
              padding: '11px 16px', fontSize: 14, marginTop: 4,
              opacity: loading ? 0.7 : 1,
            }}
          >
            {loading ? 'Signing in…' : 'Sign in →'}
          </button>
        </form>

        <p style={{ textAlign: 'center', fontSize: 11, color: 'var(--text-dim)', marginTop: 24 }}>
          Don't have an account? Contact your admin.
        </p>
      </div>
    </div>
  );
}
