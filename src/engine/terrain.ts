import { WATER_LEVEL } from '../data/worldData';
import { BiomeId } from '../types/game';

export interface BuildingCollider {
  id: string;
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
  baseY: number;
  color: number;
  district:
    | 'downtown'
    | 'commercial'
    | 'residential'
    | 'industrial'
    | 'chinatown'
    | 'waterfront'
    | 'desert'
    | 'jungle';
}

export interface TreeAnchor {
  x: number;
  y: number;
  z: number;
  height: number;
  biome: 'jungle' | 'park' | 'island' | 'forest';
}

export function getBiomeAt(x: number, z: number, inCave = false, inSubway = false): BiomeId {
  if (inSubway) return 'subway';
  if (inCave) return 'caves';

  const distCenter = Math.hypot(x, z);
  const dLighthouse = Math.hypot(x - 325, z - 295);
  const dSyndicateIsle = Math.hypot(x - 345, z + 40);
  if (dLighthouse < 48 || dSyndicateIsle < 52) return 'island';

  if (x > 165 && z > 110) {
    if (x < 215 && z < 235) return 'beach';
    return 'ocean';
  }
  if (distCenter > 425) return 'ocean';

  // Jungle North-East
  if (x > 125 && z < -65) return 'jungle';

  // Forest Outskirts North
  if (z < -135 && x >= -70 && x <= 135) return 'forest';

  // Desert South-West
  if (x < -125 && z > 85) return 'desert';

  // Chinatown Market District (West-South-West block)
  if (x <= -66 && x >= -145 && z >= 6 && z <= 82) return 'chinatown';

  // Waterfront & Docks (East harbor fringe)
  if (x >= 122 && x <= 178 && z >= 15 && z <= 112) return 'waterfront';

  // Central Park
  if (x > 6 && x < 56 && z > 6 && z < 56) return 'park';

  // Core City Districts
  if (x < -85 && z < -65) return 'industrial';
  if (x > 25 && z > -60 && z < 110 && x < 125) return 'commercial';
  if (Math.abs(x) <= 65 && Math.abs(z) <= 65) return 'downtown';
  return 'residential';
}

export function groundHeightAt(x: number, z: number, inCave = false): number {
  if (inCave) {
    const poolDist = Math.hypot(x - 10, z + 85);
    const base = Math.sin(x * 0.04) * 0.8 + Math.cos(z * 0.04) * 0.8;
    if (poolDist < 24) {
      return -2.4 + (poolDist / 24) * 1.4;
    }
    return base;
  }

  // Flat city + waterfront boardwalk plateau
  if (x >= -158 && x <= 162 && z >= -158 && z <= 145) {
    return 0;
  }

  const dLighthouse = Math.hypot(x - 325, z - 295);
  if (dLighthouse < 54) {
    return Math.max(WATER_LEVEL - 4, 4.5 * (1 - dLighthouse / 54));
  }

  const dSyndicate = Math.hypot(x - 345, z + 40);
  if (dSyndicate < 58) {
    return Math.max(WATER_LEVEL - 4, 5.2 * (1 - dSyndicate / 58));
  }

  if (x > 165 && z > 105) {
    const seaDepth = Math.min(1, (x - 165) / 140) * Math.min(1, (z - 105) / 140);
    return -0.5 - seaDepth * 8.5;
  }

  const distCenter = Math.hypot(x, z);
  if (distCenter > 410) {
    return -1.0 - Math.min(9, ((distCenter - 410) / 80) * 9);
  }

  if (x > 165 && z < -65) {
    const hill = Math.sin(x * 0.028) * 3.2 + Math.cos(z * 0.032) * 3.0 + 2.2;
    const riverOffset = Math.abs(z + 170 - Math.sin(x * 0.025) * 28);
    if (riverOffset < 14) {
      return -2.6;
    }
    const wfDist = Math.hypot(x - 305, z + 245);
    if (wfDist < 36) {
      return 6.5 * (1 - wfDist / 36) + hill * 0.3;
    }
    return Math.max(0.2, hill);
  }

  if (x < -162 && z > 85) {
    const dunes = Math.sin(x * 0.035 + z * 0.02) * 2.6 + Math.cos(z * 0.04) * 2.1 + 1.5;
    const canyonDist = Math.hypot(x + 295, z - 270);
    if (canyonDist > 38 && canyonDist < 68) {
      return dunes + 6.5;
    }
    if (canyonDist <= 38) {
      return 0.6;
    }
    return Math.max(0.1, dunes);
  }

  // Forest Outskirts rolling hills (North)
  if (z < -158 && x >= -150 && x <= 160) {
    return Math.max(0.15, Math.sin(x * 0.03) * 1.4 + Math.cos(z * 0.03) * 1.4 + 0.8);
  }

  return Math.sin(x * 0.02) * 0.4 + Math.cos(z * 0.02) * 0.4;
}

