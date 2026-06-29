'use client';
import { ScoreRing } from './ScoreRing';
import { VideoThumb } from './VideoThumb';
import { CopyButton } from './CopyButton';
import type { OptimizeResult, VideoSummary } from '@/types/domain';

export function FeedCard({ card }: { card: OptimizeResult & { video: VideoSummary } }) {
  const delta = card.projected.score - card.current.score;
  return (
    <section className="flex h-full snap-start items-center justify-center p-6">
      <div className="grid w-full max-w-3xl gap-5 rounded-2xl bg-white p-6 shadow-lg">
        <div className="flex items-center gap-4">
          <div className="w-40 shrink-0">
            <VideoThumb src={card.video.thumbnail} title={card.video.title} isShort={card.video.isShort} />
          </div>
          <div className="flex-1">
            <p className="line-clamp-2 font-medium">{card.video.title}</p>
            <p className="text-sm text-slate-400">{card.video.views.toLocaleString()} views</p>
          </div>
          <div className="flex items-center gap-2">
            <ScoreRing score={card.current.score} />
            <span className="text-slate-300">→</span>
            <ScoreRing score={card.projected.score} delta={delta} />
          </div>
        </div>
        <Row label="Better title" value={card.suggestion.title} />
        <Row label="Better description" value={card.suggestion.description} multiline />
        <Row label="Add tags" value={card.suggestion.tags.join(', ')} />
      </div>
    </section>
  );
}

function Row({ label, value, multiline }: { label: string; value: string; multiline?: boolean }) {
  return (
    <div className="rounded-xl border p-4">
      <div className="mb-1 flex items-center justify-between">
        <span className="text-xs font-semibold uppercase tracking-wide text-brand">{label}</span>
        <CopyButton text={value} />
      </div>
      <p className={`text-sm text-slate-700 ${multiline ? 'line-clamp-4 whitespace-pre-wrap' : ''}`}>{value}</p>
    </div>
  );
}
