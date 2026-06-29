'use client';
import { useEffect, useMemo, useState } from 'react';
import { ScoreRing } from './ScoreRing';
import { VideoThumb } from './VideoThumb';
import { CopyButton } from './CopyButton';
import { TagEditor } from './TagEditor';
import { PageHeader } from './PageHeader';
import { SparkleIcon, CheckIcon } from './icons';
import { scoreVideo } from '@/lib/score/scoreVideo';
import type { VideoSummary, VideoMetadata, Suggestion } from '@/types/domain';

type Filter = 'all' | 'video' | 'short';

function metaOf(v: VideoSummary, over?: Partial<Pick<VideoMetadata, 'title' | 'description' | 'tags'>>): VideoMetadata {
  return {
    videoId: v.videoId,
    title: over?.title ?? v.title,
    description: over?.description ?? v.description,
    tags: over?.tags ?? v.tags,
    hasCustomThumbnail: Boolean(v.thumbnail),
    isShort: v.isShort,
  };
}

export function OptimizePanel() {
  const [videos, setVideos] = useState<VideoSummary[] | null>(null);
  const [filter, setFilter] = useState<Filter>('all');
  const [sel, setSel] = useState<VideoSummary | null>(null);
  const [err, setErr] = useState('');

  useEffect(() => {
    fetch('/api/youtube/videos').then(async (r) => {
      if (r.ok) setVideos((await r.json()).videos);
      else setErr(r.status === 409 ? 'Connect your YouTube channel to load your videos.' : (await r.json()).error ?? 'Failed to load videos');
    });
  }, []);

  if (sel) return <Editor video={sel} onBack={() => setSel(null)} />;

  const filtered = (videos ?? []).filter((v) => (filter === 'all' ? true : filter === 'short' ? v.isShort : !v.isShort));

  return (
    <div>
      <PageHeader
        title="Optimize"
        subtitle="Pick a video or Short, edit its metadata with AI, then save your changes."
        actions={
          <div className="flex rounded-lg border border-line bg-surface p-0.5 text-sm shadow-card">
            {(['all', 'video', 'short'] as Filter[]).map((f) => (
              <button
                key={f}
                onClick={() => setFilter(f)}
                className={`rounded-md px-3 py-1.5 font-medium capitalize transition-colors ${
                  filter === f ? 'bg-brand text-white' : 'text-muted hover:text-fg'
                }`}
              >
                {f === 'all' ? 'All' : f === 'video' ? 'Videos' : 'Shorts'}
              </button>
            ))}
          </div>
        }
      />
      <div className="mx-auto max-w-5xl px-6 py-6">
        {err && <p className="mb-4 rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-sm text-red-500">{err}</p>}
        {!videos ? (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="rounded-xl border border-line bg-surface p-2 shadow-card">
                <div className="skeleton aspect-video w-full rounded-lg" />
                <div className="skeleton mt-2 h-4 w-3/4 rounded" />
              </div>
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <p className="py-16 text-center text-sm text-muted">No {filter === 'short' ? 'Shorts' : filter === 'video' ? 'long-form videos' : 'videos'} found.</p>
        ) : (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
            {filtered.map((v) => (
              <button
                key={v.videoId}
                onClick={() => setSel(v)}
                className="group rounded-xl border border-line bg-surface p-2 text-left shadow-card transition-all hover:border-brand/40 hover:shadow-cardhover"
              >
                <VideoThumb src={v.thumbnail} title={v.title} isShort={v.isShort} ratio="video" />
                <p className="mt-2 line-clamp-2 px-1 text-sm font-medium text-fg">{v.title}</p>
                <p className="px-1 pb-1 pt-0.5 text-xs text-muted">{v.views.toLocaleString()} views</p>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function Editor({ video, onBack }: { video: VideoSummary; onBack: () => void }) {
  const [title, setTitle] = useState(video.title);
  const [description, setDescription] = useState(video.description);
  const [tags, setTags] = useState<string[]>(video.tags);
  const [aiBusy, setAiBusy] = useState(false);
  const [saveBusy, setSaveBusy] = useState(false);
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [reasoning, setReasoning] = useState('');
  const [err, setErr] = useState('');

  // Restore any previously-saved edits (no AI call).
  useEffect(() => {
    let active = true;
    fetch(`/api/optimize/save?videoId=${encodeURIComponent(video.videoId)}`).then(async (r) => {
      if (!r.ok || !active) return;
      const d = await r.json();
      if (d.edited) {
        setTitle(d.edited.title);
        setDescription(d.edited.description);
        setTags(d.edited.tags);
        setSavedAt(d.savedAt);
      }
    });
    return () => {
      active = false;
    };
  }, [video.videoId]);

  const current = useMemo(() => scoreVideo(metaOf(video)).score, [video]);
  const live = useMemo(() => scoreVideo(metaOf(video, { title, description, tags })), [video, title, description, tags]);
  const delta = live.score - current;
  const dirty = title !== video.title || description !== video.description || tags.join('|') !== video.tags.join('|');

  async function optimizeWithAI(force = false) {
    setAiBusy(true);
    setErr('');
    try {
      const r = await fetch('/api/optimize', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ videoId: video.videoId, force }),
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || 'Optimization failed');
      const s: Suggestion = d.suggestion;
      setTitle(s.title);
      setDescription(s.description);
      setTags(s.tags);
      setReasoning(s.reasoning || '');
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Optimization failed');
    } finally {
      setAiBusy(false);
    }
  }

  async function save() {
    setSaveBusy(true);
    setErr('');
    try {
      const r = await fetch('/api/optimize/save', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ videoId: video.videoId, title, description, tags }),
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || 'Could not save');
      setSavedAt(new Date().toISOString());
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Could not save');
    } finally {
      setSaveBusy(false);
    }
  }

  return (
    <div>
      <PageHeader
        title={video.isShort ? 'Optimize Short' : 'Optimize Video'}
        subtitle={video.title}
        actions={
          <button onClick={onBack} className="rounded-lg border border-line bg-surface px-3 py-1.5 text-sm font-medium text-muted shadow-card hover:text-fg">
            ← All videos
          </button>
        }
      />
      <div className="mx-auto max-w-5xl px-6 py-6">
        {err && <p className="mb-4 rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-sm text-red-500">{err}</p>}

        <div className="grid gap-6 lg:grid-cols-[1fr_300px]">
          {/* Editor column */}
          <div className="space-y-5">
            <div className="flex flex-wrap items-center gap-3">
              <button
                onClick={() => optimizeWithAI(false)}
                disabled={aiBusy}
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-brand to-brand-dark px-4 py-2.5 text-sm font-semibold text-white shadow-card transition-transform hover:scale-[1.02] disabled:opacity-60"
              >
                <SparkleIcon width={16} height={16} />
                {aiBusy ? 'Generating…' : 'Optimize with AI'}
              </button>
              <button
                onClick={() => optimizeWithAI(true)}
                disabled={aiBusy}
                className="rounded-xl border border-line bg-surface px-3 py-2.5 text-sm font-medium text-muted shadow-card hover:text-fg disabled:opacity-60"
              >
                Regenerate
              </button>
              <button
                onClick={() => {
                  setTitle(video.title);
                  setDescription(video.description);
                  setTags(video.tags);
                }}
                className="rounded-xl px-3 py-2.5 text-sm font-medium text-muted hover:text-fg"
              >
                Reset to original
              </button>
            </div>

            <Field label="Title" hint={`${title.length} chars`}>
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full rounded-xl border border-line bg-surface px-4 py-3 text-sm text-fg outline-none focus:border-brand/50"
              />
            </Field>

            <Field label="Description" hint={`${description.length} chars`}>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={8}
                className="w-full resize-y rounded-xl border border-line bg-surface px-4 py-3 text-sm leading-relaxed text-fg outline-none focus:border-brand/50"
              />
            </Field>

            <Field label="Tags" hint={`${tags.length} tags`}>
              <TagEditor tags={tags} onChange={setTags} />
            </Field>

            {reasoning && (
              <div className="rounded-xl border border-brand/20 bg-brand/5 p-4">
                <h4 className="mb-1 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-brand">
                  <SparkleIcon width={13} height={13} /> Why these changes
                </h4>
                <p className="text-sm text-fg">{reasoning}</p>
              </div>
            )}
          </div>

          {/* Sidebar column */}
          <div className="space-y-4 lg:sticky lg:top-24 lg:self-start">
            <div className="rounded-2xl border border-line bg-surface p-5 shadow-card">
              <div className="flex items-center justify-center gap-4">
                <ScoreRing score={current} size={62} label="Current" />
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="text-brand" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M5 12h14M13 6l6 6-6 6" />
                </svg>
                <ScoreRing score={live.score} delta={delta} size={62} label="After edits" />
              </div>

              <button
                onClick={save}
                disabled={saveBusy || !dirty}
                className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-brand px-4 py-2.5 text-sm font-semibold text-white shadow-card transition-colors hover:bg-brand-dark disabled:opacity-50"
              >
                {saveBusy ? 'Saving…' : <><CheckIcon width={15} height={15} /> Save changes</>}
              </button>
              {savedAt && !dirty && (
                <p className="mt-2 flex items-center justify-center gap-1 text-xs font-medium text-emerald-500">
                  <CheckIcon width={12} height={12} /> Saved in TubeBoost
                </p>
              )}
              <p className="mt-2 text-center text-[11px] leading-relaxed text-muted">
                Saved in TubeBoost. Copy the fields into YouTube Studio to apply them
                (read-only access can&apos;t edit your video directly).
              </p>
            </div>

            <div className="rounded-2xl border border-line bg-surface p-5 shadow-card">
              <div className="mb-3 flex items-center justify-between">
                <h4 className="text-sm font-bold text-fg">Score breakdown</h4>
                <CopyButton text={`${title}\n\n${description}\n\nTags: ${tags.join(', ')}`} label="Copy all" />
              </div>
              <ul className="space-y-1.5 text-sm">
                {live.breakdown.map((b) => (
                  <li key={b.id} className="flex items-center justify-between gap-2">
                    <span className={`flex items-center gap-1.5 ${b.ok ? 'text-fg' : 'text-muted'}`}>
                      <span className={b.ok ? 'text-emerald-500' : 'text-muted'}>{b.ok ? '✓' : '○'}</span>
                      {b.label}
                    </span>
                    <span className={`shrink-0 text-xs font-semibold ${b.ok ? 'text-emerald-500' : 'text-muted'}`}>
                      {b.points}/{b.max}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between">
        <label className="text-sm font-semibold text-fg">{label}</label>
        {hint && <span className="text-xs text-muted">{hint}</span>}
      </div>
      {children}
    </div>
  );
}
