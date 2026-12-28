import type { CarSpec, RegenLevel, TuningConfig } from '../types';

export type EvDriveModeBadge = 'ECO' | 'NORMAL' | 'SPORT+' | 'LUDICROUS' | 'N-GRIN';

export interface MotorsportClusterProps {
  speedKmh: number;
  rpm: number;
  redlineRpm: number;
  gear: number;
  maxGears: number;
  manualMode?: boolean;
  stagingNeutral?: boolean;
  isEv: boolean;
  evActiveExhaust?: boolean;
  hasSimulatedEShift?: boolean;
  evDriveMode?: EvDriveModeBadge;
  powerKwNow?: number; // positive = traction power, negative = regen braking
  peakMotorKw?: number;
  batteryPct?: number;
  fuelPct?: number;
  hasBoost: boolean;
  boostBar: number;
  maxBoostBar?: number;
  boostHeat?: number;
  boostActive?: boolean;
  wheelspinRatio?: number;
  subLabel?: string | null;
}

export function getEvDriveModeBadge(car: CarSpec, tuning: TuningConfig): EvDriveModeBadge {
  if (tuning.evMap === 'eco') return 'ECO';
  if (tuning.evMap === 'normal') return 'NORMAL';
  if (tuning.evMap === 'sport_plus') return 'SPORT+';
  return car.hasSimulatedEShift ? 'N-GRIN' : 'LUDICROUS';
}

export function computeLiveEvPowerKw(
  speedMs: number,
  throttle: number,
  brake: number,
  peakMotorKw: number,
  regenLevel: RegenLevel,
  boostActive: boolean
): number {
  const maxKw = Math.max(40, peakMotorKw) * (boostActive ? 1.18 : 1);
  if (throttle > 0.03) {
    const loadRamp = Math.min(1, 0.28 + speedMs / 16);
    return Math.min(maxKw, throttle * maxKw * loadRamp);
  }
  if (speedMs > 1.2) {
    const regenBase = regenLevel === 'high' ? 0.34 : regenLevel === 'medium' ? 0.22 : 0.11;
    const brakeRegen = brake * 0.24;
    const speedScale = Math.min(1, speedMs / 24);
    return -Math.min(peakMotorKw * 0.55, peakMotorKw * (regenBase + brakeRegen) * speedScale);
  }
  return 0;
}

