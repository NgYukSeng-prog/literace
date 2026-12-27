import type { DynoPoint } from '../engine/tuning';

interface DynoChartProps {
  points: DynoPoint[];
  isEv: boolean;
  accentHex: string;
  peakHp: number;
  peakTorqueNm: number;
  redlineRpm: number;
}

export function DynoChart({
  points,
  isEv,
  accentHex,
  peakHp,
  peakTorqueNm,
  redlineRpm,
}: DynoChartProps) {
  if (points.length < 2) return null;

  const W = 320;
  const H = 138;
  const padL = 34;
  const padR = 30;
  const padT = 14;
  const padB = 22;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const maxTq = Math.max(120, Math.ceil((Math.max(...points.map((p) => p.torqueNm)) * 1.15) / 50) * 50);
  const maxHp = Math.max(100, Math.ceil((Math.max(...points.map((p) => p.hp)) * 1.15) / 50) * 50);

  const xAt = (idx: number) => padL + (idx / (points.length - 1)) * plotW;
  const yTq = (val: number) => padT + plotH - (Math.max(0, val) / maxTq) * plotH;
  const yHp = (val: number) => padT + plotH - (Math.max(0, val) / maxHp) * plotH;

  const tqPath = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i).toFixed(1)} ${yTq(p.torqueNm).toFixed(1)}`)
    .join(' ');
  const hpPath = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i).toFixed(1)} ${yHp(p.hp).toFixed(1)}`)
    .join(' ');
  const hpArea = `${hpPath} L ${xAt(points.length - 1).toFixed(1)} ${(padT + plotH).toFixed(1)} L ${padL.toFixed(1)} ${(padT + plotH).toFixed(1)} Z`;

  const xLabels = isEv
    ? ['0', '70', '140', '220 km/h']
    : [
        '1k',
        `${Math.round(redlineRpm * 0.45) / 1000}`.slice(0, 3) + 'k',
        `${Math.round(redlineRpm * 0.72) / 1000}`.slice(0, 3) + 'k',
        `${(redlineRpm / 1000).toFixed(1)}k`,
      ];

  return (
    <div className="rounded-2xl border border-slate-700/70 bg-slate-950/75 p-2.5">
      <div className="mb-1 flex items-center justify-between px-1 text-[10px]">
        <span className="font-bold tracking-wider text-slate-300 uppercase">
          Live Dyno {isEv ? '(Power vs Speed)' : '(HP & Nm vs RPM)'}
        </span>
        <div className="flex items-center gap-2.5 font-mono font-bold">
          <span style={{ color: accentHex }}>■ {peakHp} HP</span>
          <span className="text-amber-300">■ {peakTorqueNm} Nm</span>
        </div>
      </div>

      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="h-auto w-full overflow-visible"
        role="img"
        aria-label="Live Dyno Torque and Horsepower Graph"
      >
        <defs>
          <linearGradient id="dynoHpGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={accentHex} stopOpacity="0.3" />
            <stop offset="100%" stopColor={accentHex} stopOpacity="0.02" />
          </linearGradient>
        </defs>

        {/* Horizontal gridlines */}
        {[0, 0.25, 0.5, 0.75, 1].map((f) => {
          const y = padT + plotH * (1 - f);
          return (
            <g key={f}>
              <line
                x1={padL}
                y1={y}
                x2={W - padR}
                y2={y}
                stroke="rgba(148,163,184,0.16)"
                strokeDasharray={f === 0 ? undefined : '3 3'}
                strokeWidth="1"
              />
              {f % 0.5 === 0 && (
                <>
                  <text
                    x={padL - 4}
                    y={y + 3}
                    fill="#94a3b8"
                    fontSize="8.5"
                    textAnchor="end"
                    fontFamily="ui-monospace, monospace"
                  >
                    {Math.round(maxHp * f)}
                  </text>
                  <text
                    x={W - padR + 4}
                    y={y + 3}
                    fill="#fbbf24"
                    fontSize="8.5"
                    textAnchor="start"
                    fontFamily="ui-monospace, monospace"
                  >
                    {Math.round(maxTq * f)}
                  </text>
                </>
              )}
            </g>
          );
        })}

        {/* Area & Curves */}
        <path d={hpArea} fill="url(#dynoHpGrad)" />
        <path
          d={tqPath}
          fill="none"
          stroke="#fbbf24"
          strokeWidth="2.1"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d={hpPath}
          fill="none"
          stroke={accentHex}
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Axis labels */}
        {xLabels.map((lbl, i) => {
          const frac = i / (xLabels.length - 1);
          const x = padL + frac * plotW;
          return (
            <text
              key={lbl}
              x={x}
              y={H - 5}
              fill="#94a3b8"
              fontSize="8.5"
              textAnchor={i === 0 ? 'start' : i === xLabels.length - 1 ? 'end' : 'middle'}
              fontFamily="ui-monospace, monospace"
            >
              {lbl}
            </text>
          );
        })}

        <text x={padL - 4} y={9} fill={accentHex} fontSize="8" textAnchor="end" fontWeight="bold">
          HP
        </text>
        <text x={W - padR + 4} y={9} fill="#fbbf24" fontSize="8" textAnchor="start" fontWeight="bold">
          Nm
        </text>
      </svg>
    </div>
  );
}
