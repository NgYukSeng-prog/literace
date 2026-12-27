import * as THREE from 'three';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { CarSpec } from '../../types';
import { createContactShadowTexture, createPlateTexture, type ProceduralCarHandle } from './carBuilder';
import { disposeObject3D } from './dispose';

const missingGlbUrls = new Set<string>();
const templateCache = new Map<string, THREE.Group>();

export function getCarGlbUrl(car: CarSpec): string {
  if (car.glbUrl) return car.glbUrl;
  const base = import.meta.env.BASE_URL ?? '/';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  return `${normalizedBase}models/${car.id}.glb`;
}

/**
 * Attempts to load a drop-in 1:1 .glb 3D model from public/models/<carId>.glb.
 * Gracefully returns null (and caches the miss) if the file does not exist so
 * the sculpted procedural car builder runs with zero broken requests or blank cars.
 */
export async function tryLoadGlbCar(
  car: CarSpec,
  paintHex: string,
  plateText: string
): Promise<ProceduralCarHandle | null> {
  if (typeof window === 'undefined' || typeof fetch === 'undefined') {
    return null;
  }

  const url = getCarGlbUrl(car);
  if (missingGlbUrls.has(url)) return null;

  let template = templateCache.get(url);
  if (!template) {
    // Fast HEAD probe so missing optional .glb assets never spam loader parse errors
    try {
      const head = await fetch(url, { method: 'HEAD' });
      const contentType = head.headers.get('content-type') ?? '';
      if (!head.ok || contentType.includes('text/html')) {
        missingGlbUrls.add(url);
        return null;
      }
    } catch {
      missingGlbUrls.add(url);
      return null;
    }

    const loader = new GLTFLoader();
    const draco = new DRACOLoader();
    draco.setDecoderPath('https://www.gstatic.com/draco/versioned/decoders/1.5.7/');
    loader.setDRACOLoader(draco);

    try {
      const gltf = await loader.loadAsync(url);
      template = gltf.scene;
      templateCache.set(url, template);
    } catch {
      missingGlbUrls.add(url);
      return null;
    } finally {
      draco.dispose();
    }
  }

  const root = new THREE.Group();
  const model = template.clone(true);

  // Auto-normalize bounding box to car's exact real-life length in meters & ground tires at y = 0
  const box = new THREE.Box3().setFromObject(model);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  const longest = Math.max(size.x, size.z, 0.001);
  const scale = car.visual.length / longest;
  model.scale.setScalar(scale);

  // Orient longest horizontal axis along +Z
  if (size.x > size.z) {
    model.rotation.y = Math.PI / 2;
  }

  const normalizedBox = new THREE.Box3().setFromObject(model);
  const normalizedCenter = new THREE.Vector3();
  normalizedBox.getCenter(normalizedCenter);
  model.position.set(
    -normalizedCenter.x,
    -normalizedBox.min.y,
    -normalizedCenter.z
  );

  // Bind paint material candidates & spinning wheels + boost envMap reflections
  let bodyMaterial = new THREE.MeshPhysicalMaterial({
    color: paintHex,
    metalness: 0.65,
    roughness: 0.18,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    envMapIntensity: 1.4,
  });
  const wheels: THREE.Object3D[] = [];
  let capturedBodyMat = false;

  model.traverse((obj) => {
    if (/wheel|tire|rim/i.test(obj.name)) {
      wheels.push(obj);
    }
    if (obj instanceof THREE.Mesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      mats.forEach((m) => {
        if (m instanceof THREE.MeshStandardMaterial) {
          m.envMapIntensity = 1.35;
          if (!capturedBodyMat && /body|paint|carpaint|chassis/i.test(obj.name + m.name)) {
            const cloned = m.clone();
            cloned.color.set(paintHex);
            obj.material = cloned;
            bodyMaterial = cloned as THREE.MeshPhysicalMaterial;
            capturedBodyMat = true;
          }
        }
      });
    }
  });

  root.add(model);

  // Ground contact AO shadow
  const shadowTex = createContactShadowTexture();
  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(car.visual.width * 1.34, car.visual.length * 1.2),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.85 })
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.008;
  root.add(shadowPlane);

  // Attach live Malaysian license plates
  let plateTex = createPlateTexture(plateText);
  const plateMat = new THREE.MeshBasicMaterial({ map: plateTex });
  const plateGeo = new THREE.PlaneGeometry(0.5, 0.125);
  const frontPlate = new THREE.Mesh(plateGeo, plateMat);
  frontPlate.position.set(0, 0.42, car.visual.length * 0.505);
  root.add(frontPlate);
  const rearPlate = new THREE.Mesh(plateGeo, plateMat);
  rearPlate.position.set(0, 0.62, -car.visual.length * 0.505);
  rearPlate.rotation.y = Math.PI;
  root.add(rearPlate);

  return {
    group: root,
    wheels,
    bodyMaterial,
    setPaint(hex: string) {
      bodyMaterial.color.set(hex);
    },
    setPlate(newPlate: string) {
      const nextTex = createPlateTexture(newPlate);
      plateMat.map = nextTex;
      plateMat.needsUpdate = true;
      plateTex.dispose();
      plateTex = nextTex;
    },
    setBraking() {
      // Optional node hook for GLB brake emissives
    },
    setRevVisuals(rpmNorm, throttle, _boostBar, flameIntensity) {
      const shakeAmp = Math.max(0, throttle * rpmNorm * 0.005 + flameIntensity * 0.008);
      root.position.y = Math.sin(performance.now() * 0.12) * shakeAmp;
    },
    dispose() {
      disposeObject3D(root);
    },
  };
}
