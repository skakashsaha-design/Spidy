import * as THREE from 'three';

export interface ProceduralTexturePack {
  buildingFacade: THREE.CanvasTexture;
  buildingEmissive: THREE.CanvasTexture;
  chinatownFacade: THREE.CanvasTexture;
  roadAsphalt: THREE.CanvasTexture;
  sidewalkTile: THREE.CanvasTexture;
  crosswalk: THREE.CanvasTexture;
  terrainNoise: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  waterRipple: THREE.CanvasTexture;
  suitWeaveMap: THREE.CanvasTexture;
  suitWeaveBump: THREE.CanvasTexture;
  dispose: () => void;
}

export function createProceduralTextures(
  renderer: THREE.WebGLRenderer,
  lowRes: boolean,
): ProceduralTexturePack {
  const size = lowRes ? 128 : 256;
  const maxAniso = Math.min(renderer.capabilities.getMaxAnisotropy(), lowRes ? 2 : 4);

  // 1. Stylized Architectural Building Facade & Crisp Night Windows
  const bCanvas = document.createElement('canvas');
  bCanvas.width = size;
  bCanvas.height = size;
  const bCtx = bCanvas.getContext('2d')!;
  bCtx.fillStyle = '#475569';
  bCtx.fillRect(0, 0, size, size);

  const eCanvas = document.createElement('canvas');
  eCanvas.width = size;
  eCanvas.height = size;
  const eCtx = eCanvas.getContext('2d')!;
  eCtx.fillStyle = '#000000';
  eCtx.fillRect(0, 0, size, size);

  const cols = 6;
  const rows = 10;
  const cellW = size / cols;
  const cellH = size / rows;
  const padX = cellW * 0.16;
  const padY = cellH * 0.2;

  bCtx.fillStyle = '#334155';
  for (let c = 0; c < cols; c++) {
    bCtx.fillRect(c * cellW, 0, Math.max(2, padX * 0.45), size);
  }
  for (let r = 0; r < rows; r++) {
    bCtx.fillStyle = '#64748b';
    bCtx.fillRect(0, r * cellH, size, Math.max(2, padY * 0.55));
  }

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const wx = c * cellW + padX;
      const wy = r * cellH + padY;
      const ww = cellW - padX * 2;
      const wh = cellH - padY * 2;

      const darkPane = (r * 3 + c) % 4 === 0;
      bCtx.fillStyle = darkPane ? '#0f172a' : '#1e293b';
      bCtx.fillRect(wx, wy, ww, wh);
      bCtx.fillStyle = darkPane ? '#1e293b' : '#38bdf8';
      bCtx.fillRect(wx + 1, wy + 1, ww - 2, Math.max(2, wh * 0.26));

      const lit = Math.sin(r * 13.7 + c * 7.3) > -0.1;
      if (lit) {
        eCtx.fillStyle = (r + c) % 3 === 0 ? '#fde68a' : '#7dd3fc';
        eCtx.fillRect(wx + 1, wy + 1, ww - 2, wh - 2);
      }
    }
  }

  const buildingFacade = new THREE.CanvasTexture(bCanvas);
  buildingFacade.colorSpace = THREE.SRGBColorSpace;
  buildingFacade.wrapS = THREE.RepeatWrapping;
  buildingFacade.wrapT = THREE.RepeatWrapping;
  buildingFacade.anisotropy = maxAniso;

  const buildingEmissive = new THREE.CanvasTexture(eCanvas);
  buildingEmissive.colorSpace = THREE.SRGBColorSpace;
  buildingEmissive.wrapS = THREE.RepeatWrapping;
  buildingEmissive.wrapT = THREE.RepeatWrapping;
  buildingEmissive.anisotropy = maxAniso;

  // 1b. Chinatown Market Wood-Lattice & Gold Trim Facade
  const chCanvas = document.createElement('canvas');
  chCanvas.width = size;
  chCanvas.height = size;
  const chCtx = chCanvas.getContext('2d')!;
  chCtx.fillStyle = '#7f1d1d';
  chCtx.fillRect(0, 0, size, size);
  chCtx.fillStyle = '#f59e0b';
  for (let r = 0; r < 6; r++) {
    chCtx.fillRect(0, r * (size / 6), size, Math.max(2, size / 64));
  }
  for (let r = 0; r < 6; r++) {
    for (let c = 0; c < 4; c++) {
      const wx = c * (size / 4) + size * 0.04;
      const wy = r * (size / 6) + size * 0.03;
      const ww = size / 4 - size * 0.08;
      const wh = size / 6 - size * 0.06;
      chCtx.fillStyle = '#fef3c7';
      chCtx.fillRect(wx, wy, ww, wh);
      chCtx.strokeStyle = '#991b1b';
      chCtx.lineWidth = Math.max(1, size / 64);
      chCtx.strokeRect(wx + 2, wy + 2, ww - 4, wh - 4);
    }
  }
  const chinatownFacade = new THREE.CanvasTexture(chCanvas);
  chinatownFacade.colorSpace = THREE.SRGBColorSpace;
  chinatownFacade.wrapS = THREE.RepeatWrapping;
  chinatownFacade.wrapT = THREE.RepeatWrapping;
  chinatownFacade.anisotropy = maxAniso;

  // 2. Crisp Road Asphalt with Solid Curbs & Dashed Yellow Centerline
  const rCanvas = document.createElement('canvas');
  rCanvas.width = size;
  rCanvas.height = size;
  const rCtx = rCanvas.getContext('2d')!;
  rCtx.fillStyle = '#1e2530';
  rCtx.fillRect(0, 0, size, size);
  for (let i = 0; i < size * 2; i++) {
    rCtx.fillStyle = i % 2 === 0 ? '#262f3d' : '#171d26';
    rCtx.fillRect((i * 37) % size, (i * 53) % size, 2, 2);
  }
  rCtx.fillStyle = '#cbd5e1';
  rCtx.fillRect(size * 0.05, 0, size * 0.025, size);
  rCtx.fillRect(size * 0.925, 0, size * 0.025, size);
  rCtx.fillStyle = '#94a3b8';
  rCtx.fillRect(size * 0.27, size * 0.1, size * 0.015, size * 0.25);
  rCtx.fillRect(size * 0.27, size * 0.6, size * 0.015, size * 0.25);
  rCtx.fillRect(size * 0.715, size * 0.1, size * 0.015, size * 0.25);
  rCtx.fillRect(size * 0.715, size * 0.6, size * 0.015, size * 0.25);
  rCtx.fillStyle = '#fbbf24';
  rCtx.fillRect(size * 0.47, 0, size * 0.022, size);
  rCtx.fillRect(size * 0.508, 0, size * 0.022, size);

  const roadAsphalt = new THREE.CanvasTexture(rCanvas);
  roadAsphalt.colorSpace = THREE.SRGBColorSpace;
  roadAsphalt.wrapS = THREE.RepeatWrapping;
  roadAsphalt.wrapT = THREE.RepeatWrapping;
  roadAsphalt.anisotropy = maxAniso;

  // 3. Paved Concrete Sidewalk Tiles
  const swCanvas = document.createElement('canvas');
  swCanvas.width = size;
  swCanvas.height = size;
  const swCtx = swCanvas.getContext('2d')!;
  swCtx.fillStyle = '#94a3b8';
  swCtx.fillRect(0, 0, size, size);
  swCtx.strokeStyle = '#64748b';
  swCtx.lineWidth = Math.max(1, size / 64);
  const tiles = 4;
  const tStep = size / tiles;
  for (let gx = 0; gx < tiles; gx++) {
    for (let gy = 0; gy < tiles; gy++) {
      swCtx.fillStyle = (gx + gy) % 2 === 0 ? '#9ca3af' : '#94a3b8';
      swCtx.fillRect(gx * tStep + 1, gy * tStep + 1, tStep - 2, tStep - 2);
      swCtx.strokeRect(gx * tStep, gy * tStep, tStep, tStep);
    }
  }
  const sidewalkTile = new THREE.CanvasTexture(swCanvas);
  sidewalkTile.colorSpace = THREE.SRGBColorSpace;
  sidewalkTile.wrapS = THREE.RepeatWrapping;
  sidewalkTile.wrapT = THREE.RepeatWrapping;
  sidewalkTile.anisotropy = maxAniso;

  // 4. Crisp Crosswalk Zebra Stripes
  const cwCanvas = document.createElement('canvas');
  cwCanvas.width = 64;
  cwCanvas.height = 64;
  const cwCtx = cwCanvas.getContext('2d')!;
  cwCtx.fillStyle = '#1e2530';
  cwCtx.fillRect(0, 0, 64, 64);
  cwCtx.fillStyle = '#f8fafc';
  for (let i = 0; i < 5; i++) {
    cwCtx.fillRect(4 + i * 12, 8, 7, 48);
  }
  const crosswalk = new THREE.CanvasTexture(cwCanvas);
  crosswalk.colorSpace = THREE.SRGBColorSpace;

  // 5. Terrain subtle micro-grain
  const tCanvas = document.createElement('canvas');
  tCanvas.width = size;
  tCanvas.height = size;
  const tCtx = tCanvas.getContext('2d')!;
  tCtx.fillStyle = '#dcdcdc';
  tCtx.fillRect(0, 0, size, size);
  for (let i = 0; i < 650; i++) {
    const shade = 195 + ((i * 29) % 50);
    tCtx.fillStyle = `rgb(${shade},${shade},${shade})`;
    tCtx.fillRect((i * 73) % size, (i * 41) % size, 3, 3);
  }
  const terrainNoise = new THREE.CanvasTexture(tCanvas);
  terrainNoise.colorSpace = THREE.SRGBColorSpace;
  terrainNoise.wrapS = THREE.RepeatWrapping;
  terrainNoise.wrapT = THREE.RepeatWrapping;
  terrainNoise.repeat.set(32, 32);

  // 6. Radial Contact Shadow
  const sCanvas = document.createElement('canvas');
  sCanvas.width = 64;
  sCanvas.height = 64;
  const sCtx = sCanvas.getContext('2d')!;
  const grad = sCtx.createRadialGradient(32, 32, 4, 32, 32, 30);
  grad.addColorStop(0, 'rgba(0,0,0,0.62)');
  grad.addColorStop(0.55, 'rgba(0,0,0,0.24)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  sCtx.fillStyle = grad;
  sCtx.fillRect(0, 0, 64, 64);
  const contactShadow = new THREE.CanvasTexture(sCanvas);
  contactShadow.colorSpace = THREE.SRGBColorSpace;

  // 7. Water ripple texture
  const wCanvas = document.createElement('canvas');
  wCanvas.width = size;
  wCanvas.height = size;
  const wCtx = wCanvas.getContext('2d')!;
  wCtx.fillStyle = '#0ea5e9';
  wCtx.fillRect(0, 0, size, size);
  wCtx.strokeStyle = 'rgba(224, 242, 254, 0.35)';
  wCtx.lineWidth = 2;
  for (let y = 8; y < size; y += 22) {
    wCtx.beginPath();
    for (let x = 0; x <= size; x += 16) {
      const wy = y + Math.sin((x / size) * Math.PI * 2) * 5;
      if (x === 0) wCtx.moveTo(x, wy);
      else wCtx.lineTo(x, wy);
    }
    wCtx.stroke();
  }
  const waterRipple = new THREE.CanvasTexture(wCanvas);
  waterRipple.colorSpace = THREE.SRGBColorSpace;
  waterRipple.wrapS = THREE.RepeatWrapping;
  waterRipple.wrapT = THREE.RepeatWrapping;
  waterRipple.repeat.set(22, 22);

  // 8. Hero Suit Hex-Carbon Kinetic Fabric Albedo & Bump Texture
  const fSize = 128;
  const fCanvas = document.createElement('canvas');
  fCanvas.width = fSize;
  fCanvas.height = fSize;
  const fCtx = fCanvas.getContext('2d')!;
  fCtx.fillStyle = '#e8edf2';
  fCtx.fillRect(0, 0, fSize, fSize);
  fCtx.strokeStyle = '#cbd5e1';
  fCtx.lineWidth = 1.5;
  const hexStep = 16;
  for (let y = 0; y < fSize; y += hexStep) {
    for (let x = 0; x < fSize; x += hexStep) {
      const ox = (y / hexStep) % 2 === 0 ? 0 : hexStep * 0.5;
      fCtx.strokeRect(x + ox - 3, y - 3, 12, 12);
    }
  }
  // Subtle micro-seam lines
  fCtx.strokeStyle = '#94a3b8';
  fCtx.beginPath();
  fCtx.moveTo(0, 64);
  fCtx.lineTo(128, 64);
  fCtx.stroke();

  const suitWeaveMap = new THREE.CanvasTexture(fCanvas);
  suitWeaveMap.colorSpace = THREE.SRGBColorSpace;
  suitWeaveMap.wrapS = THREE.RepeatWrapping;
  suitWeaveMap.wrapT = THREE.RepeatWrapping;
  suitWeaveMap.repeat.set(3, 3);

  const suitWeaveBump = new THREE.CanvasTexture(fCanvas);
  suitWeaveBump.colorSpace = THREE.NoColorSpace;
  suitWeaveBump.wrapS = THREE.RepeatWrapping;
  suitWeaveBump.wrapT = THREE.RepeatWrapping;
  suitWeaveBump.repeat.set(3, 3);

  return {
    buildingFacade,
    buildingEmissive,
    chinatownFacade,
    roadAsphalt,
    sidewalkTile,
    crosswalk,
    terrainNoise,
    contactShadow,
    waterRipple,
    suitWeaveMap,
    suitWeaveBump,
    dispose: () => {
      buildingFacade.dispose();
      buildingEmissive.dispose();
      chinatownFacade.dispose();
      roadAsphalt.dispose();
      sidewalkTile.dispose();
      crosswalk.dispose();
      terrainNoise.dispose();
      contactShadow.dispose();
      waterRipple.dispose();
      suitWeaveMap.dispose();
      suitWeaveBump.dispose();
    },
  };
}
