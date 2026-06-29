export function ScoreRing({
  score,
  delta,
  size = 72,
  label,
}: {
  score: number;
  delta?: number;
  size?: number;
  label?: string;
}) {
  const r = (size - 10) / 2;
  const c = 2 * Math.PI * r;
  const color = score < 50 ? '#ef4444' : score < 75 ? '#f59e0b' : '#14B8A6';
  return (
    <div className="inline-flex flex-col items-center gap-1">
      <div className="relative inline-grid place-items-center" style={{ width: size, height: size }}>
        <svg width={size} height={size} className="-rotate-90">
          <circle cx={size / 2} cy={size / 2} r={r} className="text-line" stroke="currentColor" strokeWidth={6} fill="none" />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            stroke={color}
            strokeWidth={6}
            fill="none"
            strokeDasharray={c}
            strokeDashoffset={c * (1 - Math.max(0, Math.min(100, score)) / 100)}
            strokeLinecap="round"
            style={{ transition: 'stroke-dashoffset 0.5s ease' }}
          />
        </svg>
        <div className="absolute text-center leading-none">
          <div className="font-bold" style={{ color, fontSize: size * 0.26 }}>
            {score}
          </div>
          {typeof delta === 'number' && delta !== 0 && (
            <div className={`mt-0.5 text-[10px] font-bold ${delta > 0 ? 'text-emerald-500' : 'text-red-500'}`}>
              {delta > 0 ? '+' : ''}
              {delta}
            </div>
          )}
        </div>
      </div>
      {label && <span className="text-[11px] font-medium text-muted">{label}</span>}
    </div>
  );
}
