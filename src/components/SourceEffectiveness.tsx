// src/components/SourceEffectiveness.tsx — backend-connected
import { useEffect, useState } from 'react';
import { apiFetch } from '../hooks/useApi';

interface Props {
  bank?: string;
  dateFrom?: string;
  dateTo?: string;
}

interface SourceRow {
  source_name: string;
  total_leads: number;
  paid_leads: number;
  conversion_rate: number;
}

export default function SourceEffectiveness({ bank, dateFrom, dateTo }: Props) {
  const [sources, setSources] = useState<SourceRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    const params = new URLSearchParams();
    if (bank) params.set('bank', bank);
    if (dateFrom) params.set('from', dateFrom);
    if (dateTo)   params.set('to', dateTo);

    apiFetch(`/api/reports/source-effectiveness?${params}`)
      .then(data => setSources(Array.isArray(data) ? data : []))
      .catch(() => setSources([]))
      .finally(() => setLoading(false));
  }, [bank, dateFrom, dateTo]);

  if (loading) {
    return <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>{[...Array(5)].map((_, i) => <div key={i} className="skeleton" style={{ height: 48 }} />)}</div>;
  }

  if (!sources.length) {
    return <div style={{ padding: '30px 0', textAlign: 'center', color: 'var(--text-dim)', fontSize: 13 }}>No data available</div>;
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      {sources.map(s => (
        <div key={s.source_name} style={{
          display: 'grid',
          gridTemplateColumns: '1fr 50px 50px 52px',
          alignItems: 'center',
          gap: 8,
          padding: '9px 12px',
          background: 'var(--surface-2)',
          borderRadius: 8,
          border: '1px solid var(--border-soft)',
        }}>
          <div>
            <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }} title={s.source_name}>
              {s.source_name}
            </div>
            <div style={{ fontSize: 10, color: 'var(--text-dim)' }}>Lead Source</div>
          </div>
          <div style={{ textAlign: 'center' }}>
            <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-h)' }}>{s.total_leads}</div>
            <div style={{ fontSize: 9, color: 'var(--text-dim)' }}>Volume</div>
          </div>
          <div style={{ textAlign: 'center' }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--success)' }}>{s.paid_leads}</div>
            <div style={{ fontSize: 9, color: 'var(--text-dim)' }}>Paid</div>
          </div>
          <div style={{ textAlign: 'right' }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--accent-light)' }}>{s.conversion_rate}%</div>
            <div style={{ fontSize: 9, color: 'var(--text-dim)' }}>Conv.</div>
          </div>
        </div>
      ))}
    </div>
  );
}
