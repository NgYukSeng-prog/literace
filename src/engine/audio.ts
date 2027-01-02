import type { CarSpec, SoundProfile } from '../types';

export interface EngineAudioUpdate {
  rpm: number;
  redlineRpm: number;
  throttle: number; // 0..1
  boostBar: number; // 0..2.4
  soundProfile: SoundProfile;
  car: CarSpec;
  displacementCc: number;
  wheelspin?: number; // 0..1 tire screech intensity
  boosting?: boolean; // triggers unmistakable turbo / EV surge audio swell
  muted?: boolean;
}

function makeSoftClipCurve(amount: number): Float32Array<ArrayBuffer> {
  const samples = 1024;
  const buffer = new ArrayBuffer(samples * 4);
  const curve = new Float32Array(buffer);
  const k = Math.max(0.5, amount);
  for (let i = 0; i < samples; i++) {
    const x = (i * 2) / samples - 1;
    curve[i] = Math.tanh(x * k) / Math.tanh(k);
  }
  return curve;
}

function createNoiseBuffer(ctx: AudioContext, seconds: number, pink: boolean): AudioBuffer {
  const length = Math.floor(ctx.sampleRate * seconds);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);

  if (!pink) {
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  // Paul Kellet pink noise filter for rich intake roar
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  let b3 = 0;
  let b4 = 0;
  let b5 = 0;
  let b6 = 0;
  for (let i = 0; i < length; i++) {
    const white = Math.random() * 2 - 1;
    b0 = 0.99886 * b0 + white * 0.0555179;
    b1 = 0.99332 * b1 + white * 0.0750759;
    b2 = 0.96900 * b2 + white * 0.1538520;
    b3 = 0.86650 * b3 + white * 0.3104856;
    b4 = 0.55000 * b4 + white * 0.5329522;
    b5 = -0.7616 * b5 - white * 0.0168980;
    data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.08;
    b6 = white * 0.115926;
  }
  return buffer;
}

/**
 * Multi-layer procedural Web Audio synthesizer for LiteRace.
 * iOS Safari / Android Chrome safe: unlocks on gesture, uses setTargetAtTime everywhere,
 * and cleans up oscillators/buffers cleanly on dispose().
 */
