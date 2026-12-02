import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { EnemyClass, SuitAccessory, SuitCustomization, SuitDef } from '../types/game';

/**
 * 18-Bone Anatomically Proportioned Humanoid Skeleton Indices
 */
export const BONE_IDX = {
  Root: 0,
  Hips: 1,
  Spine: 2,
  Chest: 3,
  Neck: 4,
  Head: 5,
  LeftUpperArm: 6,
  LeftForearm: 7,
  LeftHand: 8,
  RightUpperArm: 9,
  RightForearm: 10,
  RightHand: 11,
  LeftThigh: 12,
  LeftShin: 13,
  LeftFoot: 14,
  RightThigh: 15,
  RightShin: 16,
  RightFoot: 17,
} as const;

export const BONE_NAMES = Object.keys(BONE_IDX) as (keyof typeof BONE_IDX)[];

export interface SkinnedHumanoidRig {
  root: THREE.Group;
  skinnedMesh: THREE.SkinnedMesh;
  skeleton: THREE.Skeleton;
  bones: THREE.Bone[];
  boneMap: Record<string, THREE.Bone>;
  contactShadow: THREE.Mesh;
  primaryMat: THREE.MeshStandardMaterial;
  secondaryMat: THREE.MeshStandardMaterial;
  accentMat: THREE.MeshStandardMaterial;
  visorMat?: THREE.MeshStandardMaterial;
  headAttach: THREE.Group;
  chestAttach: THREE.Group;
  leftHandAttach: THREE.Group;
  rightHandAttach: THREE.Group;
  accessories?: {
    cape: THREE.Mesh;
    wings: THREE.Group;
    scarf: THREE.Group;
  };
}

export interface RiggedBird {
  root: THREE.Group;
  body: THREE.Bone;
  neckHead: THREE.Bone;
  leftWingInner: THREE.Bone;
  leftWingTip: THREE.Bone;
  rightWingInner: THREE.Bone;
  rightWingTip: THREE.Bone;
  tail: THREE.Bone;
  bones: THREE.Bone[];
}

export interface RiggedAnimal {
  root: THREE.Group;
  spine: THREE.Bone;
  neckHead: THREE.Bone;
  tail: THREE.Bone;
  frontLeftLeg: THREE.Bone;
  frontRightLeg: THREE.Bone;
  backLeftLeg: THREE.Bone;
  backRightLeg: THREE.Bone;
  bones: THREE.Bone[];
}

let cachedHumanoidGeo: THREE.BufferGeometry | null = null;

function createWeightedPart(
  geo: THREE.BufferGeometry,
  tx: number,
  ty: number,
  tz: number,
  boneA: number,
  boneB: number,
  yMin: number,
  yMax: number,
  rotX = 0,
  rotY = 0,
  rotZ = 0,
): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  if (rotX) g.rotateX(rotX);
  if (rotY) g.rotateY(rotY);
  if (rotZ) g.rotateZ(rotZ);
  g.translate(tx, ty, tz);

  const pos = g.attributes.position;
  const count = pos.count;
  const skinIndices = new Uint16Array(count * 4);
  const skinWeights = new Float32Array(count * 4);

  const span = Math.max(0.001, yMax - yMin);
  for (let i = 0; i < count; i++) {
    const vy = pos.getY(i);
    const t = boneA === boneB ? 0 : THREE.MathUtils.clamp((vy - yMin) / span, 0, 1);
    const wB = t;
    const wA = 1 - wB;
    skinIndices[i * 4] = boneA;
    skinIndices[i * 4 + 1] = boneB;
    skinIndices[i * 4 + 2] = 0;
    skinIndices[i * 4 + 3] = 0;

    skinWeights[i * 4] = wA;
    skinWeights[i * 4 + 1] = wB;
    skinWeights[i * 4 + 2] = 0;
    skinWeights[i * 4 + 3] = 0;
  }
  g.setAttribute('skinIndex', new THREE.BufferAttribute(skinIndices, 4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(skinWeights, 4));
  return g;
}

/**
 * Builds and caches ONE shared skinned multi-material humanoid BufferGeometry (~1,350 triangles)
 * with athletic V-taper torso, gauntlets, shin greaves, sculpted head/jaw, and belt pouches.
 */
