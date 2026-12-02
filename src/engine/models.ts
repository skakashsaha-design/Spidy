import * as THREE from 'three';
import { SuitDef, VehicleType } from '../types/game';

export interface HeroRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  torso: THREE.Mesh;
  chestEmblem: THREE.Mesh;
  head: THREE.Group;
  visor: THREE.Mesh;
  pack: THREE.Mesh;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  contactShadow: THREE.Mesh;
  primaryMat: THREE.MeshStandardMaterial;
  secondaryMat: THREE.MeshStandardMaterial;
  accentMat: THREE.MeshStandardMaterial;
  visorMat: THREE.MeshStandardMaterial;
}

export function createHeroRig(
  suit: SuitDef,
  shadowTexture: THREE.Texture,
): HeroRig {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const primaryMat = new THREE.MeshStandardMaterial({
    color: suit.primaryColor,
    roughness: 0.42,
    metalness: 0.25,
  });
  const secondaryMat = new THREE.MeshStandardMaterial({
    color: suit.secondaryColor,
    roughness: 0.78,
    metalness: 0.1,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: suit.accentColor,
    roughness: 0.22,
    metalness: 0.75,
  });
  const visorMat = new THREE.MeshStandardMaterial({
    color: suit.visorColor,
    emissive: suit.visorColor,
    emissiveIntensity: 0.85,
    roughness: 0.15,
    metalness: 0.85,
  });

  // Torso (primary silhouette)
  const torsoGeo = new THREE.BoxGeometry(0.62, 0.74, 0.34);
  const torso = new THREE.Mesh(torsoGeo, primaryMat);
  torso.position.y = 1.15;
  torso.castShadow = true;
  bodyGroup.add(torso);

  // Waist belt & chest emblem (accent details)
  const belt = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.12, 0.36), secondaryMat);
  belt.position.y = 0.82;
  bodyGroup.add(belt);

  const chestEmblem = new THREE.Mesh(new THREE.OctahedronGeometry(0.13, 0), accentMat);
  chestEmblem.scale.set(1.1, 1.3, 0.4);
  chestEmblem.position.set(0, 1.24, 0.18);
  bodyGroup.add(chestEmblem);

  // Bio-Tether Reel Backpack
  const pack = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.42, 8), accentMat);
  pack.position.set(0, 1.18, -0.22);
  bodyGroup.add(pack);

  // Head + Helmet + Glowing Visor
  const head = new THREE.Group();
  head.position.set(0, 1.68, 0);
  const helmet = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24, 0), primaryMat);
  helmet.scale.set(0.92, 1.05, 1.0);
  head.add(helmet);

  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.11, 0.14), visorMat);
  visor.position.set(0, 0.03, 0.16);
  head.add(visor);

  const crest = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.14, 0.28), accentMat);
  crest.position.set(0, 0.19, -0.02);
  head.add(crest);
  bodyGroup.add(head);

  // Articulated Arms (Shoulder -> Forearm -> Tether Gauntlet)
  const makeArm = (side: number) => {
    const arm = new THREE.Group();
    arm.position.set(side * 0.41, 1.44, 0);
    const upper = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.36, 0.18), primaryMat);
    upper.position.y = -0.16;
    arm.add(upper);
    const gauntlet = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.32, 0.16), secondaryMat);
    gauntlet.position.y = -0.46;
    arm.add(gauntlet);
    const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.12, 6), accentMat);
    nozzle.position.set(0, -0.52, 0.09);
    arm.add(nozzle);
    return arm;
  };
  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);
  bodyGroup.add(leftArm, rightArm);

  // Articulated Legs (Thigh -> Boot)
  const makeLeg = (side: number) => {
    const leg = new THREE.Group();
    leg.position.set(side * 0.17, 0.78, 0);
    const thigh = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.4, 0.24), secondaryMat);
    thigh.position.y = -0.2;
    leg.add(thigh);
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.38, 0.25), primaryMat);
    boot.position.set(0, -0.57, 0.02);
    leg.add(boot);
    const kneePad = new THREE.Mesh(new THREE.BoxGeometry(0.23, 0.1, 0.08), accentMat);
    kneePad.position.set(0, -0.38, 0.12);
    leg.add(kneePad);
    return leg;
  };
  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);
  bodyGroup.add(leftLeg, rightLeg);

  // Soft radial contact shadow grounded at y=0.03
  const shadowGeo = new THREE.PlaneGeometry(1.5, 1.5);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTexture,
    transparent: true,
    depthWrite: false,
    opacity: 0.7,
  });
  const contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
  contactShadow.position.y = 0.03;
  root.add(contactShadow);

  return {
    root,
    bodyGroup,
    torso,
    chestEmblem,
    head,
    visor,
    pack,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    contactShadow,
    primaryMat,
    secondaryMat,
    accentMat,
    visorMat,
  };
}

