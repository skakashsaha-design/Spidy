import * as THREE from 'three';

const _dir = new THREE.Vector3();
const _right = new THREE.Vector3();
const _up = new THREE.Vector3();
const _pt = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _yAxis = new THREE.Vector3(0, 1, 0);

const SWING_SEGS = 8;
const RADIAL_SIDES = 5;

/**
 * Procedural 3D tapered web strand renderer for swinging, web-shooting,
 * web-pulling, web-boom starbursts, and web-bind enemy wraps.
 * Zero spheres/balls — pure geometric silk strands & radial filament rings.
 */
export class SwingStrandRenderer {
  public readonly group = new THREE.Group();
  private readonly strandMesh: THREE.Mesh;
  private readonly strandGeo: THREE.BufferGeometry;
  private readonly anchorDecal: THREE.Group;
  private readonly muzzleRing: THREE.Mesh;

  private extension = 0;
  private active = false;
  private releaseFade = 0;
  private lastAnchor = new THREE.Vector3();
  private lastOrigin = new THREE.Vector3();

  constructor(scene: THREE.Scene) {
    // Dynamic multi-ring tube updated in-place (zero allocations per frame)
    const vertCount = (SWING_SEGS + 1) * RADIAL_SIDES;
    const positions = new Float32Array(vertCount * 3);
    const indices: number[] = [];
    for (let s = 0; s < SWING_SEGS; s++) {
      for (let r = 0; r < RADIAL_SIDES; r++) {
        const nextR = (r + 1) % RADIAL_SIDES;
        const a = s * RADIAL_SIDES + r;
        const b = s * RADIAL_SIDES + nextR;
        const c = (s + 1) * RADIAL_SIDES + r;
        const d = (s + 1) * RADIAL_SIDES + nextR;
        indices.push(a, c, b, b, c, d);
      }
    }
    this.strandGeo = new THREE.BufferGeometry();
    this.strandGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.strandGeo.setIndex(indices);

    const strandMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      emissive: 0xbae6fd,
      emissiveIntensity: 0.48,
      roughness: 0.3,
      metalness: 0.15,
    });
    this.strandMesh = new THREE.Mesh(this.strandGeo, strandMat);
    this.strandMesh.frustumCulled = false;
    this.group.add(this.strandMesh);

    // Anchor web-star decal (crossed radial silk filaments + ring, NO spheres)
    this.anchorDecal = new THREE.Group();
    const decalMat = new THREE.MeshBasicMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
    });
    const outerRing = new THREE.Mesh(new THREE.RingGeometry(0.18, 0.34, 8), decalMat);
    this.anchorDecal.add(outerRing);
    for (let i = 0; i < 4; i++) {
      const spoke = new THREE.Mesh(new THREE.PlaneGeometry(0.06, 0.95), decalMat);
      spoke.rotation.z = (i * Math.PI) / 4;
      this.anchorDecal.add(spoke);
    }
    this.group.add(this.anchorDecal);

    // Wrist muzzle silk ring
    this.muzzleRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.13, 0.025, 5, 10),
      new THREE.MeshBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.85 }),
    );
    this.group.add(this.muzzleRing);

    this.group.visible = false;
    scene.add(this.group);
  }

  public startSwing(origin: THREE.Vector3, anchor: THREE.Vector3): void {
    this.active = true;
    this.extension = 0.08;
    this.releaseFade = 1;
    this.lastOrigin.copy(origin);
    this.lastAnchor.copy(anchor);
    this.group.visible = true;
  }

  public endSwing(): void {
    this.active = false;
  }

  public update(
    dt: number,
    origin: THREE.Vector3,
    anchor: THREE.Vector3,
    time: number,
  ): void {
    if (this.active) {
      this.extension = Math.min(1, this.extension + dt * 9.5);
      this.releaseFade = 1;
      this.lastOrigin.copy(origin);
      this.lastAnchor.copy(anchor);
    } else if (this.releaseFade > 0) {
      this.releaseFade = Math.max(0, this.releaseFade - dt * 5.2);
      this.extension = Math.max(0, this.extension - dt * 4.5);
    }

    if (this.releaseFade <= 0.01) {
      this.group.visible = false;
      return;
    }

    this.group.visible = true;
    const endX = THREE.MathUtils.lerp(this.lastOrigin.x, this.lastAnchor.x, this.extension);
    const endY = THREE.MathUtils.lerp(this.lastOrigin.y, this.lastAnchor.y, this.extension);
    const endZ = THREE.MathUtils.lerp(this.lastOrigin.z, this.lastAnchor.z, this.extension);

    _dir.set(endX - this.lastOrigin.x, endY - this.lastOrigin.y, endZ - this.lastOrigin.z);
    const len = Math.max(0.05, _dir.length());
    _dir.multiplyScalar(1 / len);

    // Orthonormal frame around strand
    _up.set(0, 1, 0);
    if (Math.abs(_dir.y) > 0.94) _up.set(1, 0, 0);
    _right.crossVectors(_dir, _up).normalize();
    _up.crossVectors(_right, _dir).normalize();

    const posAttr = this.strandGeo.attributes.position as THREE.BufferAttribute;
    // Whip slack during initial extension, snapping taut at full latch
    const slackAmp = (1 - this.extension) * 0.55 + (this.active ? 0.04 : 0.25);

    for (let s = 0; s <= SWING_SEGS; s++) {
      const t = s / SWING_SEGS;
      const arch = Math.sin(t * Math.PI);
      const whipWave = Math.sin(t * Math.PI * 2.5 - time * 24) * slackAmp * arch;
      const sagY = -arch * slackAmp * 0.65;

      // Taper from wrist (0.042m) down slightly in mid-span then flare at anchor
      const radius =
        (0.044 - t * 0.012 + (t > 0.85 ? (t - 0.85) * 0.14 : 0)) *
        Math.min(1, this.releaseFade * 1.3);

      const cx = this.lastOrigin.x + _dir.x * len * t + _right.x * whipWave;
      const cy = this.lastOrigin.y + _dir.y * len * t + sagY + _up.y * whipWave * 0.4;
      const cz = this.lastOrigin.z + _dir.z * len * t + _right.z * whipWave;

      for (let r = 0; r < RADIAL_SIDES; r++) {
        const ang = (r / RADIAL_SIDES) * Math.PI * 2;
        const ca = Math.cos(ang) * radius;
        const sa = Math.sin(ang) * radius;
        const idx = s * RADIAL_SIDES + r;
        posAttr.setXYZ(
          idx,
          cx + _right.x * ca + _up.x * sa,
          cy + _right.y * ca + _up.y * sa,
          cz + _right.z * ca + _up.z * sa,
        );
      }
    }
    posAttr.needsUpdate = true;
    this.strandGeo.computeVertexNormals();

    // Anchor star bursts open cleanly upon connection
    const anchorAttached = this.extension > 0.92 && this.active;
    this.anchorDecal.visible = anchorAttached;
    if (anchorAttached) {
      this.anchorDecal.position.copy(this.lastAnchor);
      this.anchorDecal.lookAt(this.lastOrigin);
      const pop = 0.85 + Math.sin(time * 8) * 0.06;
      this.anchorDecal.scale.setScalar(pop);
    }

    // Wrist muzzle ring fades quickly after launch
    const muzzleAlpha = Math.max(0, 1 - Math.abs(this.extension - 0.35) * 2.2);
    this.muzzleRing.visible = muzzleAlpha > 0.05 && this.active;
    if (this.muzzleRing.visible) {
      this.muzzleRing.position.copy(this.lastOrigin).addScaledVector(_dir, 0.14);
      _quat.setFromUnitVectors(_yAxis, _dir);
      this.muzzleRing.quaternion.copy(_quat);
      this.muzzleRing.rotation.x += Math.PI / 2;
      this.muzzleRing.scale.setScalar(0.8 + (1 - muzzleAlpha) * 0.9);
    }
  }

  public dispose(): void {
    this.strandGeo.dispose();
  }
}

