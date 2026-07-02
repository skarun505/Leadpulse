// src/components/LeadDetail.tsx — backend-connected
// Slide-over: full lead detail, quick stage update, follow-up scheduling, activity timeline.

import { useEffect, useState, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { FontAwesomeIcon as FA } from '@fortawesome/react-fontawesome';
import { apiFetch } from '../hooks/useApi';
import { STAGES, SUB_STAGES } from '../constants/banks';

interface Props {
  opportunityId: string | null;
  onClose: () => void;
  onUpdated?: () => void;
}

interface Lead { [key: string]: unknown; }
interface HistoryEntry {
  id: string;
  from_stage: string | null;
  to_stage: string | null;
  from_sub_stage: string | null;
  to_sub_stage: string | null;
  changed_at: string;
}

function Row({ label, value }: { label: string; value: unknown }) {
  if (value === null || value === undefined || value === '') return null;
  let display = String(value);
  if (/^\d{4}-\d{2}-\d{2}T/.test(display)) {
    try { display = new Date(display).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }); } catch { /* leave as-is */ }
  }
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, padding: '8px 0', borderBottom: '1px solid var(--border-soft)' }}>
      <span style={{ fontSize: 11, color: 'var(--text-dim)', fontWeight: 600, whiteSpace: 'nowrap', minWidth: 140 }}>{label}</span>
      <span style={{ fontSize: 12, color: 'var(--text)', fontWeight: 500, textAlign: 'right', wordBreak: 'break-word' }}>{display}</span>
    </div>
  );
}