function getSharedHumanoidGeometry(): THREE.BufferGeometry {
  if (cachedHumanoidGeo) return cachedHumanoidGeo;

  const primaryParts: THREE.BufferGeometry[] = [];
  const secondaryParts: THREE.BufferGeometry[] = [];
  const accentParts: THREE.BufferGeometry[] = [];

  // 1. Pelvis / Hips + Tactical Belt + Side Pouches
  secondaryParts.push(
    createWeightedPart(
      new THREE.CylinderGeometry(0.165, 0.15, 0.19, 9),
      0,
      0.95,
      0,
      BONE_IDX.Hips,
      BONE_IDX.Spine,
      0.9,
      1.04,
    ),
  );
  accentParts.push(
    createWeightedPart(
      new THREE.CylinderGeometry(0.18, 0.18, 0.065, 9),
      0,
      1.0,
      0,
      BONE_IDX.Hips,
      BONE_IDX.Hips,
      0.95,
      1.05,
    ),
  );
  [-1, 1].forEach((s) => {
    accentParts.push(
      createWeightedPart(
        new THREE.BoxGeometry(0.05, 0.075, 0.09),
        s * 0.18,
        0.99,
        0.02,
        BONE_IDX.Hips,
        BONE_IDX.Hips,
        0.94,
        1.04,
      ),
    );
  });

  // 2. Tapered Athletic Waist / Obliques
  primaryParts.push(
    createWeightedPart(
      new THREE.CylinderGeometry(0.20, 0.15, 0.24, 9),
      0,
      1.14,
      0,
      BONE_IDX.Spine,
      BONE_IDX.Chest,
      1.06,
      1.26,
    ),
  );

  // 3. Broad Sculpted Chest & Pectoral Armor Plate
  const chestGeo = new THREE.CylinderGeometry(0.255, 0.195, 0.28, 10);
  chestGeo.scale(1.1, 1, 0.74);
  primaryParts.push(
    createWeightedPart(chestGeo, 0, 1.37, 0, BONE_IDX.Chest, BONE_IDX.Chest, 1.24, 1.5),
  );
  const pecPlate = new THREE.BoxGeometry(0.32, 0.16, 0.08);
  secondaryParts.push(
    createWeightedPart(pecPlate, 0, 1.39, 0.135, BONE_IDX.Chest, BONE_IDX.Chest, 1.3, 1.48),
  );

  // Shoulder pauldrons
  [-1, 1].forEach((side) => {
    const pad = new THREE.SphereGeometry(0.098, 8, 6);
    pad.scale(1.08, 0.85, 0.96);
    accentParts.push(
      createWeightedPart(
        pad,
        side * 0.245,
        1.45,
        0,
        BONE_IDX.Chest,
        side > 0 ? BONE_IDX.LeftUpperArm : BONE_IDX.RightUpperArm,
        1.39,
        1.5,
      ),
    );
  });

  // 4. Neck & Sculpted Cranium + Tapered Jawline
  secondaryParts.push(
    createWeightedPart(
      new THREE.CylinderGeometry(0.068, 0.085, 0.12, 8),
      0,
      1.55,
      0,
      BONE_IDX.Neck,
      BONE_IDX.Head,
      1.5,
      1.61,
    ),
  );
  const headGeo = new THREE.SphereGeometry(0.136, 10, 8);
  headGeo.scale(0.92, 1.12, 1.02);
  primaryParts.push(
    createWeightedPart(headGeo, 0, 1.715, 0.01, BONE_IDX.Head, BONE_IDX.Head, 1.58, 1.86),
  );
  // Sculpted jaw chin guard
  secondaryParts.push(
    createWeightedPart(
      new THREE.BoxGeometry(0.13, 0.075, 0.12),
      0,
      1.625,
      0.045,
      BONE_IDX.Head,
      BONE_IDX.Head,
      1.58,
      1.7,
    ),
  );

  // 5. Left (+X) & Right (-X) Articulated Arms + Gauntlets + Gloves
  [-1, 1].forEach((side) => {
    const uBone = side > 0 ? BONE_IDX.LeftUpperArm : BONE_IDX.RightUpperArm;
    const fBone = side > 0 ? BONE_IDX.LeftForearm : BONE_IDX.RightForearm;
    const hBone = side > 0 ? BONE_IDX.LeftHand : BONE_IDX.RightHand;
    const ax = side * 0.245;

    primaryParts.push(
      createWeightedPart(
        new THREE.CylinderGeometry(0.075, 0.064, 0.27, 8),
        ax,
        1.315,
        0,
        fBone,
        uBone,
        1.19,
        1.44,
      ),
    );
    secondaryParts.push(
      createWeightedPart(
        new THREE.CylinderGeometry(0.066, 0.052, 0.25, 8),
        ax,
        1.055,
        0,
        hBone,
        fBone,
        0.94,
        1.18,
      ),
    );
    // Gauntlet bracer cuff
    accentParts.push(
      createWeightedPart(
        new THREE.CylinderGeometry(0.07, 0.06, 0.12, 7),
        ax,
        1.01,
        0,
        fBone,
        fBone,
        0.95,
        1.08,
      ),
    );
    // Articulated Glove Fist
    accentParts.push(
      createWeightedPart(
        new THREE.BoxGeometry(0.078, 0.11, 0.088),
        ax,
        0.89,
        0.012,
        hBone,
        hBone,
        0.82,
        0.96,
      ),
    );
  });

  // 6. Left (+X) & Right (-X) Articulated Legs + Knee Guards + Tactical Boots
  [-1, 1].forEach((side) => {
    const tBone = side > 0 ? BONE_IDX.LeftThigh : BONE_IDX.RightThigh;
    const sBone = side > 0 ? BONE_IDX.LeftShin : BONE_IDX.RightShin;
    const ftBone = side > 0 ? BONE_IDX.LeftFoot : BONE_IDX.RightFoot;
    const lx = side * 0.11;

    secondaryParts.push(
      createWeightedPart(
        new THREE.CylinderGeometry(0.098, 0.078, 0.42, 8),
        lx,
        0.69,
        0,
        sBone,
        tBone,
        0.5,
        0.89,
      ),
    );
    primaryParts.push(
      createWeightedPart(
        new THREE.CylinderGeometry(0.078, 0.058, 0.41, 8),
        lx,
        0.275,
        0,
        ftBone,
        sBone,
        0.09,
        0.47,
      ),
    );
    // Shin greave plate
    secondaryParts.push(
      createWeightedPart(
        new THREE.BoxGeometry(0.082, 0.24, 0.045),
        lx,
        0.28,
        0.062,
        sBone,
        sBone,
        0.16,
        0.41,
      ),
    );
    // Knee guard
    accentParts.push(
      createWeightedPart(
        new THREE.BoxGeometry(0.095, 0.085, 0.055),
        lx,
        0.48,
        0.072,
        sBone,
        sBone,
        0.44,
        0.52,
      ),
    );
    // Boot / Treaded Sole sitting cleanly at y = 0.00
    accentParts.push(
      createWeightedPart(
        new THREE.BoxGeometry(0.114, 0.092, 0.23),
        lx,
        0.046,
        0.045,
        ftBone,
        ftBone,
        0,
        0.1,
      ),
    );
  });

  const groupPrimary = mergeGeometries(primaryParts, false);
  const groupSecondary = mergeGeometries(secondaryParts, false);
  const groupAccent = mergeGeometries(accentParts, false);

  primaryParts.forEach((p) => p.dispose());
  secondaryParts.forEach((p) => p.dispose());
  accentParts.forEach((p) => p.dispose());

  const merged = mergeGeometries([groupPrimary, groupSecondary, groupAccent], true);
  groupPrimary.dispose();
  groupSecondary.dispose();
  groupAccent.dispose();

  merged.computeBoundingSphere();
  cachedHumanoidGeo = merged;
  return merged;
}

