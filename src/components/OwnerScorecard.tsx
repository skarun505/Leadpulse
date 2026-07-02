// src/components/OwnerScorecard.tsx — backend-connected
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
  open_leads: number;
  lost_leads: number;
  paid_leads: number;
  rnr_count: number;
  rnr_rate: number;
  conversion_rate: number;
}

export default function OwnerScorecard({ bank, dateFrom, dateTo }: Props) {
  const [owners,  setOwners]  = useState<OwnerRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    const params = new URLSearchParams();
    if (bank) params.set('bank', bank);
    if (dateFrom) params.set('from', dateFrom);
    if (dateTo)   params.set('to', dateTo);

    apiFetch(`/api/reports/owner-scorecard?${params}`)
      .then(data => setOwners(Array.isArray(data) ? data.slice(0, 15) : []))
      .catch(() => setOwners([]))
      .finally(() => setLoading(false));
  }, [bank, dateFrom, dateTo]);

  if (loading) {
    return <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>{[...Array(5)].map((_, i) => <div key={i} className="skeleton" style={{ height: 48 }} />)}</div>;
  }

  if (!owners.length) {
    return <div style={{ padding: '30px 0', textAlign: 'center', color: 'var(--text-dim)', fontSize: 13 }}>No data available</div>;
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      {owners.map(o => (
        <div key={o.owner_name} style={{
          display: 'grid',
          gridTemplateColumns: '1fr 50px 50px 50px 52px',
          alignItems: 'center',
          gap: 8,
          padding: '9px 12px',
          background: 'var(--surface-2)',
          borderRadius: 8,
          border: '1px solid var(--border-soft)',
        }}>
          <div>
            <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text)' }}>{o.owner_name}</div>
            <div style={{ fontSize: 10, color: 'var(--text-dim)' }}>{o.total_leads} leads</div>
          </div>
          <div style={{ textAlign: 'center' }}>
            <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-h)' }}>{o.open_leads}</div>
            <div style={{ fontSize: 9, color: 'var(--text-dim)' }}>Open</div>
          </div>
          <div style={{ textAlign: 'center' }}>
            <div style={{ fontSize: 12, fontWeight: 600, color: o.rnr_rate > 30 ? 'var(--danger)' : 'var(--text-h)' }}>{o.rnr_rate}%</div>
            <div style={{ fontSize: 9, color: 'var(--text-dim)' }}>RNR</div>
          </div>
          <div style={{ textAlign: 'center' }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--success)' }}>{o.paid_leads}</div>
            <div style={{ fontSize: 9, color: 'var(--text-dim)' }}>Paid</div>
          </div>
          <div style={{ textAlign: 'right' }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--accent-light)' }}>{o.conversion_rate}%</div>
            <div style={{ fontSize: 9, color: 'var(--text-dim)' }}>Conv.</div>
          </div>
        </div>
      ))}
    </div>
  );
}
