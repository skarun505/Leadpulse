// src/pages/Dashboard.tsx — backend-connected
// Single dashboard shell; every section fetches its own data from the API,
// scoped server-side to the logged-in user's assigned banks/owners.

import { useState, useEffect } from 'react';
import { FontAwesomeIcon as FA } from '@fortawesome/react-fontawesome';
import { supabase } from '../supabaseClient';
import { apiFetch } from '../hooks/useApi';
import { useScope } from '../hooks/useScope';
import { useViewType, VIEW_LABELS } from '../hooks/useViewType';
import { BANKS } from '../constants/banks';

import StageFunnel         from '../components/StageFunnel';
import BankComparisonGrid  from '../components/BankComparisonGrid';
import OwnerScorecard      from '../components/OwnerScorecard';
import SourceEffectiveness from '../components/SourceEffectiveness';
import BottleneckReport    from '../components/BottleneckReport';
import CallingQuality      from '../components/CallingQuality';
import LeadTable           from '../components/LeadTable';
import DataExplorer        from '../components/DataExplorer';
import DateRangePicker     from '../components/DateRangePicker';
import LeadDetail          from '../components/LeadDetail';
import PriorityLeads       from '../components/PriorityLeads';
import FollowUps           from '../components/FollowUps';
import NLQuery             from '../components/NLQuery';
import TargetTracker       from '../components/TargetTracker';
import UploadPanel         from './UploadGate';
import AdminPanel          from './AdminPanel';

type Tab = 'dashboard' | 'explore' | 'bottleneck' | 'calling' | 'priority' | 'followups' | 'ask' | 'targets' | 'upload' | 'admin';

const NAV: { id: Tab; label: string; icon: string; desc: string; adminOnly?: boolean }[] = [
  { id: 'dashboard',  label: 'Dashboard',   icon: 'chart-bar',   desc: 'Stage funnel & overview'   },
  { id: 'explore',    label: 'Explore',     icon: 'table-cells', desc: 'Browse & pivot all leads'  },
  { id: 'bottleneck', label: 'Bottlenecks', icon: 'search',      desc: 'Drop-off & sub-stage jams' },
  { id: 'calling',    label: 'Calling QA',  icon: 'phone',       desc: 'Counselor activity report' },
  { id: 'priority',   label: 'Priority',    icon: 'fire',        desc: 'Top leads to call today'   },
  { id: 'followups',  label: 'Follow-ups',  icon: 'calendar-check', desc: 'Scheduled callbacks'    },
  { id: 'targets',    label: 'Targets',     icon: 'flag',        desc: 'Quota vs actual'           },
  { id: 'ask',        label: 'Ask Data',    icon: 'magic-wand-sparkles', desc: 'Natural language query' },
  { id: 'upload',     label: 'Upload',      icon: 'upload',      desc: 'Import a LeadSquared export' },
  { id: 'admin',      label: 'Admin',       icon: 'gear',        desc: 'Manage users & access', adminOnly: true },
];

