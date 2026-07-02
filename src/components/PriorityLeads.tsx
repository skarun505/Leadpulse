import { useEffect, useState } from 'react';
import { apiFetch } from '../hooks/useApi';

interface PriorityLead {
  opportunity_id: string;
  lead_name: string;
  phone: string;
  owner_name: string;
  stage: string;
  sub_stage: string;
  health_score: number;
  health_reason: string;
  bank_name: string;
  state: string;
}

interface PriorityLeadsProps {
  bankFilter: string;
  refresh: number;
}

const SCORE_RING = (s: number) => s >= 70 ? 'ring-emerald-600' : s >= 40 ? 'ring-amber-600' : 'ring-red-700';
const SCORE_TEXT = (s: number) => s >= 70 ? 'text-emerald-400' : s >= 40 ? 'text-amber-400' : 'text-red-400';

export default function PriorityLeads({ bankFilter, refresh }: PriorityLeadsProps) {
  const [leads, setLeads] = useState<PriorityLead[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    apiFetch(`/api/leads/priority?bank=${bankFilter || 'all'}&limit=10`)
      .then(d => { setLeads(Array.isArray(d) ? d : []); setLoading(false); })
      .catch(() => setLoading(false));
  }, [bankFilter, refresh]);


  if (loading) return (
    <div className="space-y-2">
      {[...Array(5)].map((_, i) => <div key={i} className="h-16 rounded-xl bg-surface-3 animate-pulse" />)}
    </div>
  );

  if (leads.length === 0) {
    return (
      <div className="text-center py-10">
        <div className="text-4xl mb-2 opacity-40">🎯</div>
        <p className="text-text-muted text-sm">No scored leads yet. Trigger scoring for a bank first.</p>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {leads.map((lead, i) => (
        <div key={lead.opportunity_id} className="glass rounded-xl p-3 flex items-center gap-3 hover:border-border transition-all animate-fadeIn">
          <div className="text-text-dim font-bold text-sm w-5 flex-shrink-0">#{i + 1}</div>
          <div
            className={`w-10 h-10 rounded-full ring-2 flex-shrink-0 flex items-center justify-center font-bold text-sm ${SCORE_RING(lead.health_score)} ${SCORE_TEXT(lead.health_score)}`}
          >
            {lead.health_score}
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-text font-medium text-sm truncate">{lead.lead_name}</div>
            <div className="text-text-muted text-xs truncate">{lead.stage}{lead.sub_stage ? ` · ${lead.sub_stage}` : ''}</div>
          </div>
          <div className="text-right flex-shrink-0">
            <div className="text-xs text-text-muted">{lead.bank_name}</div>
            <div className="text-xs text-text-dim">{lead.state || ''}</div>
          </div>
        </div>
      ))}
    </div>
  );
}
