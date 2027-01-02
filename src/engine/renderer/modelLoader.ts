import * as THREE from 'three';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { CarSpec } from '../../types';
import {
  createContactShadowTexture,
  createHighBeamGradientTexture,
  createPlateTexture,
  type ProceduralCarHandle,
} from './carBuilder';
import { disposeObject3D } from './dispose';

export type GlbPaintMode = 'original' | 'custom';

export interface CustomGlbPreviewInfo {
  carId: string;
  customFileName: string | null;
  paintMode: GlbPaintMode;
  flipForward: boolean;
}

interface CustomPreviewRecord {
  blobUrl: string;
  fileName: string;
}

const missingGlbUrls = new Set<string>();
const templateCache = new Map<string, THREE.Group>();
const customPreviews = new Map<string, CustomPreviewRecord>();
const paintModeByCar = new Map<string, GlbPaintMode>();
const flipForwardByCar = new Map<string, boolean>();
let glbPreviewRevision = 0;

export function getGlbPreviewRevision(): number {
  return glbPreviewRevision;
}

export function getCarGlbPreviewInfo(carId: string): CustomGlbPreviewInfo {
  const custom = customPreviews.get(carId);
  return {
    carId,
    customFileName: custom?.fileName ?? null,
    paintMode: paintModeByCar.get(carId) ?? (custom ? 'original' : 'custom'),
    flipForward: flipForwardByCar.get(carId) ?? false,
  };
}

export function setCustomCarGlbPreview(carId: string, file: File): CustomGlbPreviewInfo {
  const existing = customPreviews.get(carId);
  if (existing) {
    templateCache.delete(existing.blobUrl);
    missingGlbUrls.delete(existing.blobUrl);
    if (typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
      URL.revokeObjectURL(existing.blobUrl);
    }
  }

  const blobUrl = URL.createObjectURL(file);
  customPreviews.set(carId, { blobUrl, fileName: file.name });
  if (!paintModeByCar.has(carId)) {
    paintModeByCar.set(carId, 'original');
  }
  glbPreviewRevision += 1;
  return getCarGlbPreviewInfo(carId);
}

export function clearCustomCarGlbPreview(carId: string): CustomGlbPreviewInfo {
  const existing = customPreviews.get(carId);
  if (existing) {
    templateCache.delete(existing.blobUrl);
    missingGlbUrls.delete(existing.blobUrl);
    if (typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
      URL.revokeObjectURL(existing.blobUrl);
    }
    customPreviews.delete(carId);
  }
  flipForwardByCar.delete(carId);
  glbPreviewRevision += 1;
  return getCarGlbPreviewInfo(carId);
}

export function setCarGlbPaintMode(carId: string, mode: GlbPaintMode): CustomGlbPreviewInfo {
  paintModeByCar.set(carId, mode);
  glbPreviewRevision += 1;
  return getCarGlbPreviewInfo(carId);
}

export function toggleCarGlbFlipForward(carId: string): CustomGlbPreviewInfo {
  const next = !(flipForwardByCar.get(carId) ?? false);
  flipForwardByCar.set(carId, next);
  glbPreviewRevision += 1;
  return getCarGlbPreviewInfo(carId);
}

export function getCarGlbUrl(car: CarSpec): string {
  const custom = customPreviews.get(car.id);
  if (custom) return custom.blobUrl;
  if (car.glbUrl) return car.glbUrl;
  const base = import.meta.env.BASE_URL ?? '/';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  return `${normalizedBase}models/${car.id}.glb`;
}

/**
 * Detects whether a loaded GLB mesh's front end faces -Z after longest-axis alignment
 * by inspecting named front/rear nodes (headlights/hood/grille vs taillights/exhaust/trunk).
 */
