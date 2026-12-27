import { RotateCcw, Trophy, Wrench } from 'lucide-react';
import type { DragRunSummary } from '../engine/dragRules';
import { formatRm } from '../state/storage';

interface TelemetryModalProps {
  summary: DragRunSummary;
  onRunAgain: () => void;
  onOpenGarage: () => void;
  onMainMenu: () => void;
}

export function TelemetryModal({
  summary,
  onRunAgain,
  onOpenGarage,
  onMainMenu,
}: TelemetryModalProps) {
  const headline = summary.fouled
    ? 'RED LIGHT FOUL!'
    : summary.mode === 'quarter_mile'
      ? summary.wonVsRival === true
        ? 'VICTORY!'
        : summary.wonVsRival === false
          ? 'DEFEAT'
          : '402M COMPLETE'
      : 'RUN COMPLETE';

  const bannerTone = summary.fouled
    ? 'from-rose-600/35 to-rose-950/50 border-rose-400/50 text-rose-200'
    : summary.wonVsRival === false
      ? 'from-slate-700/40 to-slate-900/60 border-slate-500/50 text-slate-200'
      : 'from-emerald-500/30 to-cyan-600/20 border-emerald-400/50 text-emerald-100';

  const marginS =
    summary.quarterMileS !== null && summary.rivalEtS !== null && summary.rivalEtS !== undefined
      ? summary.quarterMileS - summary.rivalEtS
      : null;

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/80 p-3 backdrop-blur-sm sm:p-4">
      <div className="glass-panel thin-scroll max-h-[92vh] w-full max-w-md overflow-y-auto rounded-3xl p-4 shadow-2xl sm:p-5">
        <div className={`rounded-2xl border bg-gradient-to-br p-3.5 text-center ${bannerTone}`}>
          <p className="text-xl font-black tracking-wider uppercase">{headline}</p>
          {summary.isNewPb && !summary.fouled && (
            <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-amber-400 px-2.5 py-0.5 text-[10px] font-black text-slate-950 uppercase">
              <Trophy className="h-3 w-3" /> New Personal Best!
            </span>
          )}
          <p className="mt-1.5 font-mono text-xs font-bold text-amber-300">
            {summary.fouled ? 'No payout on jump start' : `+ ${formatRm(summary.rewardRm)} earned`}
          </p>
        </div>

        {/* Telemetry Grid */}
        <div className="mt-3.5 grid grid-cols-2 gap-2">
          <Metric
            label="Reaction Time"
            value={summary.reactionTimeS !== null ? `${summary.reactionTimeS.toFixed(3)}s` : 'FOUL'}
          />
          {summary.mode === 'zero_to_100' ? (
            <>
              <Metric
                label="0–60 km/h"
                value={summary.zeroTo60s !== null ? `${summary.zeroTo60s.toFixed(3)}s` : '—'}
              />
              <Metric
                label="0–100 km/h"
                value={summary.zeroTo100s !== null ? `${summary.zeroTo100s.toFixed(3)}s` : '—'}
                highlight
              />
              <Metric label="vs. Stock Spec" value={`${summary.stock0to100s.toFixed(1)}s`} />
              {summary.include200 && (
                <Metric
                  label="0–200 km/h"
                  value={summary.zeroTo200s !== null ? `${summary.zeroTo200s.toFixed(3)}s` : '—'}
                />
              )}
            </>
          ) : (
            <>
              <Metric
                label="60ft Split"
                value={summary.sixtyFtS !== null ? `${summary.sixtyFtS.toFixed(3)}s` : '—'}
              />
              <Metric
                label="402m ET"
                value={summary.quarterMileS !== null ? `${summary.quarterMileS.toFixed(3)}s` : '—'}
                highlight
              />
              <Metric
                label="Trap Speed"
                value={summary.trapKmh !== null ? `${summary.trapKmh.toFixed(1)} km/h` : '—'}
              />
            </>
          )}
          <Metric label="Peak G-Force" value={`${summary.peakGForce.toFixed(2)} G`} />
          <Metric label="Avg Wheelspin" value={`${summary.avgWheelspinPct.toFixed(0)}%`} />
        </div>

        {/* Head-to-Head Rival Comparison */}
        {summary.mode === 'quarter_mile' && summary.rivalName && summary.rivalEtS != null && (
          <div className="mt-3 rounded-2xl border border-slate-700/70 bg-slate-900/75 p-3 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-bold text-slate-300">Rival: {summary.rivalName}</span>
              {marginS !== null && (
                <span
                  className={`font-mono font-black ${
                    marginS <= 0 ? 'text-emerald-300' : 'text-rose-300'
                  }`}
                >
                  {marginS <= 0 ? '' : '+'}
                  {marginS.toFixed(3)}s
                </span>
              )}
            </div>
            <p className="mt-1 font-mono text-[11px] text-slate-400">
              ET {summary.rivalEtS.toFixed(3)}s @ {summary.rivalTrapKmh?.toFixed(1)} km/h · 60ft{' '}
              {summary.rivalSixtyFtS?.toFixed(3)}s
            </p>
          </div>
        )}

        <div className="mt-4 flex gap-2">
          <button
            type="button"
            onClick={onRunAgain}
            className="flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 py-2.5 text-xs font-black text-slate-950 hover:brightness-110"
          >
            <RotateCcw className="h-4 w-4" />
            <span>Run Again</span>
          </button>
          <button
            type="button"
            onClick={onOpenGarage}
            className="flex cursor-pointer items-center justify-center gap-1 rounded-xl bg-slate-800 px-3.5 py-2.5 text-xs font-bold text-slate-200 hover:bg-slate-700"
          >
            <Wrench className="h-4 w-4" />
            <span>Tune</span>
          </button>
          <button
            type="button"
            onClick={onMainMenu}
            className="cursor-pointer rounded-xl bg-slate-800 px-3.5 py-2.5 text-xs font-bold text-slate-200 hover:bg-slate-700"
          >
            Menu
          </button>
        </div>
      </div>
    </div>
  );
}

function Metric({
  label,
  value,
  highlight = false,
}: {
  label: string;
  value: string;
  highlight?: boolean;
}) {
  return (
    <div
      className={`rounded-xl border px-3 py-2 ${
        highlight
          ? 'border-cyan-400/50 bg-cyan-500/10'
          : 'border-slate-700/60 bg-slate-900/70'
      }`}
    >
      <p className="text-[10px] font-medium text-slate-400">{label}</p>
      <p
        className={`mt-0.5 font-mono text-sm font-black ${
          highlight ? 'text-cyan-200' : 'text-white'
        }`}
      >
        {value}
      </p>
    </div>
  );
}