function createHumanoidSkeleton(): {
  bones: THREE.Bone[];
  boneMap: Record<string, THREE.Bone>;
  skeleton: THREE.Skeleton;
} {
  const bones: THREE.Bone[] = BONE_NAMES.map((name) => {
    const b = new THREE.Bone();
    b.name = name;
    return b;
  });

  bones[BONE_IDX.Root].position.set(0, 0, 0);
  bones[BONE_IDX.Hips].position.set(0, 0.94, 0);
  bones[BONE_IDX.Spine].position.set(0, 0.16, 0);
  bones[BONE_IDX.Chest].position.set(0, 0.24, 0);
  bones[BONE_IDX.Neck].position.set(0, 0.19, 0);
  bones[BONE_IDX.Head].position.set(0, 0.11, 0);

  bones[BONE_IDX.LeftUpperArm].position.set(0.245, 0.11, 0);
  bones[BONE_IDX.LeftForearm].position.set(0, -0.27, 0);
  bones[BONE_IDX.LeftHand].position.set(0, -0.25, 0);

  bones[BONE_IDX.RightUpperArm].position.set(-0.245, 0.11, 0);
  bones[BONE_IDX.RightForearm].position.set(0, -0.27, 0);
  bones[BONE_IDX.RightHand].position.set(0, -0.25, 0);

  bones[BONE_IDX.LeftThigh].position.set(0.11, -0.04, 0);
  bones[BONE_IDX.LeftShin].position.set(0, -0.42, 0);
  bones[BONE_IDX.LeftFoot].position.set(0, -0.42, 0);

  bones[BONE_IDX.RightThigh].position.set(-0.11, -0.04, 0);
  bones[BONE_IDX.RightShin].position.set(0, -0.42, 0);
  bones[BONE_IDX.RightFoot].position.set(0, -0.42, 0);

  bones[BONE_IDX.Root].add(bones[BONE_IDX.Hips]);
  bones[BONE_IDX.Hips].add(bones[BONE_IDX.Spine], bones[BONE_IDX.LeftThigh], bones[BONE_IDX.RightThigh]);
  bones[BONE_IDX.Spine].add(bones[BONE_IDX.Chest]);
  bones[BONE_IDX.Chest].add(bones[BONE_IDX.Neck], bones[BONE_IDX.LeftUpperArm], bones[BONE_IDX.RightUpperArm]);
  bones[BONE_IDX.Neck].add(bones[BONE_IDX.Head]);

  bones[BONE_IDX.LeftUpperArm].add(bones[BONE_IDX.LeftForearm]);
  bones[BONE_IDX.LeftForearm].add(bones[BONE_IDX.LeftHand]);
  bones[BONE_IDX.RightUpperArm].add(bones[BONE_IDX.RightForearm]);
  bones[BONE_IDX.RightForearm].add(bones[BONE_IDX.RightHand]);

  bones[BONE_IDX.LeftThigh].add(bones[BONE_IDX.LeftShin]);
  bones[BONE_IDX.LeftShin].add(bones[BONE_IDX.LeftFoot]);
  bones[BONE_IDX.RightThigh].add(bones[BONE_IDX.RightShin]);
  bones[BONE_IDX.RightShin].add(bones[BONE_IDX.RightFoot]);

  const boneMap: Record<string, THREE.Bone> = {};
  bones.forEach((b) => {
    boneMap[b.name] = b;
  });

  const skeleton = new THREE.Skeleton(bones);
  return { bones, boneMap, skeleton };
}

