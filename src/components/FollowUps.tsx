import { useEffect, useState, useCallback } from 'react';
import { FontAwesomeIcon as FA } from '@fortawesome/react-fontawesome';
import { apiFetch } from '../hooks/useApi';

interface FollowUpLead {
  id: string;
  lead_name: string;
  phone: string;
  bank_name: string;
  stage: string;
}

interface FollowUp {
  id: string;
  scheduled_at: string;
  note: string;
  completed: boolean;
  lead: FollowUpLead;
}

interface ScheduleModalProps {
  leadId?: string;
  onClose: () => void;
  onSaved: () => void;
}

/* ── Schedule Modal ──────────────────────────────────────────── */
function ScheduleModal({ leadId, onClose, onSaved }: ScheduleModalProps) {
  const [leadIdInput, setLeadIdInput] = useState(leadId || '');
  const [scheduledAt, setScheduledAt] = useState('');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSave = async () => {
    if (!leadIdInput || !scheduledAt) { setError('Lead ID and date/time are required'); return; }
    setSaving(true); setError(null);
    try {
      await apiFetch('/api/follow-ups', {
        method: 'POST',
        body: JSON.stringify({ opportunity_id: leadIdInput, scheduled_at: new Date(scheduledAt).toISOString(), note }),
      });
      onSaved();
      onClose();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : String(e));
    } finally { setSaving(false); }
  };

  return (
    <div style={{
      position: 'fixed', inset: 0, zIndex: 200,
      background: 'rgba(8,13,26,0.85)', backdropFilter: 'blur(6px)',
      display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24,
    }}>
      <div className="card animate-in" style={{ maxWidth: 440, width: '100%', padding: 28 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 22 }}>
          <FA icon={['fas', 'calendar-check']} color="var(--accent-light)" fontSize={16} />
          <h3 style={{ fontWeight: 700, fontSize: 15 }}>Schedule Follow-up</h3>
          <button onClick={onClose} style={{ marginLeft: 'auto', color: 'var(--text-dim)', background: 'none', border: 'none', cursor: 'pointer', fontSize: 18 }}>
            <FA icon={['fas', 'xmark']} />
          </button>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {!leadId && (
            <div>
              <label className="form-label">Lead ID (UUID)</label>
              <input
                className="form-input"
                value={leadIdInput}
                onChange={e => setLeadIdInput(e.target.value)}
                placeholder="Paste the lead's UUID"
              />
            </div>
          )}
          <div>
            <label className="form-label">Date & Time *</label>
            <input
              type="datetime-local"
              className="form-input"
              value={scheduledAt}
              onChange={e => setScheduledAt(e.target.value)}
            />
          </div>
          <div>
            <label className="form-label">Note (optional)</label>
            <textarea
              className="form-input"
              rows={3}
              value={note}
              onChange={e => setNote(e.target.value)}
              placeholder="e.g. Called twice, asked to call back after 3 PM"
              style={{ resize: 'vertical', minHeight: 72 }}
            />
          </div>

          {error && (
            <div className="alert alert-error">
              <FA icon={['fas', 'triangle-exclamation']} fontSize={12} /> {error}
            </div>
          )}

          <div style={{ display: 'flex', gap: 10, marginTop: 4 }}>
            <button className="btn btn-ghost" style={{ flex: 1 }} onClick={onClose}>Cancel</button>
            <button
              className="btn btn-primary"
              style={{ flex: 2 }}
              onClick={handleSave}
              disabled={saving}
            >
              {saving ? <FA icon={['fas', 'spinner']} className="spin" /> : <FA icon={['fas', 'paper-plane']} />}
              {saving ? 'Saving…' : 'Schedule'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ── Follow-up Row ───────────────────────────────────────────── */
function FollowUpRow({ item, onDone }: { item: FollowUp; onDone: () => void }) {
  const [completing, setCompleting] = useState(false);

  const markDone = async () => {
    setCompleting(true);
    try {
      await apiFetch(`/api/follow-ups/${item.id}/complete`, { method: 'PATCH' });
      onDone();
    } finally { setCompleting(false); }
  };

  const time = new Date(item.scheduled_at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });

  return (
    <div style={{
      display: 'flex', alignItems: 'flex-start', gap: 12,
      padding: '12px 0', borderBottom: '1px solid var(--border-soft)',
    }}>
      <div style={{
        width: 36, height: 36, borderRadius: 8, flexShrink: 0,
        background: 'rgba(99,102,241,0.12)', border: '1px solid rgba(99,102,241,0.25)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
      }}>
        <FA icon={['fas', 'phone-volume']} color="var(--accent-light)" fontSize={13} />
      </div>

      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <span style={{ fontWeight: 600, fontSize: 13, color: 'var(--text)' }}>
            {item.lead?.lead_name || 'Unknown Lead'}
          </span>
          <span className="badge badge-blue">{item.lead?.bank_name || '—'}</span>
          <span style={{ fontSize: 11, color: 'var(--text-dim)', marginLeft: 'auto' }}>{time}</span>
        </div>

        {item.lead?.phone && (
          <a
            href={`tel:${item.lead.phone}`}
            style={{ fontSize: 12, color: 'var(--accent-light)', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: 4, marginTop: 2 }}
          >
            <FA icon={['fas', 'phone']} fontSize={10} /> {item.lead.phone}
          </a>
        )}

        {item.note && (
          <p style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4, lineHeight: 1.4 }}>
            <FA icon={['fas', 'note-sticky']} fontSize={10} style={{ marginRight: 5 }} />
            {item.note}
          </p>
        )}
      </div>

      <button
        onClick={markDone}
        disabled={completing}
        className="btn btn-ghost"
        style={{ fontSize: 11, padding: '5px 10px', flexShrink: 0, color: '#10b981', borderColor: 'rgba(16,185,129,0.3)' }}
      >
        {completing
          ? <FA icon={['fas', 'spinner']} className="spin" fontSize={10} />
          : <FA icon={['fas', 'circle-check']} fontSize={11} />}
        Done
      </button>
    </div>
  );
}

