// src/components/BottleneckReport.tsx — backend-connected
import { useEffect, useState } from 'react';
import { apiFetch } from '../hooks/useApi';

interface Props {
  bankFilter?: string;
  days?: number;
}

interface SubStageRow { sub_stage: string; count: number; pct: number; }
interface OwnerRow {
  owner_name: string;
  total_leads: number;
  lost_leads: number;
  rnr_rate: number;
  conversion_rate: number;
}

export default function BottleneckReport({ bankFilter, days = 7 }: Props) {
  const [subStageCounts, setSubStageCounts] = useState<SubStageRow[]>([]);
  const [ownerStats,     setOwnerStats]     = useState<OwnerRow[]>([]);
  const [loading,        setLoading]        = useState(true);

  useEffect(() => {
    setLoading(true);
    const bank = bankFilter && bankFilter !== 'all' ? bankFilter : undefined;
    const bParam = new URLSearchParams();
    if (bank) bParam.set('bank', bank);
    bParam.set('days', String(days));

    Promise.all([
      apiFetch(`/api/reports/bottlenecks?${bParam}`),
      apiFetch(`/api/reports/owner-scorecard?${bank ? `bank=${encodeURIComponent(bank)}` : ''}`),
    ])
      .then(([bottlenecks, owners]) => {
        setSubStageCounts(Array.isArray(bottlenecks) ? bottlenecks : []);
        setOwnerStats(
          (Array.isArray(owners) ? owners : [])
            .sort((a: OwnerRow, b: OwnerRow) => b.rnr_rate - a.rnr_rate)
            .slice(0, 10)
        );
      })
      .catch(() => { setSubStageCounts([]); setOwnerStats([]); })
      .finally(() => setLoading(false));
  }, [bankFilter, days]);

  if (loading) {
    return <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>{[...Array(6)].map((_, i) => <div key={i} className="skeleton" style={{ height: 40 }} />)}</div>;
  }

  if (!subStageCounts.length && !ownerStats.length) {
    return <div style={{ textAlign: 'center', padding: '40px 0', color: 'var(--text-dim)' }}>No data available</div>;
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 28 }}>

      {/* Sub-stage bottlenecks */}
      <div>
        <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 12, color: 'var(--text)' }}>
          Top Sub-stage Bottlenecks
          <span style={{ fontSize: 11, color: 'var(--text-dim)', fontWeight: 400, marginLeft: 8 }}>
            (leads modified in last {days} days)
          </span>
        </div>
        {subStageCounts.length === 0 ? (
          <div style={{ color: 'var(--text-dim)', fontSize: 13, padding: '20px 0', textAlign: 'center' }}>
            No sub-stage data with recent activity
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
            {subStageCounts.map(({ sub_stage, count, pct }) => (
              <div key={sub_stage} style={{ padding: '9px 14px', background: 'var(--surface-2)', borderRadius: 9, border: '1px solid var(--border-soft)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 5 }}>
                  <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--text)' }}>{sub_stage}</span>
                  <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--danger)' }}>{count} <span style={{ color: 'var(--text-dim)', fontWeight: 400 }}>({pct}%)</span></span>
                </div>
                <div style={{ height: 4, background: 'var(--surface-3)', borderRadius: 2 }}>
                  <div style={{ height: '100%', width: `${pct}%`, background: 'linear-gradient(90deg, #ef4444, #f59e0b)', borderRadius: 2, maxWidth: '100%' }} />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Owner RNR table */}
      <div>
        <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 12, color: 'var(--text)' }}>Owner RNR Analysis</div>
        <div style={{ overflowX: 'auto', borderRadius: 10, border: '1px solid var(--border-soft)' }}>
          <table className="tbl">
            <thead>
              <tr>
                <th>Owner</th>
                <th style={{ textAlign: 'right' }}>Total</th>
                <th style={{ textAlign: 'right' }}>RNR%</th>
                <th style={{ textAlign: 'right' }}>Lost%</th>
                <th style={{ textAlign: 'right' }}>Conv%</th>
              </tr>
            </thead>
            <tbody>
              {ownerStats.map(o => {
                const lostRate = o.total_leads > 0 ? Math.round((o.lost_leads / o.total_leads) * 1000) / 10 : 0;
                return (
                  <tr key={o.owner_name}>
                    <td style={{ fontWeight: 600 }}>{o.owner_name}</td>
                    <td style={{ textAlign: 'right' }}>{o.total_leads.toLocaleString()}</td>
                    <td style={{ textAlign: 'right', color: o.rnr_rate > 30 ? 'var(--danger)' : 'var(--text-muted)' }}>{o.rnr_rate}%</td>
                    <td style={{ textAlign: 'right', color: lostRate > 20 ? '#f59e0b' : 'var(--text-muted)' }}>{lostRate}%</td>
                    <td style={{ textAlign: 'right', color: 'var(--success)', fontWeight: 700 }}>{o.conversion_rate}%</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