export function createSkinnedHeroRig(
  suit: SuitDef,
  shadowTexture: THREE.Texture,
  fabricMap?: THREE.Texture,
  fabricBump?: THREE.Texture,
): SkinnedHumanoidRig {
  const root = new THREE.Group();
  const geo = getSharedHumanoidGeometry();
  const { bones, boneMap, skeleton } = createHumanoidSkeleton();

  const primaryMat = new THREE.MeshStandardMaterial({
    color: suit.primaryColor,
    map: fabricMap || null,
    bumpMap: fabricBump || null,
    bumpScale: fabricBump ? 0.015 : 0,
    roughness: 0.42,
    metalness: 0.24,
  });
  const secondaryMat = new THREE.MeshStandardMaterial({
    color: suit.secondaryColor,
    map: fabricMap || null,
    roughness: 0.72,
    metalness: 0.16,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: suit.accentColor,
    roughness: 0.22,
    metalness: 0.8,
  });
  const visorMat = new THREE.MeshStandardMaterial({
    color: suit.visorColor,
    emissive: suit.visorColor,
    emissiveIntensity: 0.95,
    roughness: 0.12,
    metalness: 0.9,
  });

  const skinnedMesh = new THREE.SkinnedMesh(geo, [primaryMat, secondaryMat, accentMat]);
  skinnedMesh.add(bones[BONE_IDX.Root]);
  skinnedMesh.bind(skeleton);
  skinnedMesh.frustumCulled = false;
  root.add(skinnedMesh);

  // Detailed Masked Cowl Headgear: angled glowing lenses, brow ridge, temporal fins
  const headAttach = new THREE.Group();
  bones[BONE_IDX.Head].add(headAttach);
  const maskBrow = new THREE.Mesh(new THREE.BoxGeometry(0.23, 0.04, 0.12), secondaryMat);
  maskBrow.position.set(0, 0.14, 0.09);

  const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.082, 0.044, 0.04), visorMat);
  eyeL.position.set(0.056, 0.098, 0.125);
  eyeL.rotation.z = 0.22;
  eyeL.rotation.y = 0.25;
  const eyeR = new THREE.Mesh(new THREE.BoxGeometry(0.082, 0.044, 0.04), visorMat);
  eyeR.position.set(-0.056, 0.098, 0.125);
  eyeR.rotation.z = -0.22;
  eyeR.rotation.y = -0.25;

  const crestMesh = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.085, 0.24), accentMat);
  crestMesh.position.set(0, 0.195, -0.01);
  const earFinL = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.1, 0.07), accentMat);
  earFinL.position.set(0.135, 0.12, -0.02);
  const earFinR = earFinL.clone();
  earFinR.position.x = -0.135;
  headAttach.add(maskBrow, eyeL, eyeR, crestMesh, earFinL, earFinR);

  // Chest Bolt Emblem & Back Kinetic Thruster Pack + Custom Accessories
  const chestAttach = new THREE.Group();
  bones[BONE_IDX.Chest].add(chestAttach);
  const emblem = new THREE.Mesh(new THREE.OctahedronGeometry(0.095, 0), visorMat);
  emblem.scale.set(1.05, 1.45, 0.35);
  emblem.position.set(0, 0.05, 0.185);
  const backPack = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.28, 0.1), secondaryMat);
  backPack.position.set(0, 0.03, -0.175);
  const thrusterCore = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.24, 6), accentMat);
  thrusterCore.position.set(0, 0.03, -0.21);
  chestAttach.add(emblem, backPack, thrusterCore);

  // Cosmetic Accessories (Cape / Holo-Wings / Tactical Scarf)
  const capeGeo = new THREE.BoxGeometry(0.46, 0.92, 0.03);
  capeGeo.translate(0, -0.44, -0.21);
  const cape = new THREE.Mesh(capeGeo, accentMat);
  cape.rotation.x = 0.12;
  cape.visible = false;
  chestAttach.add(cape);

  const wings = new THREE.Group();
  [-1, 1].forEach((side) => {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.22, 0.025), visorMat);
    blade.position.set(side * 0.36, 0.1, -0.22);
    blade.rotation.z = side * 0.32;
    blade.rotation.y = -side * 0.24;
    wings.add(blade);
  });
  wings.visible = false;
  chestAttach.add(wings);

  const scarf = new THREE.Group();
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.045, 6, 12), accentMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.set(0, 0.18, 0);
  const tailScarf = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.55, 0.03), accentMat);
  tailScarf.position.set(0.08, -0.05, -0.22);
  tailScarf.rotation.x = 0.25;
  tailScarf.rotation.z = -0.15;
  scarf.add(collar, tailScarf);
  scarf.visible = false;
  chestAttach.add(scarf);

  // Web-Shooter Gauntlet Hardware
  const leftHandAttach = new THREE.Group();
  bones[BONE_IDX.LeftHand].add(leftHandAttach);
  const nozzleL = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.042, 0.12, 6), accentMat);
  nozzleL.position.set(0, 0.05, 0.055);
  leftHandAttach.add(nozzleL);

  const rightHandAttach = new THREE.Group();
  bones[BONE_IDX.RightHand].add(rightHandAttach);
  const nozzleR = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.042, 0.12, 6), accentMat);
  nozzleR.position.set(0, 0.05, 0.055);
  rightHandAttach.add(nozzleR);

  const shadowGeo = new THREE.PlaneGeometry(1.5, 1.5);
  shadowGeo.rotateX(-Math.PI / 2);
  const contactShadow = new THREE.Mesh(
    shadowGeo,
    new THREE.MeshBasicMaterial({
      map: shadowTexture,
      transparent: true,
      depthWrite: false,
      opacity: 0.72,
    }),
  );
  contactShadow.position.y = 0.03;
  root.add(contactShadow);

  return {
    root,
    skinnedMesh,
    skeleton,
    bones,
    boneMap,
    contactShadow,
    primaryMat,
    secondaryMat,
    accentMat,
    visorMat,
    headAttach,
    chestAttach,
    leftHandAttach,
    rightHandAttach,
    accessories: { cape, wings, scarf },
  };
}