function polarToCartesian(cx: number, cy: number, r: number, angleDegFromTop: number) {
  const rad = ((angleDegFromTop - 90) * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function describeArc(
  cx: number,
  cy: number,
  r: number,
  startAngleDeg: number,
  endAngleDeg: number
): string {
  const sweep = endAngleDeg - startAngleDeg;
  if (Math.abs(sweep) < 0.2) return '';
  const from = sweep >= 0 ? startAngleDeg : endAngleDeg;
  const to = sweep >= 0 ? endAngleDeg : startAngleDeg;
  const start = polarToCartesian(cx, cy, r, from);
  const end = polarToCartesian(cx, cy, r, to);
  const largeArcFlag = to - from <= 180 ? '0' : '1';
  return `M ${start.x.toFixed(2)} ${start.y.toFixed(2)} A ${r} ${r} 0 ${largeArcFlag} 1 ${end.x.toFixed(2)} ${end.y.toFixed(2)}`;
}

const START_DEG = -120;
const END_DEG = 120;
const TOTAL_SWEEP_DEG = 240;

/**
 * Motorsport-grade SVG digital cockpit instrument cluster:
 * - ICE / Diesel / Hybrid: 9-LED F1/Type R shift bar, 240° segmented RPM dial (500 RPM ticks,
 *   crimson redline zone, dual-layer glowing sweep arc + illuminated needle), center Gear Box
 *   & tabular-nums KM/H readout, and nested curved BOOST BAR (0.0 -> 2.4 BAR) + temp gauge.
 * - Electric (EV): Bidirectional kW Power (cyan right) / Regen (emerald left) arc, Battery %,
 *   Drive Mode badge (ECO / SPORT+ / LUDICROUS / N-GRIN), center KM/H, and Ioniq 5 N e-Shift gears.
 */
export function MotorsportCluster({
  speedKmh,
  rpm,
  redlineRpm,
  gear,
  maxGears,
  manualMode = false,
  stagingNeutral = false,
  isEv,
  evActiveExhaust = false,
  hasSimulatedEShift = false,
  evDriveMode = 'SPORT+',
  powerKwNow = 0,
  peakMotorKw = 200,
  batteryPct = 100,
  fuelPct = 100,
  hasBoost,
  boostBar,
  maxBoostBar = 2.4,
  boostHeat = 0,
  boostActive = false,
  wheelspinRatio = 0,
  subLabel = null,
}: MotorsportClusterProps) {
  const showEvDial = isEv && !evActiveExhaust;
  const safeRedline = Math.max(4000, redlineRpm);
  const maxDialK = safeRedline > 7800 ? 9 : 8;
  const maxDialRpm = maxDialK * 1000;

  const rpmNormToRedline = Math.max(0, Math.min(1.06, rpm / safeRedline));
  const rpmDialFrac = Math.max(0, Math.min(1, rpm / maxDialRpm));
  const redlineStartFrac = Math.min(0.95, safeRedline / maxDialRpm);

  // Shift window: 88%..100%+ of redline flashes shift lights & gear box
  const inOptimalShiftZone = !showEvDial && rpmNormToRedline >= 0.88;
  const shiftFlashOn =
    inOptimalShiftZone && Math.floor(performance.now() / 85) % 2 === 0;

  // EV bidirectional dial geometry (-120..+120 deg, neutral 0 kW at -48 deg)
  const evZeroDeg = -48;
  const evMaxKw = Math.max(50, peakMotorKw * 1.15);
  const evMaxRegenKw = Math.max(30, peakMotorKw * 0.55);
  const isRegen = showEvDial && powerKwNow < -1;
  const evPosFrac = showEvDial && powerKwNow > 0 ? Math.min(1, powerKwNow / evMaxKw) : 0;
  const evRegenFrac = isRegen ? Math.min(1, Math.abs(powerKwNow) / evMaxRegenKw) : 0;

  const needleDeg = showEvDial
    ? isRegen
      ? evZeroDeg - evRegenFrac * (evZeroDeg - START_DEG)
      : evZeroDeg + evPosFrac * (END_DEG - evZeroDeg)
    : START_DEG + rpmDialFrac * TOTAL_SWEEP_DEG;

  // Center coordinates for SVG (viewBox 280 x 172 when boosted, or 228 x 172 compact)
  const showBoostArc = !showEvDial && hasBoost;
  const vbWidth = showBoostArc ? 280 : 228;
  const vbHeight = 172;
  const cx = 114;
  const cy = 98;
  const dialR = 72;

  // Gear display string
  const showGearBadge = !showEvDial || hasSimulatedEShift || maxGears > 1;
  const gearDisplay = stagingNeutral
    ? 'N'
    : maxGears > 1 || hasSimulatedEShift
      ? `${Math.max(1, gear)}`
      : showEvDial
        ? 'D'
        : 'D';

  // Boost secondary curved gauge on the right flank (0.0 -> 2.4 BAR)
  const boostCap = Math.max(2.4, maxBoostBar);
  const boostFrac = Math.max(0, Math.min(1, boostBar / 2.4));
  const boostArcR = 92;
  const boostStartDeg = 42;
  const boostEndDeg = 118;

  // 9-LED Top Shift / Power Light Bar
  const shiftThresholds = [0.5, 0.56, 0.62, 0.68, 0.74, 0.8, 0.85, 0.89, 0.93];

  const primaryStroke = showEvDial
    ? isRegen
      ? '#10b981'
      : boostActive
        ? '#67e8f9'
        : '#06b6d4'
    : rpmNormToRedline >= 0.88
      ? '#ef4444'
      : rpmNormToRedline >= 0.7
        ? '#f59e0b'
        : '#10b981';

  const needleTip = polarToCartesian(cx, cy, dialR - 5, needleDeg);
  const needleBaseL = polarToCartesian(cx, cy, 18, needleDeg - 90);
  const needleBaseR = polarToCartesian(cx, cy, 18, needleDeg + 90);
  const needleTail = polarToCartesian(cx, cy, 24, needleDeg + 180);

  const energyPct = Math.max(0, Math.min(100, Math.round(isEv ? batteryPct : fuelPct)));

  return (
    <div
      data-testid="motorsport-cluster"
      className="pointer-events-none select-none rounded-3xl border border-white/12 bg-slate-950/82 px-3 pt-2 pb-2 shadow-[0_12px_36px_rgba(0,0,0,0.68)] backdrop-blur-md"
    >
      {/* TOP 9-LED F1 / TYPE R SHIFT LIGHT BAR */}
      <div className="mb-1 flex items-center justify-center gap-1.5 px-2">
        {shiftThresholds.map((th, idx) => {
          let lit = false;
          let colorCls = 'bg-slate-800/90 border-slate-700/70';

          if (showEvDial) {
            if (isRegen) {
              const regenSteps = Math.ceil(evRegenFrac * 4);
              lit = idx < regenSteps;
              if (lit) {
                colorCls = 'bg-emerald-400 border-emerald-200 shadow-[0_0_8px_#34d399]';
              }
            } else {
              lit = evPosFrac >= (idx + 1) / 9;
              if (lit) {
                colorCls =
                  idx >= 7
                    ? 'bg-sky-300 border-white shadow-[0_0_10px_#7dd3fc]'
                    : 'bg-cyan-400 border-cyan-200 shadow-[0_0_8px_#22d3ee]';
              }
            }
          } else {
            lit = rpmNormToRedline >= th;
            if (inOptimalShiftZone && rpmNormToRedline >= 0.92) {
              lit = shiftFlashOn;
            }
            if (lit) {
              if (idx < 4) {
                colorCls = 'bg-emerald-400 border-emerald-200 shadow-[0_0_8px_#34d399]';
              } else if (idx < 7) {
                colorCls = 'bg-amber-400 border-amber-200 shadow-[0_0_9px_#fbbf24]';
              } else {
                colorCls =
                  inOptimalShiftZone && !shiftFlashOn
                    ? 'bg-rose-950 border-rose-700/60'
                    : 'bg-rose-500 border-rose-200 shadow-[0_0_12px_#f43f5e]';
              }
            }
          }

          return (
            <span
              key={idx}
              className={`h-2 w-3.5 rounded-[3px] border transition-colors duration-75 sm:w-4 ${colorCls}`}
            />
          );
        })}
      </div>

      {/* MAIN SVG 240° TACHOMETER / EV POWER-REGEN DIAL */}
      <div className="relative flex items-center justify-center">
        <svg
          viewBox={`0 0 ${vbWidth} ${vbHeight}`}
          className={`${showBoostArc ? 'w-[250px] sm:w-[276px]' : 'w-[212px] sm:w-[236px]'} h-auto overflow-visible`}
        >
          <defs>
            <filter id="ms-needle-glow" x="-40%" y="-40%" width="180%" height="180%">
              <feGaussianBlur stdDeviation="2.4" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
            <linearGradient id="ms-tach-grad" x1="0%" y1="100%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#10b981" />
              <stop offset="62%" stopColor="#f59e0b" />
              <stop offset="100%" stopColor="#ef4444" />
            </linearGradient>
            <linearGradient id="ms-ev-grad" x1="0%" y1="100%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#0891b2" />
              <stop offset="65%" stopColor="#06b6d4" />
              <stop offset="100%" stopColor="#e0f2fe" />
            </linearGradient>
            <linearGradient id="ms-boost-grad" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#ef4444" />
              <stop offset="55%" stopColor="#f59e0b" />
              <stop offset="100%" stopColor="#fbbf24" />
            </linearGradient>
          </defs>

          {/* Outer Bezel Hairline */}
          <path
            d={describeArc(cx, cy, dialR + 9, START_DEG, END_DEG)}
            fill="none"
            stroke="rgba(148,163,184,0.18)"
            strokeWidth="1.4"
          />

          {/* Base Segmented Track */}
          <path
            d={describeArc(cx, cy, dialR, START_DEG, END_DEG)}
            fill="none"
            stroke="rgba(30,41,59,0.92)"
            strokeWidth="11"
            strokeLinecap="butt"
          />
          <path
            d={describeArc(cx, cy, dialR, START_DEG, END_DEG)}
            fill="none"
            stroke="rgba(148,163,184,0.2)"
            strokeWidth="9"
            strokeDasharray="5 2.4"
          />

          {!showEvDial ? (
            <>
              {/* Crimson-Striped Redline Zone matching car's actual redlineRpm */}
              <path
                d={describeArc(
                  cx,
                  cy,
                  dialR,
                  START_DEG + redlineStartFrac * TOTAL_SWEEP_DEG,
                  END_DEG
                )}
                fill="none"
                stroke="rgba(239,68,68,0.34)"
                strokeWidth="11"
              />
              <path
                d={describeArc(
                  cx,
                  cy,
                  dialR,
                  START_DEG + redlineStartFrac * TOTAL_SWEEP_DEG,
                  END_DEG
                )}
                fill="none"
                stroke="#ef4444"
                strokeWidth="9.5"
                strokeDasharray="4 2.5"
              />

              {/* Dual-Layer Indicator #1: Smooth Glowing Segmented LED Sweep Arc */}
              {rpmDialFrac > 0.008 && (
                <>
                  <path
                    d={describeArc(
                      cx,
                      cy,
                      dialR,
                      START_DEG,
                      START_DEG + rpmDialFrac * TOTAL_SWEEP_DEG
                    )}
                    fill="none"
                    stroke="url(#ms-tach-grad)"
                    strokeWidth="9.5"
                    opacity="0.38"
                    filter="url(#ms-needle-glow)"
                  />
                  <path
                    d={describeArc(
                      cx,
                      cy,
                      dialR,
                      START_DEG,
                      START_DEG + rpmDialFrac * TOTAL_SWEEP_DEG
                    )}
                    fill="none"
                    stroke="url(#ms-tach-grad)"
                    strokeWidth="9.5"
                    strokeDasharray="5 2.4"
                  />
                </>
              )}

              {/* Clean Tick Marks every 500 RPM + Bold 0..8/9 Numeric Labels */}
              {Array.from({ length: maxDialK * 2 + 1 }, (_, i) => {
                const kVal = i * 0.5;
                const isMajor = i % 2 === 0;
                const frac = kVal / maxDialK;
                const deg = START_DEG + frac * TOTAL_SWEEP_DEG;
                const isRed = kVal * 1000 >= safeRedline - 50;
                const outerPt = polarToCartesian(cx, cy, dialR - 6, deg);
                const innerPt = polarToCartesian(
                  cx,
                  cy,
                  isMajor ? dialR - 15.5 : dialR - 11,
                  deg
                );
                const labelPt = polarToCartesian(cx, cy, dialR - 25, deg);

                return (
                  <g key={i}>
                    <line
                      x1={outerPt.x}
                      y1={outerPt.y}
                      x2={innerPt.x}
                      y2={innerPt.y}
                      stroke={isRed ? '#f87171' : isMajor ? '#f8fafc' : '#94a3b8'}
                      strokeWidth={isMajor ? 2.1 : 1.1}
                    />
                    {isMajor && (
                      <text
                        x={labelPt.x}
                        y={labelPt.y + 3.5}
                        textAnchor="middle"
                        fill={isRed ? '#fca5a5' : '#e2e8f0'}
                        fontSize="10.5"
                        fontWeight="900"
                        fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                      >
                        {Math.round(kVal)}
                      </text>
                    )}
                  </g>
                );
              })}

              <text
                x={cx}
                y={cy - 34}
                textAnchor="middle"
                fill="#94a3b8"
                fontSize="6"
                fontWeight="800"
                letterSpacing="0.8"
              >
                RPM ×1K
              </text>
            </>
          ) : (
            <>
              {/* EV Bidirectional Regen Zone (left of neutral) & Power Zone (right of neutral) */}
              <path
                d={describeArc(cx, cy, dialR, START_DEG, evZeroDeg)}
                fill="none"
                stroke="rgba(16,185,129,0.18)"
                strokeWidth="9.5"
              />

              {/* Active Emerald Regen Sweep (Counter-Clockwise) */}
              {isRegen && evRegenFrac > 0.01 && (
                <path
                  d={describeArc(
                    cx,
                    cy,
                    dialR,
                    evZeroDeg - evRegenFrac * (evZeroDeg - START_DEG),
                    evZeroDeg
                  )}
                  fill="none"
                  stroke="#10b981"
                  strokeWidth="9.5"
                  filter="url(#ms-needle-glow)"
                />
              )}

              {/* Active Electric Cyan Power Sweep (Clockwise) */}
              {!isRegen && evPosFrac > 0.01 && (
                <>
                  <path
                    d={describeArc(
                      cx,
                      cy,
                      dialR,
                      evZeroDeg,
                      evZeroDeg + evPosFrac * (END_DEG - evZeroDeg)
                    )}
                    fill="none"
                    stroke="url(#ms-ev-grad)"
                    strokeWidth="9.5"
                    opacity="0.45"
                    filter="url(#ms-needle-glow)"
                  />
                  <path
                    d={describeArc(
                      cx,
                      cy,
                      dialR,
                      evZeroDeg,
                      evZeroDeg + evPosFrac * (END_DEG - evZeroDeg)
                    )}
                    fill="none"
                    stroke="url(#ms-ev-grad)"
                    strokeWidth="9.5"
                    strokeDasharray="5.5 2.2"
                  />
                </>
              )}

              {/* EV Tick Marks & Labels: CHG, 0, 50%, 100% kW */}
              {[
                { deg: START_DEG, label: 'CHG', col: '#34d399' },
                { deg: evZeroDeg, label: '0', col: '#f8fafc' },
                { deg: evZeroDeg + (END_DEG - evZeroDeg) * 0.33, label: `${Math.round(peakMotorKw * 0.35)}`, col: '#94a3b8' },
                { deg: evZeroDeg + (END_DEG - evZeroDeg) * 0.66, label: `${Math.round(peakMotorKw * 0.72)}`, col: '#94a3b8' },
                { deg: END_DEG, label: `${Math.round(peakMotorKw)}`, col: '#67e8f9' },
              ].map((tk, idx) => {
                const pOut = polarToCartesian(cx, cy, dialR - 6, tk.deg);
                const pIn = polarToCartesian(cx, cy, dialR - 15, tk.deg);
                const pLbl = polarToCartesian(cx, cy, dialR - 25, tk.deg);
                return (
                  <g key={idx}>
                    <line
                      x1={pOut.x}
                      y1={pOut.y}
                      x2={pIn.x}
                      y2={pIn.y}
                      stroke={tk.col}
                      strokeWidth="2"
                    />
                    <text
                      x={pLbl.x}
                      y={pLbl.y + 3}
                      textAnchor="middle"
                      fill={tk.col}
                      fontSize="8.2"
                      fontWeight="900"
                      fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                    >
                      {tk.label}
                    </text>
                  </g>
                );
              })}

              <text
                x={cx}
                y={cy - 33}
                textAnchor="middle"
                fill={isRegen ? '#34d399' : '#67e8f9'}
                fontSize="7"
                fontWeight="900"
                letterSpacing="1.2"
              >
                {isRegen ? 'REGEN kW' : 'POWER kW'}
              </text>
            </>
          )}

          {/* Dual-Layer Indicator #2: Sharp Illuminated Motorsport Needle */}
          <g filter="url(#ms-needle-glow)">
            <polygon
              points={`${needleTip.x.toFixed(2)},${needleTip.y.toFixed(2)} ${needleBaseL.x.toFixed(2)},${needleBaseL.y.toFixed(2)} ${needleTail.x.toFixed(2)},${needleTail.y.toFixed(2)} ${needleBaseR.x.toFixed(2)},${needleBaseR.y.toFixed(2)}`}
              fill={showEvDial ? (isRegen ? '#34d399' : '#67e8f9') : '#f8fafc'}
            />
            <polygon
              points={`${needleTip.x.toFixed(2)},${needleTip.y.toFixed(2)} ${polarToCartesian(cx, cy, 20, needleDeg - 40).x.toFixed(2)},${polarToCartesian(cx, cy, 20, needleDeg - 40).y.toFixed(2)} ${polarToCartesian(cx, cy, 20, needleDeg + 40).x.toFixed(2)},${polarToCartesian(cx, cy, 20, needleDeg + 40).y.toFixed(2)}`}
              fill={primaryStroke}
            />
          </g>

          {/* Center Dark Carbon Hub Shield (keeps Gear & Speed razor-sharp over needle base) */}
          <circle
            cx={cx}
            cy={cy}
            r="31"
            fill="#070c17"
            stroke={
              inOptimalShiftZone && manualMode
                ? shiftFlashOn
                  ? '#ef4444'
                  : '#f59e0b'
                : boostActive
                  ? '#38bdf8'
                  : 'rgba(148,163,184,0.32)'
            }
            strokeWidth={inOptimalShiftZone && manualMode ? '2.4' : '1.5'}
          />

          {/* BOLD CENTER GEAR BOX BADGE (or EV Drive Mode / Ioniq 5 N e-Shift Gear) */}
          {showGearBadge ? (
            <>
              <text
                x={cx}
                y={cy - 14}
                textAnchor="middle"
                fill={inOptimalShiftZone && manualMode ? '#fca5a5' : '#94a3b8'}
                fontSize="6.5"
                fontWeight="900"
                letterSpacing="1.3"
              >
                {inOptimalShiftZone && manualMode ? 'SHIFT!' : showEvDial ? evDriveMode : 'GEAR'}
              </text>
              <text
                x={cx}
                y={cy + 9}
                textAnchor="middle"
                fill={
                  stagingNeutral
                    ? '#fbbf24'
                    : inOptimalShiftZone
                      ? '#f87171'
                      : showEvDial
                        ? '#67e8f9'
                        : '#ffffff'
                }
                fontSize="27"
                fontWeight="900"
                fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
              >
                {gearDisplay}
              </text>
            </>
          ) : (
            <>
              <rect
                x={cx - 24}
                y={cy - 13}
                width="48"
                height="16"
                rx="5"
                fill="rgba(6,182,212,0.18)"
                stroke="rgba(103,232,249,0.55)"
                strokeWidth="1"
              />
              <text
                x={cx}
                y={cy - 2.5}
                textAnchor="middle"
                fill="#67e8f9"
                fontSize="8.2"
                fontWeight="900"
                letterSpacing="0.8"
                fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
              >
                {evDriveMode}
              </text>
              <text
                x={cx}
                y={cy + 13}
                textAnchor="middle"
                fill={isRegen ? '#34d399' : '#e2e8f0'}
                fontSize="9.5"
                fontWeight="800"
                fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
              >
                {powerKwNow >= 0 ? `+${Math.round(powerKwNow)}` : `${Math.round(powerKwNow)}`} kW
              </text>
            </>
          )}

          {/* HUGE TABULAR-NUMS KM/H DIGITAL SPEEDOMETER IN LOWER DIAL BAY */}
          <text
            x={cx}
            y={cy + 49}
            textAnchor="middle"
            fill="#ffffff"
            fontSize="31"
            fontWeight="900"
            fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
            style={{ fontVariantNumeric: 'tabular-nums' }}
          >
            {Math.round(speedKmh)}
          </text>
          <text
            x={cx}
            y={cy + 61}
            textAnchor="middle"
            fill={isEv ? '#67e8f9' : '#38bdf8'}
            fontSize="8"
            fontWeight="900"
            letterSpacing="2"
          >
            KM/H
          </text>

          {/* INTEGRATED SECONDARY CURVED TURBO BOOST DIAL (0.0 -> 2.4 BAR) */}
          {showBoostArc && (
            <g>
              {/* Curved Track */}
              <path
                d={describeArc(cx, cy, boostArcR, boostStartDeg, boostEndDeg)}
                fill="none"
                stroke="rgba(30,41,59,0.95)"
                strokeWidth="8"
                strokeLinecap="round"
              />
              {/* Spool Fill Arc (inverted so 0.0 BAR starts at bottom boostEndDeg and climbs UP toward boostStartDeg!) */}
              {boostFrac > 0.01 && (
                <path
                  d={describeArc(
                    cx,
                    cy,
                    boostArcR,
                    boostEndDeg - boostFrac * (boostEndDeg - boostStartDeg),
                    boostEndDeg
                  )}
                  fill="none"
                  stroke={boostActive ? '#38bdf8' : 'url(#ms-boost-grad)'}
                  strokeWidth="8"
                  strokeLinecap="round"
                  filter="url(#ms-needle-glow)"
                />
              )}

              {/* 0.0 / 1.2 / 2.4 BAR ticks */}
              {[
                { deg: boostEndDeg, lbl: '0.0' },
                { deg: (boostStartDeg + boostEndDeg) * 0.5, lbl: '1.2' },
                { deg: boostStartDeg, lbl: boostCap > 2.45 ? boostCap.toFixed(1) : '2.4' },
              ].map((bt, idx) => {
                const p1 = polarToCartesian(cx, cy, boostArcR + 5, bt.deg);
                const p2 = polarToCartesian(cx, cy, boostArcR + 10, bt.deg);
                return (
                  <g key={idx}>
                    <circle cx={p1.x} cy={p1.y} r="1.4" fill="#94a3b8" />
                    <text
                      x={p2.x + 2}
                      y={p2.y + 2.5}
                      textAnchor="start"
                      fill="#94a3b8"
                      fontSize="6.6"
                      fontWeight="800"
                      fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                    >
                      {bt.lbl}
                    </text>
                  </g>
                );
              })}

              {/* Digital BAR Readout + Compact Boost Temp Bar */}
              <text
                x={252}
                y={62}
                textAnchor="middle"
                fill={boostActive ? '#67e8f9' : '#fbbf24'}
                fontSize="12"
                fontWeight="900"
                fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
              >
                {boostBar.toFixed(1)}
              </text>
              <text
                x={252}
                y={72}
                textAnchor="middle"
                fill="#fda4af"
                fontSize="6.8"
                fontWeight="900"
                letterSpacing="1"
              >
                BAR
              </text>

              {/* Engine / Intercooler Temp Mini Bar */}
              <text
                x={248}
                y={136}
                textAnchor="middle"
                fill={boostHeat > 0.82 ? '#f87171' : '#94a3b8'}
                fontSize="6.5"
                fontWeight="800"
              >
                {boostHeat > 0.82 ? 'HEAT!' : 'TEMP'}
              </text>
              <rect
                x={230}
                y={140}
                width="36"
                height="4.5"
                rx="2.2"
                fill="rgba(30,41,59,0.95)"
              />
              <rect
                x={230}
                y={140}
                width={Math.max(4, Math.min(36, (0.22 + boostHeat * 0.78) * 36))}
                height="4.5"
                rx="2.2"
                fill={
                  boostHeat > 0.82
                    ? '#ef4444'
                    : boostHeat > 0.5
                      ? '#f59e0b'
                      : '#38bdf8'
                }
              />
            </g>
          )}
        </svg>
      </div>

      {/* BOTTOM COMPACT TELEMETRY STRIP (Exact RPM / kW, Fuel or Battery %, Traction & Overboost Badges) */}
      <div className="-mt-1 flex items-center justify-between gap-2 border-t border-white/10 pt-1 text-[9px] font-bold">
        <span className="font-mono tabular-nums text-slate-300">
          {showEvDial
            ? `${isRegen ? 'REGEN' : 'PWR'} ${Math.round(Math.abs(powerKwNow))} kW`
            : `${Math.round(rpm).toLocaleString()} RPM`}
        </span>

        <div className="flex items-center gap-1.5">
          {wheelspinRatio > 0.24 && (
            <span className="animate-pulse rounded bg-amber-500/25 px-1.5 py-0.2 font-black text-amber-300">
              TC · SPIN
            </span>
          )}
          {boostActive && (
            <span className="animate-pulse rounded bg-cyan-500/25 px-1.5 py-0.2 font-black text-cyan-200">
              {isEv ? 'E-BOOST' : 'OVERBOOST'}
            </span>
          )}
          {subLabel && !boostActive && wheelspinRatio <= 0.24 && (
            <span className="font-mono text-slate-400">{subLabel}</span>
          )}

          {/* Battery / Fuel mini gauge */}
          <div className="flex items-center gap-1">
            <span className="font-mono text-slate-400">{isEv ? 'BAT' : 'FUEL'}</span>
            <div className="h-1.5 w-10 overflow-hidden rounded-full bg-slate-800">
              <div
                className={`h-full rounded-full ${
                  energyPct <= 15
                    ? 'bg-rose-500'
                    : isEv
                      ? 'bg-cyan-400'
                      : 'bg-amber-400'
                }`}
                style={{ width: `${energyPct}%` }}
              />
            </div>
            <span className="font-mono tabular-nums text-slate-200">{energyPct}%</span>
          </div>
        </div>
      </div>
    </div>
  );
}
