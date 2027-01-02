import { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  CreditCard,
  SunMedium,
} from 'lucide-react';
import type { SteeringMode } from '../types';
import { BoostButton } from './BoostButton';

interface TouchControlsProps {
  showSteering: boolean;
  steeringMode: SteeringMode;
  showManualPaddles: boolean;
  showTngTap?: boolean;
  showHighBeam?: boolean;
  highBeamActive?: boolean;
  isEv: boolean;
  boostLabel: string;
  boostCharge?: number;
  boostActive?: boolean;
  stagingLaunch?: boolean;
  showStartHint?: boolean;
  onThrottle: (val: number) => void;
  onBrake: (val: number) => void;
  onSteer: (val: number) => void;
  onBoost: (active: boolean) => void;
  onBoostTap?: () => void;
  onShiftUp: () => void;
  onShiftDown: () => void;
  onTapTng?: () => void;
  onHighBeam?: (active: boolean) => void;
  onHighBeamTap?: () => void;
}

export function TouchControls({
  showSteering,
  steeringMode,
  showManualPaddles,
  showTngTap = false,
  showHighBeam = false,
  highBeamActive = false,
  isEv,
  boostLabel,
  boostCharge = 1,
  boostActive = false,
  stagingLaunch = false,
  showStartHint = true,
  onThrottle,
  onBrake,
  onSteer,
  onBoost,
  onBoostTap,
  onShiftUp,
  onShiftDown,
  onTapTng,
  onHighBeam,
  onHighBeamTap,
}: TouchControlsProps) {
  const [gasHeld, setGasHeld] = useState(false);
  const [brakeHeld, setBrakeHeld] = useState(false);
  const [steerLeftHeld, setSteerLeftHeld] = useState(false);
  const [steerRightHeld, setSteerRightHeld] = useState(false);
  const [wheelAngle, setWheelAngle] = useState(0);
  const [hintVisible, setHintVisible] = useState(showStartHint);

  const wheelOriginRef = useRef<{ x: number; pointerId: number } | null>(null);
  const isTouchDevice =
    typeof window !== 'undefined' &&
    (window.matchMedia?.('(pointer: coarse)').matches ?? false);

  useEffect(() => {
    if (!showStartHint) return;
    setHintVisible(true);
    const id = window.setTimeout(() => setHintVisible(false), 3600);
    return () => window.clearTimeout(id);
  }, [showStartHint]);

  const bindHold = (
    setter: (v: boolean) => void,
    cb: (v: boolean) => void
  ) => ({
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      e.currentTarget.setPointerCapture?.(e.pointerId);
      setter(true);
      cb(true);
    },
    onPointerUp: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      setter(false);
      cb(false);
    },
    onPointerCancel: () => {
      setter(false);
      cb(false);
    },
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
  });

  const handleWheelDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    wheelOriginRef.current = { x: e.clientX, pointerId: e.pointerId };
  };

  const handleWheelMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!wheelOriginRef.current || wheelOriginRef.current.pointerId !== e.pointerId) return;
    const dx = e.clientX - wheelOriginRef.current.x;
    const norm = Math.max(-1, Math.min(1, dx / 52));
    setWheelAngle(norm * 65);
    onSteer(norm);
  };

  const handleWheelUp = () => {
    wheelOriginRef.current = null;
    setWheelAngle(0);
    onSteer(0);
  };

  const renderHighBeamBtn = (compactLeft: boolean) => (
    <button
      type="button"
      aria-label="Flash High Beam (F)"
      onPointerDown={(e) => {
        e.preventDefault();
        e.currentTarget.setPointerCapture?.(e.pointerId);
        onHighBeamTap?.();
        onHighBeam?.(true);
      }}
      onPointerUp={(e) => {
        e.preventDefault();
        onHighBeam?.(false);
      }}
      onPointerCancel={() => onHighBeam?.(false)}
      onPointerLeave={() => onHighBeam?.(false)}
      onContextMenu={(e) => e.preventDefault()}
      className={`touch-lock cursor-pointer items-center justify-center border-2 backdrop-blur-md transition-all select-none active:scale-95 ${
        compactLeft
          ? 'flex h-11 w-[120px] gap-1.5 rounded-2xl sm:hidden'
          : 'hidden h-12 w-20 flex-row gap-1.5 rounded-2xl sm:flex [@media(max-height:500px)]:h-10 [@media(max-height:500px)]:w-14'
      } ${
        highBeamActive
          ? 'border-sky-200 bg-sky-300 text-slate-950 shadow-[0_0_24px_rgba(125,211,252,0.9)]'
          : 'border-sky-400/75 bg-slate-950/80 text-sky-200 shadow-lg hover:border-sky-300'
      }`}
    >
      <SunMedium className="h-4 w-4 shrink-0" />
      <span className="flex flex-col items-center leading-none sm:items-start">
        <span className="text-[9px] font-black tracking-wider uppercase">BEAM</span>
        <span
          className={`mt-0.5 hidden rounded px-1 text-[7px] font-black uppercase sm:inline ${
            highBeamActive ? 'bg-slate-950/25 text-slate-950' : 'bg-slate-800 text-sky-200'
          }`}
        >
          F / H
        </span>
      </span>
    </button>
  );

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-end safe-pad-bottom safe-pad-x pb-2 sm:pb-3">
      {/* Clean 3.5s Auto-Fading Race Start Control Hint (top-center clear of tachometer dial) */}
      {hintVisible && (
        <div className="pointer-events-none fixed top-14 left-1/2 z-20 -translate-x-1/2 whitespace-nowrap rounded-full border border-slate-600/60 bg-slate-950/85 px-3.5 py-1 text-center text-[10px] font-bold tracking-wide text-slate-100 shadow-lg backdrop-blur-md">
          {isTouchDevice
            ? showHighBeam
              ? 'Hold GAS · Tap BEAM to flash cars left · BOOST'
              : 'Hold GAS · Tap or Hold 🔥 BOOST when glowing'
            : showHighBeam
              ? 'W / ↑ Gas · A / D Steer · F High Beam (Yield Left) · SPACE BOOST'
              : showSteering
                ? 'W / ↑ Gas · A / D Steer · SPACE / B or Click BOOST'
                : 'W / ↑ Gas · SPACE / B or Click BOOST'}
        </div>
      )}

      {/* Dynamic Touch 'n Go Card Tap Prompt (Highway Mode) */}
      {showTngTap && onTapTng && (
        <div className="pointer-events-auto mb-3 self-center">
          <button
            type="button"
            onPointerDown={(e) => {
              e.preventDefault();
              onTapTng();
            }}
            className="touch-lock flex animate-bounce cursor-pointer items-center gap-2 rounded-2xl border-2 border-sky-300 bg-sky-500 px-5 py-3 text-sm font-black tracking-wide text-slate-950 shadow-2xl shadow-sky-400/50"
          >
            <CreditCard className="h-5 w-5" />
            <span>TAP TnG CARD</span>
          </button>
        </div>
      )}

      {/* Left & Right Thumb Zones (BoostButton is ALWAYS visible on BOTH PC and Mobile/iPad!) */}
      <div className="flex items-end justify-between gap-2">
        {/* LEFT THUMB ZONE */}
        <div className="pointer-events-auto flex flex-col items-start gap-1.5">
          {showHighBeam && renderHighBeamBtn(true)}
          {showManualPaddles && (
            <button
              type="button"
              onPointerDown={(e) => {
                e.preventDefault();
                onShiftDown();
              }}
              className="touch-lock flex h-11 w-16 cursor-pointer items-center justify-center gap-0.5 rounded-xl border border-slate-500/70 bg-slate-950/75 text-xs font-black text-slate-100 backdrop-blur active:scale-95 active:border-amber-400 active:bg-amber-500/30 sm:h-12 sm:w-20 [@media(max-height:500px)]:h-9 [@media(max-height:500px)]:w-14"
            >
              <ChevronDown className="h-4 w-4 text-amber-300" />
              <span>DN</span>
            </button>
          )}

          {showSteering ? (
            steeringMode === 'wheel' ? (
              <div
                onPointerDown={handleWheelDown}
                onPointerMove={handleWheelMove}
                onPointerUp={handleWheelUp}
                onPointerCancel={handleWheelUp}
                onContextMenu={(e) => e.preventDefault()}
                className="touch-lock flex h-24 w-24 cursor-grab items-center justify-center rounded-full border-2 border-cyan-400/50 bg-slate-950/65 backdrop-blur-md active:cursor-grabbing sm:h-28 sm:w-28 [@media(max-height:500px)]:h-20 [@media(max-height:500px)]:w-20"
              >
                <div
                  className="flex h-full w-full items-center justify-center rounded-full transition-transform duration-75"
                  style={{ transform: `rotate(${wheelAngle}deg)` }}
                >
                  <div className="relative h-4/5 w-4/5 rounded-full border-[6px] border-slate-200/85">
                    <div className="absolute top-0 left-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-red-500" />
                    <div className="absolute top-1/2 left-0 right-0 h-1.5 -translate-y-1/2 bg-slate-300/80" />
                    <div className="absolute top-1/2 bottom-0 left-1/2 w-1.5 -translate-x-1/2 bg-slate-300/80" />
                  </div>
                </div>
              </div>
            ) : (
              <div className="flex items-end gap-2">
                <button
                  type="button"
                  {...bindHold(setSteerLeftHeld, (down) => onSteer(down ? -1 : steerRightHeld ? 1 : 0))}
                  className={`touch-lock flex h-16 w-14 cursor-pointer items-center justify-center rounded-2xl border backdrop-blur-md transition active:scale-95 sm:h-20 sm:w-18 [@media(max-height:500px)]:h-14 [@media(max-height:500px)]:w-14 ${
                    steerLeftHeld
                      ? 'border-cyan-300 bg-cyan-500/45 text-white'
                      : 'border-slate-500/50 bg-slate-950/65 text-slate-200'
                  }`}
                >
                  <ChevronLeft className="h-8 w-8" />
                </button>
                <button
                  type="button"
                  {...bindHold(setSteerRightHeld, (down) => onSteer(down ? 1 : steerLeftHeld ? -1 : 0))}
                  className={`touch-lock flex h-16 w-14 cursor-pointer items-center justify-center rounded-2xl border backdrop-blur-md transition active:scale-95 sm:h-20 sm:w-18 [@media(max-height:500px)]:h-14 [@media(max-height:500px)]:w-14 ${
                    steerRightHeld
                      ? 'border-cyan-300 bg-cyan-500/45 text-white'
                      : 'border-slate-500/50 bg-slate-950/65 text-slate-200'
                  }`}
                >
                  <ChevronRight className="h-8 w-8" />
                </button>
              </div>
            )
          ) : (
            <button
              type="button"
              {...bindHold(setBrakeHeld, (down) => onBrake(down ? 1 : 0))}
              className={`touch-lock flex h-20 w-18 cursor-pointer flex-col items-center justify-center rounded-2xl border-2 backdrop-blur-md transition active:scale-95 sm:h-24 sm:w-22 [@media(max-height:500px)]:h-16 [@media(max-height:500px)]:w-18 ${
                brakeHeld
                  ? 'border-rose-300 bg-rose-600/80 text-white shadow-lg shadow-rose-500/40'
                  : 'border-rose-500/55 bg-slate-950/70 text-rose-300'
              }`}
            >
              <span className="text-xs font-black tracking-wider uppercase">BRAKE</span>
              <span className="mt-0.5 text-[9px] text-rose-200/75">S / ↓</span>
            </button>
          )}
        </div>

        {/* RIGHT THUMB ZONE */}
        <div className="pointer-events-auto flex items-end gap-2.5">
          <div className="flex flex-col items-center gap-2">
            {showManualPaddles && (
              <button
                type="button"
                onPointerDown={(e) => {
                  e.preventDefault();
                  onShiftUp();
                }}
                className="touch-lock flex h-11 w-16 cursor-pointer items-center justify-center gap-0.5 rounded-xl border border-amber-400/60 bg-slate-950/75 text-xs font-black text-amber-200 backdrop-blur active:scale-95 active:bg-amber-500/35 sm:h-12 sm:w-20 [@media(max-height:500px)]:h-9 [@media(max-height:500px)]:w-14"
              >
                <ChevronUp className="h-4 w-4 text-amber-300" />
                <span>UP</span>
              </button>
            )}

            {showHighBeam && renderHighBeamBtn(false)}

            {/* Prominent Unmistakable Glowing Boost Button with SVG Radial Charge Ring */}
            <BoostButton
              charge={boostCharge}
              active={boostActive}
              isEv={isEv}
              label={boostLabel}
              stagingLaunch={stagingLaunch}
              onTap={() => onBoostTap?.()}
              onHold={onBoost}
            />

            {showSteering && (
              <button
                type="button"
                {...bindHold(setBrakeHeld, (down) => onBrake(down ? 1 : 0))}
                className={`touch-lock flex h-11 w-16 cursor-pointer items-center justify-center rounded-xl border-2 text-[10px] font-black uppercase backdrop-blur-md transition active:scale-95 sm:h-12 sm:w-20 [@media(max-height:500px)]:h-9 [@media(max-height:500px)]:w-16 ${
                  brakeHeld
                    ? 'border-rose-300 bg-rose-600/80 text-white'
                    : 'border-rose-500/55 bg-slate-950/70 text-rose-300'
                }`}
              >
                BRAKE
              </button>
            )}
          </div>

          {/* Tall Ergonomic GAS Pedal */}
          <button
            type="button"
            {...bindHold(setGasHeld, (down) => onThrottle(down ? 1 : 0))}
            className={`touch-lock flex h-28 w-16 cursor-pointer flex-col items-center justify-center rounded-2xl border-2 backdrop-blur-md transition active:scale-95 sm:h-36 sm:w-20 [@media(max-height:500px)]:h-24 [@media(max-height:500px)]:w-16 ${
              gasHeld
                ? 'border-emerald-200 bg-gradient-to-t from-emerald-500 to-cyan-400 text-slate-950 shadow-xl shadow-emerald-500/45'
                : 'border-emerald-400/65 bg-slate-950/75 text-emerald-300'
            }`}
          >
            <span className="text-xs font-black tracking-widest uppercase">GAS</span>
            <span className="mt-1 text-[9px] opacity-75">W / ↑</span>
          </button>
        </div>
      </div>
    </div>
  );
}
