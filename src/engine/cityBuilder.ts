import * as THREE from 'three';
import { SUBWAY_STATIONS } from '../data/worldData';
import { createVehicleMesh } from './models';
import { BuildingCollider } from './terrain';
import { ProceduralTexturePack } from './textures';

export interface TrafficCar {
  mesh: THREE.Group;
  axis: 'x' | 'z';
  laneCoord: number;
  pos: number;
  dir: 1 | -1;
  speed: number;
  x: number;
  z: number;
  isPolice?: boolean;
  sirenBar?: THREE.Mesh;
}

export interface CityBuildResult {
  buildingMat: THREE.MeshStandardMaterial;
  lampBulbs: THREE.Mesh[];
  streetLamps: { x: number; z: number; group: THREE.Group }[];
  buildingGroups: { data: BuildingCollider; group: THREE.Group }[];
  trafficCars: TrafficCar[];
  policeCruisers: TrafficCar[];
  billboardMats: THREE.MeshStandardMaterial[];
  lanternMats: THREE.MeshStandardMaterial[];
}

/**
 * Builds stylized non-Z-fighting 3D city roads, crosswalks, raised sidewalks,
 * traffic lights, Park Fountain plaza, Chinatown Market (pagoda roofs, gate arch,
 * hanging lanterns, stalls), Waterfront Docks & Shipping Containers, Subway Totem
 * portals, NMPD Police Cruisers, and ambient traffic.
 */
