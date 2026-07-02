// src/pages/AdminPanel.tsx
// Admin user management: create/edit/delete users with bank+owner access config

import { useState, useEffect } from 'react';
import { apiFetch } from '../hooks/useApi';
import { BANKS } from '../constants/banks';

interface UserProfile {
  id:               string;
  full_name?:       string;
  email?:           string;
  is_admin?:        boolean;
  created_at?:      string;
  user_bank_access:  { bank_name: string }[];
  user_owner_access: { owner_name: string }[];
}

interface FormData {
  fullName:    string;
  email:       string;
  password:    string;
  bankAccess:  string[];
  ownerAccess: string[];
  isAdmin:     boolean;
}

const emptyForm = (): FormData => ({
  fullName: '', email: '', password: '',
  bankAccess: [], ownerAccess: [], isAdmin: false,
});

export default function AdminPanel() {
  const [users,       setUsers]       = useState<UserProfile[]>([]);
  const [loading,     setLoading]     = useState(true);
  const [error,       setError]       = useState('');
  const [modal,       setModal]       = useState<'create' | 'edit' | null>(null);
  const [editId,      setEditId]      = useState<string | null>(null);
  const [form,        setForm]        = useState<FormData>(emptyForm());
  const [ownerInput,  setOwnerInput]  = useState('');
  const [saving,      setSaving]      = useState(false);
  const [saveError,   setSaveError]   = useState('');

  async function loadUsers() {
    setLoading(true);
    try {
      const data = await apiFetch('/api/admin/users');
      setUsers(data);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { loadUsers(); }, []);

  function openCreate() {
    setForm(emptyForm());
    setEditId(null);
    setSaveError('');
    setModal('create');
  }

  function openEdit(user: UserProfile) {
    setForm({
      fullName:    user.full_name   || '',
      email:       user.email       || '',
      password:    '',
      bankAccess:  user.user_bank_access?.map(b => b.bank_name)   || [],
      ownerAccess: user.user_owner_access?.map(o => o.owner_name) || [],
      isAdmin:     user.is_admin || false,
    });
    setEditId(user.id);
    setSaveError('');
    setModal('edit');
  }

  function toggleBank(bank: string) {
    setForm(f => ({
      ...f,
      bankAccess: f.bankAccess.includes(bank)
        ? f.bankAccess.filter(b => b !== bank)
        : [...f.bankAccess, bank],
    }));
  }

  function addOwner() {
    const name = ownerInput.trim();
    if (!name || form.ownerAccess.includes(name)) { setOwnerInput(''); return; }
    setForm(f => ({ ...f, ownerAccess: [...f.ownerAccess, name] }));
    setOwnerInput('');
  }

  function removeOwner(o: string) {
    setForm(f => ({ ...f, ownerAccess: f.ownerAccess.filter(x => x !== o) }));
  }

  async function handleSave() {
    setSaving(true);
    setSaveError('');
    try {
      if (modal === 'create') {
        await apiFetch('/api/admin/users', {
          method: 'POST',
          body: JSON.stringify({
            fullName:    form.fullName,
            email:       form.email,
            password:    form.password,
            bankAccess:  form.bankAccess,
            ownerAccess: form.ownerAccess,
            isAdmin:     form.isAdmin,
          }),
        });
      } else {
        await apiFetch(`/api/admin/users/${editId}`, {
          method: 'PATCH',
          body: JSON.stringify({
            bankAccess:  form.bankAccess,
            ownerAccess: form.ownerAccess,
            isAdmin:     form.isAdmin,
          }),
        });
      }
      setModal(null);
      loadUsers();
    } catch (e: any) {
      setSaveError(e.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string, name?: string) {
    if (!confirm(`Delete user ${name || id}? This cannot be undone.`)) return;
    try {
      await apiFetch(`/api/admin/users/${id}`, { method: 'DELETE' });
      loadUsers();
    } catch (e: any) {
      setError(e.message);
    }
  }

  function accessSummary(f: FormData) {
    const banks  = f.bankAccess.length  > 0 ? f.bankAccess.join(', ')  : 'All banks';
    const owners = f.ownerAccess.length > 0 ? f.ownerAccess.join(', ') : 'All owners';
    return `This user will see: ${banks} · Owners: ${owners}`;
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>

      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div>
          <h2 style={{ fontSize: 20, fontWeight: 800 }}>User Management</h2>
          <p style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 4 }}>
            Create logins and configure bank/owner access — no hard roles, all configurable.
          </p>
        </div>
        <button className="btn btn-primary" onClick={openCreate}>
          + Create User
        </button>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      {/* User table */}
      {loading ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {[...Array(4)].map((_, i) => <div key={i} className="skeleton" style={{ height: 50 }} />)}
        </div>
      ) : users.length === 0 ? (
        <div className="card" style={{ padding: 40, textAlign: 'center', color: 'var(--text-dim)' }}>
          No users yet. Create the first one!
        </div>
      ) : (
        <div className="card" style={{ overflow: 'hidden' }}>
          <table className="tbl">
            <thead>
              <tr>
                <th>Name</th>
                <th>Email</th>
                <th>Banks</th>
                <th>Owners</th>
                <th>Admin</th>
                <th>Created</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {users.map(u => (
                <tr key={u.id}>
                  <td style={{ fontWeight: 600 }}>{u.full_name || '—'}</td>
                  <td style={{ color: 'var(--text-muted)' }}>{u.email}</td>
                  <td>
                    {u.user_bank_access?.length > 0 ? (
                      <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                        {u.user_bank_access.slice(0, 3).map(b => (
                          <span key={b.bank_name} className="badge badge-blue" style={{ fontSize: 10 }}>
                            {b.bank_name}
                          </span>
                        ))}
                        {u.user_bank_access.length > 3 && (
                          <span className="badge badge-gray" style={{ fontSize: 10 }}>
                            +{u.user_bank_access.length - 3}
                          </span>
                        )}
                      </div>
                    ) : (
                      <span className="badge badge-green" style={{ fontSize: 10 }}>All banks</span>
                    )}
                  </td>
                  <td>
                    {u.user_owner_access?.length > 0 ? (
                      <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                        {u.user_owner_access.length} owner(s)
                      </span>
                    ) : (
                      <span className="badge badge-gray" style={{ fontSize: 10 }}>All owners</span>
                    )}
                  </td>
                  <td>
                    {u.is_admin && <span className="badge badge-amber">Admin</span>}
                  </td>
                  <td style={{ fontSize: 12, color: 'var(--text-dim)' }}>
                    {u.created_at ? new Date(u.created_at).toLocaleDateString('en-IN') : '—'}
                  </td>
                  <td>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button className="btn btn-ghost" style={{ fontSize: 11, padding: '4px 10px' }} onClick={() => openEdit(u)}>
                        Edit
                      </button>
                      <button
                        className="btn btn-danger"
                        style={{ fontSize: 11, padding: '4px 10px', background: 'transparent', color: 'var(--danger)', border: '1px solid rgba(239,68,68,0.3)' }}
                        onClick={() => handleDelete(u.id, u.full_name)}
                      >
                        Delete
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* ── Modal ── */}
      {modal && (
        <>
          <div
            onClick={() => setModal(null)}
            style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', zIndex: 300, backdropFilter: 'blur(4px)' }}
          />
          <div style={{
            position: 'fixed', top: '50%', left: '50%', zIndex: 301,
            transform: 'translate(-50%, -50%)',
            width: '90vw', maxWidth: 600, maxHeight: '90vh',
            overflow: 'hidden',
            background: 'var(--surface)',
            borderRadius: 12,
            border: '1px solid var(--border-soft)',
            boxShadow: '0 24px 80px rgba(0,0,0,0.5)',
            display: 'flex', flexDirection: 'column',
          }}>
            {/* Modal header */}
            <div style={{ padding: '20px 24px', borderBottom: '1px solid var(--border-soft)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ fontSize: 16, fontWeight: 700 }}>
                {modal === 'create' ? 'Create New User' : `Edit Access: ${form.fullName || form.email}`}
              </h3>
              <button className="btn btn-ghost" style={{ fontSize: 16 }} onClick={() => setModal(null)}>✕</button>
            </div>

            {/* Modal body */}
            <div style={{ flex: 1, overflowY: 'auto', padding: 24, display: 'flex', flexDirection: 'column', gap: 18 }}>

              {modal === 'create' && (
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
                  <div>
                    <label className="form-label">Full Name</label>
                    <input className="form-input" value={form.fullName} onChange={e => setForm(f => ({ ...f, fullName: e.target.value }))} placeholder="Ashwini M R" />
                  </div>
                  <div>
                    <label className="form-label">Email</label>
                    <input type="email" className="form-input" value={form.email} onChange={e => setForm(f => ({ ...f, email: e.target.value }))} placeholder="user@company.com" />
                  </div>
                  <div style={{ gridColumn: '1 / -1' }}>
                    <label className="form-label">Password</label>
                    <input type="password" className="form-input" value={form.password} onChange={e => setForm(f => ({ ...f, password: e.target.value }))} placeholder="At least 8 characters" />
                  </div>
                </div>
              )}

              {/* Bank access */}
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                  <label className="form-label" style={{ margin: 0 }}>Bank Access</label>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={form.bankAccess.length === 0}
                      onChange={() => setForm(f => ({ ...f, bankAccess: f.bankAccess.length > 0 ? [] : [] }))}
                      style={{ cursor: 'pointer' }}
                    />
                    <span style={{ color: 'var(--text-muted)' }}>No bank restriction (sees all)</span>
                  </label>
                </div>
                <div style={{
                  display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(160px, 1fr))',
                  gap: 6, maxHeight: 200, overflowY: 'auto',
                  padding: 10, background: 'var(--surface-2)', borderRadius: 8,
                  border: '1px solid var(--border-soft)',
                }}>
                  {BANKS.map(b => (
                    <label key={b} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, cursor: 'pointer', padding: '4px 0' }}>
                      <input
                        type="checkbox"
                        checked={form.bankAccess.includes(b)}
                        onChange={() => toggleBank(b)}
                      />
                      <span style={{ color: form.bankAccess.includes(b) ? 'var(--accent-light)' : 'var(--text-muted)' }}>
                        {b}
                      </span>
                    </label>
                  ))}
                </div>
              </div>

              {/* Owner access */}
              <div>
                <label className="form-label">Owner Access (counselor names)</label>
                <div style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
                  <input
                    className="form-input"
                    value={ownerInput}
                    onChange={e => setOwnerInput(e.target.value)}
                    onKeyDown={e => e.key === 'Enter' && (e.preventDefault(), addOwner())}
                    placeholder="Type owner name and press Enter"
                    style={{ flex: 1 }}
                  />
                  <button className="btn btn-ghost" onClick={addOwner} style={{ flexShrink: 0 }}>Add</button>
                </div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {form.ownerAccess.length === 0 ? (
                    <span style={{ fontSize: 12, color: 'var(--text-dim)' }}>No restriction — sees all owners in their banks</span>
                  ) : form.ownerAccess.map(o => (
                    <span key={o} className="badge badge-blue" style={{ fontSize: 11 }}>
                      {o}
                      <button
                        onClick={() => removeOwner(o)}
                        style={{ marginLeft: 5, background: 'none', border: 'none', color: 'inherit', cursor: 'pointer', fontSize: 12 }}
                      >✕</button>
                    </span>
                  ))}
                </div>
              </div>

              {/* Admin flag */}
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={form.isAdmin}
                  onChange={e => setForm(f => ({ ...f, isAdmin: e.target.checked }))}
                />
                <span style={{ fontSize: 13, color: 'var(--text-muted)' }}>
                  Grant admin access (can create/manage users and see all data)
                </span>
              </label>

              {/* Access summary */}
              <div style={{
                padding: '10px 14px', background: 'rgba(99,102,241,0.08)',
                border: '1px solid rgba(99,102,241,0.2)', borderRadius: 8, fontSize: 12, color: 'var(--text-muted)',
              }}>
                📋 {accessSummary(form)}
              </div>

              {saveError && <div className="alert alert-error">{saveError}</div>}
            </div>

            {/* Modal footer */}
            <div style={{
              padding: '16px 24px', borderTop: '1px solid var(--border-soft)',
              display: 'flex', justifyContent: 'flex-end', gap: 10,
            }}>
              <button className="btn btn-ghost" onClick={() => setModal(null)}>Cancel</button>
              <button className="btn btn-primary" onClick={handleSave} disabled={saving}>
                {saving ? 'Saving…' : modal === 'create' ? 'Create User' : 'Save Changes'}
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
