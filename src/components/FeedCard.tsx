'use client';
import { ScoreRing } from './ScoreRing';
import { VideoThumb } from './VideoThumb';
import { CopyButton } from './CopyButton';
import type { OptimizeResult, VideoSummary } from '@/types/domain';

export function FeedCard({ card }: { card: OptimizeResult & { video: VideoSummary } }) {
  const delta = card.projected.score - card.current.score;
  return (
    <section className="flex min-h-full snap-start items-center justify-center p-6">
      <div className="grid w-full max-w-2xl animate-fade-in gap-4 rounded-2xl border border-line bg-surface p-6 shadow-cardhover">
        <div className="flex items-center gap-4">
          <div className="w-28 shrink-0 sm:w-36">
            <VideoThumb src={card.video.thumbnail} title={card.video.title} isShort={card.video.isShort} />
          </div>
          <div className="min-w-0 flex-1">
            <span className="inline-block rounded-full bg-brand/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-brand">
              {card.video.isShort ? 'Short' : 'Video'}
            </span>
            <p className="mt-1.5 line-clamp-2 font-semibold text-fg">{card.video.title}</p>
            <p className="mt-1 text-sm text-muted">{card.video.views.toLocaleString()} views</p>
          </div>
        </div>

        <div className="flex items-center justify-center gap-5 rounded-xl border border-line bg-surface2/50 py-3">
          <ScoreRing score={card.current.score} size={64} label="Current" />
          <div className="flex flex-col items-center text-brand">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M5 12h14M13 6l6 6-6 6" />
            </svg>
            {delta > 0 && <span className="text-xs font-bold text-emerald-500">+{delta}</span>}
          </div>
          <ScoreRing score={card.projected.score} delta={delta} size={64} label="Optimized" />
        </div>

        <Row label="Better title" value={card.suggestion.title} />
        <Row label="Better description" value={card.suggestion.description} multiline />
        <Row label="Suggested tags" value={card.suggestion.tags.join(', ')} />
      </div>
    </section>
  );
}

function Row({ label, value, multiline }: { label: string; value: string; multiline?: boolean }) {
  return (
    <div className="rounded-xl border border-line bg-surface2/40 p-4">
      <div className="mb-1.5 flex items-center justify-between">
        <span className="text-xs font-bold uppercase tracking-wide text-brand">{label}</span>
        <CopyButton text={value} />
      </div>
      <p className={`text-sm text-fg ${multiline ? 'line-clamp-4 whitespace-pre-wrap' : ''}`}>{value}</p>
    </div>
  );
}
