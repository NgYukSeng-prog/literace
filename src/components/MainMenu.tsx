import {
  Car,
  CreditCard,
  Flag,
  Route,
  Settings,
  Timer,
  Trophy,
  Wallet,
  Zap,
} from 'lucide-react';
import { POWERTRAIN_THEMES } from '../data/cars';
import { formatRm } from '../state/storage';
import type { CarSpec, GameMode } from '../types';

interface MainMenuProps {
  car: CarSpec;
  plate: string;
  tunedHp: number;
  tunedTorqueNm: number;
  tunedWeightKg: number;
  tunedDrivetrain: string;
  rmBalance: number;
  tngBalance: number;
  unlockedCount: number;
  freePlayUnlockAll: boolean;
  onOpenGarage: () => void;
  onOpenRecords: () => void;
  onOpenSettings: () => void;
  onSelectMode: (mode: GameMode) => void;
  onTopUpTng: () => void;
}

interface ModeCardMeta {
  id: GameMode;
  title: string;
  subtitle: string;
  accent: string;
  icon: typeof Route;
}

const MODE_CARDS: ModeCardMeta[] = [
  {
    id: 'highway',
    title: 'Highway + Tolls',
    subtitle: 'PLUS / Karak · TnG Plazas',
    accent: 'from-emerald-500/25 to-cyan-500/10 border-emerald-400/50 hover:border-emerald-300',
    icon: Route,
  },
  {
    id: 'zero_to_100',
    title: '0–100 km/h',
    subtitle: 'Launch Control Telemetry',
    accent: 'from-amber-500/25 to-orange-500/10 border-amber-400/50 hover:border-amber-300',
    icon: Timer,
  },
  {
    id: 'quarter_mile',
    title: 'Quarter Mile 402m',
    subtitle: 'Drag Strip vs Any of 42 Cars',
    accent: 'from-rose-500/25 to-amber-500/10 border-rose-400/50 hover:border-rose-300',
    icon: Zap,
  },
  {
    id: 'sepang',
    title: 'Sepang Track',
    subtitle: '2-Lap Circuit Time Attack',
    accent: 'from-cyan-500/25 to-blue-500/10 border-cyan-400/50 hover:border-cyan-300',
    icon: Flag,
  },
];