/* ── Missed Follow-ups ───────────────────────────────────────── */
function MissedSection({ items, onRefresh }: { items: FollowUp[]; onRefresh: () => void }) {
  const [completing, setCompleting] = useState<string | null>(null);

  const markDone = async (id: string) => {
    setCompleting(id);
    try { await apiFetch(`/api/follow-ups/${id}/complete`, { method: 'PATCH' }); onRefresh(); }
    finally { setCompleting(null); }
  };

  if (items.length === 0) return null;

  return (
    <div className="card" style={{ padding: 16, marginTop: 20, borderColor: 'rgba(239,68,68,0.2)' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
        <FA icon={['fas', 'calendar-xmark']} color="#ef4444" fontSize={13} />
        <span style={{ fontWeight: 700, fontSize: 13, color: '#ef4444' }}>Missed Follow-ups</span>
        <span style={{
          fontSize: 11, fontWeight: 700, padding: '2px 7px', borderRadius: 20,
          background: 'rgba(239,68,68,0.15)', color: '#ef4444', marginLeft: 'auto',
        }}>{items.length}</span>
      </div>
      {items.map(item => {
        const date = new Date(item.scheduled_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
        const time = new Date(item.scheduled_at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
        return (
          <div key={item.id} style={{
            display: 'flex', alignItems: 'center', gap: 10,
            padding: '10px 0', borderBottom: '1px solid var(--border-soft)',
          }}>
            <div style={{ flex: 1 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span style={{ fontWeight: 600, fontSize: 13 }}>{item.lead?.lead_name || '—'}</span>
                <span className="badge" style={{ background: 'rgba(239,68,68,0.12)', color: '#ef4444', border: '1px solid rgba(239,68,68,0.25)', fontSize: 10 }}>
                  {date} {time}
                </span>
              </div>
              {item.note && <p style={{ fontSize: 11, color: 'var(--text-dim)', marginTop: 3 }}>{item.note}</p>}
            </div>
            {item.lead?.phone && (
              <a href={`tel:${item.lead.phone}`} style={{ color: 'var(--accent-light)', fontSize: 12 }}>
                <FA icon={['fas', 'phone']} />
              </a>
            )}
            <button
              className="btn btn-ghost"
              style={{ fontSize: 11, padding: '4px 8px' }}
              onClick={() => markDone(item.id)}
              disabled={completing === item.id}
            >
              {completing === item.id ? <FA icon={['fas', 'spinner']} className="spin" fontSize={10} /> : 'Done'}
            </button>
          </div>
        );
      })}
    </div>
  );
}

/* ── Main FollowUps component ────────────────────────────────── */
export default function FollowUps() {
  const [today, setToday]       = useState<FollowUp[]>([]);
  const [missed, setMissed]     = useState<FollowUp[]>([]);
  const [loading, setLoading]   = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [refresh, setRefresh]   = useState(0);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      // Today's follow-ups
      const todayData = await apiFetch('/api/follow-ups/today');
      setToday(Array.isArray(todayData) ? todayData : []);

      // Missed follow-ups (scheduled before today, not completed)
      const missedData = await apiFetch('/api/follow-ups/missed');
      setMissed(Array.isArray(missedData) ? missedData : []);
    } catch { /* silently ignore */ }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { fetchData(); }, [fetchData, refresh]);

  const onRefresh = () => setRefresh(k => k + 1);

  return (
    <div className="animate-in" style={{ maxWidth: 700, margin: '0 auto' }}>
      {showModal && (
        <ScheduleModal
          onClose={() => setShowModal(false)}
          onSaved={onRefresh}
        />
      )}

      {/* Header */}
      <div className="card" style={{ padding: 20, marginBottom: 20 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: loading ? 14 : 0 }}>
          <div style={{
            width: 38, height: 38, borderRadius: 10,
            background: 'rgba(99,102,241,0.15)', border: '1px solid rgba(99,102,241,0.3)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}>
            <FA icon={['fas', 'calendar-check']} color="var(--accent-light)" fontSize={15} />
          </div>
          <div style={{ flex: 1 }}>
            <h3 style={{ fontWeight: 700, fontSize: 15 }}>Today's Follow-ups</h3>
            <p style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 1 }}>
              {new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })}
            </p>
          </div>
          <button className="btn btn-primary" style={{ fontSize: 12, padding: '7px 14px' }} onClick={() => setShowModal(true)}>
            <FA icon={['fas', 'plus']} fontSize={11} /> Schedule
          </button>
        </div>

        {loading ? (
          <div style={{ display: 'flex', gap: 10, padding: '20px 0', justifyContent: 'center', color: 'var(--text-dim)' }}>
            <FA icon={['fas', 'spinner']} className="spin" /> Loading…
          </div>
        ) : today.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '28px 0', color: 'var(--text-dim)' }}>
            <FA icon={['fas', 'calendar-check']} fontSize={28} style={{ marginBottom: 10, opacity: 0.3 }} />
            <p style={{ fontSize: 13 }}>No follow-ups scheduled for today</p>
            <button className="btn btn-ghost" style={{ marginTop: 12, fontSize: 12 }} onClick={() => setShowModal(true)}>
              + Schedule one
            </button>
          </div>
        ) : (
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4, paddingTop: 16, borderTop: '1px solid var(--border-soft)' }}>
              <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>{today.length} follow-up{today.length !== 1 ? 's' : ''} today</span>
            </div>
            {today.map(item => (
              <FollowUpRow key={item.id} item={item} onDone={onRefresh} />
            ))}
          </div>
        )}
      </div>

      {/* Missed */}
      {!loading && <MissedSection items={missed} onRefresh={onRefresh} />}

      {/* Tips */}
      <div style={{ marginTop: 20, padding: '14px 18px', borderRadius: 10, background: 'rgba(99,102,241,0.06)', border: '1px solid rgba(99,102,241,0.15)' }}>
        <p style={{ fontSize: 12, color: 'var(--text-muted)', lineHeight: 1.6 }}>
          <FA icon={['fas', 'lightbulb']} color="#f59e0b" style={{ marginRight: 6 }} />
          <strong style={{ color: 'var(--text)' }}>Pro tip:</strong> Schedule a follow-up on every RNR or Warm lead right after a call. Click any lead's phone number to call directly.
        </p>
      </div>
    </div>
  );
}
