import { useState } from 'react';
import { CreditCard, Flame, Route, X } from 'lucide-react';
import type {
  HighwayLengthMode,
  HighwaySetupConfig,
  TrafficDensity,
} from '../engine/highwayRules';
import { formatRm } from '../state/storage';
import type { CarSpec } from '../types';

interface HighwaySetupModalProps {
  car: CarSpec;
  tunedHp: number;
  tngBalance: number;
  rmBalance: number;
  bestScore: number | null;
  onTopUpTng: () => void;
  onStart: (config: HighwaySetupConfig) => void;
  onClose: () => void;
}

export function HighwaySetupModal({
  car,
  tunedHp,
  tngBalance,
  rmBalance,
  bestScore,
  onTopUpTng,
  onStart,
  onClose,
}: HighwaySetupModalProps) {
  const [lengthMode, setLengthMode] = useState<HighwayLengthMode>('5km');
  const [density, setDensity] = useState<TrafficDensity>('normal');

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/75 p-3 backdrop-blur-sm sm:p-4"
      onClick={onClose}
    >
      <div
        className="glass-panel thin-scroll max-h-[92vh] w-full max-w-md overflow-y-auto rounded-3xl p-4 shadow-2xl sm:p-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-300">
              <Route className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-white">Malaysian Highway + Tolls</h2>
              <p className="text-xs text-slate-400">
                PLUS / Karak · {car.shortName} ({tunedHp} hp)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close highway setup"
            className="cursor-pointer rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 space-y-3.5">
          {/* Distance Mode */}
          <div>
            <p className="mb-1.5 text-xs font-bold text-slate-200">Highway Run Distance</p>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  { id: '5km', label: '5 km Sprint' },
                  { id: '10km', label: '10 km Run' },
                  { id: 'endless', label: 'Endless' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setLengthMode(opt.id)}
                  className={`cursor-pointer rounded-xl border py-2 text-xs font-bold transition ${
                    lengthMode === opt.id
                      ? 'border-emerald-400 bg-emerald-500/20 text-emerald-100'
                      : 'border-slate-700 bg-slate-900/60 text-slate-400'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Traffic Density */}
          <div>
            <p className="mb-1.5 text-xs font-bold text-slate-200">Traffic Density</p>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  { id: 'chill', label: 'Chill' },
                  { id: 'normal', label: 'Normal' },
                  { id: 'peak', label: 'Peak Hour' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setDensity(opt.id)}
                  className={`cursor-pointer rounded-xl border py-2 text-xs font-bold transition ${
                    density === opt.id
                      ? 'border-cyan-400 bg-cyan-500/20 text-cyan-100'
                      : 'border-slate-700 bg-slate-900/60 text-slate-400'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* TnG eWallet Card */}
          <div className="flex items-center justify-between rounded-2xl border border-sky-400/35 bg-sky-500/10 p-3">
            <div className="flex items-center gap-2.5">
              <CreditCard className="h-5 w-5 text-sky-300" />
              <div>
                <p className="text-[11px] font-bold text-sky-200">Touch &apos;n Go eWallet</p>
                <p className="font-mono text-base font-black text-white">
                  {formatRm(tngBalance, 2)}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onTopUpTng}
              disabled={rmBalance < 50}
              className="cursor-pointer rounded-xl bg-sky-400 px-3 py-1.5 text-xs font-extrabold text-slate-950 transition hover:bg-sky-300 disabled:opacity-40"
            >
              + RM 50
            </button>
          </div>

          {/* Toll Legend */}
          <div className="grid grid-cols-2 gap-1.5 text-[10px]">
            <div className="rounded-lg border border-pink-400/40 bg-pink-500/15 px-2 py-1 text-pink-200">
              <strong>MYRFID</strong> · Auto ≤ 50 km/h
            </div>
            <div className="rounded-lg border border-yellow-400/40 bg-yellow-500/15 px-2 py-1 text-yellow-200">
              <strong>SmartTAG</strong> · Auto ≤ 30 km/h
            </div>
            <div className="rounded-lg border border-blue-400/40 bg-blue-500/15 px-2 py-1 text-blue-200">
              <strong>TnG Card</strong> · ≤ 12 km/h + Tap
            </div>
            <div className="rounded-lg border border-rose-400/40 bg-rose-500/15 px-2 py-1 text-rose-200">
              <strong>Blocked</strong> · Switch lanes!
            </div>
          </div>

          {bestScore !== null && (
            <p className="text-center text-[11px] text-slate-400">
              High Score: <strong className="font-mono text-amber-300">{bestScore.toLocaleString()}</strong>
            </p>
          )}
        </div>

        <button
          type="button"
          onClick={() => onStart({ lengthMode, density })}
          className="mt-4 flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-400 to-cyan-500 py-2.5 text-xs font-black tracking-wider text-slate-950 uppercase shadow-lg shadow-emerald-500/25 hover:brightness-110"
        >
          <Flame className="h-4 w-4" />
          <span>Enter PLUS Expressway</span>
        </button>
      </div>
    </div>
  );
}
