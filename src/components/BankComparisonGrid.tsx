// src/components/BankComparisonGrid.tsx — backend-connected
import { useEffect, useState } from 'react';
import { apiFetch } from '../hooks/useApi';

interface Props {
  dateFrom?: string;
  dateTo?: string;
  onBankSelect?: (bank: string) => void;
}

interface BankRow {
  bank_name: string;
  total_leads: number;
  open_leads: number;
  paid_leads: number;
  rnr_leads: number;
  conversion_rate: number;
  rnr_rate: number;
}

export default function BankComparisonGrid({ dateFrom, dateTo, onBankSelect }: Props) {
  const [banks,   setBanks]   = useState<BankRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    const params = new URLSearchParams();
    if (dateFrom) params.set('from', dateFrom);
    if (dateTo)   params.set('to', dateTo);

    apiFetch(`/api/reports/bank-overview?${params}`)
      .then(data => setBanks(Array.isArray(data) ? data : []))
      .catch(() => setBanks([]))
      .finally(() => setLoading(false));
  }, [dateFrom, dateTo]);

  if (loading) {
    return <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>{[...Array(4)].map((_, i) => <div key={i} className="skeleton" style={{ height: 40 }} />)}</div>;
  }

  if (!banks.length) {
    return (
      <div style={{ padding: '40px 0', textAlign: 'center', color: 'var(--text-dim)' }}>
        <div style={{ fontSize: 36, marginBottom: 8, opacity: 0.3 }}>🏦</div>
        No bank data found
      </div>
    );
  }

  const maxLeads = banks[0]?.total_leads || 1;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div style={{ display: 'grid', gridTemplateColumns: '180px 1fr 50px 50px 50px 50px', gap: 12, padding: '4px 14px', marginBottom: 4 }}>
        <span /><span />
        <span style={{ fontSize: 10, color: 'var(--text-dim)', textAlign: 'right' }}>Leads</span>
        <span style={{ fontSize: 10, color: '#f59e0b', textAlign: 'right' }}>RNR</span>
        <span style={{ fontSize: 10, color: 'var(--success)', textAlign: 'right' }}>Paid</span>
        <span style={{ fontSize: 10, color: 'var(--accent-light)', textAlign: 'right' }}>Conv%</span>
      </div>
      {banks.map(b => (
        <div
          key={b.bank_name}
          onClick={() => onBankSelect?.(b.bank_name)}
          style={{
            display: 'grid',
            gridTemplateColumns: '180px 1fr 50px 50px 50px 50px',
            alignItems: 'center',
            gap: 12,
            padding: '10px 14px',
            borderRadius: 10,
            background: 'var(--surface-2)',
            border: '1px solid var(--border-soft)',
            cursor: onBankSelect ? 'pointer' : 'default',
            transition: 'all 0.15s',
          }}
          onMouseEnter={e => { if (onBankSelect) (e.currentTarget as HTMLDivElement).style.background = 'var(--surface-3)'; }}
          onMouseLeave={e => { (e.currentTarget as HTMLDivElement).style.background = 'var(--surface-2)'; }}
        >
          <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--text)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{b.bank_name}</span>
          <div style={{ height: 5, background: 'var(--surface-3)', borderRadius: 3, overflow: 'hidden' }}>
            <div style={{ height: '100%', width: `${(b.total_leads / maxLeads) * 100}%`, background: 'linear-gradient(90deg, #6366f1, #8b5cf6)', borderRadius: 3 }} />
          </div>
          <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--text)', textAlign: 'right' }}>{b.total_leads.toLocaleString()}</span>
          <span style={{ fontSize: 12, fontWeight: 700, color: '#f59e0b', textAlign: 'right' }}>{b.rnr_leads.toLocaleString()}</span>
          <span style={{ fontSize: 12, fontWeight: 700, color: '#34d399', textAlign: 'right' }}>{b.paid_leads.toLocaleString()}</span>
          <span style={{ fontSize: 11, color: 'var(--accent-light)', textAlign: 'right' }}>{b.conversion_rate}%</span>
        </div>
      ))}
    </div>
  );
}
