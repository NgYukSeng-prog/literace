import { Flame, Gauge, RotateCcw, Volume2, Zap } from 'lucide-react';
import {
  EV_SOUND_PROFILES,
  ICE_SOUND_PROFILES,
  POWERTRAIN_THEMES,
} from '../data/cars';
import { CC_OPTIONS, type ComputedPerformance } from '../engine/tuning';
import type {
  AspirationType,
  CarSpec,
  EvInverterMap,
  HybridMap,
  RegenLevel,
  TireCompound,
  TuningConfig,
  WeightStage,
} from '../types';
import { DynoChart } from './DynoChart';

interface TuningPanelProps {
  car: CarSpec;
  tuning: TuningConfig;
  perf: ComputedPerformance;
  stockPerf: ComputedPerformance;
  onChange: (patch: Partial<TuningConfig>) => void;
  onReset: () => void;
}

export function TuningPanel({
  car,
  tuning,
  perf,
  stockPerf,
  onChange,
  onReset,
}: TuningPanelProps) {
  const isEv = car.powertrain === 'ev';
  const isHybrid = car.powertrain === 'hybrid';
  const theme = POWERTRAIN_THEMES[car.powertrain];
  const soundList = isEv ? EV_SOUND_PROFILES : ICE_SOUND_PROFILES;

  const delta0to100 = perf.estimated0to100s - stockPerf.estimated0to100s;
  const deltaHp = perf.peakHp - stockPerf.peakHp;
  const boostPsi = Math.round(tuning.boostBar * 14.5038);

  return (
    <div className="thin-scroll min-h-0 flex-1 space-y-3.5 overflow-y-auto p-3">
      {/* Header + Reset */}
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-1.5">
            <span
              className={`rounded border px-1.5 py-0.5 text-[9px] font-bold uppercase ${theme.badgeClass}`}
            >
              {theme.label}
            </span>
            <span className="text-[10px] font-semibold text-slate-400">
              {perf.effectiveDrivetrain}
            </span>
          </div>
          <h3 className="mt-0.5 text-sm font-extrabold text-white">{car.shortName}</h3>
        </div>
        <button
          type="button"
          onClick={onReset}
          className="flex cursor-pointer items-center gap-1 rounded-lg border border-slate-700 bg-slate-800/80 px-2 py-1 text-[10px] font-bold text-slate-300 transition hover:border-amber-400/50 hover:text-amber-200"
        >
          <RotateCcw className="h-3 w-3" />
          <span>Stock</span>
        </button>
      </div>

      {/* Live Telemetry Summary Grid */}
      <div className="grid grid-cols-3 gap-1.5">
        <TelemetryCard
          label="Peak HP"
          value={`${perf.peakHp}`}
          unit="hp"
          delta={deltaHp !== 0 ? `${deltaHp > 0 ? '+' : ''}${deltaHp}` : undefined}
          positive={deltaHp > 0}
        />
        <TelemetryCard label="Torque" value={`${perf.peakTorqueNm}`} unit="Nm" />
        <TelemetryCard label="Weight" value={`${perf.curbWeightKg}`} unit="kg" />
        <TelemetryCard label="Power/Wt" value={`${perf.powerToWeightHpPerTon}`} unit="hp/t" />
        <TelemetryCard
          label="Est. 0–100"
          value={perf.estimated0to100s.toFixed(2)}
          unit="s"
          delta={
            Math.abs(delta0to100) >= 0.05
              ? `${delta0to100 > 0 ? '+' : ''}${delta0to100.toFixed(2)}s`
              : undefined
          }
          positive={delta0to100 < 0}
        />
        <TelemetryCard
          label="Est. 402m"
          value={perf.estimatedQuarterMileS.toFixed(2)}
          unit="s"
        />
      </div>

      {/* Live SVG Dyno Graph */}
      <DynoChart
        points={perf.dynoPoints}
        isEv={isEv}
        accentHex={theme.hex}
        peakHp={perf.peakHp}
        peakTorqueNm={perf.peakTorqueNm}
        redlineRpm={perf.effectiveRedlineRpm}
      />

      {/* Sound & Exhaust Section */}
      <section className="space-y-2 rounded-2xl border border-slate-700/70 bg-slate-900/55 p-2.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5 text-xs font-extrabold text-white">
            <Volume2 className="h-3.5 w-3.5 text-cyan-400" />
            <span>Sound &amp; Exhaust</span>
          </div>
          <span className="text-[10px] font-semibold text-amber-300">
            Hold &ldquo;REV&rdquo; pedal to test
          </span>
        </div>
        <div className="space-y-1.5">
          {soundList.map((profile) => {
            const active = tuning.soundProfile === profile.id;
            return (
              <button
                key={profile.id}
                type="button"
                onClick={() => onChange({ soundProfile: profile.id })}
                className={`w-full cursor-pointer rounded-xl border px-2.5 py-2 text-left transition ${
                  active
                    ? 'border-cyan-400 bg-cyan-500/15 shadow-sm shadow-cyan-500/15'
                    : 'border-slate-700/70 bg-slate-950/60 hover:border-slate-500'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-white">{profile.name}</span>
                  <span
                    className={`shrink-0 rounded px-1.5 py-0.5 text-[9px] font-bold uppercase ${
                      active
                        ? 'bg-cyan-400 text-slate-950'
                        : 'bg-slate-800 text-slate-300'
                    }`}
                  >
                    {profile.badge}
                  </span>
                </div>
                <p className="mt-0.5 text-[10px] leading-snug text-slate-400">
                  {profile.description}
                </p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Powertrain Lab */}
      {isEv ? (
        <section className="space-y-3 rounded-2xl border border-cyan-500/30 bg-cyan-950/20 p-2.5">
          <div className="flex items-center gap-1.5 text-xs font-extrabold text-cyan-200">
            <Zap className="h-3.5 w-3.5" />
            <span>EV Motor &amp; Inverter Lab</span>
          </div>

          <div>
            <div className="flex justify-between text-[11px] font-bold">
              <span className="text-slate-300">Motor / Inverter Upgrade</span>
              <span className="font-mono text-cyan-300">
                +{tuning.motorBoostKw} kW ({perf.effectiveMotorKw} kW total)
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={150}
              step={10}
              value={tuning.motorBoostKw}
              onChange={(e) => onChange({ motorBoostKw: Number(e.target.value) })}
              className="mt-1.5 h-2 w-full cursor-pointer accent-cyan-400"
            />
          </div>

          <ChoiceRow<EvInverterMap>
            label="Inverter & Thermal Map"
            value={tuning.evMap}
            cols={2}
            options={[
              { id: 'eco', label: 'Eco' },
              { id: 'normal', label: 'Normal' },
              { id: 'sport_plus', label: 'Sport+' },
              { id: 'ludicrous', label: 'Ludicrous / N Grin' },
            ]}
            onSelect={(evMap) => onChange({ evMap })}
          />

          <ChoiceRow<RegenLevel>
            label="Regenerative Braking"
            value={tuning.regenLevel}
            cols={3}
            options={[
              { id: 'low', label: 'Low' },
              { id: 'medium', label: 'Medium' },
              { id: 'high', label: 'High' },
            ]}
            onSelect={(regenLevel) => onChange({ regenLevel })}
          />
        </section>
      ) : (
        <section className="space-y-3 rounded-2xl border border-amber-500/25 bg-amber-950/15 p-2.5">
          <div className="flex items-center gap-1.5 text-xs font-extrabold text-amber-200">
            <Flame className="h-3.5 w-3.5" />
            <span>Engine CC &amp; Forced Induction</span>
          </div>

          {/* CC Swap / Bore-Up */}
          <div>
            <div className="flex justify-between text-[11px] font-bold">
              <span className="text-slate-300">Displacement (CC Swap)</span>
              <span className="font-mono text-amber-300">
                {tuning.displacementCc.toLocaleString()} cc
              </span>
            </div>
            <div className="mt-1.5 grid grid-cols-5 gap-1">
              {CC_OPTIONS.map((cc) => {
                const active = Math.abs(tuning.displacementCc - cc) <= 45;
                return (
                  <button
                    key={cc}
                    type="button"
                    onClick={() => onChange({ displacementCc: cc })}
                    className={`cursor-pointer rounded-lg border py-1 text-[10px] font-bold transition ${
                      active
                        ? 'border-amber-400 bg-amber-500/25 text-amber-200'
                        : 'border-slate-700 bg-slate-900/70 text-slate-400 hover:text-white'
                    }`}
                  >
                    {cc >= 1000 ? `${(cc / 1000).toFixed(1)}L` : `${cc}`}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Aspiration Type */}
          <ChoiceRow<AspirationType>
            label="Forced Induction"
            value={tuning.aspiration}
            cols={2}
            options={[
              { id: 'na', label: 'Naturally Aspirated' },
              { id: 'single_turbo', label: 'Single Turbo' },
              { id: 'twin_turbo', label: 'Twin Turbo' },
              { id: 'supercharger', label: 'Supercharger' },
            ]}
            onSelect={(aspiration) =>
              onChange({
                aspiration,
                boostBar:
                  aspiration === 'na' ? 0 : Math.max(tuning.boostBar, car.stockBoostBar || 0.8),
              })
            }
          />

          {/* Turbo Boost Slider */}
          {tuning.aspiration !== 'na' && (
            <div>
              <div className="flex justify-between text-[11px] font-bold">
                <span className="text-slate-300">Boost Pressure</span>
                <span className="font-mono text-rose-300">
                  {tuning.boostBar.toFixed(1)} bar ({boostPsi} PSI)
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={2.4}
                step={0.1}
                value={tuning.boostBar}
                onChange={(e) => onChange({ boostBar: Number(e.target.value) })}
                className="mt-1.5 h-2 w-full cursor-pointer accent-rose-500"
              />
              <div className="mt-0.5 flex justify-between text-[9px] text-slate-500">
                <span>0.0 bar</span>
                <span>Lag τ: {perf.spoolTauSec.toFixed(2)}s</span>
                <span>2.4 bar</span>
              </div>
            </div>
          )}

          {/* Hybrid E-Launch Assist */}
          {isHybrid && (
            <ChoiceRow<HybridMap>
              label="Hybrid Electric Assist Map"
              value={tuning.hybridMap}
              cols={3}
              options={[
                { id: 'eco', label: 'Eco' },
                { id: 'normal', label: 'Normal' },
                { id: 'sport_plus', label: 'Sport+ E' },
              ]}
              onSelect={(hybridMap) => onChange({ hybridMap })}
            />
          )}
        </section>
      )}

      {/* Drivetrain, Tires & Weight */}
      <section className="space-y-3 rounded-2xl border border-slate-700/70 bg-slate-900/55 p-2.5">
        <div className="flex items-center gap-1.5 text-xs font-extrabold text-white">
          <Gauge className="h-3.5 w-3.5 text-emerald-400" />
          <span>Drivetrain, Grip &amp; Weight</span>
        </div>

        {/* AWD Conversion */}
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            disabled={car.drivetrain === 'AWD' || car.drivetrain === '4WD'}
            onClick={() => onChange({ awdSwap: !tuning.awdSwap })}
            className={`cursor-pointer rounded-xl border px-2.5 py-2 text-[11px] font-bold transition disabled:cursor-default ${
              tuning.awdSwap || car.drivetrain === 'AWD' || car.drivetrain === '4WD'
                ? 'border-emerald-400/70 bg-emerald-500/20 text-emerald-200'
                : 'border-slate-700 bg-slate-950/60 text-slate-300 hover:border-slate-500'
            }`}
          >
            {car.drivetrain === 'AWD' || car.drivetrain === '4WD'
              ? `Stock ${car.drivetrain}`
              : tuning.awdSwap
                ? isEv
                  ? 'Dual-Motor AWD ✓'
                  : 'AWD Swap On ✓'
                : isEv
                  ? 'Single Motor → AWD'
                  : 'Swap to AWD'}
          </button>

          <button
            type="button"
            onClick={() => onChange({ manualMode: !tuning.manualMode })}
            className={`cursor-pointer rounded-xl border px-2.5 py-2 text-[11px] font-bold transition ${
              tuning.manualMode
                ? 'border-amber-400/70 bg-amber-500/20 text-amber-200'
                : 'border-slate-700 bg-slate-950/60 text-slate-300 hover:border-slate-500'
            }`}
          >
            {tuning.manualMode ? 'Manual Paddles' : 'Auto / DCT'}
          </button>
        </div>

        <ChoiceRow<TireCompound>
          label="Tire Compound"
          value={tuning.tires}
          cols={3}
          options={[
            { id: 'street', label: 'Street' },
            { id: 'semi_slick', label: 'Semi-Slick' },
            { id: 'drag_slick', label: 'Drag Slick' },
          ]}
          onSelect={(tires) => onChange({ tires })}
        />

        <ChoiceRow<string>
          label="Weight Reduction"
          value={String(tuning.weightStage)}
          cols={3}
          options={[
            { id: '0', label: 'Stock' },
            { id: '1', label: 'Stg 1 -60kg' },
            { id: '2', label: 'Stg 2 -130kg' },
          ]}
          onSelect={(w) => onChange({ weightStage: Number(w) as WeightStage })}
        />
      </section>
    </div>
  );
}

function TelemetryCard({
  label,
  value,
  unit,
  delta,
  positive,
}: {
  label: string;
  value: string;
  unit: string;
  delta?: string;
  positive?: boolean;
}) {
  return (
    <div className="rounded-xl border border-slate-700/60 bg-slate-900/75 px-2.5 py-1.5">
      <p className="text-[9px] font-semibold tracking-wider text-slate-400 uppercase">{label}</p>
      <div className="mt-0.5 flex items-baseline gap-1">
        <span className="font-mono text-sm font-black text-white">{value}</span>
        <span className="text-[9px] text-slate-400">{unit}</span>
      </div>
      {delta && (
        <p className={`text-[9px] font-bold ${positive ? 'text-emerald-400' : 'text-rose-400'}`}>
          {delta}
        </p>
      )}
    </div>
  );
}

function ChoiceRow<T extends string>({
  label,
  value,
  cols,
  options,
  onSelect,
}: {
  label: string;
  value: T;
  cols: 2 | 3;
  options: Array<{ id: T; label: string }>;
  onSelect: (next: T) => void;
}) {
  return (
    <div>
      <p className="mb-1 text-[11px] font-bold text-slate-300">{label}</p>
      <div className={`grid gap-1 ${cols === 2 ? 'grid-cols-2' : 'grid-cols-3'}`}>
        {options.map((opt) => (
          <button
            key={opt.id}
            type="button"
            onClick={() => onSelect(opt.id)}
            className={`cursor-pointer rounded-xl border px-2 py-1.5 text-[10px] font-bold transition ${
              value === opt.id
                ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
                : 'border-slate-700 bg-slate-950/60 text-slate-400 hover:text-slate-200'
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>
    </div>
  );
}
