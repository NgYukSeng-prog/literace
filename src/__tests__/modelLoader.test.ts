import { describe, expect, it } from 'vitest';
import { CAR_BY_ID } from '../data/cars';
import { getCarGlbUrl, tryLoadGlbCar } from '../engine/renderer/modelLoader';

describe('Drop-in GLB Model Loader', () => {
  it('resolves model paths cleanly using relative/base URL convention', () => {
    const s70Rs = CAR_BY_ID['proton-s70-rs'];
    const url = getCarGlbUrl(s70Rs);
    expect(url).toContain('models/proton-s70-rs.glb');

    const custom = { ...s70Rs, glbUrl: 'https://cdn.example.com/s70.glb' };
    expect(getCarGlbUrl(custom)).toBe('https://cdn.example.com/s70.glb');
  });

  it('falls back gracefully to null when running without a .glb asset or DOM fetch', async () => {
    const myvi = CAR_BY_ID['perodua-myvi-15'];
    const result = await tryLoadGlbCar(myvi, '#0ea5e9', 'J 8888');
    expect(result).toBeNull();
  });
});