export function MainMenu({
  car,
  plate,
  tunedHp,
  tunedTorqueNm,
  tunedWeightKg,
  tunedDrivetrain,
  rmBalance,
  tngBalance,
  unlockedCount,
  freePlayUnlockAll,
  onOpenGarage,
  onOpenRecords,
  onOpenSettings,
  onSelectMode,
  onTopUpTng,
}: MainMenuProps) {
  const theme = POWERTRAIN_THEMES[car.powertrain];

  return (
    <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between safe-pad-top safe-pad-bottom safe-pad-x">
      {/* Top Bar */}
      <header className="pointer-events-auto flex items-center justify-between gap-2">
        <div className="glass-chip flex items-center gap-2.5 rounded-2xl px-3 py-1.5 sm:px-4 sm:py-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-400 to-blue-600 text-xs font-black tracking-tighter text-slate-950 shadow-lg shadow-cyan-500/25 sm:h-9 sm:w-9 sm:text-sm">
            LR
          </div>
          <div className="leading-tight">
            <h1 className="text-sm font-black tracking-wide text-white sm:text-base">
              LITE<span className="text-cyan-400">RACE</span>
            </h1>
            <p className="hidden text-[10px] font-medium tracking-widest text-slate-400 uppercase sm:block">
              Malaysian Racing &amp; Tuning
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2">
          <div className="glass-chip flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-[11px] font-semibold text-amber-300 sm:text-xs">
            <Wallet className="h-3.5 w-3.5 shrink-0" />
            <span>{formatRm(rmBalance)}</span>
          </div>

          <button
            type="button"
            onClick={onTopUpTng}
            title="Tap to Top Up +RM 50 to TnG eWallet"
            className="glass-chip flex cursor-pointer items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-[11px] font-semibold text-sky-300 transition hover:border-sky-400/50 hover:text-sky-200 sm:text-xs"
          >
            <CreditCard className="h-3.5 w-3.5 shrink-0" />
            <span className="hidden xs:inline">TnG</span>
            <span>{formatRm(tngBalance, 2)}</span>
          </button>

          <button
            type="button"
            onClick={onOpenRecords}
            aria-label="Records"
            className="glass-chip flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl text-slate-200 transition hover:border-cyan-400/50 hover:text-cyan-300 sm:h-9 sm:w-9"
          >
            <Trophy className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="Settings"
            className="glass-chip flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl text-slate-200 transition hover:border-cyan-400/50 hover:text-cyan-300 sm:h-9 sm:w-9"
          >
            <Settings className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* Subtle Drag Hint on Open Canvas */}
      <div className="hidden self-center rounded-full bg-slate-950/45 px-3 py-1 text-[10px] font-medium tracking-wider text-slate-300/75 uppercase backdrop-blur-sm sm:block [@media(max-height:500px)]:hidden">
        Drag to orbit · Scroll to zoom
      </div>

      {/* Bottom Dock */}
      <div className="pointer-events-auto flex flex-col gap-2.5 [@media(max-height:500px)]:flex-row [@media(max-height:500px)]:items-end [@media(max-height:500px)]:justify-between">
        {/* Active Car Pill + Garage CTA */}
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between [@media(max-height:500px)]:max-w-[270px] [@media(max-height:500px)]:flex-col [@media(max-height:500px)]:items-stretch">
          <div className="glass-panel rounded-2xl px-3.5 py-2.5 sm:max-w-sm">
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className={`rounded-md border px-1.5 py-0.5 text-[10px] font-bold tracking-wider uppercase ${theme.badgeClass}`}
              >
                {theme.shortLabel}
              </span>
              <span className="rounded bg-zinc-950 px-1.5 py-0.5 font-mono text-[10px] font-bold tracking-wider text-slate-100 ring-1 ring-slate-600">
                {plate}
              </span>
              <span className="text-[10px] font-medium text-slate-400">
                {tunedDrivetrain} · {tunedWeightKg.toLocaleString()} kg
              </span>
            </div>
            <div className="mt-1 flex items-baseline justify-between gap-2">
              <p className="truncate text-sm font-bold text-white sm:text-base">{car.shortName}</p>
              <p className="shrink-0 text-xs font-semibold text-cyan-300">
                {tunedHp} hp · {tunedTorqueNm} Nm
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onOpenGarage}
            className="flex cursor-pointer items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-cyan-500 to-blue-600 px-5 py-2.5 text-sm font-extrabold tracking-wide text-slate-950 shadow-lg shadow-cyan-500/30 transition hover:brightness-110 active:scale-[0.98] sm:py-3"
          >
            <Car className="h-4 w-4" />
            <span>Garage &amp; Tune</span>
            <span className="rounded-md bg-slate-950/20 px-1.5 py-0.5 text-[10px] font-black text-slate-950">
              {freePlayUnlockAll ? '42/42' : `${unlockedCount}/42`}
            </span>
          </button>
        </div>

        {/* All 4 Live Playable Mode Cards */}
        <div className="grid grid-cols-2 gap-2 md:grid-cols-4 [@media(max-height:500px)]:w-[440px] [@media(max-height:500px)]:max-w-[58vw] [@media(max-height:500px)]:grid-cols-2 [@media(max-height:500px)]:gap-1.5">
          {MODE_CARDS.map((mode) => {
            const Icon = mode.icon;
            return (
              <button
                key={mode.id}
                type="button"
                onClick={() => onSelectMode(mode.id)}
                className={`group cursor-pointer rounded-2xl border bg-gradient-to-br p-2.5 text-left backdrop-blur-md transition active:scale-[0.98] sm:p-3 [@media(max-height:500px)]:p-2 ${mode.accent}`}
              >
                <div className="flex items-center justify-between gap-1">
                  <Icon className="h-4 w-4 shrink-0 text-white transition group-hover:scale-110 [@media(max-height:500px)]:h-3.5 [@media(max-height:500px)]:w-3.5" />
                  <span className="rounded-full bg-emerald-400 px-1.5 py-0.5 text-[9px] font-black text-slate-950">
                    PLAY
                  </span>
                </div>
                <p className="mt-1.5 truncate text-xs font-extrabold text-white sm:text-sm [@media(max-height:500px)]:mt-1 [@media(max-height:500px)]:text-[11px]">
                  {mode.title}
                </p>
                <p className="truncate text-[10px] text-slate-300/90 [@media(max-height:500px)]:hidden">
                  {mode.subtitle}
                </p>
              </button>
            );
          })}
        </div>

        {/* Studio Footer */}
        <footer className="flex items-center justify-center gap-2 text-[10px] text-slate-400/85 short-landscape-hide">
          <span>Crafted by</span>
          <strong className="font-semibold text-slate-200">LiteWork Group</strong>
          <span className="hidden sm:inline">· group.litework@gmail.com</span>
        </footer>
      </div>
    </div>
  );
}