export function createSkinnedNpcRig(
  role: 'civilian' | 'police' | 'criminal' | 'boss',
  accentColor: number,
  shadowTexture: THREE.Texture,
  scale = 1,
  enemyClass?: EnemyClass,
  bossId?: 'volt_maw' | 'sand_viper' | 'abyssal_sovereign',
): SkinnedHumanoidRig {
  const root = new THREE.Group();
  const geo = getSharedHumanoidGeometry();
  const { bones, boneMap, skeleton } = createHumanoidSkeleton();

  let bodyColor = accentColor;
  let secondaryColor = 0x334155;
  let trimColor = 0xe2b89b;

  if (role === 'police') {
    bodyColor = 0x1e3a8a;
    secondaryColor = 0x0f172a;
    trimColor = 0x38bdf8;
  } else if (role === 'boss') {
    bodyColor = bossId === 'volt_maw' ? 0x1e293b : bossId === 'sand_viper' ? 0x451a03 : 0x1e1b4b;
    secondaryColor = 0x09090b;
    trimColor = accentColor;
  } else if (role === 'criminal') {
    if (enemyClass === 'gang_member') {
      bodyColor = 0x991b1b;
      secondaryColor = 0x1c1917;
      trimColor = 0xfacc15;
    } else if (enemyClass === 'armed_enemy') {
      bodyColor = 0x334155;
      secondaryColor = 0x0f172a;
      trimColor = 0xf97316;
    } else if (enemyClass === 'fast_enemy') {
      bodyColor = 0x111827;
      secondaryColor = 0x1e293b;
      trimColor = 0x22d3ee;
    } else if (enemyClass === 'heavy_enemy') {
      bodyColor = 0x3f3f46;
      secondaryColor = 0x18181b;
      trimColor = 0xef4444;
    } else if (enemyClass === 'elite_enemy') {
      bodyColor = 0x09090b;
      secondaryColor = 0x312e81;
      trimColor = 0xfde047;
    } else {
      bodyColor = 0x3f3f46;
      secondaryColor = 0x18181b;
      trimColor = 0xef4444;
    }
  }

  const primaryMat = new THREE.MeshStandardMaterial({
    color: bodyColor,
    roughness: role === 'boss' || enemyClass === 'elite_enemy' ? 0.35 : 0.65,
    metalness: role === 'boss' ? 0.6 : enemyClass === 'heavy_enemy' || enemyClass === 'elite_enemy' ? 0.45 : 0.15,
  });
  const secondaryMat = new THREE.MeshStandardMaterial({
    color: secondaryColor,
    roughness: 0.72,
    metalness: 0.15,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: trimColor,
    roughness: 0.35,
    metalness: role === 'boss' ? 0.7 : 0.3,
    emissive: role === 'boss' || enemyClass === 'elite_enemy' || enemyClass === 'fast_enemy' ? trimColor : 0x000000,
    emissiveIntensity: role === 'boss' ? 0.48 : enemyClass ? 0.25 : 0,
  });

  const skinnedMesh = new THREE.SkinnedMesh(geo, [primaryMat, secondaryMat, accentMat]);
  skinnedMesh.add(bones[BONE_IDX.Root]);
  skinnedMesh.bind(skeleton);
  skinnedMesh.frustumCulled = false;
  root.add(skinnedMesh);

  const headAttach = new THREE.Group();
  bones[BONE_IDX.Head].add(headAttach);

  const chestAttach = new THREE.Group();
  bones[BONE_IDX.Chest].add(chestAttach);

  const leftHandAttach = new THREE.Group();
  bones[BONE_IDX.LeftHand].add(leftHandAttach);
  const rightHandAttach = new THREE.Group();
  bones[BONE_IDX.RightHand].add(rightHandAttach);

  // Role & Class-specific Distinct 3D Equipment & Silhouettes
  if (role === 'police') {
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.08, 0.28), primaryMat);
    cap.position.set(0, 0.16, 0.03);
    const badge = new THREE.Mesh(new THREE.OctahedronGeometry(0.05, 0), accentMat);
    badge.position.set(0.08, 0.06, 0.16);
    headAttach.add(cap);
    chestAttach.add(badge);
  } else if (role === 'criminal') {
    if (enemyClass === 'armed_enemy') {
      const visor = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.06, 0.08), accentMat);
      visor.position.set(0, 0.1, 0.12);
      headAttach.add(visor);
      // 3D Pulse Blaster Rifle
      const rifleBody = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.11, 0.62), secondaryMat);
      rifleBody.position.set(0, -0.02, 0.25);
      const rifleCore = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.35), accentMat);
      rifleCore.position.set(0, 0.03, 0.32);
      rightHandAttach.add(rifleBody, rifleCore);
    } else if (enemyClass === 'fast_enemy') {
      const cowl = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.22, 6), secondaryMat);
      cowl.rotation.x = -0.35;
      cowl.position.set(0, 0.2, -0.05);
      headAttach.add(cowl);
      const bladeL = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.05, 0.44), accentMat);
      bladeL.position.set(0.03, -0.02, 0.18);
      const bladeR = bladeL.clone();
      bladeR.position.x = -0.03;
      leftHandAttach.add(bladeL);
      rightHandAttach.add(bladeR);
    } else if (enemyClass === 'heavy_enemy') {
      const riotHelm = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.18, 0.28), secondaryMat);
      riotHelm.position.set(0, 0.12, 0);
      headAttach.add(riotHelm);
      const pauldronL = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.2, 0.26), accentMat);
      pauldronL.position.set(0.28, 0.12, 0);
      const pauldronR = pauldronL.clone();
      pauldronR.position.x = -0.28;
      const armorChest = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.32, 0.34), secondaryMat);
      armorChest.position.set(0, 0.02, 0.02);
      chestAttach.add(pauldronL, pauldronR, armorChest);
    } else if (enemyClass === 'elite_enemy') {
      const helmFin = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.14, 0.28), accentMat);
      helmFin.position.set(0, 0.2, 0);
      headAttach.add(helmFin);
      const jetWingL = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.12, 0.06), accentMat);
      jetWingL.position.set(0.2, 0.08, -0.22);
      jetWingL.rotation.z = 0.3;
      const jetWingR = jetWingL.clone();
      jetWingR.position.x = -0.2;
      jetWingR.rotation.z = -0.3;
      chestAttach.add(jetWingL, jetWingR);
      const saber = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.72, 6), accentMat);
      saber.rotation.x = Math.PI / 2;
      saber.position.set(0, 0, 0.35);
      rightHandAttach.add(saber);
    } else if (enemyClass === 'gang_member') {
      const bandana = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.07, 0.22), accentMat);
      bandana.position.set(0, 0.15, 0.02);
      headAttach.add(bandana);
    } else {
      const beanie = new THREE.Mesh(new THREE.SphereGeometry(0.145, 7, 5), accentMat);
      beanie.position.set(0, 0.16, 0);
      headAttach.add(beanie);
      const bat = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.02, 0.58, 6), secondaryMat);
      bat.rotation.x = Math.PI / 2;
      bat.position.set(0, 0, 0.26);
      rightHandAttach.add(bat);
    }
  } else if (role === 'boss') {
    if (bossId === 'volt_maw') {
      // Twin Dorsal Tesla Coils + Arc Gauntlets + High-Voltage Jaw Mask
      [-1, 1].forEach((side) => {
        const coil = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.56, 8), accentMat);
        coil.position.set(side * 0.24, 0.24, -0.18);
        coil.rotation.z = -side * 0.28;
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.025, 6, 12), accentMat);
        ring.rotation.x = Math.PI / 2;
        ring.position.set(side * 0.28, 0.42, -0.18);
        chestAttach.add(coil, ring);
      });
      const gauntletL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.2, 0.22), accentMat);
      const gauntletR = gauntletL.clone();
      leftHandAttach.add(gauntletL);
      rightHandAttach.add(gauntletR);
    } else if (bossId === 'sand_viper') {
      // Twin Curved Wrist Blades + Horned Viper Helm + Desert Mantle
      const helmHornL = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.24, 5), accentMat);
      helmHornL.position.set(0.11, 0.22, 0.04);
      helmHornL.rotation.z = -0.4;
      const helmHornR = helmHornL.clone();
      helmHornR.position.x = -0.11;
      helmHornR.rotation.z = 0.4;
      headAttach.add(helmHornL, helmHornR);

      const bladeL = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.08, 0.66), accentMat);
      bladeL.position.set(0.04, 0, 0.28);
      const bladeR = bladeL.clone();
      bladeR.position.x = -0.04;
      leftHandAttach.add(bladeL);
      rightHandAttach.add(bladeR);

      const cape = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.9, 0.04), accentMat);
      cape.position.set(0, -0.25, -0.22);
      cape.rotation.x = 0.16;
      chestAttach.add(cape);
    } else {
      // Abyssal Sovereign Malakor: Floating Crystal Crown + Shoulder Void Spikes + Core
      for (let k = -1; k <= 1; k++) {
        const crownSpike = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.28 - Math.abs(k) * 0.06, 5), accentMat);
        crownSpike.position.set(k * 0.09, 0.25, 0.02);
        headAttach.add(crownSpike);
      }
      [-1, 1].forEach((side) => {
        const voidSpike = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.45, 5), accentMat);
        voidSpike.position.set(side * 0.34, 0.2, 0);
        voidSpike.rotation.z = -side * 0.55;
        chestAttach.add(voidSpike);
      });
      const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.15, 0), accentMat);
      core.position.set(0, 0.05, 0.2);
      chestAttach.add(core);
    }
  }

  const eyes = new THREE.Mesh(
    new THREE.BoxGeometry(0.16, 0.042, 0.05),
    role === 'boss' || enemyClass === 'elite_enemy' || enemyClass === 'fast_enemy'
      ? new THREE.MeshBasicMaterial({ color: trimColor })
      : new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4 }),
  );
  eyes.position.set(0, 0.095, 0.115);
  headAttach.add(eyes);

  const shadowGeo = new THREE.PlaneGeometry(1.3, 1.3);
  shadowGeo.rotateX(-Math.PI / 2);
  const contactShadow = new THREE.Mesh(
    shadowGeo,
    new THREE.MeshBasicMaterial({
      map: shadowTexture,
      transparent: true,
      depthWrite: false,
      opacity: 0.58,
    }),
  );
  contactShadow.position.y = 0.03;
  root.add(contactShadow);

  const classScale =
    role === 'boss'
      ? scale
      : enemyClass === 'heavy_enemy'
        ? 1.24
        : enemyClass === 'fast_enemy'
          ? 0.94
          : enemyClass === 'elite_enemy'
            ? 1.08
            : scale;
  root.scale.setScalar(classScale);

  return {
    root,
    skinnedMesh,
    skeleton,
    bones,
    boneMap,
    contactShadow,
    primaryMat,
    secondaryMat,
    accentMat,
    headAttach,
    chestAttach,
    leftHandAttach,
    rightHandAttach,
  };
}

