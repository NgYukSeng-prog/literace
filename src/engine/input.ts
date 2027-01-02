export type CameraMode = 'chase' | 'hood' | 'bumper';

export interface ControlSnapshot {
  throttle: number;
  brake: number;
  steer: number;
  boost: boolean;
  boostTapPressed: boolean;
  shiftUpPressed: boolean;
  shiftDownPressed: boolean;
  tapTngPressed: boolean;
  highBeam: boolean;
  highBeamPressed: boolean;
}

export interface InputCallbacks {
  onCycleCamera?: () => void;
  onTogglePause?: () => void;
  onLaunchPress?: () => void;
}

/**
 * Unified PC Keyboard + Mobile/iPad Multi-Touch input manager.
 * Properly clears stuck keys on window blur and removes all listeners on dispose().
 */
export class UnifiedInputManager {
  private readonly pressedKeys = new Set<string>();
  private readonly callbacks: InputCallbacks;

  private touchThrottle = 0;
  private touchBrake = 0;
  private touchSteer = 0;
  private touchBoost = false;
  private touchHighBeam = false;

  private boostTapPending = false;
  private shiftUpPending = false;
  private shiftDownPending = false;
  private tapTngPending = false;
  private highBeamPending = false;

  private readonly onKeyDownBound: (e: KeyboardEvent) => void;
  private readonly onKeyUpBound: (e: KeyboardEvent) => void;
  private readonly onBlurBound: () => void;
  private disposed = false;

  constructor(callbacks: InputCallbacks = {}) {
    this.callbacks = callbacks;

    this.onKeyDownBound = (e: KeyboardEvent) => {
      if (this.disposed) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      const code = e.code;
      if (
        code === 'ArrowUp' ||
        code === 'ArrowDown' ||
        code === 'ArrowLeft' ||
        code === 'ArrowRight' ||
        code === 'Space'
      ) {
        e.preventDefault();
      }

      if (!e.repeat) {
        if (code === 'ShiftLeft' || code === 'KeyE') {
          this.shiftUpPending = true;
        } else if (code === 'ControlLeft' || code === 'ControlRight' || code === 'KeyQ') {
          this.shiftDownPending = true;
        } else if (code === 'KeyT') {
          this.tapTngPending = true;
        } else if (code === 'KeyF' || code === 'KeyH') {
          this.highBeamPending = true;
        } else if (code === 'KeyC') {
          this.callbacks.onCycleCamera?.();
        } else if (code === 'KeyP' || code === 'Escape') {
          this.callbacks.onTogglePause?.();
        } else if (code === 'Space' || code === 'KeyB' || code === 'ShiftRight') {
          this.boostTapPending = true;
          this.callbacks.onLaunchPress?.();
        }
      }

      this.pressedKeys.add(code);
    };

    this.onKeyUpBound = (e: KeyboardEvent) => {
      this.pressedKeys.delete(e.code);
    };

    this.onBlurBound = () => {
      this.pressedKeys.clear();
      this.touchThrottle = 0;
      this.touchBrake = 0;
      this.touchSteer = 0;
      this.touchBoost = false;
      this.touchHighBeam = false;
    };

    window.addEventListener('keydown', this.onKeyDownBound, { passive: false });
    window.addEventListener('keyup', this.onKeyUpBound);
    window.addEventListener('blur', this.onBlurBound);
  }

  public setTouchThrottle(value: number): void {
    this.touchThrottle = Math.max(0, Math.min(1, value));
  }

  public setTouchBrake(value: number): void {
    this.touchBrake = Math.max(0, Math.min(1, value));
  }

  public setTouchSteer(value: number): void {
    this.touchSteer = Math.max(-1, Math.min(1, value));
  }

  public setTouchBoost(active: boolean): void {
    if (active && !this.touchBoost) {
      this.boostTapPending = true;
      this.callbacks.onLaunchPress?.();
    }
    this.touchBoost = active;
  }

  public triggerBoostTap(): void {
    this.boostTapPending = true;
    this.callbacks.onLaunchPress?.();
  }

  public triggerShiftUp(): void {
    this.shiftUpPending = true;
  }

  public triggerShiftDown(): void {
    this.shiftDownPending = true;
  }

  public triggerTapTng(): void {
    this.tapTngPending = true;
  }

  public setTouchHighBeam(active: boolean): void {
    if (active && !this.touchHighBeam) {
      this.highBeamPending = true;
    }
    this.touchHighBeam = active;
  }

  public triggerHighBeamTap(): void {
    this.highBeamPending = true;
  }

  public consumeSnapshot(): ControlSnapshot {
    const kbThrottle =
      this.pressedKeys.has('KeyW') || this.pressedKeys.has('ArrowUp') ? 1 : 0;
    const kbBrake =
      this.pressedKeys.has('KeyS') || this.pressedKeys.has('ArrowDown') ? 1 : 0;
    const kbLeft =
      this.pressedKeys.has('KeyA') || this.pressedKeys.has('ArrowLeft') ? 1 : 0;
    const kbRight =
      this.pressedKeys.has('KeyD') || this.pressedKeys.has('ArrowRight') ? 1 : 0;
    const kbSteer = kbRight - kbLeft;
    const kbBoost =
      this.pressedKeys.has('Space') ||
      this.pressedKeys.has('KeyB') ||
      this.pressedKeys.has('ShiftRight');
    const kbHighBeam =
      this.pressedKeys.has('KeyF') || this.pressedKeys.has('KeyH');

    const snapshot: ControlSnapshot = {
      throttle: Math.max(kbThrottle, this.touchThrottle),
      brake: Math.max(kbBrake, this.touchBrake),
      steer: kbSteer !== 0 ? kbSteer : this.touchSteer,
      boost: kbBoost || this.touchBoost,
      boostTapPressed: this.boostTapPending,
      shiftUpPressed: this.shiftUpPending,
      shiftDownPressed: this.shiftDownPending,
      tapTngPressed: this.tapTngPending,
      highBeam: kbHighBeam || this.touchHighBeam,
      highBeamPressed: this.highBeamPending,
    };

    this.boostTapPending = false;
    this.shiftUpPending = false;
    this.shiftDownPending = false;
    this.tapTngPending = false;
    this.highBeamPending = false;
    return snapshot;
  }

  public clearAll(): void {
    this.pressedKeys.clear();
    this.touchThrottle = 0;
    this.touchBrake = 0;
    this.touchSteer = 0;
    this.touchBoost = false;
    this.touchHighBeam = false;
    this.boostTapPending = false;
    this.shiftUpPending = false;
    this.shiftDownPending = false;
    this.tapTngPending = false;
    this.highBeamPending = false;
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.clearAll();
    window.removeEventListener('keydown', this.onKeyDownBound);
    window.removeEventListener('keyup', this.onKeyUpBound);
    window.removeEventListener('blur', this.onBlurBound);
  }
}
