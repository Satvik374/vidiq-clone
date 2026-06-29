'use client';
import { useEffect, useState } from 'react';

type C = { id: string; channelId: string; title: string; thumbnail?: string };

export function CompetitorsPanel() {
  const [list, setList] = useState<C[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  async function load() {
    const r = await fetch('/api/competitors');
    if (r.ok) setList((await r.json()).competitors);
  }
  useEffect(() => {
    load();
  }, []);

  async function add() {
    if (!input.trim()) return;
    setBusy(true);
    setErr('');
    const r = await fetch('/api/competitors', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ handleOrUrl: input }),
    });
    if (r.ok) {
      setInput('');
      await load();
    } else setErr((await r.json()).error ?? 'Failed to add');
    setBusy(false);
  }

  async function remove(id: string) {
    await fetch(`/api/competitors/${id}`, { method: 'DELETE' });
    load();
  }

  return (
    <div className="mx-auto max-w-3xl p-6">
      <h1 className="mb-4 text-xl font-semibold">Competitors</h1>
      <div className="flex gap-2">
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && add()}
          placeholder="Channel URL or @handle"
          className="flex-1 rounded-xl border px-4 py-3 outline-none focus:border-brand"
        />
        <button onClick={add} disabled={busy} className="rounded-xl bg-brand px-5 font-medium text-white disabled:opacity-50">
          Add
        </button>
      </div>
      {err && <p className="mt-3 text-red-600">{err}</p>}
      <ul className="mt-6 space-y-2">
        {list.map((c) => (
          <li key={c.id} className="flex items-center gap-3 rounded-xl bg-white p-3 shadow-sm">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {c.thumbnail && <img src={c.thumbnail} alt="" className="h-10 w-10 rounded-full" />}
            <span className="flex-1 font-medium">{c.title}</span>
            <a
              href={`https://youtube.com/channel/${c.channelId}`}
              target="_blank"
              rel="noopener noreferrer"
              className="text-sm text-brand"
            >
              View
            </a>
            <button onClick={() => remove(c.id)} className="text-sm text-slate-400 hover:text-red-600">
              Remove
            </button>
          </li>
        ))}
        {list.length === 0 && <p className="text-slate-400">Add a competitor channel to start tracking.</p>}
      </ul>
    </div>
  );
}
