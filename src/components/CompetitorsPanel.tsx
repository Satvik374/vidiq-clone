'use client';
import { useEffect, useState } from 'react';
import { PageHeader } from './PageHeader';
import { SparkleIcon, PlusIcon } from './icons';

type C = { id: string; channelId: string; title: string; thumbnail?: string | null };
type Suggested = {
  channelId: string;
  title: string;
  thumbnail: string;
  subscribers: number;
  views: number;
  videoCount: number;
  matchedOn: string[];
};

function compact(n: number): string {
  if (n >= 1e6) return (n / 1e6).toFixed(1).replace(/\.0$/, '') + 'M';
  if (n >= 1e3) return (n / 1e3).toFixed(1).replace(/\.0$/, '') + 'K';
  return String(n);
}

export function CompetitorsPanel() {
  const [list, setList] = useState<C[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const [suggested, setSuggested] = useState<Suggested[] | null>(null);
  const [keywords, setKeywords] = useState<string[]>([]);
  const [discovering, setDiscovering] = useState(false);
  const [discErr, setDiscErr] = useState('');
  const [adding, setAdding] = useState<string | null>(null);

  async function load() {
    const r = await fetch('/api/competitors');
    if (r.ok) setList((await r.json()).competitors);
  }
  useEffect(() => {
    load();
    discover();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function discover() {
    setDiscovering(true);
    setDiscErr('');
    try {
      const r = await fetch('/api/competitors/suggest');
      const d = await r.json();
      if (!r.ok) throw new Error(r.status === 409 ? 'Connect your YouTube channel to find competitors.' : d.error || 'Discovery failed');
      setSuggested(d.competitors);
      setKeywords(d.keywords ?? []);
    } catch (e) {
      setDiscErr(e instanceof Error ? e.message : 'Discovery failed');
      setSuggested([]);
    } finally {
      setDiscovering(false);
    }
  }

  async function addByQuery() {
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

  async function addByChannelId(channelId: string) {
    setAdding(channelId);
    const r = await fetch('/api/competitors', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ channelId }),
    });
    if (r.ok) await load();
    setAdding(null);
  }

  async function remove(id: string) {
    await fetch(`/api/competitors/${id}`, { method: 'DELETE' });
    load();
  }

  const trackedIds = new Set(list.map((c) => c.channelId));

  return (
    <div>
      <PageHeader title="Competitors" subtitle="Channels publishing content similar to yours — plus any you add manually." />
      <div className="mx-auto max-w-5xl px-6 py-6">
        {/* Add manually */}
        <div className="flex gap-2">
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && addByQuery()}
            placeholder="Add a channel by URL or @handle"
            className="flex-1 rounded-xl border border-line bg-surface px-4 py-3 text-sm text-fg shadow-card outline-none placeholder:text-muted focus:border-brand/50"
          />
          <button
            onClick={addByQuery}
            disabled={busy}
            className="inline-flex items-center gap-2 rounded-xl bg-brand px-5 font-semibold text-white shadow-card hover:bg-brand-dark disabled:opacity-50"
          >
            <PlusIcon width={16} height={16} /> Add
          </button>
        </div>
        {err && <p className="mt-3 text-sm text-red-500">{err}</p>}

        {/* Tracked list */}
        {list.length > 0 && (
          <div className="mt-6">
            <h3 className="mb-3 text-sm font-bold text-fg">Tracking ({list.length})</h3>
            <div className="grid gap-3 sm:grid-cols-2">
              {list.map((c) => (
                <div key={c.id} className="flex items-center gap-3 rounded-xl border border-line bg-surface p-3 shadow-card">
                  {c.thumbnail ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={c.thumbnail} alt="" className="h-11 w-11 rounded-full object-cover" />
                  ) : (
                    <div className="grid h-11 w-11 place-items-center rounded-full bg-surface2 text-sm font-bold text-muted">
                      {c.title.charAt(0)}
                    </div>
                  )}
                  <span className="min-w-0 flex-1 truncate font-semibold text-fg">{c.title}</span>
                  <a
                    href={`https://youtube.com/channel/${c.channelId}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="rounded-lg border border-line px-2.5 py-1 text-xs font-medium text-brand hover:bg-surface2"
                  >
                    View
                  </a>
                  <button onClick={() => remove(c.id)} className="text-sm text-muted hover:text-red-500" aria-label="Remove">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                      <path d="M18 6 6 18M6 6l12 12" />
                    </svg>
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Suggested */}
        <div className="mt-8">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-sm font-bold text-fg">
              <SparkleIcon width={15} height={15} className="text-brand" />
              Similar to your channel
            </h3>
            <button onClick={discover} disabled={discovering} className="text-xs font-medium text-brand hover:underline disabled:opacity-50">
              {discovering ? 'Finding…' : 'Refresh'}
            </button>
          </div>

          {keywords.length > 0 && (
            <p className="mb-3 text-xs text-muted">
              Based on your topics:{' '}
              {keywords.map((k) => (
                <span key={k} className="mr-1 inline-block rounded-full bg-surface2 px-2 py-0.5 font-medium text-fg">
                  {k}
                </span>
              ))}
            </p>
          )}

          {discErr && <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-sm text-amber-600 dark:text-amber-400">{discErr}</p>}

          {discovering && !suggested ? (
            <div className="grid gap-3 sm:grid-cols-2">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="skeleton h-20 rounded-xl" />
              ))}
            </div>
          ) : suggested && suggested.length > 0 ? (
            <div className="grid gap-3 sm:grid-cols-2">
              {suggested.map((s) => {
                const tracked = trackedIds.has(s.channelId);
                return (
                  <div key={s.channelId} className="flex items-center gap-3 rounded-xl border border-line bg-surface p-3 shadow-card">
                    {s.thumbnail ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={s.thumbnail} alt="" className="h-12 w-12 rounded-full object-cover" />
                    ) : (
                      <div className="grid h-12 w-12 place-items-center rounded-full bg-surface2 font-bold text-muted">{s.title.charAt(0)}</div>
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold text-fg">{s.title}</p>
                      <p className="text-xs text-muted">
                        {compact(s.subscribers)} subscribers · {compact(s.videoCount)} videos
                      </p>
                    </div>
                    <button
                      onClick={() => addByChannelId(s.channelId)}
                      disabled={tracked || adding === s.channelId}
                      className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                        tracked
                          ? 'cursor-default border border-line text-muted'
                          : 'bg-brand text-white hover:bg-brand-dark'
                      }`}
                    >
                      {tracked ? 'Tracking' : adding === s.channelId ? 'Adding…' : 'Track'}
                    </button>
                  </div>
                );
              })}
            </div>
          ) : (
            !discErr && <p className="text-sm text-muted">No similar channels found yet. Upload more videos or add competitors manually above.</p>
          )}
        </div>
      </div>
    </div>
  );
}
