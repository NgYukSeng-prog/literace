import { Flame, Zap } from 'lucide-react';

interface BoostButtonProps {
  charge: number; // 0..1
  active: boolean;
  isEv: boolean;
  label: string;
  stagingLaunch?: boolean;
  onTap: () => void;
  onHold: (down: boolean) => void;
}

/**
 * Unmistakable glowing circular Boost button (>=68px) with SVG radial charge ring.
 * Works identically on PC (mouse click/hold + SPACE/B/Right Shift) and Touch (tap/hold).
 */
export function BoostButton({
  charge,
  active,
  isEv,
  label,
  stagingLaunch = false,
  onTap,
  onHold,
}: BoostButtonProps) {
  const clamped = Math.max(0, Math.min(1, charge));
  const ready = clamped >= 0.25 || stagingLaunch;
  const pct = Math.round(clamped * 100);

  const radius = 38;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - clamped);

  const ringStroke = active
    ? isEv
      ? '#67e8f9'
      : '#fef08a'
    : ready
      ? isEv
        ? '#06b6d4'
        : '#f59e0b'
      : '#64748b';

  const buttonTheme = active
    ? isEv
      ? 'border-cyan-200 bg-gradient-to-t from-cyan-500 to-sky-300 text-slate-950 shadow-[0_0_28px_rgba(6,182,212,0.85)] scale-105'
      : 'border-amber-200 bg-gradient-to-t from-rose-600 via-orange-500 to-amber-300 text-slate-950 shadow-[0_0_28px_rgba(249,115,22,0.9)] scale-105'
    : ready
      ? isEv
        ? 'border-cyan-400/90 bg-slate-950/85 text-cyan-200 shadow-[0_0_20px_rgba(6,182,212,0.55)] animate-pulse'
        : 'border-amber-400/90 bg-slate-950/85 text-amber-200 shadow-[0_0_20px_rgba(245,158,11,0.55)] animate-pulse'
      : 'border-slate-600/80 bg-slate-950/75 text-slate-400';

  return (
    <button
      type="button"
      onPointerDown={(e) => {
        e.preventDefault();
        e.currentTarget.setPointerCapture?.(e.pointerId);
        onTap();
        onHold(true);
      }}
      onPointerUp={(e) => {
        e.preventDefault();
        onHold(false);
      }}
      onPointerCancel={() => onHold(false)}
      onPointerLeave={() => onHold(false)}
      onContextMenu={(e) => e.preventDefault()}
      aria-label={`${label} (${pct}% charged)`}
      className={`touch-lock relative flex h-[72px] w-[72px] cursor-pointer flex-col items-center justify-center rounded-full border-2 backdrop-blur-md transition-all duration-150 select-none active:scale-95 sm:h-[82px] sm:w-[82px] [@media(max-height:500px)]:h-[68px] [@media(max-height:500px)]:w-[68px] ${buttonTheme}`}
    >
      {/* Live SVG Radial Charge Ring */}
      <svg
        viewBox="0 0 88 88"
        className="pointer-events-none absolute -inset-1 h-[calc(100%+8px)] w-[calc(100%+8px)] -rotate-90"
      >
        <circle
          cx="44"
          cy="44"
          r={radius}
          fill="none"
          stroke="rgba(148,163,184,0.2)"
          strokeWidth="5"
        />
        <circle
          cx="44"
          cy="44"
          r={radius}
          fill="none"
          stroke={ringStroke}
          strokeWidth="5"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          className="transition-[stroke-dashoffset] duration-75"
        />
      </svg>

      {isEv ? (
        <Zap className={`h-4 w-4 sm:h-5 sm:w-5 ${active ? 'text-slate-950' : ''}`} />
      ) : (
        <Flame className={`h-4 w-4 sm:h-5 sm:w-5 ${active ? 'text-slate-950' : ''}`} />
      )}

      <span className="mt-0.5 text-[9px] font-black leading-none tracking-wider uppercase sm:text-[10px]">
        {stagingLaunch ? 'LAUNCH' : active ? 'BOOSTING!' : ready ? 'BOOST' : `${pct}%`}
      </span>

      <span
        className={`mt-0.5 hidden rounded px-1 py-0.2 text-[7px] font-black tracking-wider uppercase sm:inline ${
          active ? 'bg-slate-950/25 text-slate-950' : 'bg-slate-800/90 text-slate-200'
        }`}
      >
        SPACE / B
      </span>
    </button>
  );
}