export function applySuitToHero(rig: HeroRig, suit: SuitDef): void {
  rig.primaryMat.color.setHex(suit.primaryColor);
  rig.secondaryMat.color.setHex(suit.secondaryColor);
  rig.accentMat.color.setHex(suit.accentColor);
  rig.visorMat.color.setHex(suit.visorColor);
  rig.visorMat.emissive.setHex(suit.visorColor);
}

export function createNpcRig(
  role: 'civilian' | 'police' | 'criminal' | 'boss',
  accentColor: number,
  shadowTexture: THREE.Texture,
  scale = 1,
): THREE.Group {
  const group = new THREE.Group();

  const bodyColor =
    role === 'police'
      ? 0x1e3a8a
      : role === 'criminal'
        ? 0x3f3f46
        : role === 'boss'
          ? 0x18181b
          : accentColor;
  const trimColor =
    role === 'police'
      ? 0x38bdf8
      : role === 'criminal'
        ? 0xef4444
        : role === 'boss'
          ? accentColor
          : 0x334155;

  const mainMat = new THREE.MeshStandardMaterial({
    color: bodyColor,
    roughness: 0.65,
    metalness: role === 'boss' ? 0.55 : 0.15,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: trimColor,
    roughness: 0.35,
    metalness: 0.45,
    emissive: role === 'boss' ? trimColor : 0x000000,
    emissiveIntensity: role === 'boss' ? 0.35 : 0,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: role === 'boss' ? 0x475569 : 0xe2b89b,
    roughness: 0.72,
    metalness: 0.05,
  });

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.7, 0.32), mainMat);
  torso.position.y = 1.1;
  group.add(torso);

  const badge = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.18, 0.35), trimMat);
  badge.position.y = 1.22;
  group.add(badge);

  const head = new THREE.Mesh(new THREE.DodecahedronGeometry(0.21, 0), skinMat);
  head.position.y = 1.64;
  group.add(head);

  if (role === 'police' || role === 'boss' || role === 'criminal') {
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.12, 0.38), trimMat);
    cap.position.set(0, 1.78, 0.03);
    group.add(cap);
  }

  const lArm = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.58, 0.16), mainMat);
  lArm.position.set(-0.39, 1.08, 0);
  const rArm = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.58, 0.16), mainMat);
  rArm.position.set(0.39, 1.08, 0);
  const lLeg = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.68, 0.2), trimMat);
  lLeg.position.set(-0.15, 0.36, 0);
  const rLeg = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.68, 0.2), trimMat);
  rLeg.position.set(0.15, 0.36, 0);
  group.add(lArm, rArm, lLeg, rLeg);

  const shadowGeo = new THREE.PlaneGeometry(1.3, 1.3);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadow = new THREE.Mesh(
    shadowGeo,
    new THREE.MeshBasicMaterial({
      map: shadowTexture,
      transparent: true,
      depthWrite: false,
      opacity: 0.55,
    }),
  );
  shadow.position.y = 0.03;
  group.add(shadow);

  group.scale.setScalar(scale);
  return group;
}

