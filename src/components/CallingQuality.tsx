// src/components/CallingQuality.tsx — backend-connected
import { useEffect, useState } from 'react';
import { apiFetch } from '../hooks/useApi';

interface Props {
  bank?: string;
  dateFrom?: string;
  dateTo?: string;
}

interface OwnerRow {
  owner_name: string;
  total_leads: number;
  avg_outbound_attempts: number | null;
  avg_rnr_count: number | null;
  leads_never_called: number;
  leads_called_today: number;
  conversion_rate: number;
}

export default function CallingQuality({ bank, dateFrom, dateTo }: Props) {
  const [ownerStats, setOwnerStats] = useState<OwnerRow[]>([]);
  const [loading,    setLoading]    = useState(true);

  useEffect(() => {
    setLoading(true);
    const params = new URLSearchParams();
    if (bank) params.set('bank', bank);
    if (dateFrom) params.set('from', dateFrom);
    if (dateTo)   params.set('to', dateTo);

    apiFetch(`/api/reports/calling-quality?${params}`)
      .then(data => setOwnerStats(Array.isArray(data) ? data : []))
      .catch(() => setOwnerStats([]))
      .finally(() => setLoading(false));
  }, [bank, dateFrom, dateTo]);

  if (loading) {
    return <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>{[...Array(6)].map((_, i) => <div key={i} className="skeleton" style={{ height: 40 }} />)}</div>;
  }

  if (!ownerStats.length) {
    return <div style={{ textAlign: 'center', padding: '40px 0', color: 'var(--text-dim)' }}>No data available</div>;
  }

  const totalLeads   = ownerStats.reduce((s, o) => s + o.total_leads, 0);
  const neverCalled  = ownerStats.reduce((s, o) => s + o.leads_never_called, 0);
  const calledToday  = ownerStats.reduce((s, o) => s + o.leads_called_today, 0);

  return (
    <div>
      <div style={{ overflowX: 'auto', borderRadius: 10, border: '1px solid var(--border-soft)' }}>
        <table className="tbl">
          <thead>
            <tr>
              <th>Owner</th>
              <th style={{ textAlign: 'right' }}>Total</th>
              <th style={{ textAlign: 'right' }}>Avg Attempts</th>
              <th style={{ textAlign: 'right' }}>Avg RNR</th>
              <th style={{ textAlign: 'right' }}>Never Called</th>
              <th style={{ textAlign: 'right' }}>Called Today</th>
              <th style={{ textAlign: 'right' }}>Conv%</th>
            </tr>
          </thead>
          <tbody>
            {ownerStats.map(o => (
              <tr key={o.owner_name}>
                <td style={{ fontWeight: 600 }}>{o.owner_name}</td>
                <td style={{ textAlign: 'right' }}>{o.total_leads.toLocaleString()}</td>
                <td style={{ textAlign: 'right', color: 'var(--accent-light)', fontWeight: 600 }}>{o.avg_outbound_attempts ?? 0}</td>
                <td style={{ textAlign: 'right', color: '#f59e0b' }}>{o.avg_rnr_count ?? 0}</td>
                <td style={{ textAlign: 'right', color: o.leads_never_called > 10 ? 'var(--danger)' : 'var(--text-muted)' }}>{o.leads_never_called}</td>
                <td style={{ textAlign: 'right', color: 'var(--text-muted)' }}>{o.leads_called_today}</td>
                <td style={{ textAlign: 'right', color: 'var(--success)', fontWeight: 700 }}>{o.conversion_rate}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Summary cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: 12, marginTop: 20 }}>
        {[
          { label: 'Total Leads',   value: totalLeads.toLocaleString(),   color: 'var(--text)' },
          { label: 'Never Called',  value: neverCalled.toLocaleString(),  color: 'var(--danger)' },
          { label: 'Called Today',  value: calledToday.toLocaleString(),  color: 'var(--success)' },
          { label: 'Counselors',    value: ownerStats.length.toString(),  color: 'var(--accent-light)' },
        ].map(card => (
          <div key={card.label} style={{ padding: '14px 16px', background: 'var(--surface-2)', borderRadius: 10, border: '1px solid var(--border-soft)' }}>
            <div style={{ fontSize: 10, color: 'var(--text-dim)', fontWeight: 600, textTransform: 'uppercase', marginBottom: 6 }}>{card.label}</div>
            <div style={{ fontSize: 22, fontWeight: 800, color: card.color, fontFamily: 'Outfit, sans-serif' }}>{card.value}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