export function buildStylizedCity(
  worldGroup: THREE.Group,
  buildings: BuildingCollider[],
  textures: ProceduralTexturePack,
): CityBuildResult {
  const lampBulbs: THREE.Mesh[] = [];
  const streetLamps: { x: number; z: number; group: THREE.Group }[] = [];
  const buildingGroups: { data: BuildingCollider; group: THREE.Group }[] = [];
  const billboardMats: THREE.MeshStandardMaterial[] = [];
  const lanternMats: THREE.MeshStandardMaterial[] = [];

  // 1. Clean Non-Overlapping Roads & Intersection Pads
  const avenueCoords = [-60, 0, 60];
  const roadSegments = [
    [-145, -66],
    [-54, -6],
    [6, 54],
    [66, 135],
  ];
  const roadTexSeg = textures.roadAsphalt.clone();
  roadTexSeg.repeat.set(1, 5);
  roadTexSeg.needsUpdate = true;

  const roadMat = new THREE.MeshStandardMaterial({
    map: roadTexSeg,
    roughness: 0.8,
  });
  const intersectionMat = new THREE.MeshStandardMaterial({
    color: 0x1e2530,
    roughness: 0.82,
  });
  const crosswalkMat = new THREE.MeshStandardMaterial({
    map: textures.crosswalk,
    roughness: 0.72,
  });
  const sidewalkTex = textures.sidewalkTile.clone();
  sidewalkTex.repeat.set(8, 8);
  sidewalkTex.needsUpdate = true;
  const sidewalkMat = new THREE.MeshStandardMaterial({
    map: sidewalkTex,
    roughness: 0.85,
  });

  const blockBounds: [number, number][] = [
    [-138, -66.5],
    [-53.5, -6.5],
    [6.5, 53.5],
    [66.5, 132],
  ];
  const curbGeo = new THREE.BoxGeometry(1, 0.22, 1);
  const blockPads: { cx: number; cz: number; w: number; d: number }[] = [];
  for (const [x0, x1] of blockBounds) {
    for (const [z0, z1] of blockBounds) {
      blockPads.push({ cx: (x0 + x1) * 0.5, cz: (z0 + z1) * 0.5, w: x1 - x0, d: z1 - z0 });
    }
  }
  const sidewalkInst = new THREE.InstancedMesh(curbGeo, sidewalkMat, blockPads.length);
  const dummy = new THREE.Object3D();
  blockPads.forEach((pad, idx) => {
    dummy.position.set(pad.cx, 0.11, pad.cz);
    dummy.scale.set(pad.w, 1, pad.d);
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    sidewalkInst.setMatrixAt(idx, dummy.matrix);
    if (pad.cx > 6.5 && pad.cx < 53.5 && pad.cz > 6.5 && pad.cz < 53.5) {
      sidewalkInst.setColorAt(idx, new THREE.Color(0x22c55e));
    } else if (pad.cx < -66.5 && pad.cz > 6.5 && pad.cz < 53.5) {
      sidewalkInst.setColorAt(idx, new THREE.Color(0xb45309)); // Chinatown warm stone
    } else if (Math.abs(pad.cx) < 1 && Math.abs(pad.cz) < 1) {
      sidewalkInst.setColorAt(idx, new THREE.Color(0x94a3b8));
    } else {
      sidewalkInst.setColorAt(idx, new THREE.Color(0xcbd5e1));
    }
  });
  sidewalkInst.instanceMatrix.needsUpdate = true;
  if (sidewalkInst.instanceColor) sidewalkInst.instanceColor.needsUpdate = true;
  sidewalkInst.computeBoundingSphere();
  worldGroup.add(sidewalkInst);

  const cwGeo = new THREE.PlaneGeometry(11.4, 3.2);
  for (const ax of avenueCoords) {
    for (const [s0, s1] of roadSegments) {
      const len = s1 - s0;
      const mid = (s0 + s1) * 0.5;
      const rNS = new THREE.Mesh(new THREE.PlaneGeometry(13, len), roadMat);
      rNS.rotation.x = -Math.PI / 2;
      rNS.position.set(ax, 0.08, mid);
      worldGroup.add(rNS);

      const rEW = new THREE.Mesh(new THREE.PlaneGeometry(13, len), roadMat);
      rEW.rotation.x = -Math.PI / 2;
      rEW.rotation.z = Math.PI / 2;
      rEW.position.set(mid, 0.08, ax);
      worldGroup.add(rEW);
    }

    for (const az of avenueCoords) {
      const pad = new THREE.Mesh(new THREE.PlaneGeometry(13.2, 13.2), intersectionMat);
      pad.rotation.x = -Math.PI / 2;
      pad.position.set(ax, 0.085, az);
      worldGroup.add(pad);

      [
        [0, -7.8, 0],
        [0, 7.8, 0],
        [-7.8, 0, Math.PI / 2],
        [7.8, 0, Math.PI / 2],
      ].forEach(([ox, oz, ry]) => {
        const cw = new THREE.Mesh(cwGeo, crosswalkMat);
        cw.rotation.x = -Math.PI / 2;
        cw.rotation.z = ry;
        cw.position.set(ax + ox, 0.095, az + oz);
        worldGroup.add(cw);
      });
    }
  }

  // 2. Central Park Plaza
  const parkGroup = new THREE.Group();
  const pathMat = new THREE.MeshStandardMaterial({ color: 0xd6d3d1, roughness: 0.9 });
  const parkPathH = new THREE.Mesh(new THREE.BoxGeometry(44, 0.06, 4.2), pathMat);
  parkPathH.position.set(30, 0.23, 30);
  const parkPathV = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.06, 44), pathMat);
  parkPathV.position.set(30, 0.23, 30);
  parkGroup.add(parkPathH, parkPathV);

  const stoneMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.65 });
  const basin = new THREE.Mesh(new THREE.CylinderGeometry(4.6, 5.0, 0.75, 14), stoneMat);
  basin.position.set(30, 0.55, 30);
  const fountainWater = new THREE.Mesh(
    new THREE.CylinderGeometry(4.2, 4.2, 0.15, 14),
    new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.12, metalness: 0.3 }),
  );
  fountainWater.position.set(30, 0.88, 30);
  const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.85, 2.4, 8), stoneMat);
  spire.position.set(30, 1.8, 30);
  parkGroup.add(basin, fountainWater, spire);
  worldGroup.add(parkGroup);

  // 3. Chinatown Market Archway (Paifang), Lantern Strings & Market Stalls
  const crimsonMat = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.5 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.35, metalness: 0.6 });
  const gateGroup = new THREE.Group();
  gateGroup.position.set(-67, 0.2, 34);
  [-4.6, 4.6].forEach((oz) => {
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.52, 9, 8), crimsonMat);
    pillar.position.set(0, 4.5, oz);
    gateGroup.add(pillar);
  });
  const topBeam = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.1, 12.2), crimsonMat);
  topBeam.position.set(0, 8.6, 0);
  const topRoof = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.65, 13.8), goldMat);
  topRoof.position.set(0, 9.45, 0);
  gateGroup.add(topBeam, topRoof);
  worldGroup.add(gateGroup);

  const lanternMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xf97316,
    emissiveIntensity: 0.85,
    roughness: 0.3,
  });
  lanternMats.push(lanternMat);
  for (let i = 0; i < 8; i++) {
    const lx = -74 - (i % 4) * 11;
    const lz = i < 4 ? 26 : 44;
    const lantern = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.95, 8), lanternMat);
    lantern.position.set(lx, 5.4, lz);
    worldGroup.add(lantern);
  }
  // Market Food Stalls
  [
    [-86, 36],
    [-102, 36],
    [-92, 46],
  ].forEach(([sx, sz], idx) => {
    const stall = new THREE.Group();
    stall.position.set(sx, 0.22, sz);
    const counter = new THREE.Mesh(new THREE.BoxGeometry(3.8, 1.2, 2.0), new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.8 }));
    counter.position.y = 0.6;
    const canopy = new THREE.Mesh(
      new THREE.BoxGeometry(4.2, 0.3, 2.6),
      idx % 2 === 0 ? crimsonMat : goldMat,
    );
    canopy.position.y = 2.8;
    stall.add(counter, canopy);
    worldGroup.add(stall);
  });

  // 4. Waterfront Harbor Piers & Shipping Containers
  const pierMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.88 });
  [48, 78].forEach((pz) => {
    const pierDeck = new THREE.Mesh(new THREE.BoxGeometry(28, 0.55, 6.2), pierMat);
    pierDeck.position.set(158, 0.2, pz);
    worldGroup.add(pierDeck);
  });
  const cargoColors = [0x0284c7, 0xd97706, 0x059669, 0xdc2626];
  [
    [146, 56],
    [146, 62],
    [152, 56],
  ].forEach(([cx, cz], idx) => {
    const cont = new THREE.Mesh(
      new THREE.BoxGeometry(5.5, 2.8, 2.6),
      new THREE.MeshStandardMaterial({ color: cargoColors[idx % cargoColors.length], roughness: 0.6 }),
    );
    cont.position.set(cx, 1.6, cz);
    worldGroup.add(cont);
  });

  // 5. Subway Station Kiosk Entrances
  const subTotemMat = new THREE.MeshStandardMaterial({
    color: 0x06b6d4,
    emissive: 0x22d3ee,
    emissiveIntensity: 0.75,
  });
  SUBWAY_STATIONS.forEach((st) => {
    const g = new THREE.Group();
    g.position.set(st.x, 0.2, st.z);
    const hood = new THREE.Mesh(
      new THREE.BoxGeometry(4.4, 2.8, 3.6),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5 }),
    );
    hood.position.y = 1.4;
    const sign = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.7, 0.4), subTotemMat);
    sign.position.set(0, 3.1, 1.7);
    const steps = new THREE.Mesh(
      new THREE.BoxGeometry(3.2, 0.4, 2.4),
      new THREE.MeshStandardMaterial({ color: 0x475569 }),
    );
    steps.position.set(0, 0.2, 1.9);
    g.add(hood, sign, steps);
    worldGroup.add(g);
  });

  // 6. Traffic Lights, Benches, Hydrants, Streetlamps
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.7, roughness: 0.3 });
  const redLightMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
  const greenLightMat = new THREE.MeshBasicMaterial({ color: 0x22c55e });
  const benchMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.8 });
  const hydrantMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.4 });

  avenueCoords.forEach((ax) => {
    avenueCoords.forEach((az) => {
      [
        [7.2, 7.2, 0],
        [-7.2, -7.2, Math.PI],
      ].forEach(([ox, oz, rot]) => {
        const tl = new THREE.Group();
        tl.position.set(ax + ox, 0.2, az + oz);
        tl.rotation.y = rot;
        const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 5.2, 6), poleMat);
        mast.position.y = 2.6;
        const arm = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.12, 0.12), poleMat);
        arm.position.set(-1.1, 5.05, 0);
        const housing = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.95, 0.35), poleMat);
        housing.position.set(-1.9, 4.7, 0);
        const sig = new THREE.Mesh(
          new THREE.BoxGeometry(0.24, 0.24, 0.4),
          (ax + az) % 120 === 0 ? greenLightMat : redLightMat,
        );
        sig.position.set(-1.9, 4.45, 0);
        tl.add(mast, arm, housing, sig);
        worldGroup.add(tl);
      });
    });
  });

  const benchCoords: [number, number, number][] = [
    [22, 26.8, 0],
    [38, 26.8, 0],
    [22, 33.2, Math.PI],
    [38, 33.2, Math.PI],
    [7.8, 25, Math.PI / 2],
    [-7.8, -25, -Math.PI / 2],
    [7.8, -32, Math.PI / 2],
  ];
  const benchInst = new THREE.InstancedMesh(new THREE.BoxGeometry(2.0, 0.55, 0.72), benchMat, benchCoords.length);
  benchCoords.forEach(([bx, bz, rot], i) => {
    dummy.position.set(bx, 0.48, bz);
    dummy.scale.set(1, 1, 1);
    dummy.rotation.set(0, rot, 0);
    dummy.updateMatrix();
    benchInst.setMatrixAt(i, dummy.matrix);
  });
  benchInst.instanceMatrix.needsUpdate = true;
  benchInst.computeBoundingSphere();
  worldGroup.add(benchInst);

  const hydInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.18, 0.22, 0.85, 6), hydrantMat, 12);
  let hi = 0;
  for (const ax of avenueCoords) {
    for (const p of [-90, -28, 28, 90]) {
      if (hi >= 12) break;
      dummy.position.set(ax + 7.2, 0.62, p);
      dummy.scale.set(1, 1, 1);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      hydInst.setMatrixAt(hi++, dummy.matrix);
    }
  }
  hydInst.instanceMatrix.needsUpdate = true;
  hydInst.computeBoundingSphere();
  worldGroup.add(hydInst);

  const bulbMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xfef08a,
    emissiveIntensity: 0.15,
  });
  for (let p = -112; p <= 112; p += 28) {
    if (Math.abs(p) < 10 || Math.abs(Math.abs(p) - 60) < 10) continue;
    [
      { x: 7.4, z: p, rot: Math.PI },
      { x: -7.4, z: p, rot: 0 },
      { x: p, z: 7.4, rot: -Math.PI / 2 },
    ].forEach((lp) => {
      const g = new THREE.Group();
      g.position.set(lp.x, 0.2, lp.z);
      g.rotation.y = lp.rot;
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 5.4, 6), poleMat);
      pole.position.y = 2.7;
      const arm = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.1, 0.12), poleMat);
      arm.position.set(0.48, 5.32, 0);
      const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.14, 0.28), bulbMat);
      bulb.position.set(0.92, 5.2, 0);
      lampBulbs.push(bulb);
      g.add(pole, arm, bulb);
      worldGroup.add(g);
      streetLamps.push({ x: lp.x, z: lp.z, group: g });
    });
  }

  // 7. Stylized Multi-Tier Buildings (+ Chinatown Pagoda Roofs)
  const buildingMat = new THREE.MeshStandardMaterial({
    map: textures.buildingFacade,
    emissiveMap: textures.buildingEmissive,
    emissive: new THREE.Color(0xfef08a),
    emissiveIntensity: 0.06,
    roughness: 0.52,
    metalness: 0.22,
  });
  const chinatownMatBase = new THREE.MeshStandardMaterial({
    map: textures.chinatownFacade,
    roughness: 0.58,
  });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.72, metalness: 0.35 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.35, metalness: 0.6 });
  const shopfrontMat = new THREE.MeshStandardMaterial({
    color: 0x0ea5e9,
    emissive: 0x38bdf8,
    emissiveIntensity: 0.35,
    roughness: 0.2,
  });
  const awningPalette = [0xef4444, 0x0284c7, 0x16a34a, 0xd97706];
  const neonPalette = [0x38bdf8, 0xf43f5e, 0xfacc15, 0xa855f7];

  buildings.forEach((b, idx) => {
    const g = new THREE.Group();
    g.position.set(b.x, b.baseY, b.z);

    const plinth = new THREE.Mesh(new THREE.BoxGeometry(b.w + 0.7, 3.0, b.d + 0.7), roofMat);
    plinth.position.y = 1.5;
    g.add(plinth);

    if (b.district !== 'desert' && b.district !== 'industrial') {
      const storeWindow = new THREE.Mesh(new THREE.BoxGeometry(b.w + 0.76, 1.5, b.d * 0.65), shopfrontMat);
      storeWindow.position.y = 1.35;
      g.add(storeWindow);

      const awning = new THREE.Mesh(
        new THREE.BoxGeometry(b.w + 1.2, 0.28, b.d * 0.45),
        new THREE.MeshStandardMaterial({
          color: b.district === 'chinatown' ? 0xdc2626 : awningPalette[idx % awningPalette.length],
          roughness: 0.6,
        }),
      );
      awning.position.set(0, 2.55, 0);
      g.add(awning);
    }

    const mat = b.district === 'chinatown' ? chinatownMatBase : buildingMat.clone();
    if (b.district !== 'chinatown') mat.color.setHex(b.color);
    const bodyH = Math.max(3, b.h - 3);
    const mainBody = new THREE.Mesh(new THREE.BoxGeometry(b.w, bodyH, b.d), mat);
    mainBody.position.y = 3 + bodyH * 0.5;
    g.add(mainBody);

    if (b.district === 'chinatown') {
      const pagodaTier = new THREE.Mesh(
        new THREE.ConeGeometry(Math.max(b.w, b.d) * 0.78, 3.2, 4),
        crimsonMat,
      );
      pagodaTier.rotation.y = Math.PI / 4;
      pagodaTier.position.y = b.h + 1.4;
      g.add(pagodaTier);
    } else {
      const cornice = new THREE.Mesh(new THREE.BoxGeometry(b.w + 0.65, 0.55, b.d + 0.65), trimMat);
      cornice.position.y = b.h + 0.25;
      g.add(cornice);

      const penthouse = new THREE.Mesh(new THREE.BoxGeometry(b.w * 0.58, 2.4, b.d * 0.58), roofMat);
      penthouse.position.y = b.h + 1.2;
      g.add(penthouse);

      const hvac = new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.1, 1.7), trimMat);
      hvac.position.set(b.w * 0.24, b.h + 0.85, -b.d * 0.22);
      g.add(hvac);
    }

    if (b.district === 'residential' || b.district === 'commercial') {
      const wt = new THREE.Mesh(
        new THREE.CylinderGeometry(0.95, 0.95, 2.1, 8),
        new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.8 }),
      );
      wt.position.set(-b.w * 0.26, b.h + 2.2, b.d * 0.22);
      const wtRoof = new THREE.Mesh(new THREE.ConeGeometry(1.1, 0.85, 8), roofMat);
      wtRoof.position.set(-b.w * 0.26, b.h + 3.65, b.d * 0.22);
      g.add(wt, wtRoof);
    }

    if (b.h > 28) {
      const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.22, 7.5, 6), trimMat);
      antenna.position.y = b.h + 5.8;
      g.add(antenna);
    }

    if ((b.district === 'commercial' || b.district === 'downtown') && idx % 3 === 0) {
      const neonCol = neonPalette[idx % neonPalette.length];
      const bbMat = new THREE.MeshStandardMaterial({
        color: neonCol,
        emissive: neonCol,
        emissiveIntensity: 0.72,
        roughness: 0.25,
      });
      billboardMats.push(bbMat);
      const board = new THREE.Mesh(new THREE.BoxGeometry(b.w * 0.72, 2.6, 0.35), bbMat);
      board.position.set(0, Math.min(b.h * 0.65, 16), b.d * 0.52 + 0.15);
      g.add(board);
    }

    worldGroup.add(g);
    buildingGroups.push({ data: b, group: g });
  });

  // 8. Ambient Traffic + NMPD Police Patrol Cruisers
  const trafficCars: TrafficCar[] = [];
  const policeCruisers: TrafficCar[] = [];
  const carColors = [0xef4444, 0x3b82f6, 0xfacc15, 0xe2e8f0, 0x10b981, 0xf97316, 0x6366f1, 0x94a3b8];
  const routeDefs: { axis: 'x' | 'z'; laneCoord: number; dir: 1 | -1; startPos: number; isPolice?: boolean }[] = [
    { axis: 'z', laneCoord: 3.1, dir: 1, startPos: -95 },
    { axis: 'z', laneCoord: -3.1, dir: -1, startPos: 85 },
    { axis: 'x', laneCoord: 3.1, dir: 1, startPos: -80 },
    { axis: 'x', laneCoord: -3.1, dir: -1, startPos: 70 },
    { axis: 'z', laneCoord: 63.1, dir: 1, startPos: -40 },
    { axis: 'z', laneCoord: -63.1, dir: -1, startPos: 40 },
    { axis: 'x', laneCoord: 63.1, dir: 1, startPos: -30, isPolice: true },
    { axis: 'x', laneCoord: -63.1, dir: -1, startPos: 55, isPolice: true },
  ];

  routeDefs.forEach((rt, idx) => {
    const carMesh = createVehicleMesh(
      'car',
      rt.isPolice ? 0x0f172a : carColors[idx % carColors.length],
      textures.contactShadow,
    );
    let sirenBar: THREE.Mesh | undefined;
    if (rt.isPolice) {
      sirenBar = new THREE.Mesh(
        new THREE.BoxGeometry(1.1, 0.22, 0.35),
        new THREE.MeshBasicMaterial({ color: 0x38bdf8 }),
      );
      sirenBar.position.set(0, 1.56, 0);
      carMesh.add(sirenBar);
    }

    const x = rt.axis === 'x' ? rt.startPos : rt.laneCoord;
    const z = rt.axis === 'z' ? rt.startPos : rt.laneCoord;
    carMesh.position.set(x, 0.08, z);
    carMesh.rotation.y =
      rt.axis === 'z' ? (rt.dir > 0 ? 0 : Math.PI) : rt.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
    worldGroup.add(carMesh);
    const entry: TrafficCar = {
      mesh: carMesh,
      axis: rt.axis,
      laneCoord: rt.laneCoord,
      pos: rt.startPos,
      dir: rt.dir,
      speed: (rt.isPolice ? 15 : 11) + (idx % 3) * 2.2,
      x,
      z,
      isPolice: rt.isPolice,
      sirenBar,
    };
    trafficCars.push(entry);
    if (rt.isPolice) policeCruisers.push(entry);
  });

  return {
    buildingMat,
    lampBulbs,
    streetLamps,
    buildingGroups,
    trafficCars,
    policeCruisers,
    billboardMats,
    lanternMats,
  };
}
