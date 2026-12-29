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

interface Spark {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
}

const SPARK_COLORS = [0xfef08a, 0xfb923c, 0xffffff, 0xfacc15] as const;

/**
 * Fixed-capacity metallic impact spark streak pool (zero per-frame allocations).
 */
export class ImpactSparkPool {
  public readonly group = new THREE.Group();
  private readonly sharedGeo: THREE.BoxGeometry;
  private readonly sparks: Spark[] = [];
  private cursor = 0;

  constructor(capacity = 54) {
    this.sharedGeo = new THREE.BoxGeometry(0.05, 0.05, 0.34);
    for (let i = 0; i < capacity; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: SPARK_COLORS[i % SPARK_COLORS.length],
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(this.sharedGeo, mat);
      mesh.visible = false;
      this.group.add(mesh);
      this.sparks.push({
        mesh,
        mat,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 0.4,
      });
    }
  }

  public emitBurst(
    x: number,
    y: number,
    z: number,
    count = 14,
    dirX = 0,
    dirZ = -1
  ): void {
    for (let i = 0; i < count; i++) {
      const s = this.sparks[this.cursor];
      this.cursor = (this.cursor + 1) % this.sparks.length;

      s.mesh.position.set(x, y, z);
      s.vx = dirX * (5 + Math.random() * 6) + (Math.random() - 0.5) * 8;
      s.vy = 2.6 + Math.random() * 5.2;
      s.vz = dirZ * (4 + Math.random() * 7) + (Math.random() - 0.5) * 6;
      s.life = 0.24 + Math.random() * 0.24;
      s.maxLife = s.life;
      s.mat.color.setHex(SPARK_COLORS[Math.floor(Math.random() * SPARK_COLORS.length)]);
      s.mat.opacity = 1;
      s.mesh.visible = true;
      s.mesh.lookAt(x + s.vx, y + s.vy, z + s.vz);
    }
  }

  public update(dt: number): void {
    for (let i = 0; i < this.sparks.length; i++) {
      const s = this.sparks[i];
      if (s.life <= 0) continue;
      s.life -= dt;
      if (s.life <= 0) {
        s.mesh.visible = false;
        s.mat.opacity = 0;
        continue;
      }
      s.vy -= 14 * dt;
      s.mesh.position.x += s.vx * dt;
      s.mesh.position.y = Math.max(0.05, s.mesh.position.y + s.vy * dt);
      s.mesh.position.z += s.vz * dt;
      s.mesh.lookAt(
        s.mesh.position.x + s.vx,
        s.mesh.position.y + s.vy,
        s.mesh.position.z + s.vz
      );
      const frac = s.life / s.maxLife;
      s.mat.opacity = frac;
      s.mesh.scale.set(0.75, 0.75, 0.65 + frac * 1.1);
    }
  }

  public dispose(): void {
    for (const s of this.sparks) {
      s.mat.dispose();
    }
    this.sharedGeo.dispose();
  }
}