export function applySuitToSkinnedHero(
  rig: SkinnedHumanoidRig,
  suit: SuitDef,
  custom?: SuitCustomization,
): void {
  rig.primaryMat.color.setHex(custom?.primaryColor ?? suit.primaryColor);
  rig.secondaryMat.color.setHex(custom?.secondaryColor ?? suit.secondaryColor);
  rig.accentMat.color.setHex(custom?.accentColor ?? suit.accentColor);
  if (rig.visorMat) {
    const vHex = custom?.visorColor ?? suit.visorColor;
    rig.visorMat.color.setHex(vHex);
    rig.visorMat.emissive.setHex(vHex);
  }
  const acc: SuitAccessory = custom?.accessory ?? 'none';
  if (rig.accessories) {
    rig.accessories.cape.visible = acc === 'cape';
    rig.accessories.wings.visible = acc === 'wings';
    rig.accessories.scarf.visible = acc === 'scarf';
  }
}

export function createRiggedBirdMesh(): RiggedBird {
  const root = new THREE.Group();
  const body = new THREE.Bone();
  body.name = 'BirdBody';
  body.position.set(0, 0.18, 0);

  const neckHead = new THREE.Bone();
  neckHead.name = 'BirdHead';
  neckHead.position.set(0, 0.08, 0.2);

  const tail = new THREE.Bone();
  tail.name = 'BirdTail';
  tail.position.set(0, 0.03, -0.22);

  const leftWingInner = new THREE.Bone();
  leftWingInner.name = 'BirdLWing';
  leftWingInner.position.set(-0.11, 0.04, 0.02);

  const leftWingTip = new THREE.Bone();
  leftWingTip.name = 'BirdLWingTip';
  leftWingTip.position.set(-0.28, 0, 0);

  const rightWingInner = new THREE.Bone();
  rightWingInner.name = 'BirdRWing';
  rightWingInner.position.set(0.11, 0.04, 0.02);

  const rightWingTip = new THREE.Bone();
  rightWingTip.name = 'BirdRWingTip';
  rightWingTip.position.set(0.28, 0, 0);

  leftWingInner.add(leftWingTip);
  rightWingInner.add(rightWingTip);
  body.add(neckHead, tail, leftWingInner, rightWingInner);
  root.add(body);

  const featherMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.65 });
  const wingMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.7 });
  const beakMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.4 });

  const torso = new THREE.Mesh(new THREE.SphereGeometry(0.14, 7, 5), featherMat);
  torso.scale.set(0.85, 0.75, 1.55);
  body.add(torso);

  const headMesh = new THREE.Mesh(new THREE.SphereGeometry(0.085, 6, 5), featherMat);
  headMesh.position.set(0, 0.04, 0.04);
  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.11, 4), beakMat);
  beak.rotation.x = Math.PI / 2;
  beak.position.set(0, 0.03, 0.13);
  neckHead.add(headMesh, beak);

  const tailFeathers = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.02, 0.22), wingMat);
  tailFeathers.position.set(0, 0, -0.1);
  tail.add(tailFeathers);

  const lw1 = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.025, 0.16), wingMat);
  lw1.position.set(-0.14, 0, 0);
  leftWingInner.add(lw1);
  const lw2 = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.02, 0.12), featherMat);
  lw2.position.set(-0.12, 0, -0.01);
  leftWingTip.add(lw2);

  const rw1 = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.025, 0.16), wingMat);
  rw1.position.set(0.14, 0, 0);
  rightWingInner.add(rw1);
  const rw2 = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.02, 0.12), featherMat);
  rw2.position.set(0.12, 0, -0.01);
  rightWingTip.add(rw2);

  return {
    root,
    body,
    neckHead,
    leftWingInner,
    leftWingTip,
    rightWingInner,
    rightWingTip,
    tail,
    bones: [body, neckHead, tail, leftWingInner, leftWingTip, rightWingInner, rightWingTip],
  };
}