export function createVehicleMesh(
  type: VehicleType,
  color: number,
  shadowTexture: THREE.Texture,
): THREE.Group {
  const group = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({
    color,
    roughness: 0.28,
    metalness: 0.65,
  });
  const darkMat = new THREE.MeshStandardMaterial({
    color: 0x111827,
    roughness: 0.8,
    metalness: 0.15,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    roughness: 0.12,
    metalness: 0.85,
  });
  const glowMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xfef08a,
    emissiveIntensity: 0.8,
    roughness: 0.2,
  });

  if (type === 'bike' || type === 'motorcycle') {
    const isMoto = type === 'motorcycle';
    const frame = new THREE.Mesh(
      new THREE.BoxGeometry(isMoto ? 0.55 : 0.28, isMoto ? 0.55 : 0.35, isMoto ? 1.8 : 1.5),
      bodyMat,
    );
    frame.position.y = 0.65;
    group.add(frame);

    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.14, 0.6), darkMat);
    seat.position.set(0, 0.94, -0.15);
    group.add(seat);

    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.08, 0.12), darkMat);
    handle.position.set(0, 1.05, 0.65);
    group.add(handle);

    const wheelGeo = new THREE.CylinderGeometry(0.36, 0.36, isMoto ? 0.24 : 0.12, 10);
    wheelGeo.rotateZ(Math.PI / 2);
    const fWheel = new THREE.Mesh(wheelGeo, darkMat);
    fWheel.position.set(0, 0.36, 0.72);
    const bWheel = new THREE.Mesh(wheelGeo, darkMat);
    bWheel.position.set(0, 0.36, -0.72);
    group.add(fWheel, bWheel);

    const headlight = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.16, 0.1), glowMat);
    headlight.position.set(0, 0.88, 0.92);
    group.add(headlight);
  } else if (type === 'car') {
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.65, 4.1), bodyMat);
    chassis.position.y = 0.68;
    group.add(chassis);

    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.58, 2.1), glassMat);
    cabin.position.set(0, 1.24, -0.15);
    group.add(cabin);

    const spoiler = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.1, 0.32), darkMat);
    spoiler.position.set(0, 1.12, -1.85);
    group.add(spoiler);

    const wheelGeo = new THREE.CylinderGeometry(0.38, 0.38, 0.28, 10);
    wheelGeo.rotateZ(Math.PI / 2);
    const wheelOffsets = [
      [-0.95, 0.38, 1.28],
      [0.95, 0.38, 1.28],
      [-0.95, 0.38, -1.28],
      [0.95, 0.38, -1.28],
    ];
    wheelOffsets.forEach(([wx, wy, wz]) => {
      const w = new THREE.Mesh(wheelGeo, darkMat);
      w.position.set(wx, wy, wz);
      group.add(w);
    });

    const headL = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.15, 0.1), glowMat);
    headL.position.set(-0.6, 0.72, 2.05);
    const headR = headL.clone();
    headR.position.x = 0.6;
    group.add(headL, headR);
  } else if (type === 'boat') {
    const hull = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.75, 4.8), bodyMat);
    hull.position.y = 0.45;
    group.add(hull);

    const bow = new THREE.Mesh(new THREE.ConeGeometry(1.1, 1.6, 4), bodyMat);
    bow.rotation.x = Math.PI / 2;
    bow.rotation.y = Math.PI / 4;
    bow.position.set(0, 0.5, 2.9);
    group.add(bow);

    const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.48, 0.9), glassMat);
    windshield.position.set(0, 1.0, 0.7);
    group.add(windshield);

    const outboard = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.7, 0.65), darkMat);
    outboard.position.set(0, 0.65, -2.55);
    group.add(outboard);
  } else {
    // Helicopter
    const fuselage = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.45, 3.6), bodyMat);
    fuselage.position.y = 1.25;
    group.add(fuselage);

    const cockpit = new THREE.Mesh(new THREE.SphereGeometry(0.95, 8, 6), glassMat);
    cockpit.scale.set(0.95, 0.78, 1.15);
    cockpit.position.set(0, 1.32, 1.45);
    group.add(cockpit);

    const tailBoom = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.42, 3.1), bodyMat);
    tailBoom.position.set(0, 1.45, -3.0);
    group.add(tailBoom);

    const skidGeo = new THREE.BoxGeometry(0.12, 0.12, 3.2);
    const lSkid = new THREE.Mesh(skidGeo, darkMat);
    lSkid.position.set(-0.95, 0.12, 0.2);
    const rSkid = new THREE.Mesh(skidGeo, darkMat);
    rSkid.position.set(0.95, 0.12, 0.2);
    group.add(lSkid, rSkid);

    const rotorHub = new THREE.Group();
    rotorHub.name = 'mainRotor';
    rotorHub.position.set(0, 2.15, 0);
    const blade1 = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.06, 0.28), darkMat);
    const blade2 = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.06, 6.2), darkMat);
    rotorHub.add(blade1, blade2);
    group.add(rotorHub);

    const tailRotor = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.2, 0.18), darkMat);
    tailRotor.name = 'tailRotor';
    tailRotor.position.set(0.28, 1.55, -4.4);
    group.add(tailRotor);
  }

  if (type !== 'boat') {
    const shadowGeo = new THREE.PlaneGeometry(type === 'car' || type === 'helicopter' ? 4.2 : 2.2, type === 'car' || type === 'helicopter' ? 4.8 : 2.5);
    shadowGeo.rotateX(-Math.PI / 2);
    const shadow = new THREE.Mesh(
      shadowGeo,
      new THREE.MeshBasicMaterial({
        map: shadowTexture,
        transparent: true,
        depthWrite: false,
        opacity: 0.52,
      }),
    );
    shadow.position.y = 0.03;
    group.add(shadow);
  }

  return group;
}

