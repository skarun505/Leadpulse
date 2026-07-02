// src/components/DataExplorer.tsx — backend-connected pivot + lead browser
import { useState, useEffect, useMemo } from 'react';
import { apiFetch } from '../hooks/useApi';

type PivotField = 'stage' | 'sub_stage' | 'owner_name' | 'bank_name' | 'state' | 'city' | 'month' | 'payment_status' | 'source_name' | 'source_campaign';
type ValueMode  = 'number' | 'pct-row' | 'pct-col' | 'pct-total';

interface Props { bankGlobal?: string; onLeadClick?: (opportunityId: string) => void; }

const FIELDS: { id: PivotField; label: string }[] = [
  { id: 'stage',          label: 'Pipeline Stage' },
  { id: 'sub_stage',      label: 'Sub-Stage'       },
  { id: 'owner_name',     label: 'Counselor'       },
  { id: 'bank_name',      label: 'Bank'            },
  { id: 'payment_status', label: 'Payment Status'  },
  { id: 'state',          label: 'State'           },
  { id: 'city',           label: 'City'            },
  { id: 'source_name',    label: 'Lead Source'     },
  { id: 'source_campaign',label: 'Campaign'        },
  { id: 'month',          label: 'Month'           },
];

const PRESETS = [
  { label: 'Stage × Owner',    emoji: '📊', rows: 'stage'      as PivotField, cols: 'owner_name' as PivotField },
  { label: 'Bank × Stage',     emoji: '🏦', rows: 'bank_name'  as PivotField, cols: 'stage'      as PivotField },
  { label: 'Source × Stage',   emoji: '🎯', rows: 'source_name'as PivotField, cols: 'stage'      as PivotField },
  { label: 'Campaign × Owner', emoji: '📢', rows: 'source_campaign'as PivotField, cols: 'owner_name' as PivotField },
  { label: 'SubStage × Owner', emoji: '📞', rows: 'sub_stage'  as PivotField, cols: 'owner_name' as PivotField },
  { label: 'State × City',     emoji: '🗺️', rows: 'state'      as PivotField, cols: 'city'       as PivotField },
];

interface PivotCell { row_label: string; col_label: string; value: number; }
interface Lead {
  opportunity_id: string; lead_name: string | null; source_name: string | null;
  owner_name: string | null; stage: string | null; bank_name: string | null;
  payment_status: string | null; created_on: string | null;
}

