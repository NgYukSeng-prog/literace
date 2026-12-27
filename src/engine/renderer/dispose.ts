import * as THREE from 'three';

const TEXTURE_KEYS = [
  'map',
  'alphaMap',
  'aoMap',
  'bumpMap',
  'displacementMap',
  'emissiveMap',
  'envMap',
  'lightMap',
  'metalnessMap',
  'normalMap',
  'roughnessMap',
] as const;

export function disposeMaterial(material: THREE.Material): void {
  const matRecord = material as unknown as Record<string, unknown>;
  for (const key of TEXTURE_KEYS) {
    const value = matRecord[key];
    if (value instanceof THREE.Texture) {
      value.dispose();
    }
  }
  material.dispose();
}

export function disposeObject3D(root: THREE.Object3D): void {
  const disposedGeometries = new Set<THREE.BufferGeometry>();
  const disposedMaterials = new Set<THREE.Material>();

  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh || obj instanceof THREE.Line || obj instanceof THREE.Points) {
      if (obj.geometry && !disposedGeometries.has(obj.geometry)) {
        disposedGeometries.add(obj.geometry);
        obj.geometry.dispose();
      }
      const mat = obj.material;
      if (Array.isArray(mat)) {
        for (const m of mat) {
          if (m && !disposedMaterials.has(m)) {
            disposedMaterials.add(m);
            disposeMaterial(m);
          }
        }
      } else if (mat && !disposedMaterials.has(mat)) {
        disposedMaterials.add(mat);
        disposeMaterial(mat);
      }
    }
  });
}
