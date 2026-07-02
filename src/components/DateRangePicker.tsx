// src/components/DateRangePicker.tsx
// Simple from/to date range picker shown in the topbar

interface Props {
  dateFrom: string;
  dateTo:   string;
  onChange: (from: string, to: string) => void;
}

const PRESETS = [
  { label: 'Today',   days: 0  },
  { label: '7d',      days: 7  },
  { label: '30d',     days: 30 },
  { label: '90d',     days: 90 },
];

export default function DateRangePicker({ dateFrom, dateTo, onChange }: Props) {
  function applyPreset(days: number) {
    const to   = new Date();
    const from = new Date();
    if (days > 0) from.setDate(from.getDate() - days);
    onChange(from.toISOString().slice(0, 10), to.toISOString().slice(0, 10));
  }

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
      {PRESETS.map(p => (
        <button
          key={p.label}
          className="btn btn-ghost"
          style={{ fontSize: 11, padding: '4px 10px', color: 'var(--text-dim)' }}
          onClick={() => applyPreset(p.days)}
        >
          {p.label}
        </button>
      ))}
      <input
        type="date"
        className="inp"
        value={dateFrom}
        onChange={e => onChange(e.target.value, dateTo)}
        style={{ width: 130, fontSize: 12, padding: '4px 8px' }}
      />
      <span style={{ color: 'var(--text-dim)', fontSize: 12 }}>–</span>
      <input
        type="date"
        className="inp"
        value={dateTo}
        onChange={e => onChange(dateFrom, e.target.value)}
        style={{ width: 130, fontSize: 12, padding: '4px 8px' }}
      />
      {(dateFrom || dateTo) && (
        <button
          className="btn btn-ghost"
          style={{ fontSize: 11, padding: '4px 8px', color: 'var(--danger)' }}
          onClick={() => onChange('', '')}
        >✕</button>
      )}
    </div>
  );
}
