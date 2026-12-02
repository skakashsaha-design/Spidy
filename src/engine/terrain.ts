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
  district: 'downtown' | 'commercial' | 'residential' | 'industrial' | 'desert' | 'jungle';
}

export interface TreeAnchor {
  x: number;
  y: number;
  z: number;
  height: number;
  biome: 'jungle' | 'park' | 'island';
}

export function getBiomeAt(x: number, z: number, inCave = false): BiomeId {
  if (inCave) return 'caves';

  // Islands & Ocean in South-East / Perimeter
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

  // Desert South-West
  if (x < -125 && z > 85) return 'desert';

  // City Districts
  if (x < -85 && z < -65) return 'industrial';
  if (x > 25 && z > -60 && z < 110 && x < 145) return 'commercial';
  if (Math.abs(x) <= 95 && Math.abs(z) <= 95) return 'downtown';
  return 'residential';
}

export function groundHeightAt(x: number, z: number, inCave = false): number {
  if (inCave) {
    // Subterranean undulating cave floor with central pool depression
    const poolDist = Math.hypot(x - 10, z + 85);
    const base = Math.sin(x * 0.04) * 0.8 + Math.cos(z * 0.04) * 0.8;
    if (poolDist < 24) {
      return -2.4 + (poolDist / 24) * 1.4;
    }
    return base;
  }

  // City flat plateau
  if (x > -140 && x < 140 && z > -140 && z < 120) {
    return 0;
  }

  // Lighthouse Island
  const dLighthouse = Math.hypot(x - 325, z - 295);
  if (dLighthouse < 54) {
    return Math.max(WATER_LEVEL - 4, 4.5 * (1 - dLighthouse / 54));
  }

  // Syndicate Island
  const dSyndicate = Math.hypot(x - 345, z + 40);
  if (dSyndicate < 58) {
    return Math.max(WATER_LEVEL - 4, 5.2 * (1 - dSyndicate / 58));
  }

  // Ocean & Beach slope in South-East
  if (x > 155 && z > 95) {
    const seaDepth = Math.min(1, (x - 155) / 140) * Math.min(1, (z - 95) / 140);
    return -0.5 - seaDepth * 8.5;
  }

  // Outer perimeter ocean dropoff
  const distCenter = Math.hypot(x, z);
  if (distCenter > 410) {
    return -1.0 - Math.min(9, ((distCenter - 410) / 80) * 9);
  }

  // Jungle hills, waterfall cliff & river channel
  if (x > 125 && z < -65) {
    const hill = Math.sin(x * 0.028) * 3.2 + Math.cos(z * 0.032) * 3.0 + 2.2;
    // River carving
    const riverOffset = Math.abs(z + 170 - Math.sin(x * 0.025) * 28);
    if (riverOffset < 14) {
      return -2.6;
    }
    // Waterfall plateau near (290, -240)
    const wfDist = Math.hypot(x - 305, z + 245);
    if (wfDist < 36) {
      return 6.5 * (1 - wfDist / 36) + hill * 0.3;
    }
    return Math.max(0.2, hill);
  }

  // Desert dunes & canyon rim
  if (x < -125 && z > 85) {
    const dunes = Math.sin(x * 0.035 + z * 0.02) * 2.6 + Math.cos(z * 0.04) * 2.1 + 1.5;
    const canyonDist = Math.hypot(x + 295, z - 270);
    if (canyonDist > 38 && canyonDist < 68) {
      return dunes + 6.5; // Canyon ridge surrounding boss arena
    }
    if (canyonDist <= 38) {
      return 0.6; // Flat boss arena floor
    }
    return Math.max(0.1, dunes);
  }

  // Gentle parks & outskirts
  return Math.sin(x * 0.02) * 0.6 + Math.cos(z * 0.02) * 0.6;
}

export function generateWorldLayout(): {
  buildings: BuildingCollider[];
  trees: TreeAnchor[];
} {
  const buildings: BuildingCollider[] = [];
  const trees: TreeAnchor[] = [];

  // Deterministic pseudo-random helper
  let seed = 4219;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  // City Grid Buildings (avoiding main avenues at x=0, z=0, x=±60, z=±60)
  const blockCoords = [-115, -80, -45, -18, 18, 45, 80, 115];
  let idx = 0;
  for (const bx of blockCoords) {
    for (const bz of blockCoords) {
      // Leave central plaza & parks clear
      if (Math.abs(bx) < 22 && Math.abs(bz) < 22) continue;
      if (bx === 45 && bz === 45) continue; // City Park

      const isDowntown = Math.abs(bx) <= 55 && Math.abs(bz) <= 55;
      const isIndustrial = bx < -70 && bz < -55;
      const isCommercial = bx > 20 && bz > -55 && bz < 90;

      const w = isIndustrial ? 16 + rand() * 8 : 11 + rand() * 6;
      const d = isIndustrial ? 15 + rand() * 8 : 11 + rand() * 6;
      const h = isDowntown
        ? 26 + rand() * 34
        : isCommercial
          ? 16 + rand() * 18
          : isIndustrial
            ? 10 + rand() * 10
            : 9 + rand() * 12;

      const palette = isDowntown
        ? [0x334155, 0x1e293b, 0x475569, 0x0f172a]
        : isCommercial
          ? [0x3b82f6, 0x0284c7, 0x475569, 0x334155]
          : isIndustrial
            ? [0x78350f, 0x57534e, 0x44403c, 0x9a3412]
            : [0x94a3b8, 0x64748b, 0x78716c, 0xa8a29e];

      buildings.push({
        id: `b_${idx++}`,
        x: bx + (rand() - 0.5) * 4,
        z: bz + (rand() - 0.5) * 4,
        w,
        d,
        h,
        baseY: 0,
        color: palette[idx % palette.length],
        district: isDowntown
          ? 'downtown'
          : isCommercial
            ? 'commercial'
            : isIndustrial
              ? 'industrial'
              : 'residential',
      });
    }
  }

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

  // City Park & Beach Trees
  for (let i = 0; i < 22; i++) {
    const tx = 35 + rand() * 28;
    const tz = 35 + rand() * 28;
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
