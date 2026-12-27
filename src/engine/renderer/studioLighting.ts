import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { TimeOfDay } from '../../types';

export interface StudioEnvHandle {
  setTimeOfDay: (tod: TimeOfDay) => void;
  dispose: () => void;
}

const ENV_INTENSITY: Record<TimeOfDay, number> = {
  day: 1.0,
  sunset: 0.86,
  night: 0.72,
};

/**
 * Generates crisp real-time studio reflections across clearcoat paint,
 * automotive glass, chrome trim, and alloy wheels using PMREMGenerator + RoomEnvironment.
 * Disposes RoomEnvironment, WebGLRenderTarget, and PMREMGenerator strictly on unmount.
 */
export function setupStudioEnvironment(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  timeOfDay: TimeOfDay
): StudioEnvHandle {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const roomEnv = new RoomEnvironment();
  const envRT = pmrem.fromScene(roomEnv, 0.04);

  scene.environment = envRT.texture;
  scene.environmentIntensity = ENV_INTENSITY[timeOfDay];

  let disposed = false;
  return {
    setTimeOfDay(tod: TimeOfDay) {
      if (disposed) return;
      scene.environmentIntensity = ENV_INTENSITY[tod];
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      if (scene.environment === envRT.texture) {
        scene.environment = null;
      }
      roomEnv.dispose();
      envRT.dispose();
      pmrem.dispose();
    },
  };
}
