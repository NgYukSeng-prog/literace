import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  computeLiveEvPowerKw,
  getEvDriveModeBadge,
} from '../components/MotorsportCluster';
import { CAR_BY_ID, CARS, getDefaultTuningForCar } from '../data/cars';
import { buildProceduralCar } from '../engine/renderer/carBuilder';
import {
  clearCustomCarGlbPreview,
  getCarGlbPreviewInfo,
  getCarGlbUrl,
  setCarGlbPaintMode,
  setCustomCarGlbPreview,
  toggleCarGlbFlipForward,
  tryLoadGlbCar,
} from '../engine/renderer/modelLoader';

describe('Drop-in GLB Model Loader & Live Garage Preview', () => {
  it('resolves model paths cleanly using relative/base URL convention', () => {
    const s70Rs = CAR_BY_ID['proton-s70-rs'];
    const url = getCarGlbUrl(s70Rs);
    expect(url).toContain('models/proton-s70-rs.glb');

    const custom = { ...s70Rs, glbUrl: 'https://cdn.example.com/s70.glb' };
    expect(getCarGlbUrl(custom)).toBe('https://cdn.example.com/s70.glb');
  });

  it('manages custom .glb blob previews, paint mode toggles, and 180-deg flip state', () => {
    const s70Rs = CAR_BY_ID['proton-s70-rs'];
    const fakeFile = new File([new Uint8Array([0x67, 0x6c, 0x54, 0x46])], 'proton-s70-scan.glb', {
      type: 'model/gltf-binary',
    });

    const preview = setCustomCarGlbPreview(s70Rs.id, fakeFile);
    expect(preview.customFileName).toBe('proton-s70-scan.glb');
    expect(preview.paintMode).toBe('original');
    expect(getCarGlbUrl(s70Rs)).toMatch(/^blob:/);

    const customTint = setCarGlbPaintMode(s70Rs.id, 'custom');
    expect(customTint.paintMode).toBe('custom');

    const flipped = toggleCarGlbFlipForward(s70Rs.id);
    expect(flipped.flipForward).toBe(true);

    const cleared = clearCustomCarGlbPreview(s70Rs.id);
    expect(cleared.customFileName).toBeNull();
    expect(cleared.flipForward).toBe(false);
    expect(getCarGlbPreviewInfo(s70Rs.id).customFileName).toBeNull();
    expect(getCarGlbUrl(s70Rs)).toContain('models/proton-s70-rs.glb');
  });

  it('falls back gracefully to null when running without a .glb asset or DOM fetch', async () => {
    const myvi = CAR_BY_ID['perodua-myvi-15'];
    const result = await tryLoadGlbCar(myvi, '#0ea5e9', 'J 8888');
    expect(result).toBeNull();
  });
});

describe('Sculpted 3D Car Geometry & Flush Wheel-Arch Architecture (All 42 Cars)', () => {
  it('builds every Malaysian car cleanly with 4 unobstructed flush alloy wheels and valid bounds', () => {
    for (const car of CARS) {
      const handle = buildProceduralCar(car, car.defaultColor, car.defaultPlate);
      expect(handle.wheels).toHaveLength(4);

      const box = new THREE.Box3().setFromObject(handle.group);
      const size = new THREE.Vector3();
      box.getSize(size);

      // Verify realistic automotive length/width/height envelope and grounded wheels (y ≈ 0)
      expect(size.z).toBeGreaterThan(car.visual.length * 0.9);
      expect(size.x).toBeGreaterThan(car.visual.width * 0.95);
      expect(size.y).toBeGreaterThan(car.visual.height * 0.85);
      expect(box.min.y).toBeGreaterThanOrEqual(-0.02);
      expect(box.min.y).toBeLessThanOrEqual(0.03);

      // Verify paint, plate, braking & rev visual updates run without error
      handle.setPaint('#ef4444');
      handle.setPlate('W 2026 A');
      handle.setBraking(true);
      handle.setRevVisuals(0.92, 1.0, 1.6, 0.85, false, true);
      handle.dispose();
    }
  });
});

describe('Motorsport Instrument Cluster Helpers', () => {
  it('computes EV traction power (+kW) and regenerative braking (-kW) accurately', () => {
    const seal = CAR_BY_ID['byd-seal-perf'];
    const ioniq5n = CAR_BY_ID['hyundai-ioniq-5-n'];

    const sealTuning = { ...getDefaultTuningForCar(seal), evMap: 'ludicrous' as const };
    const ioniqTuning = { ...getDefaultTuningForCar(ioniq5n), evMap: 'ludicrous' as const };

    expect(getEvDriveModeBadge(seal, sealTuning)).toBe('LUDICROUS');
    expect(getEvDriveModeBadge(ioniq5n, ioniqTuning)).toBe('N-GRIN');

    const accelKw = computeLiveEvPowerKw(25, 1.0, 0, 390, 'high', true);
    const regenKw = computeLiveEvPowerKw(25, 0, 0.5, 390, 'high', false);
    expect(accelKw).toBeGreaterThan(350);
    expect(regenKw).toBeLessThan(-80);
  });
});
