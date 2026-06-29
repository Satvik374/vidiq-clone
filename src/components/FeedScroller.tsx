'use client';
import { useEffect, useState } from 'react';
import { FeedCard } from './FeedCard';
import type { OptimizeResult, VideoSummary } from '@/types/domain';

type Card = OptimizeResult & { video: VideoSummary };

export function FeedScroller() {
  const [cards, setCards] = useState<Card[] | null>(null);
  const [err, setErr] = useState('');
  useEffect(() => {
    fetch('/api/feed').then(async (r) => {
      if (r.ok) setCards((await r.json()).cards);
      else setErr(r.status === 409 ? 'connect' : (await r.json()).error ?? 'Failed to load feed');
    });
  }, []);

  if (err === 'connect') return <EmptyState title="Connect your YouTube channel" body="We couldn't reach your channel. Reconnect to see AI recommendations for your videos." />;
  if (err) return <EmptyState title="Couldn't load your feed" body={err} />;
  if (!cards) return <FeedSkeleton />;
  if (cards.length === 0) return <EmptyState title="No videos yet" body="Upload a video to your channel and it'll show up here with AI optimization tips." />;

  return (
    <div className="h-screen snap-y snap-mandatory overflow-y-scroll">
      {cards.map((c) => (
        <FeedCard key={c.video.videoId} card={c} />
      ))}
    </div>
  );
}

function EmptyState({ title, body }: { title: string; body: string }) {
  return (
    <div className="grid h-screen place-items-center p-10">
      <div className="max-w-sm text-center">
        <div className="mx-auto mb-4 grid h-14 w-14 place-items-center rounded-2xl bg-surface2 text-muted">
          <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
            <rect x="2" y="4" width="20" height="16" rx="3" />
            <path d="m10 8 6 4-6 4V8z" />
          </svg>
        </div>
        <h2 className="text-lg font-bold text-fg">{title}</h2>
        <p className="mt-1.5 text-sm text-muted">{body}</p>
      </div>
    </div>
  );
}

function FeedSkeleton() {
  return (
    <div className="grid h-screen place-items-center p-6">
      <div className="w-full max-w-2xl space-y-4 rounded-2xl border border-line bg-surface p-6 shadow-card">
        <div className="flex gap-4">
          <div className="skeleton h-24 w-36 rounded-lg" />
          <div className="flex-1 space-y-2">
            <div className="skeleton h-4 w-20 rounded" />
            <div className="skeleton h-4 w-full rounded" />
            <div className="skeleton h-4 w-2/3 rounded" />
          </div>
        </div>
        <div className="skeleton h-20 rounded-xl" />
        <div className="skeleton h-16 rounded-xl" />
        <div className="skeleton h-16 rounded-xl" />
        <p className="text-center text-sm text-muted">Building your recommendations…</p>
      </div>
    </div>
  );
}
