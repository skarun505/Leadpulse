// src/components/StageFunnel.tsx — backend-connected
import { useEffect, useState } from 'react';
import { apiFetch } from '../hooks/useApi';
import { STAGE_COLORS } from '../constants/banks';

interface Props {
  bankFilter?: string;
  dateFrom?: string;
  dateTo?: string;
  onStageClick?: (stage: string) => void;
  selectedStage?: string;
}

interface StageCount { stage: string; count: number; pct: number; }

export default function StageFunnel({ bankFilter, dateFrom, dateTo, onStageClick, selectedStage }: Props) {
  const [stageCounts, setStageCounts] = useState<StageCount[]>([]);
  const [loading,      setLoading]    = useState(true);

  useEffect(() => {
    setLoading(true);
    const params = new URLSearchParams();
    if (bankFilter && bankFilter !== 'all') params.set('bank', bankFilter);
    if (dateFrom) params.set('from', dateFrom);
    if (dateTo)   params.set('to', dateTo);

    apiFetch(`/api/reports/stage-counts?${params}`)
      .then(data => setStageCounts(Array.isArray(data) ? data : []))
      .catch(() => setStageCounts([]))
      .finally(() => setLoading(false));
  }, [bankFilter, dateFrom, dateTo]);

  if (loading) {
    return <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>{[...Array(5)].map((_, i) => <div key={i} className="skeleton" style={{ height: 46 }} />)}</div>;
  }

  if (!stageCounts.length) {
    return (
      <div style={{ padding: '40px 0', textAlign: 'center', color: 'var(--text-dim)' }}>
        <div style={{ fontSize: 36, marginBottom: 8, opacity: 0.3 }}>📊</div>
        No data available
      </div>
    );
  }

  const max = stageCounts[0]?.count || 1;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      {stageCounts.map(({ stage, count, pct }) => {
        const color = STAGE_COLORS[stage]?.text ?? '#60a5fa';
        const isSelected = selectedStage === stage;
        return (
          <div
            key={stage}
            onClick={() => onStageClick?.(isSelected ? '' : stage)}
            style={{
              cursor: onStageClick ? 'pointer' : 'default',
              padding: '10px 14px',
              borderRadius: 10,
              background: isSelected ? `${color}18` : 'var(--surface-2)',
              border: `1px solid ${isSelected ? `${color}60` : 'var(--border-soft)'}`,
              transition: 'all 0.15s ease',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
              <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--text)' }}>{stage}</span>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <span style={{ fontSize: 12, color: 'var(--text-dim)' }}>{pct}%</span>
                <span style={{ fontSize: 14, fontWeight: 700, color }}>{count.toLocaleString()}</span>
              </div>
            </div>
            <div style={{ height: 5, background: 'var(--surface-3)', borderRadius: 3, overflow: 'hidden' }}>
              <div style={{ height: '100%', width: `${(count / max) * 100}%`, background: color, borderRadius: 3, transition: 'width 0.5s ease' }} />
            </div>
          </div>
        );
      })}
    </div>
  );
}
