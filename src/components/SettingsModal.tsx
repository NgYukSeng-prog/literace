import { RotateCcw, Settings, Volume2, VolumeX, X } from 'lucide-react';
import type { GraphicsQuality, SteeringMode, TimeOfDay, UserSettings } from '../types';

interface SettingsModalProps {
  settings: UserSettings;
  freePlayUnlockAll: boolean;
  onUpdate: (patch: Partial<UserSettings>) => void;
  onToggleFreePlay: () => void;
  onResetSave: () => void;
  onClose: () => void;
}

export function SettingsModal({
  settings,
  freePlayUnlockAll,
  onUpdate,
  onToggleFreePlay,
  onResetSave,
  onClose,
}: SettingsModalProps) {
  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="glass-panel thin-scroll max-h-[90vh] w-full max-w-md overflow-y-auto rounded-3xl p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Settings className="h-5 w-5 text-cyan-400" />
            <h2 className="text-base font-extrabold text-white">Settings</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="cursor-pointer rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 space-y-4">
          <SegmentedRow<GraphicsQuality>
            label="Graphics Quality"
            value={settings.graphics}
            options={[
              { value: 'low', label: 'Low' },
              { value: 'medium', label: 'Medium' },
              { value: 'high', label: 'High' },
            ]}
            onChange={(graphics) => onUpdate({ graphics })}
          />

          <SegmentedRow<TimeOfDay>
            label="Showcase & Highway Lighting"
            value={settings.timeOfDay}
            options={[
              { value: 'day', label: 'Daylight' },
              { value: 'sunset', label: 'Sunset' },
              { value: 'night', label: 'KL Night' },
            ]}
            onChange={(timeOfDay) => onUpdate({ timeOfDay })}
          />

          <SegmentedRow<SteeringMode>
            label="Touch Steering Style"
            value={settings.steeringMode}
            options={[
              { value: 'pads', label: 'Left/Right Pads' },
              { value: 'wheel', label: 'Virtual Wheel' },
            ]}
            onChange={(steeringMode) => onUpdate({ steeringMode })}
          />

          <ToggleRow
            label="Synthesized Audio"
            description="Web Audio engine, turbo whistle, BOV & TnG beeps"
            checked={settings.soundEnabled}
            icon={settings.soundEnabled ? Volume2 : VolumeX}
            onToggle={() => onUpdate({ soundEnabled: !settings.soundEnabled })}
          />

          <ToggleRow
            label="Sepang Racing Line"
            description="Display corner entry & braking line guide"
            checked={settings.racingLine}
            onToggle={() => onUpdate({ racingLine: !settings.racingLine })}
          />

          <ToggleRow
            label="Free Play (Unlock All 42 Cars)"
            description="Test & customize every Malaysian car immediately"
            checked={freePlayUnlockAll}
            onToggle={onToggleFreePlay}
          />

          <div className="flex items-center justify-between border-t border-slate-700/60 pt-3">
            <span className="text-[11px] text-slate-400">
              LiteRace · LiteWork Group
            </span>
            <button
              type="button"
              onClick={() => {
                if (window.confirm('Reset all LiteRace save data, plates, wallet, and records?')) {
                  onResetSave();
                  onClose();
                }
              }}
              className="flex cursor-pointer items-center gap-1 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-1.5 text-xs font-bold text-rose-300 hover:bg-rose-500/20"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Reset Save</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function SegmentedRow<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: Array<{ value: T; label: string }>;
  onChange: (next: T) => void;
}) {
  return (
    <div>
      <p className="mb-1.5 text-xs font-bold text-slate-200">{label}</p>
      <div className="grid grid-cols-3 gap-1.5">
        {options.map((opt) => (
          <button
            key={opt.value}
            type="button"
            onClick={() => onChange(opt.value)}
            className={`cursor-pointer rounded-xl border px-2 py-2 text-xs font-bold transition ${
              value === opt.value
                ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
                : 'border-slate-700 bg-slate-900/70 text-slate-400 hover:text-slate-200'
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function ToggleRow({
  label,
  description,
  checked,
  icon: Icon,
  onToggle,
}: {
  label: string;
  description: string;
  checked: boolean;
  icon?: typeof Volume2;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-2xl border border-slate-700/70 bg-slate-900/60 px-3 py-2.5 text-left transition hover:border-slate-500"
    >
      <div className="flex items-center gap-2.5">
        {Icon && <Icon className="h-4 w-4 text-cyan-400" />}
        <div>
          <p className="text-xs font-bold text-white">{label}</p>
          <p className="text-[10px] text-slate-400">{description}</p>
        </div>
      </div>
      <span
        className={`relative h-6 w-11 shrink-0 rounded-full transition ${
          checked ? 'bg-cyan-500' : 'bg-slate-700'
        }`}
      >
        <span
          className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition ${
            checked ? 'left-5.5' : 'left-0.5'
          }`}
        />
      </span>
    </button>
  );
}