export interface ShotStrand {
  active: boolean;
  mesh: THREE.Group;
  origin: THREE.Vector3;
  tip: THREE.Vector3;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  kind: 'web_shot' | 'web_bullet' | 'web_pull' | 'enemy_bolt';
  chainsLeft: number;
  fromEnemy?: boolean;
}

interface ExpandingRingFx {
  active: boolean;
  mesh: THREE.Group;
  life: number;
  maxLife: number;
  maxScale: number;
}

/**
 * Pooled non-ballistic tapered silk projectile strands, stun shockwave rings,
 * and web-bind restraints for low-RAM 30 FPS performance.
 */
export class WebShotEffectsPool {
  public readonly strands: ShotStrand[] = [];
  private readonly rings: ExpandingRingFx[] = [];
  private readonly sharedLanceGeo: THREE.BufferGeometry;
  private readonly sharedFilamentGeo: THREE.BufferGeometry;
  private readonly sharedRingGeo: THREE.BufferGeometry;

  constructor(private scene: THREE.Scene) {
    // Tapered silk lance tip + filament tail (0 spheres!)
    this.sharedLanceGeo = new THREE.ConeGeometry(0.085, 0.85, 5);
    this.sharedLanceGeo.translate(0, 0.425, 0);

    this.sharedFilamentGeo = new THREE.CylinderGeometry(0.018, 0.036, 1.0, 5);
    this.sharedFilamentGeo.translate(0, 0.5, 0);

    this.sharedRingGeo = new THREE.RingGeometry(0.55, 0.82, 16);

    const silkMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      emissive: 0xbae6fd,
      emissiveIntensity: 0.55,
      roughness: 0.25,
    });
    const dartMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0ea5e9,
      emissiveIntensity: 0.8,
      roughness: 0.2,
    });
    const enemyMat = new THREE.MeshBasicMaterial({ color: 0xf97316 });

    for (let i = 0; i < 16; i++) {
      const g = new THREE.Group();
      const lance = new THREE.Mesh(this.sharedLanceGeo, i < 12 ? silkMat : enemyMat);
      lance.name = 'lance';
      const tail = new THREE.Mesh(this.sharedFilamentGeo, i < 12 ? dartMat : enemyMat);
      tail.name = 'tail';
      const fin = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.32), new THREE.MeshBasicMaterial({
        color: 0xe0f2fe,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.78,
      }));
      fin.name = 'fin';
      fin.rotation.x = Math.PI / 2;
      g.add(lance, tail, fin);
      g.visible = false;
      this.scene.add(g);

      this.strands.push({
        active: false,
        mesh: g,
        origin: new THREE.Vector3(),
        tip: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        life: 0,
        maxLife: 1,
        kind: 'web_shot',
        chainsLeft: 0,
      });
    }

    for (let i = 0; i < 8; i++) {
      const rg = new THREE.Group();
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0xe0f2fe,
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const r1 = new THREE.Mesh(this.sharedRingGeo, ringMat);
      r1.rotation.x = -Math.PI / 2;
      rg.add(r1);
      for (let k = 0; k < 6; k++) {
        const ray = new THREE.Mesh(new THREE.PlaneGeometry(0.09, 1.8), ringMat);
        ray.rotation.x = -Math.PI / 2;
        ray.rotation.z = (k / 6) * Math.PI;
        rg.add(ray);
      }
      rg.visible = false;
      this.scene.add(rg);
      this.rings.push({
        active: false,
        mesh: rg,
        life: 0,
        maxLife: 0.4,
        maxScale: 5,
      });
    }
  }

  public spawnShot(
    kind: ShotStrand['kind'],
    origin: THREE.Vector3,
    velocity: THREE.Vector3,
    chainsLeft = 0,
  ): void {
    const slot = this.strands.find((s) => !s.active) || this.strands[0];
    slot.active = true;
    slot.kind = kind;
    slot.origin.copy(origin);
    slot.tip.copy(origin);
    slot.vel.copy(velocity);
    slot.life = kind === 'web_pull' ? 0.35 : 1.1;
    slot.maxLife = slot.life;
    slot.chainsLeft = chainsLeft;
    slot.fromEnemy = kind === 'enemy_bolt';
    slot.mesh.visible = true;

    const lance = slot.mesh.getObjectByName('lance') as THREE.Mesh;
    const tail = slot.mesh.getObjectByName('tail') as THREE.Mesh;
    if (lance && tail) {
      const mat = lance.material as THREE.MeshStandardMaterial;
      if (mat.color) {
        mat.color.setHex(
          kind === 'enemy_bolt' ? 0xf97316 : kind === 'web_bullet' ? 0x38bdf8 : 0xf8fafc,
        );
        if (mat.emissive) {
          mat.emissive.setHex(
            kind === 'enemy_bolt' ? 0xea580c : kind === 'web_bullet' ? 0x0ea5e9 : 0xbae6fd,
          );
        }
      }
    }
  }

  public spawnShockwave(x: number, y: number, z: number, color: number, maxScale = 6.5): void {
    const slot = this.rings.find((r) => !r.active) || this.rings[0];
    slot.active = true;
    slot.life = 0.42;
    slot.maxLife = 0.42;
    slot.maxScale = maxScale;
    slot.mesh.position.set(x, y, z);
    slot.mesh.scale.setScalar(0.35);
    slot.mesh.visible = true;
    slot.mesh.children.forEach((c) => {
      const mat = (c as THREE.Mesh).material as THREE.MeshBasicMaterial;
      mat.color.setHex(color);
      mat.opacity = 0.88;
    });
  }

  public update(
    dt: number,
    onHitPosition: (strand: ShotStrand) => boolean,
  ): void {
    for (const s of this.strands) {
      if (!s.active) continue;
      s.life -= dt;
      s.tip.addScaledVector(s.vel, dt);

      if (s.life <= 0 || onHitPosition(s)) {
        s.active = false;
        s.mesh.visible = false;
        continue;
      }

      // Orient & stretch tapered silk tail from hand origin -> advancing tip (max 14m tail)
      _pt.subVectors(s.tip, s.origin);
      const totalDist = _pt.length();
      const tailLen = s.kind === 'web_pull' ? totalDist : Math.min(12, Math.max(1.1, totalDist));
      const tailStartX = s.tip.x - (_pt.x / Math.max(0.01, totalDist)) * tailLen;
      const tailStartY = s.tip.y - (_pt.y / Math.max(0.01, totalDist)) * tailLen;
      const tailStartZ = s.tip.z - (_pt.z / Math.max(0.01, totalDist)) * tailLen;

      _dir.copy(s.vel).normalize();
      _quat.setFromUnitVectors(_yAxis, _dir);
      s.mesh.position.set(tailStartX, tailStartY, tailStartZ);
      s.mesh.quaternion.copy(_quat);

      const tail = s.mesh.getObjectByName('tail') as THREE.Mesh;
      const lance = s.mesh.getObjectByName('lance') as THREE.Mesh;
      const fin = s.mesh.getObjectByName('fin') as THREE.Mesh;
      if (tail) tail.scale.set(1, Math.max(0.2, tailLen - 0.55), 1);
      if (lance) lance.position.y = Math.max(0.2, tailLen - 0.65);
      if (fin) fin.position.y = Math.max(0.2, tailLen - 0.15);
    }

    for (const r of this.rings) {
      if (!r.active) continue;
      r.life -= dt;
      if (r.life <= 0) {
        r.active = false;
        r.mesh.visible = false;
        continue;
      }
      const p = 1 - r.life / r.maxLife;
      r.mesh.scale.setScalar(THREE.MathUtils.lerp(0.4, r.maxScale, p));
      r.mesh.rotation.y += dt * 4.5;
      r.mesh.children.forEach((c) => {
        const mat = (c as THREE.Mesh).material as THREE.MeshBasicMaterial;
        mat.opacity = (1 - p) * 0.85;
      });
    }
  }

  public dispose(): void {
    this.sharedLanceGeo.dispose();
    this.sharedFilamentGeo.dispose();
    this.sharedRingGeo.dispose();
  }
}
