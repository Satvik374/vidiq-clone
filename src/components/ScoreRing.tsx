export function ScoreRing({ score, delta, size = 72 }: { score: number; delta?: number; size?: number }) {
  const r = (size - 10) / 2;
  const c = 2 * Math.PI * r;
  const color = score < 50 ? '#ef4444' : score < 75 ? '#f59e0b' : '#14B8A6';
  return (
    <div className="relative inline-grid place-items-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} stroke="#e5e7eb" strokeWidth={6} fill="none" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={color}
          strokeWidth={6}
          fill="none"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - score / 100)}
          strokeLinecap="round"
        />
      </svg>
      <div className="absolute text-center">
        <div className="text-lg font-bold" style={{ color }}>{score}</div>
        {typeof delta === 'number' && delta !== 0 && (
          <div className="text-[10px] font-semibold text-emerald-600">+{delta}</div>
        )}
      </div>
    </div>
  );
}
