import { useEffect, useState, useCallback } from 'react';
import { FontAwesomeIcon as FA } from '@fortawesome/react-fontawesome';
import { PieChart, Pie, Cell, ResponsiveContainer } from 'recharts';
import { apiFetch } from '../hooks/useApi';

interface Target {
  id: string;
  bank_name: string;
  owner_name: string | null;
  month: string;
  target_leads: number | null;
  target_conversions: number | null;
}

interface Actual {
  owner_name: string;
  bank_name: string;
  actual_leads: number;
  actual_conversions: number;
}

interface TargetTrackerProps {
  bankFilter: string;
}

/* ── Progress bar for table ──────────────────────────────────── */
function ProgressBar({ actual, target }: { actual: number; target: number }) {
  const pct = target > 0 ? Math.min(100, Math.round((actual / target) * 100)) : 0;
  const color = pct >= 80 ? '#10b981' : pct >= 50 ? '#f59e0b' : '#ef4444';
  return (
    <div style={{ position: 'relative' }}>
      <div className="h-2 rounded-full bg-surface-3 overflow-hidden">
        <div style={{
          height: '100%', width: `${pct}%`,
          background: color,
          borderRadius: 99,
          transition: 'width 0.6s ease',
          boxShadow: `0 0 8px ${color}66`,
        }} />
      </div>
      <div className="flex justify-between mt-1 text-[10px]">
        <span style={{ color, fontWeight: 700 }}>{pct}%</span>
        <span className="text-text-dim">{actual} / {target}</span>
      </div>
    </div>
  );
}

/* ── Gauge Chart for Summary ─────────────────────────────────── */
function GaugeChart({ actual, target, title, colorScheme }: { actual: number; target: number; title: string; colorScheme: string }) {
  const pct = target > 0 ? Math.min(100, (actual / target) * 100) : 0;
  
  let color = '#ef4444'; // default red
  if (colorScheme === 'conversions') color = pct >= 80 ? '#10b981' : pct >= 50 ? '#f59e0b' : '#ef4444';
  if (colorScheme === 'leads') color = '#3b82f6';

  const data = [
    { name: 'Actual', value: pct, fill: color },
    { name: 'Remaining', value: 100 - pct, fill: 'var(--surface-3)' }
  ];

  return (
    <div className="flex flex-col items-center justify-center p-4 bg-surface-2 rounded-2xl border border-border-soft">
      <div className="text-xs font-bold text-text-muted uppercase tracking-wider mb-2">{title}</div>
      <div className="relative w-full h-32">
        <ResponsiveContainer>
          <PieChart>
            <Pie
              data={data}
              cx="50%"
              cy="100%"
              startAngle={180}
              endAngle={0}
              innerRadius={60}
              outerRadius={80}
              paddingAngle={2}
              dataKey="value"
              stroke="none"
              cornerRadius={5}
            >
              {data.map((entry, index) => (
                <Cell key={`cell-${index}`} fill={entry.fill} />
              ))}
            </Pie>
          </PieChart>
        </ResponsiveContainer>
        <div className="absolute bottom-0 left-0 right-0 text-center pb-2">
          <div className="text-2xl font-bold text-text">{pct.toFixed(0)}%</div>
          <div className="text-[10px] text-text-dim">{actual} / {target}</div>
        </div>
      </div>
    </div>
  );
}

/* ── Days remaining projection ────────────────────────────────── */
function DaysProjection({ actual, target }: { actual: number; target: number }) {
  const now = new Date();
  const endOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0);
  const daysLeft = Math.max(0, Math.ceil((endOfMonth.getTime() - now.getTime()) / 86400000));
  const daysElapsed = now.getDate();
  const dailyRate = daysElapsed > 0 ? actual / daysElapsed : 0;
  const projected = Math.round(dailyRate * (daysElapsed + daysLeft));
  const willHit = target > 0 && projected >= target;

  return (
    <div className="flex items-center gap-1.5 mt-1.5">
      <FA icon={['fas', 'hourglass-half']} fontSize={10} color={willHit ? '#10b981' : '#f59e0b'} />
      <span className="text-[10px] text-text-muted">
        {daysLeft}d left · proj {projected} 
        {target > 0 && <span className="ml-1" style={{ color: willHit ? '#10b981' : '#f59e0b' }}>
          ({willHit ? '✓ OK' : `${target - projected} short`})
        </span>}
      </span>
    </div>
  );
}

