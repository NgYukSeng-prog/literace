import * as THREE from 'three';

interface Puff {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  startScale: number;
}

/**
 * Fixed-capacity smoke / dust particle pool (zero per-frame allocations).
 */
export class TireSmokePool {
  public readonly group = new THREE.Group();
  private readonly sharedGeo: THREE.SphereGeometry;
  private readonly puffs: Puff[] = [];
  private cursor = 0;

  constructor(capacity = 36) {
    this.sharedGeo = new THREE.SphereGeometry(0.24, 7, 6);
    for (let i = 0; i < capacity; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xe2e8f0,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(this.sharedGeo, mat);
      mesh.visible = false;
      this.group.add(mesh);
      this.puffs.push({
        mesh,
        mat,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 0.7,
        startScale: 0.5,
      });
    }
  }

  public emit(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    colorHex = 0xe2e8f0,
    scale = 0.6
  ): void {
    const p = this.puffs[this.cursor];
    this.cursor = (this.cursor + 1) % this.puffs.length;
    p.mesh.position.set(x, y, z);
    p.mesh.scale.setScalar(scale);
    p.mesh.visible = true;
    p.mat.color.setHex(colorHex);
    p.mat.opacity = 0.52;
    p.vx = vx;
    p.vy = vy;
    p.vz = vz;
    p.life = 0.65;
    p.maxLife = 0.65;
    p.startScale = scale;
  }

  public update(dt: number): void {
    for (let i = 0; i < this.puffs.length; i++) {
      const p = this.puffs[i];
      if (p.life <= 0) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.mesh.visible = false;
        p.mat.opacity = 0;
        continue;
      }
      const progress = 1 - p.life / p.maxLife;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      const sc = p.startScale + progress * 1.9;
      p.mesh.scale.setScalar(sc);
      p.mat.opacity = (1 - progress) * 0.45;
    }
  }

  public dispose(): void {
    for (const p of this.puffs) {
      p.mat.dispose();
    }
    this.sharedGeo.dispose();
  }
}
