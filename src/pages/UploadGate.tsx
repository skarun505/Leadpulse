// src/pages/UploadGate.tsx — backend-connected upload panel
// Sends the raw Excel/CSV file to POST /api/upload; the server parses,
// maps columns, and upserts by Opportunity Id.
import { useState, useRef, useCallback } from 'react';
import { FontAwesomeIcon as FA } from '@fortawesome/react-fontawesome';
import { apiFetchMultipart } from '../hooks/useApi';
import { BANKS } from '../constants/banks';

interface UploadResult {
  success: boolean;
  total: number;
  new: number;
  updated: number;
  stageChanges: number;
  duplicates: number;
  duplicateDetails?: { leadName: string; phone: string; existingBank: string }[];
}

interface Props { onUploaded?: () => void; }

export default function UploadPanel({ onUploaded }: Props) {
  const [file,        setFile]        = useState<File | null>(null);
  const [bankName,    setBankName]    = useState('');
  const [periodType,  setPeriodType]  = useState<'daily' | 'weekly' | 'monthly'>('daily');
  const [periodLabel, setPeriodLabel] = useState('');
  const [dragging,    setDragging]    = useState(false);
  const [uploading,   setUploading]   = useState(false);
  const [error,       setError]       = useState('');
  const [result,      setResult]      = useState<UploadResult | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
    const f = e.dataTransfer.files[0];
    if (f) { setFile(f); setError(''); setResult(null); }
  }, []);

  async function handleUpload() {
    if (!file) { setError('Please select a file first'); return; }
    setError('');
    setUploading(true);
    setResult(null);

    try {
      const formData = new FormData();
      formData.append('file', file);
      if (bankName) formData.append('bankName', bankName);
      formData.append('periodType', periodType);
      if (periodLabel) formData.append('periodLabel', periodLabel);

      const data = await apiFetchMultipart('/api/upload', formData);
      setResult(data);
      onUploaded?.();
    } catch (e: any) {
      setError(e.message || 'Upload failed');
    } finally {
      setUploading(false);
    }
  }

  function reset() {
    setFile(null);
    setResult(null);
    setError('');
    setPeriodLabel('');
  }

  return (
    <div style={{ maxWidth: 640, margin: '0 auto' }} className="animate-in">
      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>

        {/* ── Drop zone ── */}
        <div
          onDragOver={e => { e.preventDefault(); setDragging(true); }}
          onDragLeave={() => setDragging(false)}
          onDrop={handleDrop}
          onClick={() => !uploading && fileRef.current?.click()}
          style={{
            padding: '48px 32px',
            textAlign: 'center',
            cursor: uploading ? 'default' : 'pointer',
            background: dragging
              ? 'linear-gradient(135deg, rgba(99,102,241,0.12), rgba(139,92,246,0.08))'
              : file
              ? 'linear-gradient(135deg, rgba(16,185,129,0.06), rgba(16,185,129,0.02))'
              : 'rgba(255,255,255,0.01)',
            borderBottom: `1px solid ${dragging ? 'rgba(99,102,241,0.3)' : 'var(--border-soft)'}`,
            transition: 'all 0.25s ease',
            position: 'relative',
          }}
        >
          {dragging && (
            <div style={{ position: 'absolute', inset: 12, borderRadius: 12, border: '2px dashed rgba(99,102,241,0.6)', pointerEvents: 'none' }} />
          )}

          {file ? (
            <div>
              <div style={{
                width: 64, height: 64, margin: '0 auto 16px',
                background: 'rgba(16,185,129,0.1)', borderRadius: 18,
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                border: '1px solid rgba(16,185,129,0.25)',
              }}>
                <FA icon={['fas', 'file-excel']} style={{ fontSize: 26, color: 'var(--success)' }} />
              </div>
              <div style={{ fontWeight: 700, fontSize: 16, color: 'var(--text)', marginBottom: 4, maxWidth: 380, margin: '0 auto 4px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {file.name}
              </div>
              <div style={{ fontSize: 12, color: 'var(--text-dim)', marginBottom: 8 }}>
                {(file.size / 1024 / 1024).toFixed(2)} MB
              </div>
              <div style={{ display: 'inline-block', fontSize: 11, color: 'var(--accent-light)', cursor: 'pointer', textDecoration: 'underline', textDecorationStyle: 'dotted' }}
                onClick={e => { e.stopPropagation(); fileRef.current?.click(); }}>
                Change file
              </div>
            </div>
          ) : (
            <div>
              <div style={{
                width: 72, height: 72, margin: '0 auto 20px',
                background: 'linear-gradient(135deg, rgba(99,102,241,0.1), rgba(139,92,246,0.06))',
                borderRadius: 20, display: 'flex', alignItems: 'center', justifyContent: 'center',
                border: '1px dashed rgba(99,102,241,0.35)',
              }}>
                <FA icon={['fas', 'cloud-arrow-up']} style={{ fontSize: 28, color: 'rgba(99,102,241,0.7)' }} />
              </div>
              <div style={{ fontWeight: 700, fontSize: 17, color: 'var(--text)', marginBottom: 6 }}>
                Drop your LeadSquared export here
              </div>
              <div style={{ fontSize: 12.5, color: 'var(--text-muted)', marginBottom: 16, lineHeight: 1.6 }}>
                Drag & drop or click to browse<br />
                <span style={{ color: 'var(--text-dim)', fontSize: 11 }}>Supports .xlsx and .csv</span>
              </div>
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: 'var(--surface-2)', border: '1px solid var(--border-soft)', borderRadius: 8, padding: '7px 16px', fontSize: 12, color: 'var(--text-muted)', fontWeight: 600 }}>
                <FA icon={['fas', 'folder-open']} fontSize={12} />
                Browse files
              </div>
            </div>
          )}

          <input ref={fileRef} type="file" accept=".xlsx,.xls,.csv" style={{ display: 'none' }} onChange={e => { if (e.target.files?.[0]) { setFile(e.target.files[0]); setError(''); setResult(null); } }} />
        </div>

        {/* ── Options + submit ── */}
        <div style={{ padding: '24px 28px' }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 16 }}>
            <div>
              <label className="form-label">Bank Override <span style={{ fontWeight: 400, color: 'var(--text-dim)' }}>(optional)</span></label>
              <select className="form-input" value={bankName} onChange={e => setBankName(e.target.value)}>
                <option value="">Auto-detect from "Opportunity Event Name"</option>
                {BANKS.map(b => <option key={b} value={b}>{b}</option>)}
              </select>
            </div>
            <div>
              <label className="form-label">Period</label>
              <select className="form-input" value={periodType} onChange={e => setPeriodType(e.target.value as any)}>
                <option value="daily">Daily</option>
                <option value="weekly">Weekly</option>
                <option value="monthly">Monthly</option>
              </select>
            </div>
            <div style={{ gridColumn: '1 / -1' }}>
              <label className="form-label">Period Label <span style={{ fontWeight: 400, color: 'var(--text-dim)' }}>(optional, e.g. "Week 26")</span></label>
              <input className="form-input" value={periodLabel} onChange={e => setPeriodLabel(e.target.value)} placeholder={new Date().toISOString().slice(0, 10)} />
            </div>
          </div>

          {error && (
            <div className="alert alert-error" style={{ marginBottom: 16 }}>
              <FA icon={['fas', 'triangle-exclamation']} />
              <span>{error}</span>
            </div>
          )}

          {result && (
            <div style={{ marginBottom: 16, padding: 16, borderRadius: 10, background: 'rgba(16,185,129,0.08)', border: '1px solid rgba(16,185,129,0.25)' }}>
              <div style={{ fontWeight: 700, fontSize: 13, color: 'var(--success)', marginBottom: 10, display: 'flex', alignItems: 'center', gap: 6 }}>
                <FA icon={['fas', 'circle-check']} /> Upload complete
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8 }}>
                {[
                  { label: 'Total',     value: result.total },
                  { label: 'New',       value: result.new },
                  { label: 'Updated',   value: result.updated },
                  { label: 'Duplicates',value: result.duplicates },
                ].map(s => (
                  <div key={s.label} style={{ textAlign: 'center', padding: '8px 4px', background: 'var(--surface-2)', borderRadius: 8 }}>
                    <div style={{ fontSize: 18, fontWeight: 800, color: 'var(--text)' }}>{s.value}</div>
                    <div style={{ fontSize: 10, color: 'var(--text-dim)' }}>{s.label}</div>
                  </div>
                ))}
              </div>
              <button className="btn btn-ghost" style={{ marginTop: 12, fontSize: 12 }} onClick={reset}>
                Upload another file
              </button>
            </div>
          )}

          {!result && (
            <button
              onClick={handleUpload}
              disabled={uploading || !file}
              className="btn btn-primary"
              style={{ width: '100%', justifyContent: 'center', padding: '12px 24px', fontSize: 14, opacity: uploading || !file ? 0.5 : 1 }}
            >
              {uploading ? (<><FA icon={['fas', 'spinner']} className="spin" /> Uploading…</>) : (<><FA icon={['fas', 'upload']} /> Upload & Sync</>)}
            </button>
          )}
        </div>
      </div>

      <p style={{ textAlign: 'center', fontSize: 11, color: 'var(--text-dim)', marginTop: 16 }}>
        <FA icon={['fas', 'lock']} style={{ marginRight: 5, fontSize: 9 }} />
        Rows are upserted by Opportunity Id — re-uploading the same export updates existing leads instead of duplicating them.
      </p>
    </div>
  );
}
