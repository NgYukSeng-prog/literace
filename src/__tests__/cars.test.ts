import { describe, expect, it } from 'vitest';
import { CAR_BY_ID, CARS, getDefaultTuningForCar } from '../data/cars';
import type { BodyType } from '../types';

const ALL_BODY_TYPES: BodyType[] = [
  'kei',
  'hatchback',
  'sedan',
  'fastback',
  'suv',
  'mpv',
  'pickup',
];

describe('LiteRace 42-Car Malaysian Catalog', () => {
  it('contains exactly 42 cars with unique IDs', () => {
    expect(CARS).toHaveLength(42);
    const ids = new Set(CARS.map((c) => c.id));
    expect(ids.size).toBe(42);
  });

  it('matches the 15 / 15 / 12 category breakdown', () => {
    const national = CARS.filter((c) => c.group === 'national');
    const global = CARS.filter((c) => c.group === 'global_ice_hybrid');
    const ev = CARS.filter((c) => c.group === 'ev');

    expect(national).toHaveLength(15);
    expect(global).toHaveLength(15);
    expect(ev).toHaveLength(12);
    expect(ev.every((c) => c.powertrain === 'ev')).toBe(true);
  });

  it('represents all 7 procedural 3D body silhouettes', () => {
    const present = new Set(CARS.map((c) => c.bodyType));
    for (const bodyType of ALL_BODY_TYPES) {
      expect(present.has(bodyType)).toBe(true);
    }
  });

  it('has valid positive specs, hex colors, plates, and default tuning for all 42 cars', () => {
    for (const car of CARS) {
      expect(car.hp).toBeGreaterThan(0);
      expect(car.torqueNm).toBeGreaterThan(0);
      expect(car.weightKg).toBeGreaterThan(500);
      expect(car.stock0to100s).toBeGreaterThan(1.5);
      expect(car.dragCd).toBeGreaterThan(0.15);
      expect(car.frontalAreaM2).toBeGreaterThan(1.5);
      expect(car.defaultColor).toMatch(/^#[0-9a-fA-F]{6}$/);
      expect(car.defaultPlate.trim().length).toBeGreaterThanOrEqual(3);
      expect(car.visual.length).toBeGreaterThan(3);
      expect(car.visual.width).toBeGreaterThan(1.4);
      expect(car.visual.height).toBeGreaterThan(1.2);
      expect(car.visual.wheelbase).toBeGreaterThan(2);
      expect(car.visual.wheelRadius).toBeGreaterThan(0.2);

      if (car.powertrain === 'ev') {
        expect(car.motorKw).toBeGreaterThan(0);
        expect(car.displacementCc).toBe(0);
      } else {
        expect(car.displacementCc).toBeGreaterThan(500);
        expect(car.cylinders).toBeGreaterThanOrEqual(3);
      }

      const tuning = getDefaultTuningForCar(car);
      expect(tuning.boostBar).toBeGreaterThanOrEqual(0);
    }
  });

  it('preserves key Malaysian flagship car traits', () => {
    const s70Na = CAR_BY_ID['proton-s70-na'];
    const s70Rs = CAR_BY_ID['proton-s70-rs'];
    const emas5 = CAR_BY_ID['proton-emas-5'];
    const ioniq5n = CAR_BY_ID['hyundai-ioniq-5-n'];
    const hilux = CAR_BY_ID['toyota-hilux-grs'];

    expect(s70Na).toBeDefined();
    expect(s70Rs).toBeDefined();
    expect(s70Rs.hp).toBeGreaterThan(s70Na.hp);
    expect(s70Rs.torqueNm).toBeGreaterThan(s70Na.torqueNm);
    expect(s70Rs.stock0to100s).toBeLessThan(s70Na.stock0to100s);

    expect(emas5.powertrain).toBe('ev');
    expect(emas5.drivetrain).toBe('RWD');

    expect(ioniq5n.powertrain).toBe('ev');
    expect(ioniq5n.hasSimulatedEShift).toBe(true);

    expect(hilux.powertrain).toBe('diesel');
    expect(hilux.bodyType).toBe('pickup');
  });

  it('assigns authentic design signatures, wheel styles, and real-world proportions to all 42 cars', () => {
    for (const car of CARS) {
      expect(car.visual.designSignature).toBeTruthy();
      expect(car.visual.wheelStyle).toBeTruthy();
    }

    const kancil = CAR_BY_ID['perodua-kancil-660t'];
    const myvi = CAR_BY_ID['perodua-myvi-15'];
    const s70Rs = CAR_BY_ID['proton-s70-rs'];
    const hilux = CAR_BY_ID['toyota-hilux-grs'];
    const fl5 = CAR_BY_ID['honda-civic-fl5'];
    const almera = CAR_BY_ID['nissan-almera-10t'];
    const ioniq5n = CAR_BY_ID['hyundai-ioniq-5-n'];

    expect(kancil.visual.length).toBeLessThan(myvi.visual.length);
    expect(myvi.visual.length).toBeLessThan(s70Rs.visual.length);
    expect(s70Rs.visual.length).toBeLessThan(hilux.visual.length);
    expect(kancil.visual.hoodScoop).toBe(true);
    expect(almera.visual.floatingRoofC).toBe(true);
    expect(fl5.visual.tripleCenterExhaust).toBe(true);
    expect(ioniq5n.visual.designSignature).toBe('ev_ioniq_5n');
    expect(s70Rs.visual.roofColor).toBe('#0f172a');
  });
});