export function createCompositeTree(height: number, isJungle: boolean): THREE.Group {
  const tree = new THREE.Group();
  const trunkMat = new THREE.MeshStandardMaterial({
    color: isJungle ? 0x4a3423 : 0x5c4033,
    roughness: 0.9,
    metalness: 0.02,
  });
  const leafMat = new THREE.MeshStandardMaterial({
    color: isJungle ? 0x15803d : 0x22c55e,
    roughness: 0.72,
    metalness: 0.04,
  });
  const topLeafMat = new THREE.MeshStandardMaterial({
    color: isJungle ? 0x22c55e : 0x4ade80,
    roughness: 0.65,
    metalness: 0.05,
  });

  const trunkH = height * 0.62;
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(height * 0.045, height * 0.085, trunkH, 7),
    trunkMat,
  );
  trunk.position.y = trunkH / 2;
  tree.add(trunk);

  const crownMain = new THREE.Mesh(
    new THREE.DodecahedronGeometry(height * 0.28, 0),
    leafMat,
  );
  crownMain.scale.set(1.25, 0.72, 1.25);
  crownMain.position.y = trunkH + height * 0.14;
  tree.add(crownMain);

  const crownTop = new THREE.Mesh(
    new THREE.DodecahedronGeometry(height * 0.2, 0),
    topLeafMat,
  );
  crownTop.scale.set(1.15, 0.65, 1.15);
  crownTop.position.set(height * 0.08, trunkH + height * 0.3, -height * 0.06);
  tree.add(crownTop);

  return tree;
}

export function createBirdMesh(): THREE.Group {
  const bird = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.6 });
  const beakMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.4 });
  const body = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.55, 5), mat);
  body.rotation.x = Math.PI / 2;
  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.18, 4), beakMat);
  beak.rotation.x = Math.PI / 2;
  beak.position.z = 0.32;
  const lWing = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.03, 0.2), mat);
  lWing.position.set(-0.28, 0.04, 0);
  lWing.name = 'lWing';
  const rWing = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.03, 0.2), mat);
  rWing.position.set(0.28, 0.04, 0);
  rWing.name = 'rWing';
  bird.add(body, beak, lWing, rWing);
  return bird;
}

export function createFishMesh(color: number): THREE.Group {
  const fish = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.35, metalness: 0.2 });
  const finMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, roughness: 0.4 });
  const body = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), mat);
  body.scale.set(0.6, 0.85, 1.8);
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.28, 3), finMat);
  tail.rotation.x = -Math.PI / 2;
  tail.position.z = -0.38;
  const dorsal = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.18, 0.2), finMat);
  dorsal.position.y = 0.18;
  fish.add(body, tail, dorsal);
  return fish;
}

export function createWildlifeMesh(isDesert: boolean): THREE.Group {
  const group = new THREE.Group();
  const coatMat = new THREE.MeshStandardMaterial({
    color: isDesert ? 0xd97706 : 0x78350f,
    roughness: 0.85,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: isDesert ? 0xfde68a : 0x292524,
    roughness: 0.7,
  });
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.42, 0.95), coatMat);
  body.position.y = 0.55;
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.28, 0.35), accentMat);
  head.position.set(0, 0.82, 0.48);
  const earL = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.22, 4), accentMat);
  earL.position.set(-0.1, 1.0, 0.42);
  const earR = earL.clone();
  earR.position.x = 0.1;
  group.add(body, head, earL, earR);

  const legGeo = new THREE.BoxGeometry(0.11, 0.45, 0.11);
  [
    [-0.16, 0.22, 0.34],
    [0.16, 0.22, 0.34],
    [-0.16, 0.22, -0.34],
    [0.16, 0.22, -0.34],
  ].forEach(([lx, ly, lz]) => {
    const leg = new THREE.Mesh(legGeo, accentMat);
    leg.position.set(lx, ly, lz);
    group.add(leg);
  });
  return group;
}