export function generateWorldLayout(): {
  buildings: BuildingCollider[];
  trees: TreeAnchor[];
} {
  const buildings: BuildingCollider[] = [];
  const trees: TreeAnchor[] = [];

  let seed = 4219;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  const blockCoords = [-108, -82, -41, -19, 19, 41, 82, 108];
  let idx = 0;
  for (const bx of blockCoords) {
    for (const bz of blockCoords) {
      if (Math.abs(bx) < 22 && Math.abs(bz) < 22) continue;
      if (bx > 20 && bx < 55 && bz > 20 && bz < 55) continue;

      const isChinatown = bx <= -70 && bz >= 15 && bz <= 60;
      const isWaterfront = bx >= 100 && bz >= 15 && bz <= 95;
      const isDowntown = !isChinatown && Math.abs(bx) <= 55 && Math.abs(bz) <= 55;
      const isIndustrial = bx < -70 && bz < -55;
      const isCommercial = !isWaterfront && bx > 20 && bz > -55 && bz < 90;

      const w = isIndustrial ? 14 + rand() * 3.5 : 11.5 + rand() * 3.5;
      const d = isIndustrial ? 13.5 + rand() * 3.5 : 11.5 + rand() * 3.5;
      const h = isDowntown
        ? 29 + rand() * 36
        : isChinatown
          ? 12 + rand() * 9
          : isWaterfront
            ? 9 + rand() * 8
            : isCommercial
              ? 18 + rand() * 18
              : isIndustrial
                ? 11 + rand() * 10
                : 10 + rand() * 12;

      const palette = isDowntown
        ? [0x3b4c63, 0x293548, 0x475569, 0x1e293b]
        : isChinatown
          ? [0x991b1b, 0xb91c1c, 0x7f1d1d, 0xb45309]
          : isWaterfront
            ? [0x0e7490, 0x475569, 0x0284c7, 0x64748b]
            : isCommercial
              ? [0x3b82f6, 0x0284c7, 0x475569, 0x2563eb]
              : isIndustrial
                ? [0x92400e, 0x57534e, 0x78350f, 0x9a3412]
                : [0x94a3b8, 0x64748b, 0x78716c, 0xa8a29e];

      buildings.push({
        id: `b_${idx++}`,
        x: bx + (rand() - 0.5) * 1.4,
        z: bz + (rand() - 0.5) * 1.4,
        w,
        d,
        h,
        baseY: 0,
        color: palette[idx % palette.length],
        district: isChinatown
          ? 'chinatown'
          : isWaterfront
            ? 'waterfront'
            : isDowntown
              ? 'downtown'
              : isCommercial
                ? 'commercial'
                : isIndustrial
                  ? 'industrial'
                  : 'residential',
      });
    }
  }

  // Waterfront Docks Warehouses
  [
    { x: 142, z: 36, w: 12, d: 10, h: 8 },
    { x: 142, z: 92, w: 13, d: 11, h: 9 },
  ].forEach((wh, i) => {
    buildings.push({
      id: `wf_${i}`,
      x: wh.x,
      z: wh.z,
      w: wh.w,
      d: wh.d,
      h: wh.h,
      baseY: 0,
      color: 0x0f766e,
      district: 'waterfront',
    });
  });

  // Desert Ochre Outpost huts
  const desertHuts = [
    { x: -235, z: 190, w: 12, d: 10, h: 7 },
    { x: -210, z: 175, w: 9, d: 8, h: 5.5 },
    { x: -255, z: 205, w: 10, d: 9, h: 6 },
    { x: -195, z: 135, w: 11, d: 8, h: 6 },
  ];
  desertHuts.forEach((dh, i) => {
    buildings.push({
      id: `dh_${i}`,
      x: dh.x,
      z: dh.z,
      w: dh.w,
      d: dh.d,
      h: dh.h,
      baseY: groundHeightAt(dh.x, dh.z),
      color: 0xb45309,
      district: 'desert',
    });
  });

  // Jungle Giant Canopy Trees (Swingable!)
  for (let i = 0; i < 65; i++) {
    const tx = 140 + rand() * 210;
    const tz = -80 - rand() * 230;
    const ty = groundHeightAt(tx, tz);
    if (ty <= WATER_LEVEL + 0.3) continue;
    trees.push({
      x: tx,
      y: ty,
      z: tz,
      height: 15 + rand() * 14,
      biome: 'jungle',
    });
  }

  // Forest Outskirts Trees (Northern green belt)
  for (let i = 0; i < 34; i++) {
    const tx = -95 + rand() * 210;
    const tz = -155 - rand() * 95;
    const ty = groundHeightAt(tx, tz);
    trees.push({
      x: tx,
      y: ty,
      z: tz,
      height: 11 + rand() * 8,
      biome: 'forest',
    });
  }

  // City Park & Beach Trees
  for (let i = 0; i < 22; i++) {
    const tx = 14 + rand() * 34;
    const tz = 14 + rand() * 34;
    trees.push({ x: tx, y: 0, z: tz, height: 8 + rand() * 5, biome: 'park' });
  }
  for (let i = 0; i < 14; i++) {
    const tx = 175 + rand() * 35;
    const tz = 135 + rand() * 90;
    const ty = groundHeightAt(tx, tz);
    if (ty > WATER_LEVEL + 0.4) {
      trees.push({ x: tx, y: ty, z: tz, height: 9 + rand() * 5, biome: 'island' });
    }
  }

  return { buildings, trees };
}