export function createRiggedAnimalMesh(kind: 'stray_dog' | 'forest_fox' | 'desert_jackal'): RiggedAnimal {
  const root = new THREE.Group();
  const spine = new THREE.Bone();
  spine.name = 'AnimalSpine';
  spine.position.set(0, 0.44, 0);

  const neckHead = new THREE.Bone();
  neckHead.name = 'AnimalHead';
  neckHead.position.set(0, 0.15, 0.36);

  const tail = new THREE.Bone();
  tail.name = 'AnimalTail';
  tail.position.set(0, 0.08, -0.36);

  const frontLeftLeg = new THREE.Bone();
  frontLeftLeg.name = 'AnimalFLLeg';
  frontLeftLeg.position.set(-0.12, -0.06, 0.24);

  const frontRightLeg = new THREE.Bone();
  frontRightLeg.name = 'AnimalFRLeg';
  frontRightLeg.position.set(0.12, -0.06, 0.24);

  const backLeftLeg = new THREE.Bone();
  backLeftLeg.name = 'AnimalBLLeg';
  backLeftLeg.position.set(-0.12, -0.06, -0.24);

  const backRightLeg = new THREE.Bone();
  backRightLeg.name = 'AnimalBRLeg';
  backRightLeg.position.set(0.12, -0.06, -0.24);

  spine.add(neckHead, tail, frontLeftLeg, frontRightLeg, backLeftLeg, backRightLeg);
  root.add(spine);

  const coatHex =
    kind === 'desert_jackal' ? 0xd97706 : kind === 'forest_fox' ? 0xc2410c : 0x78350f;
  const accentHex =
    kind === 'desert_jackal' ? 0xfde68a : kind === 'forest_fox' ? 0xf8fafc : 0x292524;

  const coatMat = new THREE.MeshStandardMaterial({ color: coatHex, roughness: 0.82 });
  const accentMat = new THREE.MeshStandardMaterial({ color: accentHex, roughness: 0.72 });

  const body = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.28, 0.72), coatMat);
  spine.add(body);

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.21, 0.26), coatMat);
  head.position.set(0, 0.06, 0.06);
  const snout = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.1, 0.14), accentMat);
  snout.position.set(0, 0.01, 0.2);
  const earL = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.16, 4), accentMat);
  earL.position.set(-0.08, 0.2, 0.02);
  const earR = earL.clone();
  earR.position.x = 0.08;
  neckHead.add(head, snout, earL, earR);

  const tailMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.06, 0.34, 5), accentMat);
  tailMesh.rotation.x = -Math.PI / 3;
  tailMesh.position.set(0, 0.06, -0.14);
  tail.add(tailMesh);

  const legGeo = new THREE.CylinderGeometry(0.048, 0.036, 0.38, 6);
  [frontLeftLeg, frontRightLeg, backLeftLeg, backRightLeg].forEach((legBone) => {
    const legMesh = new THREE.Mesh(legGeo, accentMat);
    legMesh.position.y = -0.19;
    legBone.add(legMesh);
  });

  return {
    root,
    spine,
    neckHead,
    tail,
    frontLeftLeg,
    frontRightLeg,
    backLeftLeg,
    backRightLeg,
    bones: [spine, neckHead, tail, frontLeftLeg, frontRightLeg, backLeftLeg, backRightLeg],
  };
}