export class LiteRaceAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;

  // Core ICE / N-Active 4-oscillator harmonic stack
  private oscFund: OscillatorNode | null = null;
  private oscHarm2: OscillatorNode | null = null;
  private oscHarm3: OscillatorNode | null = null;
  private oscSub: OscillatorNode | null = null;
  private gFund: GainNode | null = null;
  private gHarm2: GainNode | null = null;
  private gHarm3: GainNode | null = null;
  private gSub: GainNode | null = null;

  // Filter + resonance + soft-clipping grit chain
  private engineFilter: BiquadFilterNode | null = null;
  private enginePeak: BiquadFilterNode | null = null;
  private engineShaper: WaveShaperNode | null = null;
  private engineGain: GainNode | null = null;

  // Diesel clatter LFO modulation
  private dieselLfo: OscillatorNode | null = null;
  private dieselLfoGain: GainNode | null = null;

  // Intake roar (pink noise)
  private intakeSrc: AudioBufferSourceNode | null = null;
  private intakeFilter: BiquadFilterNode | null = null;
  private intakeGain: GainNode | null = null;

  // Turbo spool whistle (white noise bandpass)
  private turboSrc: AudioBufferSourceNode | null = null;
  private turboFilter: BiquadFilterNode | null = null;
  private turboGain: GainNode | null = null;

  // EV dual-harmonic turbine layer
  private evOsc1: OscillatorNode | null = null;
  private evOsc2: OscillatorNode | null = null;
  private evFilter: BiquadFilterNode | null = null;
  private evGain: GainNode | null = null;

  // Tire screech layer (bandpass white noise)
  private screechSrc: AudioBufferSourceNode | null = null;
  private screechFilter: BiquadFilterNode | null = null;
  private screechGain: GainNode | null = null;

  // Reusable noise buffers for one-shot FX (pops & BOV flutter)
  private whiteNoiseBuf: AudioBuffer | null = null;
  private initialized = false;
  private disposed = false;

  public unlock(): void {
    if (this.disposed) return;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    try {
      if (!this.ctx) {
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => {});
      }
      if (!this.initialized) {
        this.buildGraph(this.ctx);
        this.initialized = true;
      }
    } catch {
      // Gracefully no-op on restricted audio environments
    }
  }

  private buildGraph(ctx: AudioContext): void {
    const masterGain = ctx.createGain();
    masterGain.gain.value = 0.0001;
    masterGain.connect(ctx.destination);
    this.masterGain = masterGain;

    // --- Core 4-Oscillator Harmonic Engine Stack ---
    const engineFilter = ctx.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 500;
    engineFilter.Q.value = 1.6;

    const enginePeak = ctx.createBiquadFilter();
    enginePeak.type = 'peaking';
    enginePeak.frequency.value = 260;
    enginePeak.Q.value = 2.4;
    enginePeak.gain.value = 6;

    const engineShaper = ctx.createWaveShaper();
    engineShaper.curve = makeSoftClipCurve(2.2);
    engineShaper.oversample = '2x';

    const engineGain = ctx.createGain();
    engineGain.gain.value = 0.0001;

    engineFilter.connect(enginePeak);
    enginePeak.connect(engineShaper);
    engineShaper.connect(engineGain);
    engineGain.connect(masterGain);

    this.engineFilter = engineFilter;
    this.enginePeak = enginePeak;
    this.engineShaper = engineShaper;
    this.engineGain = engineGain;

    const createLayerOsc = (type: OscillatorType, freq: number, detune: number, gainVal: number) => {
      const osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.value = freq;
      osc.detune.value = detune;
      const g = ctx.createGain();
      g.gain.value = gainVal;
      osc.connect(g);
      g.connect(engineFilter);
      osc.start();
      return { osc, g };
    };

    const lFund = createLayerOsc('sawtooth', 65, 0, 0.34);
    const lH2 = createLayerOsc('triangle', 130, 5, 0.24);
    const lH3 = createLayerOsc('sawtooth', 195, -6, 0.14);
    const lSub = createLayerOsc('sawtooth', 32.5, 2, 0.28);

    this.oscFund = lFund.osc;
    this.gFund = lFund.g;
    this.oscHarm2 = lH2.osc;
    this.gHarm2 = lH2.g;
    this.oscHarm3 = lH3.osc;
    this.gHarm3 = lH3.g;
    this.oscSub = lSub.osc;
    this.gSub = lSub.g;

    // Diesel subtle rhythmic clatter modulation
    const dieselLfo = ctx.createOscillator();
    dieselLfo.type = 'square';
    dieselLfo.frequency.value = 22;
    const dieselLfoGain = ctx.createGain();
    dieselLfoGain.gain.value = 0;
    dieselLfo.connect(dieselLfoGain);
    dieselLfoGain.connect(engineGain.gain);
    dieselLfo.start();
    this.dieselLfo = dieselLfo;
    this.dieselLfoGain = dieselLfoGain;

    // --- Noise Buffers ---
    const pinkBuf = createNoiseBuffer(ctx, 2.5, true);
    const whiteBuf = createNoiseBuffer(ctx, 2.0, false);
    this.whiteNoiseBuf = whiteBuf;

    // --- Intake Roar Layer (pink noise) ---
    const intakeSrc = ctx.createBufferSource();
    intakeSrc.buffer = pinkBuf;
    intakeSrc.loop = true;
    const intakeFilter = ctx.createBiquadFilter();
    intakeFilter.type = 'bandpass';
    intakeFilter.frequency.value = 720;
    intakeFilter.Q.value = 1.4;
    const intakeGain = ctx.createGain();
    intakeGain.gain.value = 0.0001;
    intakeSrc.connect(intakeFilter);
    intakeFilter.connect(intakeGain);
    intakeGain.connect(masterGain);
    intakeSrc.start();
    this.intakeSrc = intakeSrc;
    this.intakeFilter = intakeFilter;
    this.intakeGain = intakeGain;

    // --- Turbo Spool Whistle Layer (white noise high-Q bandpass) ---
    const turboSrc = ctx.createBufferSource();
    turboSrc.buffer = whiteBuf;
    turboSrc.loop = true;
    const turboFilter = ctx.createBiquadFilter();
    turboFilter.type = 'bandpass';
    turboFilter.frequency.value = 2600;
    turboFilter.Q.value = 14;
    const turboGain = ctx.createGain();
    turboGain.gain.value = 0.0001;
    turboSrc.connect(turboFilter);
    turboFilter.connect(turboGain);
    turboGain.connect(masterGain);
    turboSrc.start();
    this.turboSrc = turboSrc;
    this.turboFilter = turboFilter;
    this.turboGain = turboGain;

    // --- EV Dual-Harmonic Turbine Layer ---
    const evFilter = ctx.createBiquadFilter();
    evFilter.type = 'bandpass';
    evFilter.frequency.value = 600;
    evFilter.Q.value = 2.0;
    const evGain = ctx.createGain();
    evGain.gain.value = 0.0001;
    evFilter.connect(evGain);
    evGain.connect(masterGain);

    const evOsc1 = ctx.createOscillator();
    evOsc1.type = 'sine';
    evOsc1.frequency.value = 220;
    const evOsc2 = ctx.createOscillator();
    evOsc2.type = 'triangle';
    evOsc2.frequency.value = 440;
    const evSubGain = ctx.createGain();
    evSubGain.gain.value = 0.35;
    evOsc1.connect(evFilter);
    evOsc2.connect(evSubGain);
    evSubGain.connect(evFilter);
    evOsc1.start();
    evOsc2.start();
    this.evOsc1 = evOsc1;
    this.evOsc2 = evOsc2;
    this.evFilter = evFilter;
    this.evGain = evGain;

    // --- Tire Screech Layer ---
    const screechSrc = ctx.createBufferSource();
    screechSrc.buffer = whiteBuf;
    screechSrc.loop = true;
    const screechFilter = ctx.createBiquadFilter();
    screechFilter.type = 'bandpass';
    screechFilter.frequency.value = 1480;
    screechFilter.Q.value = 5.5;
    const screechGain = ctx.createGain();
    screechGain.gain.value = 0.0001;
    screechSrc.connect(screechFilter);
    screechFilter.connect(screechGain);
    screechGain.connect(masterGain);
    screechSrc.start();
    this.screechSrc = screechSrc;
    this.screechFilter = screechFilter;
    this.screechGain = screechGain;
  }

  public update(u: EngineAudioUpdate): void {
    if (!this.ctx || !this.initialized || this.disposed) return;
    if (this.ctx.state !== 'running') return;

    const now = this.ctx.currentTime;
    const masterTarget = u.muted ? 0.0001 : 0.42;
    this.masterGain?.gain.setTargetAtTime(masterTarget, now, 0.04);

    if (u.muted) return;

    const rpmNorm = Math.max(0, Math.min(1.05, u.rpm / Math.max(1000, u.redlineRpm)));
    const throttle = Math.max(0, Math.min(1, u.throttle));
    const profile = u.soundProfile;
    const isEv = u.car.powertrain === 'ev';
    const boostSwell = u.boosting ? 1.38 : 1.0;

    // Tire screech layer runs for both EV and ICE whenever wheelspin exceeds 0.12
    const spin = Math.max(0, Math.min(1, u.wheelspin ?? 0));
    if (spin > 0.12) {
      this.screechFilter?.frequency.setTargetAtTime(1320 + spin * 520, now, 0.04);
      this.screechGain?.gain.setTargetAtTime(Math.min(0.16, (spin - 0.1) * 0.18), now, 0.04);
    } else {
      this.screechGain?.gain.setTargetAtTime(0.0001, now, 0.06);
    }

    // EV Turbine Layer
    if (isEv && profile !== 'n_active_exhaust') {
      this.engineGain?.gain.setTargetAtTime(0.0001, now, 0.05);
      this.dieselLfoGain?.gain.setTargetAtTime(0, now, 0.04);
      this.turboGain?.gain.setTargetAtTime(0.0001, now, 0.05);

      const isHyper = profile === 'hyper_ev_turbine';
      const baseEvFreq = (isHyper ? 180 : 120) + rpmNorm * (isHyper ? 920 : 460);
      this.evOsc1?.frequency.setTargetAtTime(baseEvFreq, now, 0.035);
      this.evOsc2?.frequency.setTargetAtTime(baseEvFreq * (isHyper ? 1.5 : 2.0), now, 0.035);
      this.evFilter?.frequency.setTargetAtTime(baseEvFreq * 1.35, now, 0.04);

      const evVol =
        ((isHyper ? 0.095 : 0.025) + throttle * (isHyper ? 0.14 : 0.045) + rpmNorm * (isHyper ? 0.08 : 0.02)) *
        (u.boosting ? 1.48 : 1.0);
      this.evGain?.gain.setTargetAtTime(evVol, now, 0.05);

      // Subtle tire/air rush on EV (dramatic warp rush when boosting)
      this.intakeFilter?.frequency.setTargetAtTime(550 + rpmNorm * 1400 + (u.boosting ? 900 : 0), now, 0.05);
      this.intakeGain?.gain.setTargetAtTime(rpmNorm * (isHyper ? 0.08 : 0.035) + (u.boosting ? 0.11 : 0), now, 0.05);
      return;
    }

    // Core Combustion / N-Active Harmonic Stack
    const cc = isEv ? 2000 : Math.max(660, u.displacementCc);
    const cylFactor = isEv ? 1.0 : u.car.cylinders <= 3 ? 0.78 : u.car.cylinders === 4 ? 1.0 : 1.35;
    // Larger CC -> deeper pitch; smaller CC / 3-cyl -> zippier pitch
    const pitchScale = Math.pow(1500 / cc, 0.26) * (profile === 'deep_v6_boxer' ? 0.76 : 1.0);
    const f0 = Math.max(28, (u.rpm / 60) * cylFactor * pitchScale * 1.25);

    this.oscFund?.frequency.setTargetAtTime(f0, now, 0.025);
    this.oscHarm2?.frequency.setTargetAtTime(f0 * 2.0, now, 0.025);
    this.oscHarm3?.frequency.setTargetAtTime(
      f0 * (profile === 'deep_v6_boxer' ? 1.5 : 3.0),
      now,
      0.025
    );
    this.oscSub?.frequency.setTargetAtTime(f0 * 0.5, now, 0.025);

    // Harmonic mix tailored to each Sound Profile
    let wFund = 0.34;
    let wH2 = 0.22;
    let wH3 = 0.14;
    let wSub = 0.22;
    let cutoffBase = 480;
    let cutoffRange = 1750;
    let peakFreq = 280;
    let peakGain = 5;
    let engineVol = 0.14 + throttle * 0.22 + rpmNorm * 0.1;

    switch (profile) {
      case 'vtec_screamer': {
        const vtecOn = u.rpm >= 5500;
        wFund = vtecOn ? 0.32 : 0.34;
        wH2 = vtecOn ? 0.38 : 0.22;
        wH3 = vtecOn ? 0.34 : 0.12;
        wSub = vtecOn ? 0.14 : 0.2;
        cutoffBase = vtecOn ? 1100 : 520;
        cutoffRange = vtecOn ? 3200 : 1650;
        peakFreq = vtecOn ? 1350 : 380;
        peakGain = vtecOn ? 10 : 5;
        engineVol = 0.14 + throttle * (vtecOn ? 0.32 : 0.22) + rpmNorm * 0.14;
        break;
      }
      case 'straight_pipe': {
        wFund = 0.42;
        wH2 = 0.3;
        wH3 = 0.32;
        wSub = 0.32;
        cutoffBase = 860;
        cutoffRange = 3000;
        peakFreq = 780;
        peakGain = 9;
        engineVol = 0.2 + throttle * 0.3 + rpmNorm * 0.14;
        break;
      }
      case 'big_turbo_flutter': {
        wFund = 0.36;
        wH2 = 0.24;
        wH3 = 0.18;
        wSub = 0.3;
        cutoffBase = 580;
        cutoffRange = 2200;
        peakFreq = 420;
        peakGain = 7;
        engineVol = 0.16 + throttle * 0.25 + rpmNorm * 0.11;
        break;
      }
      case 'deep_v6_boxer': {
        wFund = 0.4;
        wH2 = 0.24;
        wH3 = 0.18;
        wSub = 0.46;
        cutoffBase = 360;
        cutoffRange = 1300;
        peakFreq = 160;
        peakGain = 11;
        engineVol = 0.2 + throttle * 0.26 + rpmNorm * 0.1;
        break;
      }
      case 'turbodiesel_spool': {
        wFund = 0.38;
        wH2 = 0.18;
        wH3 = 0.14;
        wSub = 0.42;
        cutoffBase = 340;
        cutoffRange = 1100;
        peakFreq = 220;
        peakGain = 8;
        engineVol = 0.18 + throttle * 0.22 + rpmNorm * 0.08;
        break;
      }
      case 'n_active_exhaust': {
        wFund = 0.38;
        wH2 = 0.32;
        wH3 = 0.26;
        wSub = 0.3;
        cutoffBase = 760;
        cutoffRange = 2700;
        peakFreq = 640;
        peakGain = 8;
        engineVol = 0.18 + throttle * 0.28 + rpmNorm * 0.14;
        break;
      }
      case 'stock_oem':
      default:
        break;
    }

    this.gFund?.gain.setTargetAtTime(wFund, now, 0.04);
    this.gHarm2?.gain.setTargetAtTime(wH2, now, 0.04);
    this.gHarm3?.gain.setTargetAtTime(wH3, now, 0.04);
    this.gSub?.gain.setTargetAtTime(wSub, now, 0.04);

    // Filter opens smoothly with throttle load & RPM
    const filterFreq = Math.min(4800, cutoffBase + (throttle * 0.6 + rpmNorm * 0.4) * cutoffRange);
    this.engineFilter?.frequency.setTargetAtTime(Math.min(5400, filterFreq * (u.boosting ? 1.3 : 1.0)), now, 0.035);
    this.enginePeak?.frequency.setTargetAtTime(peakFreq + rpmNorm * 240, now, 0.04);
    this.enginePeak?.gain.setTargetAtTime(peakGain, now, 0.04);
    this.engineGain?.gain.setTargetAtTime(Math.min(0.65, engineVol * boostSwell), now, 0.035);

    // Diesel rhythmic clatter LFO
    if (profile === 'turbodiesel_spool') {
      this.dieselLfo?.frequency.setTargetAtTime(16 + rpmNorm * 38, now, 0.04);
      this.dieselLfoGain?.gain.setTargetAtTime(0.055 * (1 - rpmNorm * 0.4), now, 0.04);
    } else {
      this.dieselLfoGain?.gain.setTargetAtTime(0, now, 0.04);
    }

    // Subtle futuristic EV whine blended underneath N-Active Exhaust
    if (isEv && profile === 'n_active_exhaust') {
      const evFreq = 260 + rpmNorm * 720;
      this.evOsc1?.frequency.setTargetAtTime(evFreq, now, 0.04);
      this.evOsc2?.frequency.setTargetAtTime(evFreq * 1.5, now, 0.04);
      this.evGain?.gain.setTargetAtTime(0.04 + throttle * 0.055, now, 0.05);
    } else {
      this.evGain?.gain.setTargetAtTime(0.0001, now, 0.05);
    }

    // Intake roar layer (pink noise)
    const vtecBoost = profile === 'vtec_screamer' && u.rpm >= 5500 ? 2.1 : 1.0;
    this.intakeFilter?.frequency.setTargetAtTime(
      520 + rpmNorm * 1650 + (vtecBoost > 1 ? 700 : 0),
      now,
      0.04
    );
    const intakeLevel = throttle * (0.06 + rpmNorm * 0.14) * vtecBoost;
    this.intakeGain?.gain.setTargetAtTime(intakeLevel, now, 0.04);

    // Turbo spool whistle layer
    const showTurboWhistle =
      u.boostBar > 0.04 ||
      Boolean(u.boosting) ||
      profile === 'big_turbo_flutter' ||
      profile === 'turbodiesel_spool';
    if (showTurboWhistle) {
      const boostNorm = Math.min(1.25, u.boostBar / 1.8 + (u.boosting ? 0.45 : 0));
      const whistleBoost =
        profile === 'big_turbo_flutter' ? 1.8 : profile === 'turbodiesel_spool' ? 1.45 : 0.9;
      this.turboFilter?.frequency.setTargetAtTime(1900 + boostNorm * 3600 + rpmNorm * 700, now, 0.04);
      this.turboGain?.gain.setTargetAtTime(boostNorm * 0.14 * whistleBoost, now, 0.04);
    } else {
      this.turboGain?.gain.setTargetAtTime(0.0001, now, 0.05);
    }
  }

  public triggerBackfirePop(intensity = 0.8): void {
    if (!this.ctx || !this.masterGain || !this.whiteNoiseBuf || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const vol = Math.min(0.65, Math.max(0.1, intensity * 0.55));

    // Punchy low-mid boom
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    const startFreq = 135 + Math.random() * 55;
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(36, now + 0.085);

    const oscGain = this.ctx.createGain();
    oscGain.gain.setValueAtTime(vol, now);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    osc.connect(oscGain);
    oscGain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.12);

    // Exhaust crackle burst
    const src = this.ctx.createBufferSource();
    src.buffer = this.whiteNoiseBuf;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 620 + Math.random() * 900;
    bp.Q.value = 1.6;
    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(vol * 0.9, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.095);
    src.connect(bp);
    bp.connect(nGain);
    nGain.connect(this.masterGain);
    src.start(now, Math.random() * 0.8, 0.11);
  }

  public triggerBov(intensity = 0.8, flutter = false): void {
    if (!this.ctx || !this.masterGain || !this.whiteNoiseBuf || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const vol = Math.min(0.45, Math.max(0.08, intensity * 0.34));

    if (flutter) {
      // Rhythmic "stu-tu-tu-tu" compressor surge flutter
      const pulses = 5;
      for (let i = 0; i < pulses; i++) {
        const t = now + i * 0.072;
        const pVol = vol * Math.pow(0.72, i);
        const src = this.ctx.createBufferSource();
        src.buffer = this.whiteNoiseBuf;
        const bp = this.ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(2200 - i * 160, t);
        bp.Q.value = 6.5;
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(pVol, t + 0.012);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.068);
        src.connect(bp);
        bp.connect(g);
        g.connect(this.masterGain);
        src.start(t, Math.random() * 0.7, 0.08);
      }
      return;
    }

    // Smooth "psshhh" blow-off valve release
    const src = this.ctx.createBufferSource();
    src.buffer = this.whiteNoiseBuf;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(2400, now);
    hp.frequency.exponentialRampToValueAtTime(1100, now + 0.28);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(vol * 0.85, now + 0.02);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
    src.connect(hp);
    hp.connect(g);
    g.connect(this.masterGain);
    src.start(now, Math.random() * 0.6, 0.34);
  }

  public playTngBeep(): void {
    if (!this.ctx || !this.masterGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(2480, now);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.28, now + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.15);
  }

  public playDragLight(isGreen: boolean): void {
    if (!this.ctx || !this.masterGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(isGreen ? 1046 : 523, now);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.18, now + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, now + (isGreen ? 0.32 : 0.14));
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + (isGreen ? 0.34 : 0.15));
  }

  public playRedLightFoul(): void {
    if (!this.ctx || !this.masterGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    for (let i = 0; i < 2; i++) {
      const t = now + i * 0.14;
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(155, t);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.24, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.12);
    }
  }

  public playAesFlash(): void {
    if (!this.ctx || !this.masterGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1920, now);
    osc.frequency.exponentialRampToValueAtTime(3200, now + 0.055);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.22, now + 0.008);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  public playImpactThud(): void {
    if (!this.ctx || !this.masterGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(120, now);
    osc.frequency.exponentialRampToValueAtTime(32, now + 0.16);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.45, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.2);
  }

  public playScrapeSparks(): void {
    if (!this.ctx || !this.masterGain || this.ctx.state !== 'running' || !this.whiteNoiseBuf) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.whiteNoiseBuf;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(3400, now);
    filter.frequency.exponentialRampToValueAtTime(1900, now + 0.14);
    filter.Q.setValueAtTime(2.8, now);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.24, now + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.15);

    src.connect(filter);
    filter.connect(g);
    g.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.16);
  }

  public playHighBeamClick(): void {
    if (!this.ctx || !this.masterGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(1850, now);
    osc.frequency.exponentialRampToValueAtTime(920, now + 0.016);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.11, now + 0.003);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.035);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.04);

    // Subtle second relay click
    const osc2 = this.ctx.createOscillator();
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(1420, now + 0.02);
    osc2.frequency.exponentialRampToValueAtTime(760, now + 0.034);
    const g2 = this.ctx.createGain();
    g2.gain.setValueAtTime(0.001, now + 0.02);
    g2.gain.linearRampToValueAtTime(0.075, now + 0.023);
    g2.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
    osc2.connect(g2);
    g2.connect(this.masterGain);
    osc2.start(now + 0.02);
    osc2.stop(now + 0.05);
  }

  public silence(): void {
    if (!this.ctx || !this.masterGain || this.disposed) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(0.0001, now, 0.03);
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    const nodes: Array<AudioScheduledSourceNode | null> = [
      this.oscFund,
      this.oscHarm2,
      this.oscHarm3,
      this.oscSub,
      this.dieselLfo,
      this.intakeSrc,
      this.turboSrc,
      this.evOsc1,
      this.evOsc2,
      this.screechSrc,
    ];
    for (const node of nodes) {
      try {
        node?.stop();
        node?.disconnect();
      } catch {
        // Ignore already-stopped nodes
      }
    }
    this.engineFilter?.disconnect();
    this.enginePeak?.disconnect();
    this.engineShaper?.disconnect();
    this.engineGain?.disconnect();
    this.dieselLfoGain?.disconnect();
    this.intakeFilter?.disconnect();
    this.intakeGain?.disconnect();
    this.turboFilter?.disconnect();
    this.turboGain?.disconnect();
    this.evFilter?.disconnect();
    this.evGain?.disconnect();
    this.screechFilter?.disconnect();
    this.screechGain?.disconnect();
    this.masterGain?.disconnect();
    if (this.ctx) {
      const ctx = this.ctx;
      this.ctx = null;
      if (ctx.state !== 'closed') {
        try {
          void ctx.close().catch(() => {});
        } catch {
          // Ignore already-closed AudioContext on React StrictMode double-unmount
        }
      }
    }
    this.initialized = false;
  }
}
