import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Box,
  Check,
  CreditCard,
  Flame,
  Gauge,
  Lock,
  Palette,
  RotateCw,
  Search,
  Trash2,
  Unlock,
  Upload,
  Wallet,
  Wrench,
} from 'lucide-react';
import {
  BRANDS,
  CARS,
  getDefaultTuningForCar,
  PAINT_PRESETS,
  PLATE_PRESETS,
  POWERTRAIN_THEMES,
} from '../data/cars';
import { LiteRaceAudioEngine } from '../engine/audio';
import {
  computeCarPerformance,
  createInitialVehicleState,
  stepFreeRevPhysics,
  type VehicleState,
} from '../engine/physics';
import {
  clearCustomCarGlbPreview,
  getCarGlbPreviewInfo,
  setCarGlbPaintMode,
  setCustomCarGlbPreview,
  toggleCarGlbFlipForward,
  type GlbPaintMode,
} from '../engine/renderer/modelLoader';
import { formatRm, isCarUnlocked, sanitizePlate } from '../state/storage';
import type {
  CarCustomization,
  CarSpec,
  PowertrainFilter,
  SaveData,
  TuningConfig,
} from '../types';
import { TuningPanel } from './TuningPanel';

interface GarageViewProps {
  save: SaveData;
  activeCar: CarSpec;
  activeCustom: CarCustomization;
  onBack: () => void;
  onSelectCar: (carId: string) => void;
  onBuyCar: (carId: string) => void;
  onToggleFreePlay: () => void;
  onChangePaint: (hex: string) => void;
  onChangePlate: (plate: string) => void;
  onChangeTuning: (patch: Partial<TuningConfig>) => void;
  onResetTuning: () => void;
  onTopUpTng: () => void;
  onGlbPreviewChanged?: () => void;
  onRevVisuals: (
    rpmNorm: number,
    throttle: number,
    boostBar: number,
    flameIntensity: number,
    evActiveExhaust?: boolean
  ) => void;
}

type GarageTab = 'cars' | 'style' | 'tune';

const POWERTRAIN_FILTERS: Array<{ id: PowertrainFilter; label: string }> = [
  { id: 'all', label: 'All (42)' },
  { id: 'petrol_na', label: 'Petrol NA' },
  { id: 'petrol_turbo', label: 'Petrol Turbo' },
  { id: 'hybrid_diesel', label: 'Hybrid / Diesel' },
  { id: 'ev', label: 'EV' },
];

