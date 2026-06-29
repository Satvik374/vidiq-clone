'use client';
import { useState } from 'react';
import { CopyButton } from './CopyButton';

type R = { keywords: { phrase: string; interest: string; competition: string }[]; titleIdeas: string[] };
const tone: Record<string, string> = {
  low: 'bg-red-100 text-red-700',
  medium: 'bg-amber-100 text-amber-700',
  high: 'bg-emerald-100 text-emerald-700',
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
    <div className="mx-auto max-w-3xl p-6">
      <h1 className="mb-1 text-xl font-semibold">Keyword research</h1>
      <p className="mb-4 text-sm text-slate-500">Estimates are AI-derived, not exact search volume.</p>
      <div className="flex gap-2">
        <input
          value={topic}
          onChange={(e) => setTopic(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && go()}
          placeholder="e.g. beginner drone photography"
          className="flex-1 rounded-xl border px-4 py-3 outline-none focus:border-brand"
        />
        <button onClick={go} disabled={busy} className="rounded-xl bg-brand px-5 font-medium text-white disabled:opacity-50">
          {busy ? '…' : 'Research'}
        </button>
      </div>
      {err && <p className="mt-4 text-red-600">{err}</p>}
      {res && (
        <div className="mt-6 grid gap-6">
          <div className="rounded-xl bg-white p-5 shadow-sm">
            <h3 className="mb-3 text-sm font-semibold">Keywords</h3>
            <ul className="divide-y">
              {res.keywords.map((k, i) => (
                <li key={i} className="flex items-center justify-between py-2">
                  <span className="text-sm">{k.phrase}</span>
                  <span className="flex gap-2 text-xs">
                    <span className={`rounded px-2 py-0.5 ${tone[k.interest]}`}>interest: {k.interest}</span>
                    <span className={`rounded px-2 py-0.5 ${tone[k.competition]}`}>competition: {k.competition}</span>
                  </span>
                </li>
              ))}
            </ul>
          </div>
          <div className="rounded-xl bg-white p-5 shadow-sm">
            <h3 className="mb-3 text-sm font-semibold">Title ideas</h3>
            <ul className="space-y-2">
              {res.titleIdeas.map((t, i) => (
                <li key={i} className="flex items-center justify-between gap-2 rounded-lg border p-2">
                  <span className="text-sm">{t}</span>
                  <CopyButton text={t} />
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}