export default function Dashboard() {
  const scope    = useScope();
  const viewType = useViewType(scope);

  const [tab,          setTab]          = useState<Tab>('dashboard');
  const [bank,         setBank]         = useState('all');
  const [stage,        setStage]        = useState('');
  const [dateFrom,     setDateFrom]     = useState('');
  const [dateTo,       setDateTo]       = useState('');
  const [selectedLead, setSelectedLead] = useState<string | null>(null);
  const [leadRefresh,  setLeadRefresh]  = useState(0);
  const [banks,        setBanks]        = useState<string[]>([]);
  const [theme,        setTheme]        = useState<'dark' | 'light'>(() => {
    const saved = localStorage.getItem('lp_theme');
    return saved === 'light' ? 'light' : 'dark';
  });

  const applyTheme = (t: 'dark' | 'light') => {
    setTheme(t);
    localStorage.setItem('lp_theme', t);
    if (t === 'light') document.documentElement.setAttribute('data-theme', 'light');
    else document.documentElement.removeAttribute('data-theme');
  };

  useEffect(() => {
    apiFetch('/api/banks')
      .then(data => setBanks(Array.isArray(data) && data.length ? data : [...BANKS]))
      .catch(() => setBanks([...BANKS]));
  }, []);

  async function handleSignOut() {
    await supabase.auth.signOut();
  }

  const visibleNav = NAV.filter(n => !n.adminOnly || scope.isAdmin);

  return (
    <div style={{ display: 'flex', height: '100vh', overflow: 'hidden', position: 'relative', background: 'var(--bg)', backgroundImage: 'var(--bg-grid)' }}>
      {/* Ambient glows */}
      <div style={{ position: 'fixed', top: '-5%', left: '10%', width: '40vw', height: '40vw', background: 'radial-gradient(circle, rgba(99,102,241,0.12) 0%, transparent 65%)', pointerEvents: 'none', zIndex: 0 }} />
      <div style={{ position: 'fixed', bottom: '-5%', right: '5%', width: '35vw', height: '35vw', background: 'radial-gradient(circle, rgba(16,185,129,0.07) 0%, transparent 65%)', pointerEvents: 'none', zIndex: 0 }} />

      {/* ── Sidebar ── */}
      <aside className="sidebar" style={{ zIndex: 10 }}>
        {/* Logo */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '4px 4px 22px' }}>
          <div style={{
            width: 38, height: 38, borderRadius: 11,
            background: 'linear-gradient(135deg, #5b54f0, #7c3aed)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            boxShadow: '0 0 0 1px rgba(255,255,255,0.1), 0 6px 20px rgba(99,102,241,0.45)',
            flexShrink: 0, position: 'relative', overflow: 'hidden',
          }}>
            <FA icon={['fas', 'bolt']} color="#fff" fontSize={16} />
            <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(135deg, rgba(255,255,255,0.15) 0%, transparent 60%)', pointerEvents: 'none' }} />
          </div>
          <div>
            <div className="gradient-text" style={{ fontSize: 15, fontWeight: 800, lineHeight: 1.15, letterSpacing: '-0.01em' }}>LeadPulse</div>
            <div style={{ fontSize: 9.5, color: 'var(--text-dim)', letterSpacing: '0.1em', fontWeight: 600 }}>ANALYTICS</div>
          </div>
        </div>

        {/* User / scope chip */}
        <div style={{
          marginBottom: 16, padding: '10px 12px',
          background: 'linear-gradient(135deg, rgba(99,102,241,0.1), rgba(99,102,241,0.04))',
          borderRadius: 10, border: '1px solid rgba(99,102,241,0.2)',
        }}>
          <div style={{ fontSize: 9.5, color: 'rgba(99,102,241,0.7)', fontWeight: 700, letterSpacing: '0.1em', marginBottom: 4, textTransform: 'uppercase' }}>
            {VIEW_LABELS[viewType]}
          </div>
          <div style={{ fontSize: 11.5, color: 'var(--text)', fontWeight: 600, lineHeight: 1.4, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {scope.loading ? 'Loading…' : (scope.fullName || scope.email || 'Signed in')}
          </div>
          <div style={{ fontSize: 10.5, color: 'var(--text-dim)', marginTop: 3 }}>
            {scope.loading ? '' : scope.banks.length === 0 ? 'All banks' : `${scope.banks.length} bank${scope.banks.length > 1 ? 's' : ''}`}
            {scope.owners.length > 0 && ` · ${scope.owners.length} owner${scope.owners.length > 1 ? 's' : ''}`}
          </div>
        </div>

        {/* Nav section label */}
        <div style={{ fontSize: 9.5, fontWeight: 700, letterSpacing: '0.12em', color: 'var(--text-dim)', padding: '0 4px 8px', textTransform: 'uppercase' }}>Navigation</div>
        <div style={{ overflowY: 'auto', flex: '0 1 auto' }}>
          {visibleNav.map(n => (
            <button key={n.id} className={`nav-item ${tab === n.id ? 'active' : ''}`} onClick={() => setTab(n.id)}>
              <FA icon={['fas', n.icon as any]} className="nav-icon" fixedWidth />
              <div style={{ overflow: 'hidden' }}>
                <div style={{ lineHeight: 1.3, fontWeight: 600 }}>{n.label}</div>
                <div style={{ fontSize: 10, color: tab === n.id ? 'rgba(255,255,255,0.45)' : 'var(--text-dim)', fontWeight: 400, marginTop: 1, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{n.desc}</div>
              </div>
            </button>
          ))}
        </div>

        <div style={{ flex: 1 }} />

        {/* Bank filter */}
        {['dashboard', 'bottleneck', 'calling', 'explore', 'priority', 'targets'].includes(tab) && (
          <div style={{ borderTop: '1px solid var(--border-soft)', paddingTop: 14, marginTop: 8, marginBottom: 4 }}>
            <div style={{ fontSize: 9.5, fontWeight: 700, letterSpacing: '0.12em', color: 'var(--text-dim)', marginBottom: 8, textTransform: 'uppercase' }}>
              <FA icon={['fas', 'building']} style={{ marginRight: 5 }} />Bank Filter
            </div>
            <select className="inp" value={bank} onChange={e => setBank(e.target.value)} style={{ fontSize: 12 }}>
              <option value="all">All Banks</option>
              {banks.map(b => <option key={b} value={b}>{b}</option>)}
            </select>
          </div>
        )}

        {/* Theme + Sign out */}
        <div style={{ display: 'flex', gap: 6, marginTop: 10 }}>
          <div style={{ display: 'flex', background: 'var(--surface-2)', borderRadius: 8, padding: 3, gap: 2, border: '1px solid var(--border-soft)', flex: 1 }}>
            <button onClick={() => applyTheme('dark')} style={{ flex: 1, padding: '6px 0', fontSize: 12, borderRadius: 6, border: 'none', cursor: 'pointer', background: theme === 'dark' ? 'var(--surface-3)' : 'transparent', color: theme === 'dark' ? 'var(--text)' : 'var(--text-dim)', transition: 'all 0.15s', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
              <FA icon={['fas', 'moon']} /> Dark
            </button>
            <button onClick={() => applyTheme('light')} style={{ flex: 1, padding: '6px 0', fontSize: 12, borderRadius: 6, border: 'none', cursor: 'pointer', background: theme === 'light' ? 'var(--surface-3)' : 'transparent', color: theme === 'light' ? 'var(--text)' : 'var(--text-dim)', transition: 'all 0.15s', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
              <FA icon={['fas', 'sun']} /> Light
            </button>
          </div>
          <button
            onClick={handleSignOut}
            title="Sign out"
            style={{ padding: '6px 12px', background: 'rgba(239,68,68,0.07)', border: '1px solid rgba(239,68,68,0.18)', borderRadius: 8, cursor: 'pointer', color: 'var(--danger)', fontSize: 12, display: 'flex', alignItems: 'center', gap: 5, fontWeight: 600 }}
          >
            <FA icon={['fas', 'arrow-up-from-bracket']} fontSize={11} />
          </button>
        </div>
      </aside>

      {/* ── Main content ── */}
      <main style={{ flex: 1, overflow: 'hidden', display: 'flex', flexDirection: 'column', background: 'transparent', zIndex: 1 }}>

        {/* Topbar */}
        <div className="glass" style={{ height: 64, flexShrink: 0, borderBottom: '1px solid var(--border-soft)', display: 'flex', alignItems: 'center', padding: '0 28px', gap: 16, margin: '16px 16px 0 0', borderRadius: 'var(--radius-lg) var(--radius-lg) 0 0', boxShadow: '0 4px 20px rgba(0,0,0,0.1)' }}>
          <div style={{ flex: 1, display: 'flex', alignItems: 'center', gap: 12 }}>
            <div style={{ width: 32, height: 32, borderRadius: 8, background: 'rgba(99,102,241,0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <FA icon={['fas', visibleNav.find(n => n.id === tab)?.icon as any || 'chart-bar']} style={{ color: 'var(--accent-light)', fontSize: 14 }} />
            </div>
            <div>
              <h2 style={{ fontSize: 18, fontWeight: 700, color: 'var(--text)', lineHeight: 1.2 }}>
                {visibleNav.find(n => n.id === tab)?.label}
              </h2>
              <p style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                {visibleNav.find(n => n.id === tab)?.desc}
              </p>
            </div>
          </div>

          {['dashboard', 'calling', 'bottleneck'].includes(tab) && (
            <DateRangePicker dateFrom={dateFrom} dateTo={dateTo} onChange={(from, to) => { setDateFrom(from); setDateTo(to); }} />
          )}

          {stage && (
            <button className="btn btn-ghost" style={{ fontSize: 12, padding: '6px 14px', borderRadius: 'var(--radius-xl)' }} onClick={() => setStage('')}>
              <FA icon={['fas', 'filter']} fontSize={11} style={{ opacity: 0.7 }} /> {stage} <FA icon={['fas', 'xmark']} fontSize={11} style={{ opacity: 0.7 }} />
            </button>
          )}

          <div style={{ fontSize: 12, fontWeight: 500, color: 'var(--text-dim)', display: 'flex', alignItems: 'center', gap: 6, background: 'var(--surface-2)', padding: '6px 14px', borderRadius: 'var(--radius-xl)' }}>
            <FA icon={['fas', 'calendar-alt']} />
            {new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
          </div>
        </div>

        {/* Page content */}
        <div className="panel-scroll" style={{ flex: 1, padding: '24px 24px 24px 8px', marginRight: 16 }}>

          {/* ── Dashboard ── */}
          {tab === 'dashboard' && (
            <div className="animate-in" style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>

              {/* Bank Overview grid */}
              <div className="card" style={{ padding: 24 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 20 }}>
                  <FA icon={['fas', 'globe']} color="var(--accent-light)" fontSize={15} />
                  <div>
                    <h3 style={{ fontSize: 15, fontWeight: 700 }}>Bank Overview</h3>
                    <p style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>Click a card to filter</p>
                  </div>
                </div>
                <BankComparisonGrid
                  dateFrom={dateFrom}
                  dateTo={dateTo}
                  onBankSelect={b => { setBank(b); }}
                />
              </div>

              {/* Stage funnel + Owner scorecard + Source */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 360px', gap: 20 }}>
                <div className="card" style={{ padding: 20 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 16 }}>
                    <FA icon={['fas', 'chart-bar']} color="var(--accent-light)" />
                    <span style={{ fontWeight: 700, fontSize: 14 }}>Stage Funnel</span>
                    {bank !== 'all' && <span className="badge badge-blue">{bank}</span>}
                  </div>
                  <StageFunnel bankFilter={bank} dateFrom={dateFrom} dateTo={dateTo} onStageClick={setStage} selectedStage={stage} />
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
                  <div className="card" style={{ padding: 20, flex: 1 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 16 }}>
                      <FA icon={['fas', 'users']} color="var(--accent-light)" />
                      <span style={{ fontWeight: 700, fontSize: 14 }}>Counselor Performance</span>
                    </div>
                    <OwnerScorecard bank={bank !== 'all' ? bank : undefined} dateFrom={dateFrom} dateTo={dateTo} />
                  </div>

                  <div className="card" style={{ padding: 20, flex: 1 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 16 }}>
                      <FA icon={['fas', 'bullseye']} color="var(--accent-light)" />
                      <span style={{ fontWeight: 700, fontSize: 14 }}>Source Effectiveness</span>
                    </div>
                    <SourceEffectiveness bank={bank !== 'all' ? bank : undefined} dateFrom={dateFrom} dateTo={dateTo} />
                  </div>
                </div>
              </div>

              {/* Lead table */}
              <div className="card" style={{ padding: 20 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 18 }}>
                  <FA icon={['fas', 'table-list']} color="var(--accent-light)" fontSize={14} />
                  <span style={{ fontWeight: 700, fontSize: 14 }}>Leads</span>
                  {stage && <span className="badge badge-blue"><FA icon={['fas', 'filter']} fontSize={9} />{stage}</span>}
                </div>
                <LeadTable
                  bankFilter={bank}
                  stageFilter={stage}
                  onLeadClick={id => setSelectedLead(id)}
                />
              </div>
            </div>
          )}

          {/* ── Explore ── */}
          {tab === 'explore' && (
            <div className="animate-in"><DataExplorer bankGlobal={bank} onLeadClick={id => setSelectedLead(id)} /></div>
          )}

          {/* ── Bottleneck ── */}
          {tab === 'bottleneck' && (
            <div className="animate-in">
              <div className="card" style={{ padding: 24 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 22 }}>
                  <FA icon={['fas', 'chart-line']} color="var(--accent-light)" fontSize={15} />
                  <div>
                    <h3 style={{ fontSize: 15, fontWeight: 700 }}>Bottleneck Analysis</h3>
                    <p style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>Drop-off patterns and counselor scorecards</p>
                  </div>
                </div>
                <BottleneckReport bankFilter={bank} days={7} />
              </div>
            </div>
          )}

          {/* ── Calling Quality ── */}
          {tab === 'calling' && (
            <div className="animate-in">
              <div className="card" style={{ padding: 24 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 22 }}>
                  <FA icon={['fas', 'phone']} color="var(--accent-light)" fontSize={15} />
                  <div>
                    <h3 style={{ fontSize: 15, fontWeight: 700 }}>Calling Quality Report</h3>
                    <p style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>Per-counselor outbound activity and RNR rates</p>
                  </div>
                </div>
                <CallingQuality bank={bank !== 'all' ? bank : undefined} dateFrom={dateFrom} dateTo={dateTo} />
              </div>
            </div>
          )}

          {/* ── Priority Leads ── */}
          {tab === 'priority' && (
            <div className="animate-in">
              <div className="card" style={{ padding: 24 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 22 }}>
                  <FA icon={['fas', 'fire']} color="var(--accent-light)" fontSize={15} />
                  <div>
                    <h3 style={{ fontSize: 15, fontWeight: 700 }}>Today's Priority Leads</h3>
                    <p style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>Top open leads ranked by AI health score</p>
                  </div>
                </div>
                <PriorityLeads bankFilter={bank} refresh={leadRefresh} />
              </div>
            </div>
          )}

          {/* ── Follow-ups ── */}
          {tab === 'followups' && (
            <div className="animate-in"><FollowUps /></div>
          )}

          {/* ── Targets ── */}
          {tab === 'targets' && (
            <div className="animate-in"><TargetTracker bankFilter={bank} /></div>
          )}

          {/* ── Ask Data ── */}
          {tab === 'ask' && (
            <div className="animate-in">
              <div className="card" style={{ padding: 24 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 22 }}>
                  <FA icon={['fas', 'magic-wand-sparkles']} color="var(--accent-light)" fontSize={15} />
                  <div>
                    <h3 style={{ fontSize: 15, fontWeight: 700 }}>Ask the Data</h3>
                    <p style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>Plain-English questions, answered from your scoped leads</p>
                  </div>
                </div>
                <NLQuery />
              </div>
            </div>
          )}

          {/* ── Upload ── */}
          {tab === 'upload' && (
            <div className="animate-in"><UploadPanel onUploaded={() => setLeadRefresh(r => r + 1)} /></div>
          )}

          {/* ── Admin ── */}
          {tab === 'admin' && scope.isAdmin && (
            <div className="animate-in"><AdminPanel /></div>
          )}

        </div>
      </main>

      {/* Lead Detail Slide-over */}
      <LeadDetail
        opportunityId={selectedLead}
        onClose={() => setSelectedLead(null)}
        onUpdated={() => setLeadRefresh(r => r + 1)}
      />
    </div>
  );
}