/* ── Inline editable target cell ─────────────────────────────── */
function EditableTarget({
  value,
  onSave,
}: { value: number | null; onSave: (v: number) => Promise<void> }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(String(value ?? ''));
  const [saving, setSaving] = useState(false);

  const handleBlur = async () => {
    const num = parseInt(draft);
    if (!isNaN(num) && num !== value) {
      setSaving(true);
      try { await onSave(num); } finally { setSaving(false); }
    }
    setEditing(false);
  };

  if (editing) {
    return (
      <input
        type="number"
        value={draft}
        onChange={e => setDraft(e.target.value)}
        onBlur={handleBlur}
        onKeyDown={e => { if (e.key === 'Enter') handleBlur(); if (e.key === 'Escape') setEditing(false); }}
        autoFocus
        className="w-16 px-2 py-1 rounded text-xs bg-surface-3 border border-accent text-text outline-none focus:ring-2 focus:ring-accent-glow"
      />
    );
  }

  return (
    <button
      onClick={() => { setDraft(String(value ?? '')); setEditing(true); }}
      className="inline-flex items-center gap-1.5 bg-transparent border-none cursor-pointer text-sm font-bold text-text px-1 py-0.5 rounded hover:bg-surface-3 transition-colors"
      title="Click to edit target"
    >
      {saving ? <FA icon={['fas', 'spinner']} className="spin" fontSize={11} /> : (value ?? '—')}
      <FA icon={['fas', 'pen-to-square']} fontSize={9} className="text-text-dim opacity-50" />
    </button>
  );
}

