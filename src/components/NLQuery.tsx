import { useState, useRef } from 'react';
import { apiFetch } from '../hooks/useApi';

interface NLResult {
  answer: Record<string, unknown>[] | null;
  explanation: string;
  sql?: string;
}

interface NLQueryProps {
  userRole?: string;
  userBankName?: string;
}

const EXAMPLE_QUESTIONS = [
  'How many RNR leads this week?',
  'Which counselor has the highest conversion rate?',
  'Show me all Hot leads from Karnataka',
  'How many leads came from Instagram this month?',
];

export default function NLQuery({ userRole = 'admin', userBankName = '' }: NLQueryProps) {
  const [question, setQuestion] = useState('');
  const [result, setResult] = useState<NLResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [showSQL, setShowSQL] = useState(false);
  const [history, setHistory] = useState<string[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);

  const ask = async (q?: string) => {
    const finalQ = q || question;
    if (!finalQ.trim()) return;
    setLoading(true);
    setResult(null);
    setShowSQL(false);
    try {
      const data = await apiFetch('/api/nl-query', {
        method: 'POST',
        body: JSON.stringify({ question: finalQ, userRole, userBankName }),
      });
      setResult(data);
      setHistory(h => [finalQ, ...h.filter(i => i !== finalQ)].slice(0, 5));
    } catch {
      setResult({ answer: null, explanation: 'Network error. Is the server running?' });
    }
    setLoading(false);
  };

  return (
    <div className="space-y-4">
      {/* Input */}
      <div className="flex gap-2">
        <input
          ref={inputRef}
          type="text"
          value={question}
          onChange={e => setQuestion(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && ask()}
          placeholder='Ask anything... e.g. "How many paid leads from Mahindra last week?"'
          className="flex-1 px-4 py-3 rounded-xl bg-surface-2 border border-border-soft text-text placeholder-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-all"
        />
        <button
          onClick={() => ask()}
          disabled={loading || !question.trim()}
          className="px-5 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white font-semibold transition-all whitespace-nowrap"
        >
          {loading ? <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin block" /> : '✨ Ask'}
        </button>
      </div>

      {/* Example questions */}
      <div className="flex flex-wrap gap-2">
        {EXAMPLE_QUESTIONS.map(q => (
          <button
            key={q}
            onClick={() => { setQuestion(q); ask(q); }}
            className="text-xs px-3 py-1.5 rounded-full bg-surface-2 border border-border-soft text-text-muted hover:border-indigo-600 hover:text-text transition-all"
          >
            {q}
          </button>
        ))}
      </div>

      {/* History */}
      {history.length > 0 && !result && (
        <div className="space-y-1">
          <div className="text-xs text-text-dim uppercase tracking-wide">Recent</div>
          {history.map(h => (
            <button
              key={h}
              onClick={() => { setQuestion(h); ask(h); }}
              className="block text-sm text-text-muted hover:text-text transition-all"
            >
              ↩ {h}
            </button>
          ))}
        </div>
      )}

      {/* Result */}
      {loading && (
        <div className="flex items-center gap-3 text-text-muted py-4">
          <span className="w-4 h-4 border-2 border-indigo-500/40 border-t-indigo-500 rounded-full animate-spin" />
          Generating SQL with Gemini...
        </div>
      )}

      {result && (
        <div className="glass rounded-2xl p-4 space-y-3 animate-fadeIn">
          <p className="text-text text-sm italic">"{result.explanation}"</p>

          {result.sql && (
            <div>
              <button
                onClick={() => setShowSQL(s => !s)}
                className="text-xs text-indigo-400 hover:text-indigo-300 transition-all"
              >
                {showSQL ? '▼ Hide SQL' : '▶ View SQL'}
              </button>
              {showSQL && (
                <pre className="mt-2 p-3 bg-surface-3 rounded-xl text-xs text-text-muted overflow-x-auto border border-border-soft">
                  {result.sql}
                </pre>
              )}
            </div>
          )}

          {result.answer === null ? (
            <div className="text-red-400 text-sm">⚠️ {result.explanation}</div>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-border-soft/50">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-surface-2/60">
                    {Object.keys(result.answer[0] || {}).map(col => (
                      <th key={col} className="px-4 py-2 text-left text-text-muted font-medium text-xs uppercase tracking-wide">{col}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {(result.answer as Record<string, unknown>[]).map((row, i) => (
                    <tr key={i} className="border-t border-border-soft/20 hover:bg-surface-2/30">
                      {Object.values(row).map((v, j) => (
                        <td key={j} className="px-4 py-2 text-text text-xs">{String(v ?? '—')}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
