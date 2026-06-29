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
      else setErr(r.status === 409 ? 'Connect your YouTube channel to see your feed.' : (await r.json()).error ?? 'Failed to load feed');
    });
  }, []);
  if (err) return <p className="p-10 text-center text-slate-500">{err}</p>;
  if (!cards) return <p className="p-10 text-center text-slate-400">Building your recommendations…</p>;
  if (cards.length === 0) return <p className="p-10 text-center text-slate-400">No videos found on your channel yet.</p>;
  return (
    <div className="h-screen snap-y snap-mandatory overflow-y-scroll">
      {cards.map((c) => (
        <FeedCard key={c.video.videoId} card={c} />
      ))}
    </div>
  );
}
