import { useMemo, useState } from 'react';
import { Flame, Search, Timer, X, Zap } from 'lucide-react';
import { CAR_BY_ID, CARS, POWERTRAIN_THEMES } from '../data/cars';
import {
  ICONIC_RIVAL_PRESETS,
  type DragModeType,
  type DragSetupConfig,
  type RivalDifficulty,
} from '../engine/dragRules';
import type { ComputedPerformance } from '../engine/tuning';
import type { CarSpec, PersonalRecords } from '../types';

interface DragSetupModalProps {
  mode: DragModeType;
  playerCar: CarSpec;
  playerPerf: ComputedPerformance;
  records: PersonalRecords;
  onStart: (config: DragSetupConfig) => void;
  onOpenGarage: () => void;
  onClose: () => void;
}

export function DragSetupModal({
  mode,
  playerCar,
  playerPerf,
  records,
  onStart,
  onOpenGarage,
  onClose,
}: DragSetupModalProps) {
  const [include200, setInclude200] = useState(false);
  const [useRival, setUseRival] = useState(true);
  const [rivalCarId, setRivalCarId] = useState(
    playerCar.id === 'honda-civic-fe' ? 'proton-s70-rs' : 'honda-civic-fe'
  );
  const [rivalDifficulty, setRivalDifficulty] = useState<RivalDifficulty>('stock');
  const [search, setSearch] = useState('');

  const filteredRivals = useMemo(() => {
    const q = search.trim().toLowerCase();
    return CARS.filter((c) => {
      if (!q) return true;
      return `${c.name} ${c.shortName} ${c.brand} ${c.tag}`.toLowerCase().includes(q);
    });
  }, [search]);

  const selectedRival = CAR_BY_ID[rivalCarId] ?? CARS[0];

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/75 p-3 backdrop-blur-sm sm:p-4"
      onClick={onClose}
    >
      <div
        className="glass-panel thin-scroll flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-3xl p-4 shadow-2xl sm:p-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div
              className={`flex h-10 w-10 items-center justify-center rounded-xl ${
                mode === 'zero_to_100'
                  ? 'bg-amber-500/20 text-amber-300'
                  : 'bg-rose-500/20 text-rose-300'
              }`}
            >
              {mode === 'zero_to_100' ? (
                <Timer className="h-5 w-5" />
              ) : (
                <Zap className="h-5 w-5" />
              )}
            </div>
            <div>
              <h2 className="text-base font-extrabold text-white">
                {mode === 'zero_to_100' ? '0–100 km/h Telemetry' : 'Quarter Mile (402m) Drag'}
              </h2>
              <p className="text-xs text-slate-400">
                Sepang Pit Straight · {playerCar.shortName} ({playerPerf.peakHp} hp)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close setup"
            className="cursor-pointer rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="thin-scroll mt-4 min-h-0 flex-1 space-y-3.5 overflow-y-auto pr-0.5">
          {/* Active Car Summary */}
          <div className="flex items-center justify-between rounded-2xl border border-slate-700/70 bg-slate-900/70 px-3.5 py-2.5 text-xs">
            <div>
              <p className="font-bold text-white">{playerCar.shortName}</p>
              <p className="text-[10px] text-slate-400">
                {playerPerf.peakHp} hp · {playerPerf.peakTorqueNm} Nm · {playerPerf.effectiveDrivetrain}
              </p>
            </div>
            <div className="text-right">
              <p className="text-[10px] text-slate-400">Current PB</p>
              <p className="font-mono font-black text-cyan-300">
                {mode === 'zero_to_100'
                  ? records.best0to100s !== null
                    ? `${records.best0to100s.toFixed(3)}s`
                    : '—'
                  : records.bestQuarterMileS !== null
                    ? `${records.bestQuarterMileS.toFixed(3)}s`
                    : '—'}
              </p>
            </div>
          </div>

          {mode === 'zero_to_100' ? (
            <div className="space-y-2">
              <p className="text-xs font-bold text-slate-200">Target Speed</p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setInclude200(false)}
                  className={`cursor-pointer rounded-xl border p-3 text-left text-xs font-bold transition ${
                    !include200
                      ? 'border-amber-400 bg-amber-500/20 text-amber-100'
                      : 'border-slate-700 bg-slate-900/60 text-slate-400'
                  }`}
                >
                  <p className="font-extrabold">0–100 km/h</p>
                  <p className="mt-0.5 text-[10px] font-normal opacity-80">
                    Fast acceleration sprint
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => setInclude200(true)}
                  className={`cursor-pointer rounded-xl border p-3 text-left text-xs font-bold transition ${
                    include200
                      ? 'border-amber-400 bg-amber-500/20 text-amber-100'
                      : 'border-slate-700 bg-slate-900/60 text-slate-400'
                  }`}
                >
                  <p className="font-extrabold">0–100 → 200 km/h</p>
                  <p className="mt-0.5 text-[10px] font-normal opacity-80">
                    Extended top-end pull
                  </p>
                </button>
              </div>
              <p className="rounded-xl border border-cyan-500/25 bg-cyan-500/10 p-2.5 text-[11px] leading-relaxed text-cyan-100">
                <strong>Launch Control:</strong> Hold <strong>GAS</strong> inside the green RPM
                zone during the countdown, then hold or tap <strong>LAUNCH / BOOST</strong> when
                the light hits <strong>GREEN</strong>!
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {/* Solo vs Rival */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setUseRival(true)}
                  className={`cursor-pointer rounded-xl border py-2 text-xs font-bold transition ${
                    useRival
                      ? 'border-rose-400 bg-rose-500/20 text-rose-100'
                      : 'border-slate-700 bg-slate-900/60 text-slate-400'
                  }`}
                >
                  Head-to-Head vs AI
                </button>
                <button
                  type="button"
                  onClick={() => setUseRival(false)}
                  className={`cursor-pointer rounded-xl border py-2 text-xs font-bold transition ${
                    !useRival
                      ? 'border-rose-400 bg-rose-500/20 text-rose-100'
                      : 'border-slate-700 bg-slate-900/60 text-slate-400'
                  }`}
                >
                  Solo Time Trial
                </button>
              </div>

              {useRival && (
                <>
                  {/* Rival Difficulty */}
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { id: 'stock', label: 'Stock Spec' },
                        { id: 'street', label: 'Street Tuned' },
                        { id: 'pro', label: 'Full Send' },
                      ] as const
                    ).map((d) => (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() => setRivalDifficulty(d.id)}
                        className={`cursor-pointer rounded-xl border py-1.5 text-[10px] font-bold transition ${
                          rivalDifficulty === d.id
                            ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                            : 'border-slate-700 bg-slate-900/60 text-slate-400'
                        }`}
                      >
                        {d.label}
                      </button>
                    ))}
                  </div>

                  {/* Quick Iconic Matchups */}
                  <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-0.5">
                    {ICONIC_RIVAL_PRESETS.map((preset) => (
                      <button
                        key={preset.carId}
                        type="button"
                        onClick={() => {
                          setRivalCarId(preset.carId);
                          setRivalDifficulty(preset.difficulty);
                        }}
                        className={`shrink-0 cursor-pointer rounded-full border px-2.5 py-1 text-[10px] font-bold transition ${
                          rivalCarId === preset.carId
                            ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
                            : 'border-slate-700 bg-slate-900/60 text-slate-300'
                        }`}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>

                  {/* Search any of the 42 cars */}
                  <div className="space-y-1.5">
                    <div className="relative">
                      <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                      <input
                        type="text"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="Pick any of 42 Malaysian rivals..."
                        className="w-full rounded-xl border border-slate-700 bg-slate-900 py-1.5 pr-3 pl-8 text-xs text-white placeholder-slate-500 outline-none focus:border-cyan-400"
                      />
                    </div>
                    <div className="thin-scroll max-h-40 space-y-1 overflow-y-auto rounded-2xl border border-slate-800 bg-slate-950/60 p-1.5">
                      {filteredRivals.map((c) => {
                        const active = c.id === rivalCarId;
                        const theme = POWERTRAIN_THEMES[c.powertrain];
                        return (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() => setRivalCarId(c.id)}
                            className={`flex w-full cursor-pointer items-center justify-between rounded-xl px-2.5 py-1.5 text-left text-[11px] transition ${
                              active
                                ? 'bg-rose-500/20 text-white ring-1 ring-rose-400/60'
                                : 'text-slate-300 hover:bg-slate-800/70'
                            }`}
                          >
                            <span className="truncate font-bold">{c.shortName}</span>
                            <span className="ml-2 shrink-0 text-[10px]" style={{ color: theme.hex }}>
                              {c.hp} hp · {theme.shortLabel}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <p className="text-[11px] text-slate-300">
                    Selected Rival:{' '}
                    <strong className="text-rose-300">
                      {selectedRival.name} ({rivalDifficulty.toUpperCase()})
                    </strong>
                  </p>
                </>
              )}
            </div>
          )}
        </div>

        {/* Actions */}
        <div className="mt-4 flex gap-2 border-t border-slate-800 pt-3">
          <button
            type="button"
            onClick={onOpenGarage}
            className="cursor-pointer rounded-xl bg-slate-800 px-3.5 py-2.5 text-xs font-bold text-slate-200 hover:bg-slate-700"
          >
            Tune Car
          </button>
          <button
            type="button"
            onClick={() =>
              onStart({
                mode,
                include200,
                useRival,
                rivalCarId,
                rivalDifficulty,
              })
            }
            className="flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-400 via-orange-500 to-rose-500 py-2.5 text-xs font-black tracking-wider text-slate-950 uppercase shadow-lg shadow-orange-500/30 transition hover:brightness-110"
          >
            <Flame className="h-4 w-4" />
            <span>Roll to Start Line</span>
          </button>
        </div>
      </div>
    </div>
  );
}
