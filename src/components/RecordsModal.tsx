import { Flag, Route, Timer, Trophy, X, Zap } from 'lucide-react';
import type { PersonalRecords } from '../types';

interface RecordsModalProps {
  records: PersonalRecords;
  onClose: () => void;
}

export function RecordsModal({ records, onClose }: RecordsModalProps) {
  const rows = [
    {
      label: '0–100 km/h Best',
      value: records.best0to100s !== null ? `${records.best0to100s.toFixed(3)} s` : '—',
      icon: Timer,
    },
    {
      label: '0–200 km/h Best',
      value: records.best0to200s !== null ? `${records.best0to200s.toFixed(3)} s` : '—',
      icon: Timer,
    },
    {
      label: 'Quarter Mile (402m)',
      value:
        records.bestQuarterMileS !== null
          ? `${records.bestQuarterMileS.toFixed(3)} s${
              records.bestQuarterMileTrapKmh !== null
                ? ` @ ${records.bestQuarterMileTrapKmh.toFixed(1)} km/h`
                : ''
            }`
          : '—',
      icon: Zap,
    },
    {
      label: 'Highway High Score',
      value:
        records.bestHighwayScore !== null ? records.bestHighwayScore.toLocaleString() : '—',
      icon: Route,
    },
    {
      label: 'Sepang Best Lap',
      value: records.bestSepangLapS !== null ? `${records.bestSepangLapS.toFixed(3)} s` : '—',
      icon: Flag,
    },
  ];

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="glass-panel w-full max-w-md rounded-3xl p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Trophy className="h-5 w-5 text-amber-400" />
            <h2 className="text-base font-extrabold text-white">Personal Records</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close records"
            className="cursor-pointer rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 space-y-2">
          {rows.map((row) => {
            const Icon = row.icon;
            return (
              <div
                key={row.label}
                className="flex items-center justify-between rounded-2xl border border-slate-700/60 bg-slate-900/65 px-3.5 py-2.5"
              >
                <div className="flex items-center gap-2.5">
                  <Icon className="h-4 w-4 text-cyan-400" />
                  <span className="text-xs font-semibold text-slate-200">{row.label}</span>
                </div>
                <span className="font-mono text-xs font-extrabold text-white">{row.value}</span>
              </div>
            );
          })}
        </div>

        <p className="mt-4 text-center text-[10px] text-slate-400">
          Saved locally under <code className="text-slate-300">literace_save_v1</code> · LiteWork
          Group
        </p>
      </div>
    </div>
  );
}
