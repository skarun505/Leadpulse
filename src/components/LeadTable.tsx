// src/components/LeadTable.tsx — backend-connected (server pagination/sort/search)
import { useEffect, useState } from 'react';
import { apiFetch } from '../hooks/useApi';

interface Props {
  bankFilter?: string;
  stageFilter?: string;
  onLeadClick?: (opportunityId: string) => void;
}

interface Lead {
  opportunity_id: string;
  lead_name: string | null;
  owner_name: string | null;
  stage: string | null;
  sub_stage: string | null;
  bank_name: string | null;
  batch_no: string | null;
  source_name: string | null;
  created_on: string | null;
  payment_status: string | null;
  is_duplicate: boolean | null;
}

const PAYMENT_STYLE: Record<string, { bg: string; color: string }> = {
  'Paid':     { bg: 'rgba(16,185,129,0.15)', color: 'var(--success)' },
  'Not Paid': { bg: 'var(--surface-3)',       color: 'var(--text-muted)' },
};

export default function LeadTable({ bankFilter, stageFilter, onLeadClick }: Props) {
  const [page,    setPage]    = useState(1);
  const [search,  setSearch]  = useState('');
  const [sort,    setSort]    = useState('created_on');
  const [order,   setOrder]   = useState<'asc' | 'desc'>('desc');
  const [leads,   setLeads]   = useState<Lead[]>([]);
  const [total,   setTotal]   = useState(0);
  const [loading, setLoading] = useState(true);
  const LIMIT = 25;

  useEffect(() => { setPage(1); }, [bankFilter, stageFilter, search]);

  useEffect(() => {
    setLoading(true);
    const params = new URLSearchParams({
      page: String(page), limit: String(LIMIT), sort, order,
    });
    if (bankFilter  && bankFilter  !== 'all') params.set('bank', bankFilter);
    if (stageFilter && stageFilter !== 'all') params.set('stage', stageFilter);
    if (search.trim()) params.set('q', search.trim());

    apiFetch(`/api/leads?${params}`)
      .then(data => { setLeads(data.leads || []); setTotal(data.total || 0); })
      .catch(() => { setLeads([]); setTotal(0); })
      .finally(() => setLoading(false));
  }, [page, sort, order, bankFilter, stageFilter, search]);

  const totalPages = Math.max(1, Math.ceil(total / LIMIT));

  const handleSort = (col: string) => {
    if (sort === col) setOrder(o => o === 'asc' ? 'desc' : 'asc');
    else { setSort(col); setOrder('desc'); }
    setPage(1);
  };

  const SortIcon = ({ col }: { col: string }) =>
    sort === col ? <span style={{ marginLeft: 3, opacity: 0.7 }}>{order === 'asc' ? '↑' : '↓'}</span> : null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {/* Controls */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div style={{ padding: '5px 12px', background: 'var(--surface-2)', borderRadius: 8, fontSize: 12, fontWeight: 600, color: 'var(--text-dim)', border: '1px solid var(--border-soft)' }}>
            {total.toLocaleString()} leads
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <input
            type="text"
            placeholder="Search leads, owner, phone…"
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="inp"
            style={{ fontSize: 12, width: 220 }}
          />
          <select value={sort} onChange={e => handleSort(e.target.value)} className="inp" style={{ fontSize: 12 }}>
            <option value="created_on">Created date</option>
            <option value="lead_name">Lead name</option>
            <option value="owner_name">Owner</option>
            <option value="stage">Stage</option>
            <option value="payment_status">Payment</option>
          </select>
          <button onClick={() => setOrder(o => o === 'asc' ? 'desc' : 'asc')} className="btn btn-ghost" style={{ fontSize: 12, padding: '6px 12px' }}>
            {order === 'asc' ? '↑ Asc' : '↓ Desc'}
          </button>
        </div>
      </div>

      {/* Table */}
      <div style={{ overflowX: 'auto', borderRadius: 12, border: '1px solid var(--border-soft)' }}>
        <table className="tbl">
          <thead>
            <tr>
              {[['lead_name','Lead'], ['source_name','Source'], ['owner_name','Owner'], ['stage','Stage'], ['bank_name','Bank'], ['payment_status','Payment'], ['created_on','Created']].map(([col, label]) => (
                <th key={col} onClick={() => handleSort(col)} style={{ cursor: 'pointer' }}>
                  {label}<SortIcon col={col} />
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={7} style={{ textAlign: 'center', padding: '40px 0', color: 'var(--text-dim)' }}>Loading…</td></tr>
            ) : leads.length === 0 ? (
              <tr>
                <td colSpan={7} style={{ textAlign: 'center', padding: '60px 0', color: 'var(--text-dim)' }}>
                  <div style={{ fontSize: 36, marginBottom: 8, opacity: 0.3 }}>📭</div>
                  No leads match the current filters
                </td>
              </tr>
            ) : (
              leads.map((row, i) => {
                const payStyle = PAYMENT_STYLE[String(row.payment_status || '')] ?? { bg: 'var(--surface-2)', color: 'var(--text-dim)' };
                return (
                  <tr
                    key={row.opportunity_id || i}
                    onClick={() => onLeadClick?.(row.opportunity_id)}
                    style={{ cursor: onLeadClick ? 'pointer' : 'default' }}
                  >
                    <td>
                      <div style={{ fontWeight: 600, color: 'var(--text)', fontSize: 13 }}>{row.lead_name || '—'}</div>
                      {row.batch_no && <div style={{ fontSize: 10, color: 'var(--text-dim)', marginTop: 2, fontFamily: 'monospace' }}>{row.batch_no}</div>}
                      {row.is_duplicate && <span className="badge" style={{ fontSize: 9, background: 'rgba(245,158,11,0.15)', color: '#f59e0b', marginTop: 2, display: 'inline-block' }}>DUP</span>}
                    </td>
                    <td style={{ fontSize: 12, color: 'var(--text-muted)', maxWidth: 140, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{row.source_name || '—'}</td>
                    <td style={{ color: 'var(--text-muted)', fontSize: 12 }}>{row.owner_name || '—'}</td>
                    <td>
                      <div style={{ fontSize: 12, fontWeight: 600 }}>{row.stage || '—'}</div>
                      {row.sub_stage && <div style={{ fontSize: 10, color: 'var(--text-dim)', marginTop: 2 }}>{row.sub_stage}</div>}
                    </td>
                    <td style={{ fontSize: 12, color: 'var(--text-muted)' }}>{row.bank_name || '—'}</td>
                    <td>
                      <span style={{ fontSize: 10, fontWeight: 700, padding: '3px 9px', borderRadius: 20, background: payStyle.bg, color: payStyle.color }}>
                        {row.payment_status || 'Unknown'}
                      </span>
                    </td>
                    <td style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                      {row.created_on ? new Date(row.created_on).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '—'}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      {totalPages > 1 && (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingTop: 4 }}>
          <span style={{ fontSize: 12, color: 'var(--text-dim)', background: 'var(--surface-2)', padding: '4px 12px', borderRadius: 8, border: '1px solid var(--border-soft)' }}>
            Page {page} of {totalPages}
          </span>
          <div style={{ display: 'flex', gap: 6 }}>
            <button onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page === 1} className="btn btn-ghost" style={{ fontSize: 12, padding: '5px 12px' }}>← Prev</button>
            <button onClick={() => setPage(p => Math.min(totalPages, p + 1))} disabled={page === totalPages} className="btn btn-ghost" style={{ fontSize: 12, padding: '5px 12px' }}>Next →</button>
          </div>
        </div>
      )}
    </div>
  );
}