/* ── Main TargetTracker ──────────────────────────────────────── */
export default function TargetTracker({ bankFilter }: TargetTrackerProps) {
  const [targets, setTargets]   = useState<Target[]>([]);
  const [actuals, setActuals]   = useState<Actual[]>([]);
  const [loading, setLoading]   = useState(true);

  const currentMonth = `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}`;

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const [tData, aData] = await Promise.all([
        apiFetch(`/api/targets?bank=${bankFilter}&month=${currentMonth}`),
        apiFetch(`/api/reports/actuals?bank=${bankFilter}&month=${currentMonth}`),
      ]);
      setTargets(Array.isArray(tData) ? tData : []);
      setActuals(Array.isArray(aData) ? aData : []);
    } catch { /* silently handle */ }
    finally { setLoading(false); }
  }, [bankFilter, currentMonth]);

  useEffect(() => { fetchData(); }, [fetchData]);

  const saveTarget = async (
    bankName: string,
    ownerName: string | null,
    field: 'target_conversions' | 'target_leads',
    value: number,
  ) => {
    await apiFetch('/api/targets', {
      method: 'POST',
      body: JSON.stringify({
        bank_name: bankName,
        owner_name: ownerName || null,
        month: currentMonth,
        [field]: value,
      }),
    });
    fetchData();
  };

  const counselorTargets = targets.filter(t => t.owner_name);
  const allOwners = [...new Set([
    ...actuals.map(a => a.owner_name),
    ...counselorTargets.map(t => t.owner_name!),
  ])].filter(Boolean).sort();

  const bankName = bankFilter !== 'all' ? bankFilter : (targets[0]?.bank_name ?? 'All Banks');
  const bankTarget = targets.find(t => !t.owner_name);
  const totalActualConversions = actuals.reduce((sum, a) => sum + a.actual_conversions, 0);
  const totalActualLeads       = actuals.reduce((sum, a) => sum + a.actual_leads, 0);

  return (
    <div className="animate-in max-w-4xl mx-auto space-y-6">
      <div className="flex items-center gap-3">
        <div className="w-12 h-12 rounded-xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center shadow-[0_0_20px_rgba(99,102,241,0.15)]">
          <FA icon={['fas', 'flag']} className="text-accent-light text-lg" />
        </div>
        <div>
          <h3 className="font-bold text-lg text-text">Target & Quota Tracking</h3>
          <p className="text-xs text-text-muted mt-0.5">
            {new Date().toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })} · Click any target number to edit
          </p>
        </div>
        <button className="btn btn-ghost ml-auto text-xs" onClick={fetchData}>
          <FA icon={['fas', 'refresh']} /> Refresh
        </button>
      </div>

      {loading ? (
        <div className="flex justify-center p-12 text-text-dim">
          <FA icon={['fas', 'spinner']} className="spin text-2xl" />
        </div>
      ) : (
        <>
          {(bankTarget || actuals.length > 0) && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <GaugeChart actual={totalActualConversions} target={bankTarget?.target_conversions ?? 0} title="Overall Conversions" colorScheme="conversions" />
              <GaugeChart actual={totalActualLeads} target={bankTarget?.target_leads ?? 0} title="Overall Lead Volume" colorScheme="leads" />
            </div>
          )}

          <div className="card p-5">
            <h4 className="font-bold text-sm text-text-muted uppercase tracking-wider mb-4 flex items-center gap-2">
              <FA icon={['fas', 'users']} className="text-accent-light" />
              Counselor Scorecard
            </h4>

            {allOwners.length === 0 ? (
              <div className="text-center py-10 text-text-dim">
                <FA icon={['fas', 'flag']} className="text-3xl opacity-20 mb-3" />
                <p className="text-sm font-semibold">No target data yet</p>
                <p className="text-xs mt-1 max-w-sm mx-auto">Upload a CSV first — then set targets below by clicking any "—" value.</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm tbl">
                  <thead>
                    <tr>
                      <th>Counselor</th>
                      <th>Leads (Actual / Target)</th>
                      <th>Conversions (Actual / Target)</th>
                      <th>Progress</th>
                      <th>Projection</th>
                    </tr>
                  </thead>
                  <tbody>
                    {allOwners.map(ownerName => {
                      const actual = actuals.find(a => a.owner_name === ownerName) ?? { actual_leads: 0, actual_conversions: 0, bank_name: bankName };
                      const target = counselorTargets.find(t => t.owner_name === ownerName);
                      return (
                        <tr key={ownerName}>
                          <td className="font-semibold text-text">
                            <div className="flex items-center gap-3">
                              <div className="w-8 h-8 rounded-lg bg-surface-3 flex items-center justify-center text-text-dim text-xs">
                                <FA icon={['fas', 'user']} />
                              </div>
                              <div>
                                <div className="text-[13px]">{ownerName}</div>
                                <div className="text-[10px] text-text-dim">{actual.bank_name}</div>
                              </div>
                            </div>
                          </td>
                          <td>
                            <span className="text-text font-semibold">{actual.actual_leads}</span>
                            <span className="text-text-dim mx-1">/</span>
                            <EditableTarget
                              value={target?.target_leads ?? null}
                              onSave={(v) => saveTarget(actual.bank_name, ownerName, 'target_leads', v)}
                            />
                          </td>
                          <td>
                            <span className="text-text font-semibold">{actual.actual_conversions}</span>
                            <span className="text-text-dim mx-1">/</span>
                            <EditableTarget
                              value={target?.target_conversions ?? null}
                              onSave={(v) => saveTarget(actual.bank_name, ownerName, 'target_conversions', v)}
                            />
                          </td>
                          <td className="min-w-[140px]">
                            {target?.target_conversions ? (
                              <ProgressBar actual={actual.actual_conversions} target={target.target_conversions} />
                            ) : (
                              <span className="text-[10px] text-text-dim italic">Target not set</span>
                            )}
                          </td>
                          <td>
                            {target?.target_conversions ? (
                              <DaysProjection actual={actual.actual_conversions} target={target.target_conversions} />
                            ) : (
                              <span className="text-[10px] text-text-dim">—</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