function detectShouldFlipZ(model: THREE.Object3D): boolean {
  model.updateMatrixWorld(true);
  const pos = new THREE.Vector3();
  let frontZSum = 0;
  let frontCount = 0;
  let rearZSum = 0;
  let rearCount = 0;

  model.traverse((node) => {
    const n = node.name.toLowerCase();
    if (!n) return;
    if (/headlight|headlamp|grille|bonnet|hood|bumper_f|front_bumper|splitter/.test(n)) {
      node.getWorldPosition(pos);
      frontZSum += pos.z;
      frontCount += 1;
    } else if (/taillight|taillamp|exhaust|muffler|trunk|boot|bumper_r|rear_bumper|spoiler|diffuser/.test(n)) {
      node.getWorldPosition(pos);
      rearZSum += pos.z;
      rearCount += 1;
    }
  });

  if (frontCount > 0 && rearCount > 0) {
    return frontZSum / frontCount < rearZSum / rearCount;
  }
  if (frontCount > 0) {
    return frontZSum / frontCount < -0.05;
  }
  if (rearCount > 0) {
    return rearZSum / rearCount > 0.05;
  }
  return false;
}

const EXCLUDE_PAINT_RE =
  /glass|window|windshield|windscreen|tire|tyre|rubber|wheel|rim|spoke|chrome|light|lamp|led|drl|grill|interior|seat|dash|steering|brake|disc|rotor|caliper|plate|badge|logo|mirror_glass|exhaust|underbody|shadow/i;
const BODY_PAINT_RE =
  /body|paint|carpaint|car_paint|exterior|shell|coat|chassis|fender|door|hood|bonnet|bumper|quarter|roof/i;