export default function LeadDetail({ opportunityId, onClose, onUpdated }: Props) {
  const [lead,    setLead]    = useState<Lead | null>(null);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [error,   setError]   = useState('');

  const [stageDraft,    setStageDraft]    = useState('');
  const [subStageDraft, setSubStageDraft] = useState('');
  const [commentDraft,  setCommentDraft]  = useState('');
  const [saving,        setSaving]        = useState(false);
  const [saveMsg,       setSaveMsg]       = useState('');

  const [followAt,   setFollowAt]   = useState('');
  const [followNote, setFollowNote] = useState('');
  const [schedulingFollowUp, setSchedulingFollowUp] = useState(false);
  const [followMsg,  setFollowMsg]  = useState('');

  const load = useCallback(async () => {
    if (!opportunityId) return;
    setLoading(true);
    setError('');
    try {
      const [leadData, historyData] = await Promise.all([
        apiFetch(`/api/leads/${encodeURIComponent(opportunityId)}`),
        apiFetch(`/api/leads/${encodeURIComponent(opportunityId)}/history`),
      ]);
      setLead(leadData);
      setHistory(Array.isArray(historyData) ? historyData : []);
      setStageDraft(String(leadData.stage || ''));
      setSubStageDraft(String(leadData.sub_stage || ''));
      setCommentDraft(String(leadData.comment || ''));
    } catch (e: any) {
      setError(e.message || 'Failed to load lead');
    } finally {
      setLoading(false);
    }
  }, [opportunityId]);

  useEffect(() => {
    setLead(null);
    setHistory([]);
    setSaveMsg('');
    setFollowMsg('');
    if (opportunityId) load();
  }, [opportunityId, load]);

  async function handleSaveUpdate() {
    if (!opportunityId) return;
    setSaving(true);
    setSaveMsg('');
    try {
      await apiFetch(`/api/leads/${encodeURIComponent(opportunityId)}`, {
        method: 'PATCH',
        body: JSON.stringify({ stage: stageDraft, sub_stage: subStageDraft, comment: commentDraft }),
      });
      setSaveMsg('Saved');
      await load();
      onUpdated?.();
    } catch (e: any) {
      setSaveMsg(e.message || 'Failed to save');
    } finally {
      setSaving(false);
    }
  }

  async function handleScheduleFollowUp() {
    if (!opportunityId || !followAt) { setFollowMsg('Pick a date & time'); return; }
    setSchedulingFollowUp(true);
    setFollowMsg('');
    try {
      await apiFetch('/api/follow-ups', {
        method: 'POST',
        body: JSON.stringify({
          opportunity_id: opportunityId,
          scheduled_at: new Date(followAt).toISOString(),
          note: followNote,
        }),
      });
      setFollowMsg('Follow-up scheduled');
      setFollowAt('');
      setFollowNote('');
    } catch (e: any) {
      setFollowMsg(e.message || 'Failed to schedule');
    } finally {
      setSchedulingFollowUp(false);
    }
  }

  if (!opportunityId) return null;

  const panel = (
    <>
      <div onClick={onClose} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', zIndex: 200, backdropFilter: 'blur(3px)' }} />

      <div style={{
        position: 'fixed', top: 0, right: 0, bottom: 0, width: 480, maxWidth: '95vw',
        background: 'var(--surface)', borderLeft: '1px solid var(--border-soft)',
        zIndex: 201, overflowY: 'auto', display: 'flex', flexDirection: 'column',
        boxShadow: '-16px 0 60px rgba(0,0,0,0.35)',
      }}>
        <div style={{ padding: '20px 24px', borderBottom: '1px solid var(--border-soft)', position: 'sticky', top: 0, background: 'var(--surface)', zIndex: 1, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div>
            <h3 style={{ fontSize: 16, fontWeight: 700, color: 'var(--text)' }}>{String(lead?.lead_name || 'Lead Detail')}</h3>
            <p style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>{opportunityId}</p>
          </div>
          <button onClick={onClose} style={{ background: 'var(--surface-2)', border: '1px solid var(--border-soft)', borderRadius: 8, width: 34, height: 34, cursor: 'pointer', color: 'var(--text-dim)', fontSize: 16, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>✕</button>
        </div>

        {loading ? (
          <div style={{ padding: 40, textAlign: 'center', color: 'var(--text-dim)' }}><FA icon={['fas', 'spinner']} className="spin" /> Loading…</div>
        ) : error ? (
          <div style={{ padding: 24 }}><div className="alert alert-error">{error}</div></div>
        ) : !lead ? (
          <div style={{ padding: 40, textAlign: 'center', color: 'var(--text-dim)' }}>Lead not found</div>
        ) : (
          <div style={{ padding: 24 }}>

            {/* Status badges */}
            <div style={{ display: 'flex', gap: 8, marginBottom: 20, flexWrap: 'wrap' }}>
              {!!lead.stage && <span style={{ fontSize: 11, fontWeight: 700, padding: '4px 12px', borderRadius: 20, background: 'rgba(99,102,241,0.15)', color: 'var(--accent-light)', border: '1px solid rgba(99,102,241,0.3)' }}>{String(lead.stage)}</span>}
              {!!lead.sub_stage && <span style={{ fontSize: 11, fontWeight: 600, padding: '4px 12px', borderRadius: 20, background: 'var(--surface-2)', color: 'var(--text-muted)', border: '1px solid var(--border-soft)' }}>{String(lead.sub_stage)}</span>}
              {String(lead.payment_status || '').toLowerCase() === 'paid' && <span style={{ fontSize: 11, fontWeight: 700, padding: '4px 12px', borderRadius: 20, background: 'rgba(16,185,129,0.15)', color: 'var(--success)', border: '1px solid rgba(16,185,129,0.3)' }}>✅ Paid</span>}
              {!!lead.is_duplicate && <span style={{ fontSize: 11, fontWeight: 700, padding: '4px 12px', borderRadius: 20, background: 'rgba(245,158,11,0.15)', color: '#f59e0b', border: '1px solid rgba(245,158,11,0.3)' }}>DUP · {String(lead.duplicate_bank || '')}</span>}
            </div>

            {/* Quick Update */}
            <div style={{ marginBottom: 20, padding: 14, background: 'var(--surface-2)', borderRadius: 10, border: '1px solid var(--border-soft)' }}>
              <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: '0.1em', color: 'var(--text-dim)', marginBottom: 10 }}>QUICK UPDATE</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <select className="form-input" value={stageDraft} onChange={e => setStageDraft(e.target.value)} style={{ fontSize: 12 }}>
                  <option value="">— Select stage —</option>
                  {STAGES.map(s => <option key={s} value={s}>{s}</option>)}
                </select>
                <select className="form-input" value={subStageDraft} onChange={e => setSubStageDraft(e.target.value)} style={{ fontSize: 12 }}>
                  <option value="">— No sub-stage —</option>
                  {SUB_STAGES.map(s => <option key={s} value={s}>{s}</option>)}
                </select>
                <textarea
                  className="form-input"
                  rows={2}
                  placeholder="Comment / note"
                  value={commentDraft}
                  onChange={e => setCommentDraft(e.target.value)}
                  style={{ fontSize: 12, resize: 'vertical', minHeight: 50 }}
                />
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <button className="btn btn-primary" onClick={handleSaveUpdate} disabled={saving} style={{ fontSize: 12, padding: '7px 16px' }}>
                    {saving ? <FA icon={['fas', 'spinner']} className="spin" /> : 'Update'}
                  </button>
                  {saveMsg && <span style={{ fontSize: 11, color: saveMsg === 'Saved' ? 'var(--success)' : 'var(--danger)' }}>{saveMsg}</span>}
                </div>
              </div>
            </div>

            {/* Schedule Follow-up */}
            <div style={{ marginBottom: 20, padding: 14, background: 'var(--surface-2)', borderRadius: 10, border: '1px solid var(--border-soft)' }}>
              <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: '0.1em', color: 'var(--text-dim)', marginBottom: 10 }}>SCHEDULE FOLLOW-UP</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <input type="datetime-local" className="form-input" value={followAt} onChange={e => setFollowAt(e.target.value)} style={{ fontSize: 12 }} />
                <input type="text" className="form-input" placeholder="Note (optional)" value={followNote} onChange={e => setFollowNote(e.target.value)} style={{ fontSize: 12 }} />
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <button className="btn btn-ghost" onClick={handleScheduleFollowUp} disabled={schedulingFollowUp} style={{ fontSize: 12, padding: '7px 16px' }}>
                    {schedulingFollowUp ? <FA icon={['fas', 'spinner']} className="spin" /> : <><FA icon={['fas', 'calendar-check']} fontSize={11} /> Schedule</>}
                  </button>
                  {followMsg && <span style={{ fontSize: 11, color: followMsg.includes('scheduled') ? 'var(--success)' : 'var(--danger)' }}>{followMsg}</span>}
                </div>
              </div>
            </div>

            {/* Contact */}
            <div style={{ marginBottom: 16 }}>
              <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: '0.1em', color: 'var(--text-dim)', marginBottom: 8 }}>CONTACT</div>
              <Row label="Name"    value={lead.lead_name} />
              <Row label="Phone"   value={lead.phone} />
              <Row label="Email"   value={lead.email} />
              <Row label="Gender"  value={lead.gender} />
              <Row label="State"   value={lead.state} />
              <Row label="City"    value={lead.city} />
            </div>

            {/* Assignment */}
            <div style={{ marginBottom: 16 }}>
              <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: '0.1em', color: 'var(--text-dim)', marginBottom: 8 }}>ASSIGNMENT</div>
              <Row label="Owner"       value={lead.owner_name} />
              <Row label="Owner Email" value={lead.owner_email} />
              <Row label="Bank"        value={lead.bank_name} />
              <Row label="Batch No"    value={lead.batch_no} />
              <Row label="App. Number" value={lead.application_number} />
            </div>

            {/* Pipeline */}
            <div style={{ marginBottom: 16 }}>
              <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: '0.1em', color: 'var(--text-dim)', marginBottom: 8 }}>PIPELINE</div>
              <Row label="Status"         value={lead.status} />
              <Row label="Payment Status" value={lead.payment_status} />
              <Row label="Payment Date"   value={lead.payment_date} />
              <Row label="App Form"       value={lead.application_form_status} />
              <Row label="Health Score"   value={lead.health_score} />
              <Row label="Health Reason"  value={lead.health_reason} />
            </div>

            {/* Calling activity */}
            <div style={{ marginBottom: 16 }}>
              <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: '0.1em', color: 'var(--text-dim)', marginBottom: 8 }}>ACTIVITY</div>
              <Row label="Outbound Attempts"  value={lead.outbound_attempts} />
              <Row label="RNR Count"          value={lead.rnr_count} />
              <Row label="First Call"         value={lead.first_call_at} />
              <Row label="Callback Scheduled" value={lead.callback_scheduled_at} />
            </div>

            {/* Source */}
            <div style={{ marginBottom: 16 }}>
              <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: '0.1em', color: 'var(--text-dim)', marginBottom: 8 }}>SOURCE</div>
              <Row label="Source"   value={lead.source_name} />
              <Row label="Medium"   value={lead.source_medium} />
              <Row label="Campaign" value={lead.source_campaign} />
            </div>

            {/* Activity Timeline */}
            <div style={{ marginBottom: 16 }}>
              <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: '0.1em', color: 'var(--text-dim)', marginBottom: 8 }}>STAGE HISTORY</div>
              {history.length === 0 ? (
                <div style={{ fontSize: 12, color: 'var(--text-dim)', padding: '8px 0' }}>No stage changes recorded yet</div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {history.slice().reverse().map(h => (
                    <div key={h.id} style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
                      <div style={{ width: 6, height: 6, borderRadius: '50%', background: 'var(--accent-light)', marginTop: 5, flexShrink: 0 }} />
                      <div>
                        <div style={{ fontSize: 12, color: 'var(--text)', fontWeight: 600 }}>
                          {h.from_stage || '—'} → {h.to_stage || '—'}
                          {h.to_sub_stage && <span style={{ color: 'var(--text-dim)', fontWeight: 400 }}> ({h.to_sub_stage})</span>}
                        </div>
                        <div style={{ fontSize: 10, color: 'var(--text-dim)' }}>
                          {new Date(h.changed_at).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Timestamps */}
            <div>
              <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: '0.1em', color: 'var(--text-dim)', marginBottom: 8 }}>TIMESTAMPS</div>
              <Row label="Created On"  value={lead.created_on} />
              <Row label="Modified On" value={lead.modified_on} />
            </div>
          </div>
        )}
      </div>
    </>
  );

  return createPortal(panel, document.body);
}
