'use client';
import { useEffect, useState } from 'react';
import { ScoreRing } from './ScoreRing';
import { VideoThumb } from './VideoThumb';
import { CopyButton } from './CopyButton';
import type { VideoSummary, OptimizeResult } from '@/types/domain';

export function OptimizePanel() {
  const [videos, setVideos] = useState<VideoSummary[]>([]);
  const [sel, setSel] = useState<VideoSummary | null>(null);
  const [res, setRes] = useState<OptimizeResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  useEffect(() => {
    fetch('/api/youtube/videos').then(async (r) => {
      if (r.ok) setVideos((await r.json()).videos);
      else setErr((await r.json()).error ?? 'Failed to load videos');
    });
  }, []);

  async function run(v: VideoSummary, force = false) {
    setSel(v);
    setRes(null);
    setBusy(true);
    setErr('');
    const r = await fetch('/api/optimize', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ videoId: v.videoId, force }),
    });
    if (r.ok) setRes(await r.json());
    else setErr((await r.json()).error ?? 'Optimization failed');
    setBusy(false);
  }

  if (sel && (res || busy)) {
    return (
      <div className="mx-auto max-w-4xl p-6">
        <button onClick={() => { setSel(null); setRes(null); }} className="mb-4 text-sm text-slate-500">
          ← All videos
        </button>
        <h1 className="text-xl font-semibold">{sel.title}</h1>
        {busy && <p className="mt-6 text-slate-500">Analyzing with AI…</p>}
        {err && <p className="mt-6 text-red-600">{err}</p>}
        {res && (
          <div className="mt-6 grid gap-6">
            <div className="flex items-center gap-6 rounded-xl bg-white p-5 shadow-sm">
              <ScoreRing score={res.current.score} size={88} />
              <span className="text-slate-400">→</span>
              <ScoreRing score={res.projected.score} delta={res.projected.score - res.current.score} size={88} />
              <button onClick={() => run(sel, true)} className="ml-auto rounded-lg border px-3 py-2 text-sm">
                Regenerate
              </button>
            </div>
            <Field title="Suggested title" value={res.suggestion.title} />
            <Field title="Suggested description" value={res.suggestion.description} multiline />
            <Field title="Suggested tags" value={res.suggestion.tags.join(', ')} />
            <div className="rounded-xl bg-white p-5 shadow-sm">
              <h3 className="mb-2 text-sm font-semibold">Why</h3>
              <p className="text-sm text-slate-600">{res.suggestion.reasoning}</p>
              <ul className="mt-3 space-y-1 text-sm">
                {res.current.breakdown.map((b) => (
                  <li key={b.id} className={b.ok ? 'text-emerald-600' : 'text-slate-500'}>
                    {b.ok ? '✓' : '○'} {b.label} — {b.points}/{b.max}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}
      </div>
    );
  }
  return (
    <div className="p-6">
      <h1 className="mb-4 text-xl font-semibold">Optimize a video</h1>
      {err && <p className="mb-4 text-red-600">{err}</p>}
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3">
        {videos.map((v) => (
          <button
            key={v.videoId}
            onClick={() => run(v)}
            className="rounded-xl bg-white p-2 text-left shadow-sm hover:ring-2 hover:ring-brand"
          >
            <VideoThumb src={v.thumbnail} title={v.title} isShort={v.isShort} />
            <p className="mt-2 line-clamp-2 text-sm font-medium">{v.title}</p>
          </button>
        ))}
      </div>
    </div>
  );
}

function Field({ title, value, multiline }: { title: string; value: string; multiline?: boolean }) {
  return (
    <div className="rounded-xl bg-white p-5 shadow-sm">
      <div className="mb-2 flex items-center justify-between">
        <h3 className="text-sm font-semibold">{title}</h3>
        <CopyButton text={value} />
      </div>
      <p className={`text-sm text-slate-700 ${multiline ? 'whitespace-pre-wrap' : ''}`}>{value}</p>
    </div>
  );
}