export function GarageView({
  save,
  activeCar,
  activeCustom,
  onBack,
  onSelectCar,
  onBuyCar,
  onToggleFreePlay,
  onChangePaint,
  onChangePlate,
  onChangeTuning,
  onResetTuning,
  onTopUpTng,
  onGlbPreviewChanged,
  onRevVisuals,
}: GarageViewProps) {
  const [tab, setTab] = useState<GarageTab>('tune');
  const [ptFilter, setPtFilter] = useState<PowertrainFilter>('all');
  const [brandFilter, setBrandFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [toast, setToast] = useState<string | null>(null);
  const [isRevving, setIsRevving] = useState(false);
  const [, setGlbTick] = useState(0);
  const glbFileInputRef = useRef<HTMLInputElement | null>(null);

  const glbInfo = getCarGlbPreviewInfo(activeCar.id);

  const handlePickGlbFile = (file: File | undefined) => {
    if (!file) return;
    setCustomCarGlbPreview(activeCar.id, file);
    setGlbTick((n) => n + 1);
    onGlbPreviewChanged?.();
    triggerToast(`Loaded 3D GLB: ${file.name}`);
  };

  const handleSetGlbPaintMode = (mode: GlbPaintMode) => {
    setCarGlbPaintMode(activeCar.id, mode);
    setGlbTick((n) => n + 1);
    onGlbPreviewChanged?.();
  };

  const handleFlipGlb = () => {
    toggleCarGlbFlipForward(activeCar.id);
    setGlbTick((n) => n + 1);
    onGlbPreviewChanged?.();
    triggerToast('Flipped GLB forward orientation 180°');
  };

  const handleClearGlb = () => {
    clearCustomCarGlbPreview(activeCar.id);
    setGlbTick((n) => n + 1);
    onGlbPreviewChanged?.();
    if (glbFileInputRef.current) glbFileInputRef.current.value = '';
    triggerToast('Restored procedural sculpted 3D car');
  };

  const perf = useMemo(
    () => computeCarPerformance(activeCar, activeCustom.tuning),
    [activeCar, activeCustom.tuning]
  );

  const stockPerf = useMemo(
    () => computeCarPerformance(activeCar, getDefaultTuningForCar(activeCar)),
    [activeCar]
  );

  // Refs for 60 FPS free-rev audio + flame loop (zero React re-renders per frame)
  const audioRef = useRef<LiteRaceAudioEngine | null>(null);
  const throttleRef = useRef(0);
  const revStateRef = useRef<VehicleState>(createInitialVehicleState(perf));
  const rpmBarRef = useRef<HTMLDivElement | null>(null);
  const rpmTextRef = useRef<HTMLSpanElement | null>(null);
  const boostTextRef = useRef<HTMLSpanElement | null>(null);

  const latestPropsRef = useRef({
    car: activeCar,
    tuning: activeCustom.tuning,
    perf,
    soundEnabled: save.settings.soundEnabled,
    onRevVisuals,
  });
  latestPropsRef.current = {
    car: activeCar,
    tuning: activeCustom.tuning,
    perf,
    soundEnabled: save.settings.soundEnabled,
    onRevVisuals,
  };

  // Reset rev state when switching cars
  useEffect(() => {
    revStateRef.current = createInitialVehicleState(perf);
  }, [activeCar.id, perf]);

  // Dedicated audio & 3D flame loop strictly cleaned up on unmount
  useEffect(() => {
    const audio = new LiteRaceAudioEngine();
    audioRef.current = audio;

    let rafId = 0;
    let lastMs = performance.now();
    let audioActive = false;

    const tick = (nowMs: number) => {
      rafId = window.requestAnimationFrame(tick);
      const dt = Math.min(0.05, Math.max(0.001, (nowMs - lastMs) / 1000));
      lastMs = nowMs;

      const { car, tuning, perf: p, soundEnabled, onRevVisuals: emitVisuals } =
        latestPropsRef.current;
      const throttle = throttleRef.current;
      const prevState = revStateRef.current;

      // Only run rev simulation actively when throttling or settling back down
      const isEv = car.powertrain === 'ev';
      const useCombustion = !isEv || tuning.soundProfile === 'n_active_exhaust';
      const idle = isEv && !useCombustion ? 0 : p.idleRpm;
      const isActive =
        throttle > 0.01 ||
        prevState.rpm > idle + 40 ||
        prevState.boostBar > 0.02 ||
        prevState.flameIntensity > 0.01 ||
        prevState.overrunTimerSec > 0;

      if (isActive) {
        const next = stepFreeRevPhysics(
          prevState,
          throttle,
          car,
          tuning,
          p,
          dt,
          nowMs / 1000
        );
        revStateRef.current = next;

        const redline = isEv && !useCombustion ? car.redlineRpm : p.effectiveRedlineRpm;
        const rpmNorm = Math.max(0, Math.min(1, next.rpm / Math.max(1000, redline)));

        // Direct DOM telemetry updates (60 FPS, zero React churn)
        if (rpmBarRef.current) {
          rpmBarRef.current.style.width = `${Math.round(rpmNorm * 100)}%`;
          rpmBarRef.current.style.backgroundColor =
            rpmNorm > 0.88 ? '#ef4444' : rpmNorm > 0.65 ? '#f59e0b' : '#06b6d4';
        }
        if (rpmTextRef.current) {
          rpmTextRef.current.textContent = isEv && !useCombustion
            ? `${Math.round(rpmNorm * p.effectiveMotorKw)} kW`
            : `${Math.round(next.rpm).toLocaleString()} RPM`;
        }
        if (boostTextRef.current) {
          boostTextRef.current.textContent =
            next.boostBar > 0.03 ? `${next.boostBar.toFixed(1)} BAR` : '';
        }

        // Update 3D car flames/smoke/EV diffuser glow
        emitVisuals(
          rpmNorm,
          throttle,
          next.boostBar,
          next.flameIntensity,
          tuning.soundProfile === 'n_active_exhaust'
        );

        // Update Web Audio engine + one-shot FX
        if (soundEnabled) {
          audioActive = true;
          audio.update({
            rpm: next.rpm,
            redlineRpm: redline,
            throttle,
            boostBar: next.boostBar,
            soundProfile: tuning.soundProfile,
            car,
            displacementCc: p.effectiveDisplacementCc || car.displacementCc,
            muted: false,
          });
          if (next.bovTrigger > 0.08) {
            const isFlutter =
              tuning.soundProfile === 'big_turbo_flutter' || next.boostBar >= 1.1;
            audio.triggerBov(next.bovTrigger, isFlutter);
          }
          if (next.backfireTrigger > 0.08) {
            audio.triggerBackfirePop(next.backfireTrigger);
          }
        } else if (audioActive) {
          audio.silence();
          audioActive = false;
        }
      } else if (audioActive) {
        audio.silence();
        audioActive = false;
        emitVisuals(0, 0, 0, 0, false);
        if (rpmBarRef.current) rpmBarRef.current.style.width = '0%';
        if (rpmTextRef.current) rpmTextRef.current.textContent = 'IDLE';
        if (boostTextRef.current) boostTextRef.current.textContent = '';
      }
    };

    rafId = window.requestAnimationFrame(tick);

    // Optional desktop R shortcut for revving
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.code === 'KeyR' && !e.repeat) {
        audio.unlock();
        throttleRef.current = 1;
        setIsRevving(true);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'KeyR') {
        throttleRef.current = 0;
        setIsRevving(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      throttleRef.current = 0;
      latestPropsRef.current.onRevVisuals(0, 0, 0, 0, false);
      audio.dispose();
      audioRef.current = null;
    };
  }, []);

  const triggerToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 2200);
  };

  const startRev = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    audioRef.current?.unlock();
    throttleRef.current = 1;
    setIsRevving(true);
  };

  const stopRev = () => {
    throttleRef.current = 0;
    setIsRevving(false);
  };

  const filteredCars = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return CARS.filter((car) => {
      if (ptFilter === 'petrol_na' && car.powertrain !== 'petrol_na') return false;
      if (ptFilter === 'petrol_turbo' && car.powertrain !== 'petrol_turbo') return false;
      if (
        ptFilter === 'hybrid_diesel' &&
        car.powertrain !== 'hybrid' &&
        car.powertrain !== 'diesel'
      ) {
        return false;
      }
      if (ptFilter === 'ev' && car.powertrain !== 'ev') return false;
      if (brandFilter !== 'ALL' && car.brand !== brandFilter) return false;
      if (q) {
        const hay =
          `${car.name} ${car.shortName} ${car.brand} ${car.tag} ${car.bodyType}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [ptFilter, brandFilter, searchQuery]);

  const activeTheme = POWERTRAIN_THEMES[activeCar.powertrain];

  return (
    <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between safe-pad-top safe-pad-bottom safe-pad-x md:flex-row [@media(max-height:500px)]:flex-row">
      {/* Left/Top open 3D Showcase Area HUD */}
      <div className="pointer-events-none flex min-h-[36vh] flex-col justify-between gap-2 pb-2 md:min-h-0 md:flex-1 md:pr-3 md:pb-0 [@media(max-height:500px)]:min-h-0 [@media(max-height:500px)]:flex-1 [@media(max-height:500px)]:pr-2.5 [@media(max-height:500px)]:pb-0">
        {/* Top bar over canvas */}
        <div className="pointer-events-auto flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onBack}
            className="glass-chip flex cursor-pointer items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold text-slate-100 transition hover:border-cyan-400/50 hover:text-cyan-300"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Menu</span>
          </button>

          <div className="flex items-center gap-1.5">
            <div className="glass-chip flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-[11px] font-bold text-amber-300">
              <Wallet className="h-3.5 w-3.5" />
              <span>{formatRm(save.rmBalance)}</span>
            </div>
            <button
              type="button"
              onClick={() => {
                onTopUpTng();
                if (save.rmBalance >= 50) triggerToast('Added RM 50 to TnG eWallet');
                else triggerToast('Need RM 50 to top up TnG');
              }}
              className="glass-chip flex cursor-pointer items-center gap-1 rounded-xl px-2.5 py-1.5 text-[11px] font-bold text-sky-300 transition hover:border-sky-400/50"
            >
              <CreditCard className="h-3.5 w-3.5" />
              <span>{formatRm(save.tngBalance, 2)}</span>
            </button>
          </div>
        </div>

        {/* Toast notification */}
        {toast && (
          <div className="self-center rounded-full border border-cyan-400/40 bg-slate-950/90 px-3.5 py-1 text-xs font-bold text-cyan-200 shadow-lg backdrop-blur">
            {toast}
          </div>
        )}

        {/* Bottom strip over open 3D canvas: Active car chip + HOLD TO REV pedal */}
        <div className="flex items-end justify-between gap-2">
          <div className="glass-chip hidden max-w-[235px] rounded-2xl px-3 py-2 md:block [@media(max-height:500px)]:block">
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className={`rounded border px-1.5 py-0.5 text-[9px] font-bold uppercase ${activeTheme.badgeClass}`}
              >
                {activeTheme.shortLabel}
              </span>
              <span className="rounded bg-zinc-950 px-1.5 py-0.5 font-mono text-[10px] font-bold text-white ring-1 ring-slate-600">
                {activeCustom.plate}
              </span>
            </div>
            <p className="mt-1 truncate text-xs font-extrabold text-white">{activeCar.shortName}</p>
            <p className="text-[10px] text-cyan-300">
              {perf.peakHp} hp · {perf.peakTorqueNm} Nm · 0–100 {perf.estimated0to100s.toFixed(2)}s
            </p>
          </div>

          {/* Interactive HOLD TO REV Pedal + Live RPM/Boost Meter */}
          <div className="pointer-events-auto ml-auto flex flex-col items-end gap-1">
            <div className="glass-chip flex w-36 flex-col gap-1 rounded-xl px-2.5 py-1.5 sm:w-44">
              <div className="flex items-center justify-between font-mono text-[10px] font-bold">
                <span ref={rpmTextRef} className="text-slate-200">
                  IDLE
                </span>
                <span ref={boostTextRef} className="text-rose-400" />
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                <div
                  ref={rpmBarRef}
                  className="h-full w-0 rounded-full bg-cyan-400 transition-[background-color] duration-75"
                />
              </div>
            </div>

            <button
              type="button"
              onPointerDown={startRev}
              onPointerUp={stopRev}
              onPointerCancel={stopRev}
              onPointerLeave={stopRev}
              onContextMenu={(e) => e.preventDefault()}
              className={`touch-lock flex cursor-pointer items-center justify-center gap-1.5 rounded-2xl border px-4 py-2.5 text-xs font-black tracking-wider uppercase shadow-lg transition active:scale-95 ${
                isRevving
                  ? 'border-amber-300 bg-gradient-to-r from-amber-500 to-rose-600 text-slate-950 shadow-rose-500/40'
                  : 'border-amber-400/60 bg-slate-950/85 text-amber-300 hover:border-amber-300 hover:bg-amber-500/15'
              }`}
            >
              <Flame className={`h-4 w-4 ${isRevving ? 'animate-pulse text-slate-950' : ''}`} />
              <span>{isRevving ? 'REVVING!' : 'Hold to Rev'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Interactive Garage Drawer */}
      <aside className="pointer-events-auto glass-panel flex h-[56vh] w-full flex-col overflow-hidden rounded-3xl shadow-2xl md:h-full md:w-[395px] lg:w-[435px] [@media(max-height:500px)]:h-full [@media(max-height:500px)]:w-[310px] [@media(max-height:500px)]:rounded-2xl">
        {/* Drawer Header + Free Play Unlock Toggle */}
        <div className="flex items-center justify-between gap-2 border-b border-slate-700/60 px-3.5 py-2.5 [@media(max-height:500px)]:px-2.5 [@media(max-height:500px)]:py-2">
          <div>
            <h2 className="text-sm font-extrabold tracking-wide text-white">GARAGE &amp; DYNO</h2>
            <p className="text-[10px] text-slate-400">
              {perf.peakHp} hp · {perf.estimated0to100s.toFixed(2)}s 0–100 · {CARS.length} Cars
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              onToggleFreePlay();
              triggerToast(
                save.freePlayUnlockAll ? 'Career Unlock Mode On' : 'Free Play: All 42 Cars Unlocked!'
              );
            }}
            className={`flex cursor-pointer items-center gap-1 rounded-xl border px-2.5 py-1.5 text-[10px] font-bold transition ${
              save.freePlayUnlockAll
                ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-200'
                : 'border-slate-600 bg-slate-800/70 text-slate-300 hover:border-cyan-400/50'
            }`}
          >
            {save.freePlayUnlockAll ? (
              <Unlock className="h-3.5 w-3.5" />
            ) : (
              <Lock className="h-3.5 w-3.5" />
            )}
            <span>Free Play</span>
          </button>
        </div>

        {/* Tabs */}
        <div className="grid grid-cols-3 gap-1 border-b border-slate-700/60 p-1.5">
          {(
            [
              { id: 'cars', label: '42 Cars', icon: Gauge },
              { id: 'style', label: 'Paint & Plate', icon: Palette },
              { id: 'tune', label: 'Dyno & Tune', icon: Wrench },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`flex cursor-pointer items-center justify-center gap-1 rounded-xl py-1.5 text-[11px] font-bold transition ${
                  active
                    ? 'bg-cyan-500 text-slate-950 shadow-sm'
                    : 'text-slate-300 hover:bg-slate-800/70'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </div>

        {/* Tab Body */}
        {tab === 'cars' && (
          <div className="flex min-h-0 flex-1 flex-col">
            <div className="space-y-1.5 border-b border-slate-800/80 px-2.5 py-2">
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search S70, Myvi, Civic, BYD, Hilux..."
                  className="w-full rounded-xl border border-slate-700/70 bg-slate-900/85 py-1.5 pr-3 pl-8 text-xs text-white placeholder-slate-500 outline-none focus:border-cyan-400"
                />
              </div>

              <div className="no-scrollbar flex gap-1 overflow-x-auto pb-0.5">
                {POWERTRAIN_FILTERS.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setPtFilter(f.id)}
                    className={`shrink-0 cursor-pointer rounded-lg border px-2 py-1 text-[10px] font-bold transition ${
                      ptFilter === f.id
                        ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
                        : 'border-slate-700 bg-slate-900/60 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              <div className="no-scrollbar flex gap-1 overflow-x-auto pb-0.5">
                <button
                  type="button"
                  onClick={() => setBrandFilter('ALL')}
                  className={`shrink-0 cursor-pointer rounded-full border px-2 py-0.5 text-[10px] font-semibold transition ${
                    brandFilter === 'ALL'
                      ? 'border-amber-400/70 bg-amber-500/20 text-amber-200'
                      : 'border-slate-700/80 bg-slate-900/40 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  All Brands
                </button>
                {BRANDS.map((brand) => (
                  <button
                    key={brand}
                    type="button"
                    onClick={() => setBrandFilter(brand)}
                    className={`shrink-0 cursor-pointer rounded-full border px-2 py-0.5 text-[10px] font-semibold transition ${
                      brandFilter === brand
                        ? 'border-amber-400/70 bg-amber-500/20 text-amber-200'
                        : 'border-slate-700/80 bg-slate-900/40 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {brand}
                  </button>
                ))}
              </div>
            </div>

            <div className="thin-scroll min-h-0 flex-1 space-y-1.5 overflow-y-auto p-2.5">
              {filteredCars.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-700 p-6 text-center text-xs text-slate-400">
                  No Malaysian cars match your filter.
                </div>
              ) : (
                filteredCars.map((car) => {
                  const unlocked = isCarUnlocked(save, car.id);
                  const selected = car.id === activeCar.id;
                  const ptTheme = POWERTRAIN_THEMES[car.powertrain];
                  const canAfford = save.rmBalance >= car.priceRm;

                  return (
                    <div
                      key={car.id}
                      onClick={() => onSelectCar(car.id)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          onSelectCar(car.id);
                        }
                      }}
                      className={`cursor-pointer rounded-2xl border p-2.5 transition ${
                        selected
                          ? 'border-cyan-400 bg-cyan-500/12 shadow-md shadow-cyan-500/10'
                          : 'border-slate-700/60 bg-slate-900/55 hover:border-slate-500'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1">
                            <span
                              className={`rounded border px-1.5 py-0.5 text-[9px] font-bold uppercase ${ptTheme.badgeClass}`}
                            >
                              {ptTheme.shortLabel}
                            </span>
                            <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[9px] font-semibold text-slate-300 uppercase">
                              {car.bodyType}
                            </span>
                            {car.hasSimulatedEShift && (
                              <span className="rounded bg-sky-500/20 px-1.5 py-0.5 text-[9px] font-bold text-sky-300">
                                N e-Shift
                              </span>
                            )}
                          </div>
                          <p className="mt-1 truncate text-xs font-extrabold text-white">
                            {car.name}
                          </p>
                          <p className="mt-0.5 text-[10px] text-slate-400">
                            {car.hp} hp · {car.torqueNm} Nm · {car.weightKg} kg · {car.drivetrain} ·{' '}
                            {car.powertrain === 'ev'
                              ? `${car.motorKw} kW`
                              : `${car.displacementCc} cc`}
                          </p>
                        </div>

                        <div className="flex shrink-0 flex-col items-end gap-1">
                          {selected ? (
                            <span className="flex items-center gap-0.5 rounded-lg bg-cyan-500 px-2 py-0.5 text-[10px] font-black text-slate-950">
                              <Check className="h-3 w-3" /> Active
                            </span>
                          ) : unlocked ? (
                            <span className="rounded-lg bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                              {save.freePlayUnlockAll &&
                              !car.starterUnlocked &&
                              !save.unlockedCarIds.includes(car.id)
                                ? 'Free Play'
                                : 'Owned'}
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                if (canAfford) {
                                  onBuyCar(car.id);
                                  triggerToast(`Bought ${car.shortName}!`);
                                } else {
                                  triggerToast('Enable Free Play or earn more RM');
                                }
                              }}
                              className={`cursor-pointer rounded-lg px-2 py-0.5 text-[10px] font-bold transition ${
                                canAfford
                                  ? 'bg-amber-400 text-slate-950 hover:bg-amber-300'
                                  : 'bg-slate-800 text-slate-400'
                              }`}
                            >
                              {formatRm(car.priceRm)}
                            </button>
                          )}
                          <span className="text-[10px] font-semibold text-slate-400">
                            0–100: {car.stock0to100s.toFixed(1)}s
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        {tab === 'style' && (
          <div className="thin-scroll min-h-0 flex-1 space-y-4 overflow-y-auto p-3.5">
            <div>
              <h3 className="text-xs font-extrabold tracking-wide text-slate-200 uppercase">
                Body Paint
              </h3>
              <div className="mt-2 grid grid-cols-6 gap-2">
                {PAINT_PRESETS.map((swatch) => {
                  const isActive = activeCustom.paintHex.toLowerCase() === swatch.hex.toLowerCase();
                  return (
                    <button
                      key={swatch.hex}
                      type="button"
                      title={swatch.name}
                      onClick={() => onChangePaint(swatch.hex)}
                      className={`h-9 cursor-pointer rounded-xl border-2 transition ${
                        isActive ? 'scale-105 border-cyan-300 shadow-lg' : 'border-slate-700'
                      }`}
                      style={{ backgroundColor: swatch.hex }}
                    />
                  );
                })}
              </div>
              <label className="mt-2.5 flex items-center justify-between rounded-xl border border-slate-700 bg-slate-900/70 px-3 py-2 text-xs text-slate-300">
                <span>Custom Hex Paint</span>
                <input
                  type="color"
                  value={activeCustom.paintHex}
                  onChange={(e) => onChangePaint(e.target.value)}
                  className="h-6 w-10 cursor-pointer rounded border-0 bg-transparent"
                />
              </label>
            </div>

            <div>
              <h3 className="text-xs font-extrabold tracking-wide text-slate-200 uppercase">
                Malaysian License Plate
              </h3>
              <div className="mt-2 rounded-2xl border border-slate-600 bg-zinc-950 px-4 py-3 text-center shadow-inner">
                <span className="font-mono text-2xl font-black tracking-[0.14em] text-white">
                  {activeCustom.plate || 'W 2026 A'}
                </span>
              </div>
              <input
                type="text"
                value={activeCustom.plate}
                maxLength={10}
                onChange={(e) => onChangePlate(sanitizePlate(e.target.value))}
                placeholder="e.g. J 8888"
                className="mt-2 w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 font-mono text-sm font-bold tracking-widest text-white uppercase outline-none focus:border-cyan-400"
              />
              <div className="mt-2 flex flex-wrap gap-1.5">
                {PLATE_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => onChangePlate(preset)}
                    className="cursor-pointer rounded-lg border border-slate-700 bg-slate-800/80 px-2.5 py-1 font-mono text-[10px] font-bold text-slate-200 hover:border-cyan-400/60"
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>

            {/* 1:1 Real .GLB 3D Mesh Loader & Live Preview */}
            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                const file = e.dataTransfer.files?.[0];
                if (file && /\.(glb|gltf)$/i.test(file.name)) {
                  handlePickGlbFile(file);
                } else {
                  triggerToast('Please drop a .glb or .gltf 3D car file');
                }
              }}
              className="rounded-2xl border border-cyan-400/35 bg-slate-900/80 p-3"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <Box className="h-4 w-4 text-cyan-300" />
                  <h3 className="text-xs font-extrabold tracking-wide text-slate-100 uppercase">
                    1:1 Real .GLB 3D Model
                  </h3>
                </div>
                <span
                  className={`rounded-md px-1.5 py-0.5 text-[9px] font-bold uppercase ${
                    glbInfo.customFileName
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : 'bg-slate-800 text-slate-400'
                  }`}
                >
                  {glbInfo.customFileName ? 'Custom GLB Active' : 'Sculpted 3D'}
                </span>
              </div>

              <input
                ref={glbFileInputRef}
                type="file"
                accept=".glb,.gltf"
                className="hidden"
                onChange={(e) => handlePickGlbFile(e.target.files?.[0])}
              />

              <button
                type="button"
                onClick={() => glbFileInputRef.current?.click()}
                className="mt-2.5 flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-cyan-400/60 bg-cyan-500/15 px-3 py-2 text-xs font-extrabold text-cyan-200 transition hover:bg-cyan-500/25"
              >
                <Upload className="h-3.5 w-3.5" />
                <span>
                  {glbInfo.customFileName
                    ? `Replace (${glbInfo.customFileName})`
                    : 'Load Custom .glb Preview'}
                </span>
              </button>

              {/* Paint Mode Toggle (Original GLB Paint vs Custom Paint) & Orientation Tools */}
              <div className="mt-2 grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => handleSetGlbPaintMode('original')}
                  className={`cursor-pointer rounded-lg border py-1 text-[10px] font-bold transition ${
                    glbInfo.paintMode === 'original'
                      ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
                      : 'border-slate-700 bg-slate-950/60 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Original GLB Paint
                </button>
                <button
                  type="button"
                  onClick={() => handleSetGlbPaintMode('custom')}
                  className={`cursor-pointer rounded-lg border py-1 text-[10px] font-bold transition ${
                    glbInfo.paintMode === 'custom'
                      ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
                      : 'border-slate-700 bg-slate-950/60 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Custom Paint Tint
                </button>
              </div>

              {glbInfo.customFileName && (
                <div className="mt-2 flex gap-1.5">
                  <button
                    type="button"
                    onClick={handleFlipGlb}
                    className="flex flex-1 cursor-pointer items-center justify-center gap-1 rounded-lg border border-slate-700 bg-slate-800/80 py-1 text-[10px] font-bold text-slate-200 hover:border-cyan-400/50"
                  >
                    <RotateCw className="h-3 w-3" />
                    <span>Flip 180°</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleClearGlb}
                    className="flex cursor-pointer items-center justify-center gap-1 rounded-lg border border-rose-500/40 bg-rose-500/15 px-2.5 py-1 text-[10px] font-bold text-rose-200 hover:bg-rose-500/25"
                  >
                    <Trash2 className="h-3 w-3" />
                    <span>Remove</span>
                  </button>
                </div>
              )}

              <p className="mt-2 text-[10px] leading-relaxed text-slate-400">
                Drop or pick any <span className="text-slate-200">.glb</span> to test in Showroom &amp; Races. For permanent GitHub Pages use, save as{' '}
                <code className="rounded bg-slate-950 px-1 py-0.5 font-mono text-[10px] text-cyan-300">
                  public/models/{activeCar.id}.glb
                </code>
              </p>
            </div>

            <div className="rounded-2xl border border-sky-400/30 bg-sky-500/10 p-3">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-bold text-sky-200">Touch &apos;n Go eWallet</p>
                  <p className="text-lg font-black text-white">{formatRm(save.tngBalance, 2)}</p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onTopUpTng();
                    if (save.rmBalance >= 50) triggerToast('Topped up +RM 50');
                    else triggerToast('Insufficient RM wallet balance');
                  }}
                  className="cursor-pointer rounded-xl bg-sky-400 px-3 py-2 text-xs font-extrabold text-slate-950 transition hover:bg-sky-300"
                >
                  + Top Up RM 50
                </button>
              </div>
            </div>
          </div>
        )}

        {tab === 'tune' && (
          <TuningPanel
            car={activeCar}
            tuning={activeCustom.tuning}
            perf={perf}
            stockPerf={stockPerf}
            onChange={(patch) => onChangeTuning(patch)}
            onReset={() => {
              onResetTuning();
              triggerToast('Reset to stock setup');
            }}
          />
        )}
      </aside>
    </div>
  );
}
