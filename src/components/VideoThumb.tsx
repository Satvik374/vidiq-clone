export function VideoThumb({
  src,
  title,
  isShort,
  ratio = 'auto',
}: {
  src: string;
  title: string;
  isShort?: boolean;
  ratio?: 'auto' | 'video' | 'short';
}) {
  const aspect = ratio === 'video' ? 'aspect-video' : ratio === 'short' ? 'aspect-[9/16]' : isShort ? 'aspect-[9/16]' : 'aspect-video';
  return (
    <div className={`relative w-full overflow-hidden rounded-lg bg-surface2 ${aspect}`}>
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt={title} className="h-full w-full object-cover" loading="lazy" />
      ) : (
        <div className="grid h-full w-full place-items-center text-muted">
          <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
            <rect x="2" y="4" width="20" height="16" rx="3" />
            <path d="m10 8 6 4-6 4V8z" />
          </svg>
        </div>
      )}
      {isShort && (
        <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded bg-black/75 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white backdrop-blur-sm">
          <svg width="9" height="9" viewBox="0 0 24 24" fill="currentColor">
            <path d="M13 2 3 14h7l-1 8 10-12h-7z" />
          </svg>
          Short
        </span>
      )}
    </div>
  );
}
