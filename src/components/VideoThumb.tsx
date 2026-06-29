export function VideoThumb({ src, title, isShort }: { src: string; title: string; isShort?: boolean }) {
  return (
    <div className="relative aspect-video w-full overflow-hidden rounded-lg bg-slate-200">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {src && <img src={src} alt={title} className="h-full w-full object-cover" />}
      {isShort && (
        <span className="absolute left-2 top-2 rounded bg-black/70 px-1.5 py-0.5 text-[10px] font-semibold text-white">
          SHORT
        </span>
      )}
    </div>
  );
}
