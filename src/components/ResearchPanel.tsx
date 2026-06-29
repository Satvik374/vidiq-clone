'use client';
import { useState } from 'react';
import { CopyButton } from './CopyButton';
import { PageHeader } from './PageHeader';
import { ResearchIcon } from './icons';

type R = { keywords: { phrase: string; interest: string; competition: string }[]; titleIdeas: string[] };

const tone: Record<string, string> = {
  low: 'bg-red-500/10 text-red-600 dark:text-red-400',
  medium: 'bg-amber-500/10 text-amber-600 dark:text-amber-400',
  high: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
};

export function ResearchPanel() {
  const [topic, setTopic] = useState('');
  const [res, setRes] = useState<R | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  async function go() {
    if (topic.trim().length < 2) return;
    setBusy(true);
    setErr('');
    setRes(null);
    const r = await fetch('/api/research', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ topic }),
    });
    if (r.ok) setRes(await r.json());
    else setErr((await r.json()).error ?? 'Research failed');
    setBusy(false);
  }

  return (
    <div>
      <PageHeader title="Keyword Research" subtitle="AI-derived keyword ideas and titles — estimates, not exact search volume." />
      <div className="mx-auto max-w-5xl px-6 py-6">
        <div className="flex gap-2">
          <input
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && go()}
            placeholder="e.g. beginner drone photography"
            className="flex-1 rounded-xl border border-line bg-surface px-4 py-3 text-sm text-fg shadow-card outline-none placeholder:text-muted focus:border-brand/50"
          />
          <button
            onClick={go}
            disabled={busy}
            className="inline-flex items-center gap-2 rounded-xl bg-brand px-5 font-semibold text-white shadow-card transition-colors hover:bg-brand-dark disabled:opacity-50"
          >
            <ResearchIcon width={16} height={16} />
            {busy ? 'Researching…' : 'Research'}
          </button>
        </div>

        {err && <p className="mt-4 rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-sm text-red-500">{err}</p>}

        {!res && !busy && (
          <div className="mt-16 text-center text-muted">
            <ResearchIcon width={40} height={40} className="mx-auto mb-3 opacity-50" />
            <p className="text-sm">Enter a topic to discover keywords and title ideas.</p>
          </div>
        )}

        {busy && <div className="mt-6 space-y-3"><div className="skeleton h-40 rounded-xl" /><div className="skeleton h-32 rounded-xl" /></div>}

        {res && (
          <div className="mt-6 grid animate-fade-in gap-6">
            <div className="rounded-2xl border border-line bg-surface p-5 shadow-card">
              <h3 className="mb-3 text-sm font-bold text-fg">Keywords</h3>
              <ul className="divide-y divide-line">
                {res.keywords.map((k, i) => (
                  <li key={i} className="flex items-center justify-between gap-3 py-2.5">
                    <span className="text-sm font-medium text-fg">{k.phrase}</span>
                    <span className="flex shrink-0 gap-1.5 text-xs font-medium">
                      <span className={`rounded-full px-2.5 py-1 ${tone[k.interest]}`}>interest: {k.interest}</span>
                      <span className={`rounded-full px-2.5 py-1 ${tone[k.competition]}`}>competition: {k.competition}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="rounded-2xl border border-line bg-surface p-5 shadow-card">
              <h3 className="mb-3 text-sm font-bold text-fg">Title ideas</h3>
              <ul className="space-y-2">
                {res.titleIdeas.map((t, i) => (
                  <li key={i} className="flex items-center justify-between gap-3 rounded-lg border border-line bg-surface2/40 p-3">
                    <span className="text-sm text-fg">{t}</span>
                    <CopyButton text={t} />
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