export default function DataExplorer({ bankGlobal, onLeadClick }: Props) {
  const [rowField, setRowField] = useState<PivotField>('stage');
  const [colField, setColField] = useState<PivotField>('owner_name');
  const [mode,     setMode]     = useState<ValueMode>('number');
  const [cells,    setCells]    = useState<PivotCell[]>([]);
  const [pivotLoading, setPivotLoading] = useState(true);

  const [search,   setSearch]   = useState('');
  const [page,     setPage]     = useState(1);
  const [leads,    setLeads]    = useState<Lead[]>([]);
  const [total,    setTotal]    = useState(0);
  const [leadsLoading, setLeadsLoading] = useState(true);
  const LIMIT = 30;

  const bank = bankGlobal && bankGlobal !== 'all' ? bankGlobal : undefined;

  // Fetch pivot
  useEffect(() => {
    setPivotLoading(true);
    const params = new URLSearchParams({ rows: rowField, cols: colField, values: 'count' });
    if (bank) params.set('bank', bank);
    apiFetch(`/api/explore/pivot?${params}`)
      .then(data => setCells(Array.isArray(data) ? data : []))
      .catch(() => setCells([]))
      .finally(() => setPivotLoading(false));
  }, [rowField, colField, bank]);

  // Fetch lead browser
  useEffect(() => { setPage(1); }, [search, bank]);
  useEffect(() => {
    setLeadsLoading(true);
    const params = new URLSearchParams({ page: String(page), limit: String(LIMIT) });
    if (bank) params.set('bank', bank);
    if (search.trim()) params.set('q', search.trim());
    apiFetch(`/api/leads?${params}`)
      .then(data => { setLeads(data.leads || []); setTotal(data.total || 0); })
      .catch(() => { setLeads([]); setTotal(0); })
      .finally(() => setLeadsLoading(false));
  }, [page, bank, search]);

  // Build matrix from flat cells
  const { rowKeys, colKeys, matrix, rowTotals, colTotals, grandTotal } = useMemo(() => {
    const rowSet = new Map<string, Map<string, number>>();
    const colSet = new Set<string>();

    for (const c of cells) {
      colSet.add(c.col_label);
      if (!rowSet.has(c.row_label)) rowSet.set(c.row_label, new Map());
      rowSet.get(c.row_label)!.set(c.col_label, c.value);
    }

    const rowKeys  = [...rowSet.keys()].sort();
    const colKeys  = [...colSet].sort();
    const matrix: number[][] = rowKeys.map(r => colKeys.map(c => rowSet.get(r)?.get(c) ?? 0));
    const rowTotals = matrix.map(row => row.reduce((s, v) => s + v, 0));
    const colTotals = colKeys.map((_, ci) => matrix.reduce((s, row) => s + row[ci], 0));
    const grandTotal = rowTotals.reduce((s, v) => s + v, 0);

    return { rowKeys, colKeys, matrix, rowTotals, colTotals, grandTotal };
  }, [cells]);

  function display(val: number, rowIdx: number, colIdx: number): string {
    if (mode === 'number') return val.toString();
    if (mode === 'pct-row') return rowTotals[rowIdx] > 0 ? `${Math.round((val / rowTotals[rowIdx]) * 1000) / 10}%` : '0%';
    if (mode === 'pct-col') return colTotals[colIdx] > 0 ? `${Math.round((val / colTotals[colIdx]) * 1000) / 10}%` : '0%';
    return grandTotal > 0 ? `${Math.round((val / grandTotal) * 1000) / 10}%` : '0%';
  }

  const totalPages = Math.max(1, Math.ceil(total / LIMIT));
  const maxInMatrix = Math.max(...matrix.flat(), 1);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>

      {/* Controls */}
      <div className="card" style={{ padding: 20 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginBottom: 16 }}>
          <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--text)' }}>Pivot:</span>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <label style={{ fontSize: 11, color: 'var(--text-dim)' }}>Rows</label>
            <select className="inp" value={rowField} onChange={e => setRowField(e.target.value as PivotField)} style={{ fontSize: 12 }}>
              {FIELDS.map(f => <option key={f.id} value={f.id}>{f.label}</option>)}
            </select>
          </div>
          <span style={{ color: 'var(--text-dim)' }}>×</span>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <label style={{ fontSize: 11, color: 'var(--text-dim)' }}>Cols</label>
            <select className="inp" value={colField} onChange={e => setColField(e.target.value as PivotField)} style={{ fontSize: 12 }}>
              {FIELDS.map(f => <option key={f.id} value={f.id}>{f.label}</option>)}
            </select>
          </div>
          <div style={{ display: 'flex', background: 'var(--surface-2)', borderRadius: 8, padding: 3, gap: 2, border: '1px solid var(--border-soft)' }}>
            {(['number','pct-row','pct-col','pct-total'] as ValueMode[]).map(m => (
              <button key={m} onClick={() => setMode(m)} style={{ padding: '4px 10px', borderRadius: 6, border: 'none', cursor: 'pointer', fontSize: 11, fontWeight: mode === m ? 700 : 400, background: mode === m ? 'var(--accent-light)' : 'transparent', color: mode === m ? '#fff' : 'var(--text-dim)' }}>
                {m === 'number' ? '#' : m === 'pct-row' ? '%Row' : m === 'pct-col' ? '%Col' : '%Total'}
              </button>
            ))}
          </div>
        </div>

        {/* Presets */}
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {PRESETS.map(p => (
            <button key={p.label} onClick={() => { setRowField(p.rows); setColField(p.cols); }} className="btn btn-ghost" style={{ fontSize: 11, padding: '5px 12px', borderRadius: 20 }}>
              {p.emoji} {p.label}
            </button>
          ))}
        </div>
      </div>

      {/* Pivot matrix */}
      <div className="card" style={{ padding: 20 }}>
        <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 12, color: 'var(--text)' }}>
          {FIELDS.find(f => f.id === rowField)?.label} × {FIELDS.find(f => f.id === colField)?.label}
          <span style={{ fontWeight: 400, color: 'var(--text-dim)', marginLeft: 8, fontSize: 11 }}>
            {rowKeys.length} rows · {colKeys.length} columns · {grandTotal.toLocaleString()} total leads
          </span>
        </div>
        {pivotLoading ? (
          <div className="skeleton" style={{ height: 160 }} />
        ) : (
        <div style={{ overflowX: 'auto' }}>
          <table className="tbl" style={{ minWidth: 600 }}>
            <thead>
              <tr>
                <th style={{ minWidth: 140 }}>—</th>
                {colKeys.map(c => <th key={c} style={{ textAlign: 'right', fontSize: 10 }}>{c}</th>)}
                <th style={{ textAlign: 'right', fontWeight: 800 }}>Total</th>
              </tr>
            </thead>
            <tbody>
              {rowKeys.map((r, ri) => (
                <tr key={r}>
                  <td style={{ fontWeight: 600, fontSize: 12 }}>{r}</td>
                  {colKeys.map((c, ci) => {
                    const val = matrix[ri][ci];
                    const intensity = val / maxInMatrix;
                    return (
                      <td key={c} style={{ textAlign: 'right', background: val > 0 ? `rgba(99,102,241,${0.04 + intensity * 0.25})` : 'transparent', fontSize: 12, fontWeight: val > 0 ? 600 : 400 }}>
                        {val > 0 ? display(val, ri, ci) : <span style={{ opacity: 0.2 }}>—</span>}
                      </td>
                    );
                  })}
                  <td style={{ textAlign: 'right', fontWeight: 800, color: 'var(--accent-light)', fontSize: 13 }}>{rowTotals[ri].toLocaleString()}</td>
                </tr>
              ))}
              {rowKeys.length > 0 && (
                <tr style={{ borderTop: '2px solid var(--border-soft)' }}>
                  <td style={{ fontWeight: 800, fontSize: 12 }}>Total</td>
                  {colTotals.map((v, ci) => <td key={ci} style={{ textAlign: 'right', fontWeight: 700, fontSize: 12, color: 'var(--text)' }}>{v.toLocaleString()}</td>)}
                  <td style={{ textAlign: 'right', fontWeight: 800, color: 'var(--accent-light)', fontSize: 14 }}>{grandTotal.toLocaleString()}</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        )}
      </div>

      {/* Lead browser */}
      <div className="card" style={{ padding: 20 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14, flexWrap: 'wrap', gap: 10 }}>
          <div style={{ fontSize: 13, fontWeight: 700 }}>
            All Leads <span style={{ fontWeight: 400, color: 'var(--text-dim)', fontSize: 11 }}>({total.toLocaleString()})</span>
          </div>
          <input type="text" placeholder="Search name, owner, bank, stage…" value={search} onChange={e => setSearch(e.target.value)} className="inp" style={{ fontSize: 12, width: 240 }} />
        </div>
        <div style={{ overflowX: 'auto', borderRadius: 10, border: '1px solid var(--border-soft)' }}>
          <table className="tbl">
            <thead>
              <tr>
                <th>Lead</th><th>Source</th><th>Owner</th><th>Stage</th><th>Bank</th><th>Payment</th><th>Created</th>
              </tr>
            </thead>
            <tbody>
              {leadsLoading ? (
                <tr><td colSpan={7} style={{ textAlign: 'center', padding: '40px 0', color: 'var(--text-dim)' }}>Loading…</td></tr>
              ) : leads.length === 0 ? (
                <tr><td colSpan={7} style={{ textAlign: 'center', padding: '50px 0', color: 'var(--text-dim)' }}>No leads found</td></tr>
              ) : leads.map((row, i) => (
                <tr key={row.opportunity_id || i} onClick={() => onLeadClick?.(row.opportunity_id)} style={{ cursor: onLeadClick ? 'pointer' : 'default' }}>
                  <td style={{ fontWeight: 600, fontSize: 12 }}>{row.lead_name || '—'}</td>
                  <td style={{ fontSize: 12, color: 'var(--text-muted)', maxWidth: 140, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{row.source_name || '—'}</td>
                  <td style={{ fontSize: 12, color: 'var(--text-muted)' }}>{row.owner_name || '—'}</td>
                  <td style={{ fontSize: 12 }}>{row.stage || '—'}</td>
                  <td style={{ fontSize: 12, color: 'var(--text-muted)' }}>{row.bank_name || '—'}</td>
                  <td>
                    <span style={{ fontSize: 10, fontWeight: 700, padding: '2px 8px', borderRadius: 20, background: String(row.payment_status).toLowerCase() === 'paid' ? 'rgba(16,185,129,0.15)' : 'var(--surface-3)', color: String(row.payment_status).toLowerCase() === 'paid' ? 'var(--success)' : 'var(--text-muted)' }}>
                      {row.payment_status || 'Unknown'}
                    </span>
                  </td>
                  <td style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                    {row.created_on ? new Date(row.created_on).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {totalPages > 1 && (
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 12 }}>
            <span style={{ fontSize: 12, color: 'var(--text-dim)' }}>Page {page} of {totalPages}</span>
            <div style={{ display: 'flex', gap: 6 }}>
              <button onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page === 1} className="btn btn-ghost" style={{ fontSize: 12, padding: '5px 12px' }}>← Prev</button>
              <button onClick={() => setPage(p => Math.min(totalPages, p + 1))} disabled={page === totalPages} className="btn btn-ghost" style={{ fontSize: 12, padding: '5px 12px' }}>Next →</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
