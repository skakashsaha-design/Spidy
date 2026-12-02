import * as THREE from 'three';

export interface ProceduralTexturePack {
  buildingFacade: THREE.CanvasTexture;
  buildingEmissive: THREE.CanvasTexture;
  roadAsphalt: THREE.CanvasTexture;
  terrainNoise: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  waterRipple: THREE.CanvasTexture;
  dispose: () => void;
}

export function createProceduralTextures(
  renderer: THREE.WebGLRenderer,
  lowRes: boolean,
): ProceduralTexturePack {
  const size = lowRes ? 128 : 256;
  const maxAniso = Math.min(renderer.capabilities.getMaxAnisotropy(), lowRes ? 2 : 4);

  // 1. Building facade & night window emissive
  const bCanvas = document.createElement('canvas');
  bCanvas.width = size;
  bCanvas.height = size;
  const bCtx = bCanvas.getContext('2d')!;
  bCtx.fillStyle = '#334155';
  bCtx.fillRect(0, 0, size, size);

  const eCanvas = document.createElement('canvas');
  eCanvas.width = size;
  eCanvas.height = size;
  const eCtx = eCanvas.getContext('2d')!;
  eCtx.fillStyle = '#000000';
  eCtx.fillRect(0, 0, size, size);

  const cols = 6;
  const rows = 10;
  const padX = size * 0.035;
  const padY = size * 0.025;
  const cellW = size / cols;
  const cellH = size / rows;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const wx = c * cellW + padX;
      const wy = r * cellH + padY;
      const ww = cellW - padX * 2;
      const wh = cellH - padY * 2;
      bCtx.fillStyle = (r + c) % 3 === 0 ? '#1e293b' : '#475569';
      bCtx.fillRect(wx, wy, ww, wh);
      const lit = Math.sin(r * 13.7 + c * 7.3) > -0.15;
      if (lit) {
        eCtx.fillStyle = (r + c) % 4 === 0 ? '#fde68a' : '#7dd3fc';
        eCtx.fillRect(wx, wy, ww, wh);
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

  // 2. Road asphalt with lane lines
  const rCanvas = document.createElement('canvas');
  rCanvas.width = size;
  rCanvas.height = size;
  const rCtx = rCanvas.getContext('2d')!;
  rCtx.fillStyle = '#1f2937';
  rCtx.fillRect(0, 0, size, size);
  for (let i = 0; i < size * 2; i++) {
    rCtx.fillStyle = i % 2 === 0 ? '#273244' : '#18202c';
    rCtx.fillRect((i * 37) % size, (i * 53) % size, 2, 2);
  }
  rCtx.fillStyle = '#fbbf24';
  rCtx.fillRect(size * 0.48, 0, size * 0.04, size * 0.35);
  rCtx.fillRect(size * 0.48, size * 0.55, size * 0.04, size * 0.35);
  rCtx.fillStyle = '#94a3b8';
  rCtx.fillRect(0, 0, size * 0.05, size);
  rCtx.fillRect(size * 0.95, 0, size * 0.05, size);

  const roadAsphalt = new THREE.CanvasTexture(rCanvas);
  roadAsphalt.colorSpace = THREE.SRGBColorSpace;
  roadAsphalt.wrapS = THREE.RepeatWrapping;
  roadAsphalt.wrapT = THREE.RepeatWrapping;
  roadAsphalt.repeat.set(1, 24);
  roadAsphalt.anisotropy = maxAniso;

  // 3. Terrain subtle micro-grain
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
  terrainNoise.repeat.set(28, 28);

  // 4. Radial Contact Shadow
  const sCanvas = document.createElement('canvas');
  sCanvas.width = 64;
  sCanvas.height = 64;
  const sCtx = sCanvas.getContext('2d')!;
  const grad = sCtx.createRadialGradient(32, 32, 4, 32, 32, 30);
  grad.addColorStop(0, 'rgba(0,0,0,0.58)');
  grad.addColorStop(0.55, 'rgba(0,0,0,0.22)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  sCtx.fillStyle = grad;
  sCtx.fillRect(0, 0, 64, 64);
  const contactShadow = new THREE.CanvasTexture(sCanvas);
  contactShadow.colorSpace = THREE.SRGBColorSpace;

  // 5. Water ripple texture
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

  return {
    buildingFacade,
    buildingEmissive,
    roadAsphalt,
    terrainNoise,
    contactShadow,
    waterRipple,
    dispose: () => {
      buildingFacade.dispose();
      buildingEmissive.dispose();
      roadAsphalt.dispose();
      terrainNoise.dispose();
      contactShadow.dispose();
      waterRipple.dispose();
    },
  };
}