/**
 * Loads a drop-in 1:1 .glb 3D model from public/models/<carId>.glb or a live Garage
 * blob: preview URL. Auto-orients longest axis along +Z, scales to exact real-life
 * length in meters, grounds tires flush at y = 0, preserves PBR materials/textures
 * while boosting studio reflections, and supports Original GLB Paint vs Custom Paint.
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

  const isBlobOrData = url.startsWith('blob:') || url.startsWith('data:');

  let template = templateCache.get(url);
  if (!template) {
    if (!isBlobOrData) {
      // Fast HEAD probe so missing optional .glb assets in public/models/ never spam parse errors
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

  const info = getCarGlbPreviewInfo(car.id);
  const root = new THREE.Group();
  const pivot = new THREE.Group();
  const model = template.clone(true);
  pivot.add(model);

  // 1. Auto-scale longest horizontal axis to exact real-life Malaysian car length (meters)
  const rawBox = new THREE.Box3().setFromObject(model);
  const rawSize = new THREE.Vector3();
  rawBox.getSize(rawSize);

  const longestHoriz = Math.max(rawSize.x, rawSize.z, 0.001);
  const scale = car.visual.length / longestHoriz;
  model.scale.setScalar(scale);

  // 2. Smart auto-orientation: align longest horizontal axis with Z, then face front toward +Z
  let rotY = rawSize.x > rawSize.z ? Math.PI / 2 : 0;
  pivot.rotation.y = rotY;
  if (detectShouldFlipZ(pivot)) {
    rotY += Math.PI;
    pivot.rotation.y = rotY;
  }
  if (info.flipForward) {
    rotY += Math.PI;
    pivot.rotation.y = rotY;
  }

  // 3. Center X/Z and ground tires flush at y = 0
  pivot.updateMatrixWorld(true);
  const normBox = new THREE.Box3().setFromObject(pivot);
  const normCenter = new THREE.Vector3();
  normBox.getCenter(normCenter);
  pivot.position.set(-normCenter.x, -normBox.min.y, -normCenter.z);

  // 4. Preserve original PBR materials while boosting studio PMREM reflections & binding paint/wheels
  const wheels: THREE.Object3D[] = [];
  const namedPaintTargets: Array<{ mat: THREE.MeshStandardMaterial; originalColor: THREE.Color }> = [];
  const fallbackPaintTargets: Array<{ mat: THREE.MeshStandardMaterial; originalColor: THREE.Color }> = [];

  model.traverse((obj) => {
    if (/wheel|tire|tyre|rim/i.test(obj.name) && !wheels.some((w) => w === obj.parent)) {
      wheels.push(obj);
    }

    if (obj instanceof THREE.Mesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;

      const cloneMat = (m: THREE.Material): THREE.Material => {
        if (m instanceof THREE.MeshStandardMaterial) {
          const cloned = m.clone();
          cloned.envMapIntensity = Math.max(cloned.envMapIntensity ?? 1, 1.45);
          const tag = `${obj.name} ${cloned.name}`;
          if (!EXCLUDE_PAINT_RE.test(tag)) {
            if (BODY_PAINT_RE.test(tag)) {
              namedPaintTargets.push({ mat: cloned, originalColor: cloned.color.clone() });
            } else if (!cloned.transparent && !cloned.map && cloned.roughness < 0.55) {
              fallbackPaintTargets.push({ mat: cloned, originalColor: cloned.color.clone() });
            }
          }
          return cloned;
        }
        return m;
      };

      if (Array.isArray(obj.material)) {
        obj.material = obj.material.map(cloneMat);
      } else if (obj.material) {
        obj.material = cloneMat(obj.material);
      }
    }
  });

  const paintTargets =
    namedPaintTargets.length > 0 ? namedPaintTargets : fallbackPaintTargets.slice(0, 4);

  const primaryBodyMat =
    (paintTargets[0]?.mat as THREE.MeshPhysicalMaterial | undefined) ??
    new THREE.MeshPhysicalMaterial({
      color: paintHex,
      metalness: 0.65,
      roughness: 0.17,
      clearcoat: 1.0,
      envMapIntensity: 1.45,
    });

  const applyPaintHex = (hex: string) => {
    const mode = getCarGlbPreviewInfo(car.id).paintMode;
    for (const target of paintTargets) {
      if (mode === 'original') {
        target.mat.color.copy(target.originalColor);
      } else {
        target.mat.color.set(hex);
      }
    }
  };
  applyPaintHex(paintHex);

  root.add(pivot);

  // 5. Ground contact ambient occlusion shadow
  const shadowTex = createContactShadowTexture();
  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(car.visual.width * 1.34, car.visual.length * 1.18),
    new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.85,
    })
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.008;
  root.add(shadowPlane);

  // 6. Live Malaysian License Plates attached cleanly at front & rear bumper bounds
  const finalSize = new THREE.Vector3();
  normBox.getSize(finalSize);
  const halfLen = Math.max(car.visual.length * 0.5, finalSize.z * 0.5);

  let plateTex = createPlateTexture(plateText);
  const plateMat = new THREE.MeshBasicMaterial({ map: plateTex });
  const plateGeo = new THREE.PlaneGeometry(0.48, 0.118);

  const frontPlate = new THREE.Mesh(plateGeo, plateMat);
  frontPlate.position.set(0, Math.max(0.28, finalSize.y * 0.25), halfLen + 0.012);
  root.add(frontPlate);

  const rearPlate = new THREE.Mesh(plateGeo, plateMat);
  rearPlate.position.set(0, Math.max(0.42, finalSize.y * 0.38), -halfLen - 0.012);
  rearPlate.rotation.y = Math.PI;
  root.add(rearPlate);

  // Volumetric high-beam cones fanning forward (+Z) so custom .glb cars also flash cleanly
  const highBeamCones: THREE.Mesh[] = [];
  const highBeamTex = createHighBeamGradientTexture();
  const highBeamConeGeo = new THREE.CylinderGeometry(1.45, 0.12, 20, 16, 1, true);
  highBeamConeGeo.rotateX(Math.PI / 2);
  highBeamConeGeo.translate(0, 0, 10);
  const highBeamConeMat = new THREE.MeshBasicMaterial({
    map: highBeamTex,
    color: 0xe0f2fe,
    transparent: true,
    opacity: 0.72,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.FrontSide,
  });
  for (const side of [-1, 1]) {
    const cone = new THREE.Mesh(highBeamConeGeo, highBeamConeMat);
    cone.scale.set(1.0, 0.24, 1.0);
    cone.position.set(
      side * car.visual.width * 0.34,
      Math.max(0.55, finalSize.y * 0.42),
      halfLen + 0.04
    );
    cone.visible = false;
    root.add(cone);
    highBeamCones.push(cone);
  }

  return {
    group: root,
    wheels,
    bodyMaterial: primaryBodyMat,
    setPaint(hex: string) {
      applyPaintHex(hex);
    },
    setPlate(newPlate: string) {
      const nextTex = createPlateTexture(newPlate);
      plateMat.map = nextTex;
      plateMat.needsUpdate = true;
      plateTex.dispose();
      plateTex = nextTex;
    },
    setBraking() {
      // Preserves GLB tail materials cleanly
    },
    setHighBeam(active: boolean) {
      for (const cone of highBeamCones) {
        cone.visible = active;
      }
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
