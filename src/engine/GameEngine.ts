import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  COLLECTIBLES,
  EASTER_EGGS,
  ENTERABLE_BUILDINGS,
  GADGETS,
  MISSIONS,
  SAFE_HOUSES,
  SHOPS,
  SUITS,
  VEHICLES,
  WATER_LEVEL,
  WORLD_HALF_SIZE,
  createInitialSaveGame,
} from '../data/worldData';
import {
  ActionButtonId,
  AudioSettings,
  ControlSettings,
  DialogueLine,
  EmoteType,
  GraphicsSettings,
  HudSnapshot,
  MissionDef,
  SaveGameData,
  VehicleType,
  WeatherMode,
} from '../types/game';
import { ProceduralAudio } from './audio';
import {
  HeroRig,
  applySuitToHero,
  createBirdMesh,
  createCompositeTree,
  createFishMesh,
  createHeroRig,
  createNpcRig,
  createVehicleMesh,
  createWildlifeMesh,
} from './models';
import {
  BuildingCollider,
  TreeAnchor,
  generateWorldLayout,
  getBiomeAt,
  groundHeightAt,
} from './terrain';
import { ProceduralTexturePack, createProceduralTextures } from './textures';

interface NpcEntity {
  id: string;
  role: 'civilian' | 'police' | 'criminal' | 'boss';
  bossId?: 'volt_maw' | 'sand_viper' | 'abyssal_sovereign';
  mesh: THREE.Group;
  visionCone?: THREE.Mesh;
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  yaw: number;
  hp: number;
  maxHp: number;
  staggerTimer: number;
  stunTimer: number;
  attackCooldown: number;
  phase: number;
  homeX: number;
  homeZ: number;
  inCave: boolean;
  isMissionTarget: boolean;
  isCrimeTarget: boolean;
  dead: boolean;
}

interface VehicleEntity {
  id: string;
  type: VehicleType;
  mesh: THREE.Group;
  x: number;
  y: number;
  z: number;
  yaw: number;
  speed: number;
  maxSpeed: number;
  accel: number;
  handling: number;
}

interface GrabbableProp {
  id: string;
  label: string;
  mesh: THREE.Mesh;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  thrown: boolean;
  isExplosive: boolean;
}

interface Projectile {
  mesh: THREE.Mesh;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  kind: 'web_shot' | 'web_bullet' | 'enemy_bolt';
  chainsLeft: number;
}

interface ParticleBurst {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
}

interface LivingCritter {
  mesh: THREE.Group;
  kind: 'bird' | 'fish' | 'wildlife';
  baseX: number;
  baseY: number;
  baseZ: number;
  phase: number;
  radius: number;
  speed: number;
  inCave?: boolean;
}

export interface EngineCallbacks {
  onHudUpdate: (hud: HudSnapshot) => void;
  onDialogue: (lines: DialogueLine[], onDone?: () => void) => void;
  onPauseRequest: () => void;
  onOpenShop: (shopId: string) => void;
  onOpenSafeHouse: () => void;
}

// Pre-allocated scratch math helpers (zero GC in loop)
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _colorA = new THREE.Color();
const _colorB = new THREE.Color();

export class GameEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private textures!: ProceduralTexturePack;
  private audio: ProceduralAudio;
  private isSoftwareGl = false;

  private sunLight!: THREE.DirectionalLight;
  private hemiLight!: THREE.HemisphereLight;
  private ambientLight!: THREE.AmbientLight;
  private buildingMat!: THREE.MeshStandardMaterial;
  private waterMesh!: THREE.Mesh;
  private lampBulbs: THREE.Mesh[] = [];
  private rainPoints!: THREE.Points;

  private worldGroup = new THREE.Group();
  private caveGroup = new THREE.Group();
  private interiorGroup = new THREE.Group();
  private heroRig!: HeroRig;
  private tetherLine!: THREE.Line;
  private waypointBeacon!: THREE.Mesh;

  private buildings: BuildingCollider[] = [];
  private buildingMeshes: { data: BuildingCollider; group: THREE.Group }[] = [];
  private trees: TreeAnchor[] = [];
  private treeMeshes: { data: TreeAnchor; group: THREE.Group }[] = [];
  private streetLamps: { x: number; z: number; group: THREE.Group }[] = [];
  private cavePortals: { x: number; z: number; targetX: number; targetZ: number; inCaveTarget: boolean; mesh: THREE.Mesh }[] = [];

  private npcs: NpcEntity[] = [];
  private vehicles: VehicleEntity[] = [];
  private props: GrabbableProp[] = [];
  private projectiles: Projectile[] = [];
  private particles: ParticleBurst[] = [];
  private critters: LivingCritter[] = [];
  private collectibleMeshes: Map<string, THREE.Mesh> = new Map();
  private easterEggMeshes: Map<string, THREE.Mesh> = new Map();

  private save: SaveGameData;
  private gfx: GraphicsSettings;
  private ctrl: ControlSettings;

  // Loop & pacing
  private frameId = 0;
  private running = false;
  private paused = false;
  private titleMode = true;
  private lastTime = 0;
  private lastRenderTime = 0;
  private fpsSamples: number[] = [];
  private currentFps = 30;
  private autoScaled = false;
  private hudTimer = 0;
  private titleOrbitAngle = 0;

  // Player physics & state
  private px = 0;
  private py = 2;
  private pz = 18;
  private vx = 0;
  private vy = 0;
  private vz = 0;
  private playerYaw = Math.PI;
  private camYaw = Math.PI;
  private camPitch = 0.28;
  private grounded = true;
  private jumpsUsed = 0;
  private wallRunning = false;
  private swimming = false;
  private underwater = false;
  private inCave = false;
  private insideInterior: string | null = null;
  private savedExteriorPos = { x: -45, y: 2, z: -26 };

  // Swing state
  private isSwinging = false;
  private swingAnchor = new THREE.Vector3();
  private swingRopeLen = 14;
  private animTime = 0;

  // Combat, abilities, stealth
  private health = 100;
  private maxHealth = 100;
  private webAmmo = 100;
  private maxWebAmmo = 100;
  private stamina = 100;
  private specialCharge = 40;
  private meleeCooldown = 0;
  private meleeComboStep = 0;
  private meleeComboWindow = 0;
  private dodgeTimer = 0;
  private dodgeCooldown = 0;
  private blockHeld = false;
  private hitstopTimer = 0;
  private shakeIntensity = 0;
  private gadgetCooldown = 0;
  private isStealth = false;
  private stealthDetection = 0;
  private grabbedProp: GrabbableProp | null = null;

  // Tricks & Combo
  private comboCount = 0;
  private comboMultiplier = 1;
  private comboTimer = 0;
  private trickFeed = '';

  // Active Mission & Crime
  private activeMission: MissionDef | null = null;
  private missionTimer = 0;
  private missionProgressText = '';
  private activeCrime: { x: number; z: number; title: string } | null = null;
  private crimeSpawnTimer = 18;
  private waypoint: { x: number; z: number } | null = null;
  private policeWanted = 0;
  private wantedDecay = 0;
  private toastMessage: string | null = null;
  private toastTimer = 0;

  // Vehicle state
  private activeVehicle: VehicleEntity | null = null;
  private nearbyVehicle: VehicleEntity | null = null;

  // Emote & Photo Mode state
  private activeEmote: EmoteType | null = null;
  private emoteTimer = 0;
  private emoteCooldown = 0;
  private photoMode = false;
  private photoOffset = new THREE.Vector3(0, 1.5, 0);
  private photoZoom = 7.5;
  private photoFov = 62;

  // Inputs
  private keys: Record<string, boolean> = {};
  private joyX = 0;
  private joyY = 0;
  private touchLookActive = false;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private pointerDownLook = false;

  constructor(
    container: HTMLElement,
    initialSave: SaveGameData,
    gfx: GraphicsSettings,
    audioSettings: AudioSettings,
    ctrl: ControlSettings,
    callbacks: EngineCallbacks,
  ) {
    this.container = container;
    this.save = initialSave;
    this.gfx = { ...gfx };
    this.ctrl = ctrl;
    this.callbacks = callbacks;
    this.audio = new ProceduralAudio(audioSettings);

    this.px = initialSave.playerPos.x;
    this.py = initialSave.playerPos.y;
    this.pz = initialSave.playerPos.z;
    this.inCave = initialSave.playerPos.inCave;
    this.health = initialSave.health;
    this.maxHealth = initialSave.maxHealth;
    this.webAmmo = initialSave.webAmmo;
    this.maxWebAmmo = initialSave.maxWebAmmo;
    this.specialCharge = initialSave.specialCharge;

    this.initRendererAndScene();
    this.buildWorld();
    this.buildCaveNetwork();
    this.buildInteriorRoom();
    this.spawnVehicles();
    this.spawnLivingWorld();
    this.spawnGrabbables();
    this.spawnCollectiblesAndEggs();
    this.applyGraphicsSettings(this.gfx);
    this.bindEvents();

    // Pre-warm shaders when hardware WebGL is active
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.startLoop();
  }

  private detectSoftwareGl(): boolean {
    try {
      const probe = document.createElement('canvas');
      const gl = probe.getContext('webgl2') || probe.getContext('webgl');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    } catch {
      return true;
    }
  }

  private initRendererAndScene(): void {
    this.isSoftwareGl = this.detectSoftwareGl();
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl && this.gfx.preset === 'medium',
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.enabled = false; // Contact blob shadows + dynamic lighting for 1GB RAM Android speed!
    this.renderer.setSize(this.container.clientWidth || window.innerWidth, this.container.clientHeight || window.innerHeight);

    this.container.innerHTML = '';
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x60a5fa);
    this.scene.fog = new THREE.FogExp2(0x60a5fa, 0.0045);

    const aspect = (this.container.clientWidth || window.innerWidth) / Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera = new THREE.PerspectiveCamera(62, aspect, 0.25, 360);

    // Mandatory procedural RoomEnvironment for PBR reflections
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.textures = createProceduralTextures(this.renderer, this.gfx.textureQuality === 'low');

    // Warm/cool 3-point outdoor lighting rig
    this.hemiLight = new THREE.HemisphereLight(0x93c5fd, 0x334155, 0.85);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfffbeb, 1.45);
    this.sunLight.position.set(80, 120, 60);
    this.scene.add(this.sunLight);

    this.ambientLight = new THREE.AmbientLight(0x1e293b, 0.25);
    this.scene.add(this.ambientLight);

    this.scene.add(this.worldGroup);
    this.scene.add(this.caveGroup);
    this.scene.add(this.interiorGroup);
    this.caveGroup.visible = this.inCave;
    this.worldGroup.visible = !this.inCave;
    this.interiorGroup.visible = false;

    // Hero Rig
    const suit = SUITS.find((s) => s.id === this.save.equippedSuitId) || SUITS[0];
    this.heroRig = createHeroRig(suit, this.textures.contactShadow);
    this.scene.add(this.heroRig.root);

    // Web Tether Line
    const tetherGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(),
      new THREE.Vector3(0, 10, 0),
    ]);
    const tetherMat = new THREE.LineBasicMaterial({ color: 0xe0f2fe });
    this.tetherLine = new THREE.Line(tetherGeo, tetherMat);
    this.tetherLine.visible = false;
    this.tetherLine.frustumCulled = false;
    this.scene.add(this.tetherLine);

    // Waypoint Sky Beacon
    const beaconGeo = new THREE.CylinderGeometry(0.45, 0.9, 65, 8, 1, true);
    const beaconMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.waypointBeacon = new THREE.Mesh(beaconGeo, beaconMat);
    this.waypointBeacon.visible = false;
    this.scene.add(this.waypointBeacon);
  }

  private buildWorld(): void {
    // 1. Multi-biome Terrain Mesh with Vertex Colors
    const segs = 76;
    const size = WORLD_HALF_SIZE * 2;
    const terrainGeo = new THREE.PlaneGeometry(size, size, segs, segs);
    terrainGeo.rotateX(-Math.PI / 2);
    const posAttr = terrainGeo.attributes.position;
    const colors = new Float32Array(posAttr.count * 3);

    for (let i = 0; i < posAttr.count; i++) {
      const vx = posAttr.getX(i);
      const vz = posAttr.getZ(i);
      const vy = groundHeightAt(vx, vz, false);
      posAttr.setY(i, vy);

      const b = getBiomeAt(vx, vz, false);
      let c = 0x64748b; // concrete
      if (b === 'jungle') c = 0x166534;
      else if (b === 'desert') c = 0xd97706;
      else if (b === 'beach') c = 0xfde68a;
      else if (b === 'ocean') c = 0x0e7490;
      else if (b === 'island') c = 0x4d7c0f;
      else if (b === 'industrial') c = 0x44403c;
      else if (vx > 25 && vx < 70 && vz > 25 && vz < 70) c = 0x22c55e; // Park grass

      _colorA.setHex(c);
      // Slight organic variation
      const jitter = (Math.sin(vx * 0.13 + vz * 0.09) * 0.05);
      colors[i * 3] = THREE.MathUtils.clamp(_colorA.r + jitter, 0, 1);
      colors[i * 3 + 1] = THREE.MathUtils.clamp(_colorA.g + jitter, 0, 1);
      colors[i * 3 + 2] = THREE.MathUtils.clamp(_colorA.b + jitter, 0, 1);
    }
    terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    terrainGeo.computeVertexNormals();

    const terrainMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      map: this.textures.terrainNoise,
      roughness: 0.9,
      metalness: 0.04,
    });
    const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
    this.worldGroup.add(terrainMesh);

    // 2. Ocean Water Plane
    const waterGeo = new THREE.PlaneGeometry(1600, 1600, 1, 1);
    waterGeo.rotateX(-Math.PI / 2);
    const waterMat = new THREE.MeshStandardMaterial({
      color: 0x06b6d4,
      map: this.textures.waterRipple,
      roughness: 0.18,
      metalness: 0.45,
      transparent: true,
      opacity: 0.84,
    });
    this.waterMesh = new THREE.Mesh(waterGeo, waterMat);
    this.waterMesh.position.y = WATER_LEVEL;
    this.worldGroup.add(this.waterMesh);

    // 3. City Roads & Golden Suspension Bridge
    const roadMat = new THREE.MeshStandardMaterial({
      map: this.textures.roadAsphalt,
      roughness: 0.82,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const roadOffsets = [-60, 0, 60];
    roadOffsets.forEach((ro) => {
      const roadNS = new THREE.Mesh(new THREE.PlaneGeometry(11, 290), roadMat);
      roadNS.rotation.x = -Math.PI / 2;
      roadNS.position.set(ro, 0.04, -10);
      this.worldGroup.add(roadNS);

      const roadEW = new THREE.Mesh(new THREE.PlaneGeometry(290, 11), roadMat);
      roadEW.rotation.x = -Math.PI / 2;
      roadEW.rotation.z = Math.PI / 2;
      roadEW.position.set(0, 0.05, ro);
      this.worldGroup.add(roadEW);
    });

    // Golden Suspension Bridge spanning toward Coast/Islands
    const bridgeGroup = new THREE.Group();
    const bridgeMat = new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.4, metalness: 0.65 });
    const deck = new THREE.Mesh(new THREE.BoxGeometry(115, 1.4, 12), roadMat);
    deck.position.set(175, 4.2, 85);
    bridgeGroup.add(deck);
    [142, 208].forEach((px) => {
      const pylonL = new THREE.Mesh(new THREE.BoxGeometry(2.4, 24, 2.4), bridgeMat);
      pylonL.position.set(px, 12, 79.5);
      const pylonR = pylonL.clone();
      pylonR.position.z = 90.5;
      const cross = new THREE.Mesh(new THREE.BoxGeometry(2.2, 2.2, 13), bridgeMat);
      cross.position.set(px, 22, 85);
      bridgeGroup.add(pylonL, pylonR, cross);
    });
    this.worldGroup.add(bridgeGroup);

    // 4. Composite Buildings (Base plinth + textured tower + rooftop spire/setback)
    this.buildingMat = new THREE.MeshStandardMaterial({
      map: this.textures.buildingFacade,
      emissiveMap: this.textures.buildingEmissive,
      emissive: new THREE.Color(0xfef08a),
      emissiveIntensity: 0.05,
      roughness: 0.55,
      metalness: 0.25,
    });

    const layout = generateWorldLayout();
    this.buildings = layout.buildings;
    this.trees = layout.trees;

    const roofMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7, metalness: 0.4 });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.35, metalness: 0.7 });

    this.buildings.forEach((b) => {
      const g = new THREE.Group();
      g.position.set(b.x, b.baseY, b.z);

      const plinth = new THREE.Mesh(new THREE.BoxGeometry(b.w + 0.8, 2.2, b.d + 0.8), roofMat);
      plinth.position.y = 1.1;
      g.add(plinth);

      const mat = this.buildingMat.clone();
      mat.color.setHex(b.color);
      const mainBody = new THREE.Mesh(new THREE.BoxGeometry(b.w, b.h - 2, b.d), mat);
      mainBody.position.y = 2 + (b.h - 2) / 2;
      g.add(mainBody);

      const penthouse = new THREE.Mesh(new THREE.BoxGeometry(b.w * 0.65, 2.8, b.d * 0.65), roofMat);
      penthouse.position.y = b.h + 1.4;
      g.add(penthouse);

      if (b.h > 30) {
        const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.25, 7, 6), trimMat);
        antenna.position.y = b.h + 6;
        g.add(antenna);
      }

      this.worldGroup.add(g);
      this.buildingMeshes.push({ data: b, group: g });
    });

    // 5. Composite Trees (Jungle, Park, Beach)
    this.trees.forEach((t) => {
      const treeGroup = createCompositeTree(t.height, t.biome === 'jungle');
      treeGroup.position.set(t.x, t.y, t.z);
      this.worldGroup.add(treeGroup);
      this.treeMeshes.push({ data: t, group: treeGroup });
    });

    // 6. Streetlamps along Main Avenues
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.7, roughness: 0.3 });
    const bulbMat = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xfef08a,
      emissiveIntensity: 0.1,
    });
    for (let p = -100; p <= 100; p += 40) {
      [
        { x: 7.5, z: p },
        { x: -7.5, z: p },
        { x: p, z: 7.5 },
      ].forEach((lp) => {
        if (Math.abs(lp.x) < 10 && Math.abs(lp.z) < 10) return;
        const g = new THREE.Group();
        g.position.set(lp.x, 0, lp.z);
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 5.5, 6), poleMat);
        pole.position.y = 2.75;
        const arm = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.12, 0.12), poleMat);
        arm.position.set(0.45, 5.4, 0);
        const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.28), bulbMat);
        bulb.position.set(0.85, 5.3, 0);
        this.lampBulbs.push(bulb);
        g.add(pole, arm, bulb);
        this.worldGroup.add(g);
        this.streetLamps.push({ x: lp.x, z: lp.z, group: g });
      });
    }

    // 7. Jungle Waterfall & Ancient Ruins + Lighthouse Island Tower
    const wfGeo = new THREE.PlaneGeometry(14, 18);
    const wfMat = new THREE.MeshBasicMaterial({
      color: 0xbae6fd,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
    });
    const waterfall = new THREE.Mesh(wfGeo, wfMat);
    waterfall.position.set(295, 2.5, -242);
    waterfall.rotation.y = Math.PI / 5;
    this.worldGroup.add(waterfall);

    // Jungle Ruin Pillars
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0x78716c, roughness: 0.92 });
    [
      [250, -205],
      [262, -205],
      [250, -217],
      [262, -217],
    ].forEach(([rx, rz]) => {
      const ry = groundHeightAt(rx, rz);
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.1, 8, 7), stoneMat);
      col.position.set(rx, ry + 4, rz);
      this.worldGroup.add(col);
    });

    // Lighthouse Island Tower
    const lhBaseY = groundHeightAt(325, 295);
    const lhGroup = new THREE.Group();
    lhGroup.position.set(325, lhBaseY, 295);
    const lhBody = new THREE.Mesh(
      new THREE.CylinderGeometry(1.8, 3.0, 14, 8),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.5 }),
    );
    lhBody.position.y = 7;
    const lhLamp = new THREE.Mesh(
      new THREE.CylinderGeometry(1.5, 1.5, 2.2, 8),
      new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfacc15, emissiveIntensity: 0.9 }),
    );
    lhLamp.position.y = 14.5;
    lhGroup.add(lhBody, lhLamp);
    this.worldGroup.add(lhGroup);

    // 8. Shops & Safe Houses & Enterable Door Portals
    SHOPS.forEach((shop) => {
      const sy = groundHeightAt(shop.x, shop.z);
      const kiosk = new THREE.Group();
      kiosk.position.set(shop.x, sy, shop.z);
      const base = new THREE.Mesh(
        new THREE.BoxGeometry(5.5, 3.6, 4.5),
        new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6 }),
      );
      base.position.y = 1.8;
      const sign = new THREE.Mesh(
        new THREE.BoxGeometry(5.8, 0.85, 0.4),
        new THREE.MeshStandardMaterial({ color: shop.color, emissive: shop.color, emissiveIntensity: 0.65 }),
      );
      sign.position.set(0, 4.0, 2.2);
      const marker = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.6, 0),
        new THREE.MeshBasicMaterial({ color: shop.color }),
      );
      marker.position.set(0, 5.8, 0);
      kiosk.add(base, sign, marker);
      this.worldGroup.add(kiosk);
    });

    SAFE_HOUSES.forEach((sh) => {
      const sy = groundHeightAt(sh.x, sh.z);
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(1.6, 0.16, 6, 16),
        new THREE.MeshBasicMaterial({ color: 0x34d399 }),
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.set(sh.x, sy + 0.15, sh.z);
      this.worldGroup.add(ring);
    });

    ENTERABLE_BUILDINGS.forEach((eb) => {
      const ey = groundHeightAt(eb.x, eb.z);
      const door = new THREE.Mesh(
        new THREE.BoxGeometry(2.6, 3.8, 0.6),
        new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.72 }),
      );
      door.position.set(eb.x, ey + 1.9, eb.z + 5.2);
      this.worldGroup.add(door);
    });

    // 9. Cave Entrances (Jungle, Desert Canyon, Coastal Cliff)
    const portalGeo = new THREE.TorusGeometry(2.6, 0.45, 6, 12);
    const portalMat = new THREE.MeshStandardMaterial({
      color: 0x7c3aed,
      emissive: 0x8b5cf6,
      emissiveIntensity: 0.8,
    });
    const entrances = [
      { x: 225, z: -140, tx: 45, tz: -45 }, // Jungle Cave Mouth
      { x: -255, z: 255, tx: -55, tz: 55 }, // Desert Canyon Cave Mouth
      { x: 185, z: 120, tx: 10, tz: -70 }, // Coastal Cliff Cave
    ];
    entrances.forEach((e) => {
      const ey = groundHeightAt(e.x, e.z);
      const m = new THREE.Mesh(portalGeo, portalMat);
      m.position.set(e.x, ey + 2.2, e.z);
      this.worldGroup.add(m);
      this.cavePortals.push({
        x: e.x,
        z: e.z,
        targetX: e.tx,
        targetZ: e.tz,
        inCaveTarget: true,
        mesh: m,
      });
    });

    // 10. Lightweight Weather Rain Particles
    const rainCount = 320;
    const rainPos = new Float32Array(rainCount * 3);
    for (let i = 0; i < rainCount; i++) {
      rainPos[i * 3] = (Math.random() - 0.5) * 90;
      rainPos[i * 3 + 1] = Math.random() * 42;
      rainPos[i * 3 + 2] = (Math.random() - 0.5) * 90;
    }
    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
    const rainMat = new THREE.PointsMaterial({
      color: 0xbae6fd,
      size: 0.35,
      transparent: true,
      opacity: 0.65,
    });
    this.rainPoints = new THREE.Points(rainGeo, rainMat);
    this.rainPoints.visible = false;
    this.scene.add(this.rainPoints);
  }

  private buildCaveNetwork(): void {
    // Subterranean cavern floor + ceiling dome + glowing crystal clusters + water pool + exit portals
    const floorGeo = new THREE.PlaneGeometry(340, 340, 36, 36);
    floorGeo.rotateX(-Math.PI / 2);
    const pos = floorGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      pos.setY(i, groundHeightAt(pos.getX(i), pos.getZ(i), true));
    }
    floorGeo.computeVertexNormals();
    const rockMat = new THREE.MeshStandardMaterial({
      color: 0x1e1b4b,
      roughness: 0.88,
      metalness: 0.12,
    });
    this.caveGroup.add(new THREE.Mesh(floorGeo, rockMat));

    const domeGeo = new THREE.SphereGeometry(180, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.55);
    const domeMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.95,
      side: THREE.BackSide,
    });
    const dome = new THREE.Mesh(domeGeo, domeMat);
    dome.position.y = -4;
    this.caveGroup.add(dome);

    // Subterranean water pool
    const pool = new THREE.Mesh(
      new THREE.CircleGeometry(24, 18),
      new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.15, transparent: true, opacity: 0.78 }),
    );
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(10, -1.4, -85);
    this.caveGroup.add(pool);

    // Glowing crystal pillars & stalactites
    const crystalMat = new THREE.MeshStandardMaterial({
      color: 0xa855f7,
      emissive: 0x9333ea,
      emissiveIntensity: 0.85,
      roughness: 0.2,
      metalness: 0.4,
    });
    for (let i = 0; i < 24; i++) {
      const ang = (i / 24) * Math.PI * 2;
      const rad = 28 + (i % 4) * 28;
      const cx = Math.cos(ang) * rad;
      const cz = Math.sin(ang) * rad;
      const cy = groundHeightAt(cx, cz, true);
      const crystal = new THREE.Mesh(new THREE.ConeGeometry(1.5, 7 + (i % 3) * 3, 5), crystalMat);
      crystal.position.set(cx, cy + 3, cz);
      this.caveGroup.add(crystal);
    }

    // Cave Exit Portals back to surface
    const exitMat = new THREE.MeshStandardMaterial({
      color: 0x22d3ee,
      emissive: 0x06b6d4,
      emissiveIntensity: 0.9,
    });
    const exits = [
      { x: 45, z: -45, tx: 225, tz: -130 },
      { x: -55, z: 55, tx: -245, tz: 255 },
      { x: 10, z: -70, tx: 185, tz: 130 },
    ];
    exits.forEach((ex) => {
      const ey = groundHeightAt(ex.x, ex.z, true);
      const m = new THREE.Mesh(new THREE.TorusGeometry(2.4, 0.4, 6, 12), exitMat);
      m.position.set(ex.x, ey + 2.2, ex.z);
      this.caveGroup.add(m);
      this.cavePortals.push({
        x: ex.x,
        z: ex.z,
        targetX: ex.tx,
        targetZ: ex.tz,
        inCaveTarget: false,
        mesh: m,
      });
    });
  }

  private buildInteriorRoom(): void {
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(28, 28),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6 }),
    );
    floor.rotation.x = -Math.PI / 2;
    this.interiorGroup.add(floor);

    const wallMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.75 });
    [
      [0, 4, -14, 28, 8, 1],
      [0, 4, 14, 28, 8, 1],
      [-14, 4, 0, 1, 8, 28],
      [14, 4, 0, 1, 8, 28],
    ].forEach(([wx, wy, wz, ww, wh, wd]) => {
      const w = new THREE.Mesh(new THREE.BoxGeometry(ww, wh, wd), wallMat);
      w.position.set(wx, wy, wz);
      this.interiorGroup.add(w);
    });

    // Workbench & Exit Door
    const bench = new THREE.Mesh(
      new THREE.BoxGeometry(5, 1.2, 2.2),
      new THREE.MeshStandardMaterial({ color: 0x0ea5e9, emissive: 0x0284c7, emissiveIntensity: 0.35 }),
    );
    bench.position.set(0, 0.6, -9);
    this.interiorGroup.add(bench);

    const exitDoor = new THREE.Mesh(
      new THREE.BoxGeometry(3, 4, 0.6),
      new THREE.MeshBasicMaterial({ color: 0x34d399 }),
    );
    exitDoor.position.set(0, 2, 13.2);
    this.interiorGroup.add(exitDoor);
  }

  private spawnVehicles(): void {
    const placements: { type: VehicleType; x: number; z: number; color: number }[] = [
      { type: 'bike', x: -10, z: 12, color: 0x38bdf8 },
      { type: 'motorcycle', x: -58, z: 10, color: 0xef4444 },
      { type: 'motorcycle', x: -195, z: 140, color: 0xf97316 },
      { type: 'car', x: 14, z: -26, color: 0x1e3a8a },
      { type: 'car', x: -115, z: 54, color: 0x64748b },
      { type: 'boat', x: 205, z: 195, color: 0x06b6d4 },
      { type: 'boat', x: 300, z: 270, color: 0x0ea5e9 },
      { type: 'helicopter', x: 120, z: 80, color: 0xf59e0b },
      { type: 'helicopter', x: -45, z: -55, color: 0x10b981 },
    ];
    placements.forEach((p, idx) => {
      const def = VEHICLES.find((v) => v.type === p.type)!;
      const mesh = createVehicleMesh(p.type, p.color, this.textures.contactShadow);
      const y = p.type === 'boat' ? WATER_LEVEL : groundHeightAt(p.x, p.z);
      mesh.position.set(p.x, y, p.z);
      this.worldGroup.add(mesh);
      this.vehicles.push({
        id: `veh_${idx}`,
        type: p.type,
        mesh,
        x: p.x,
        y,
        z: p.z,
        yaw: 0,
        speed: 0,
        maxSpeed: def.maxSpeed,
        accel: def.accel,
        handling: def.handling,
      });
    });
  }

  private spawnLivingWorld(): void {
    // Civilians, Police, Criminals
    const civColors = [0x38bdf8, 0xf472b6, 0xa3e635, 0xfbbf24, 0xc084fc];
    for (let i = 0; i < 14; i++) {
      const x = (Math.random() - 0.5) * 180;
      const z = (Math.random() - 0.5) * 180;
      this.addNpc(`civ_${i}`, 'civilian', civColors[i % civColors.length], x, z, false, false, false);
    }
    for (let i = 0; i < 6; i++) {
      const x = 40 + (Math.random() - 0.5) * 90;
      const z = -20 + (Math.random() - 0.5) * 90;
      this.addNpc(`cop_${i}`, 'police', 0x38bdf8, x, z, false, false, false);
    }
    for (let i = 0; i < 8; i++) {
      const x = -110 + (Math.random() - 0.5) * 80;
      const z = -95 + (Math.random() - 0.5) * 80;
      this.addNpc(`crim_${i}`, 'criminal', 0xef4444, x, z, false, false, false);
    }

    // Birds over parks, beach, jungle
    const birdSpots = [
      [45, 22, 45],
      [210, 20, 175],
      [250, 26, -180],
      [0, 38, -20],
      [310, 24, 280],
    ];
    birdSpots.forEach(([bx, by, bz], idx) => {
      for (let k = 0; k < 2; k++) {
        const mesh = createBirdMesh();
        this.worldGroup.add(mesh);
        this.critters.push({
          mesh,
          kind: 'bird',
          baseX: bx + k * 6,
          baseY: by + k * 3,
          baseZ: bz,
          phase: idx * 1.4 + k,
          radius: 14 + k * 5,
          speed: 0.7 + k * 0.15,
        });
      }
    });

    // Fish in ocean, jungle river, and cave pool
    const fishColors = [0x38bdf8, 0xf97316, 0xfacc15, 0x2dd4bf];
    for (let i = 0; i < 14; i++) {
      const isCaveFish = i >= 11;
      const fx = isCaveFish ? 10 + (Math.random() - 0.5) * 14 : 230 + Math.random() * 110;
      const fz = isCaveFish ? -85 + (Math.random() - 0.5) * 14 : 165 + Math.random() * 120;
      const fy = isCaveFish ? -1.8 : WATER_LEVEL - 1.5 - Math.random() * 2;
      const mesh = createFishMesh(fishColors[i % fishColors.length]);
      if (isCaveFish) this.caveGroup.add(mesh);
      else this.worldGroup.add(mesh);
      this.critters.push({
        mesh,
        kind: 'fish',
        baseX: fx,
        baseY: fy,
        baseZ: fz,
        phase: i * 0.9,
        radius: 6 + (i % 4) * 3,
        speed: 1.1,
        inCave: isCaveFish,
      });
    }

    // Wildlife in Jungle & Desert
    for (let i = 0; i < 8; i++) {
      const isDesert = i >= 4;
      const wx = isDesert ? -220 - Math.random() * 80 : 190 + Math.random() * 90;
      const wz = isDesert ? 150 + Math.random() * 90 : -120 - Math.random() * 90;
      const wy = groundHeightAt(wx, wz);
      const mesh = createWildlifeMesh(isDesert);
      mesh.position.set(wx, wy, wz);
      this.worldGroup.add(mesh);
      this.critters.push({
        mesh,
        kind: 'wildlife',
        baseX: wx,
        baseY: wy,
        baseZ: wz,
        phase: i * 1.3,
        radius: 9,
        speed: 0.55,
      });
    }
  }

  private addNpc(
    id: string,
    role: 'civilian' | 'police' | 'criminal' | 'boss',
    color: number,
    x: number,
    z: number,
    inCave: boolean,
    isMissionTarget: boolean,
    isCrimeTarget: boolean,
    bossId?: 'volt_maw' | 'sand_viper' | 'abyssal_sovereign',
  ): NpcEntity {
    const scale = role === 'boss' ? 1.55 : 1.0;
    const mesh = createNpcRig(role, color, this.textures.contactShadow, scale);
    const y = groundHeightAt(x, z, inCave);
    mesh.position.set(x, y, z);

    let visionCone: THREE.Mesh | undefined;
    if (role === 'criminal') {
      const coneGeo = new THREE.CircleGeometry(11, 10, -Math.PI / 5, (Math.PI * 2) / 5);
      coneGeo.rotateX(-Math.PI / 2);
      const coneMat = new THREE.MeshBasicMaterial({
        color: 0xfacc15,
        transparent: true,
        opacity: 0.22,
        depthWrite: false,
      });
      visionCone = new THREE.Mesh(coneGeo, coneMat);
      visionCone.position.y = 0.08;
      mesh.add(visionCone);
    }

    if (inCave) this.caveGroup.add(mesh);
    else this.worldGroup.add(mesh);

    const maxHp = role === 'boss' ? 420 : role === 'criminal' ? 65 : role === 'police' ? 90 : 40;
    const npc: NpcEntity = {
      id,
      role,
      bossId,
      mesh,
      visionCone,
      x,
      y,
      z,
      vx: 0,
      vz: 0,
      yaw: Math.random() * Math.PI * 2,
      hp: maxHp,
      maxHp,
      staggerTimer: 0,
      stunTimer: 0,
      attackCooldown: 0,
      phase: 1,
      homeX: x,
      homeZ: z,
      inCave,
      isMissionTarget,
      isCrimeTarget,
      dead: false,
    };
    this.npcs.push(npc);
    return npc;
  }

  private spawnGrabbables(): void {
    const spots = [
      { x: 6, z: 22, exp: false },
      { x: 56, z: 14, exp: true },
      { x: -140, z: -115, exp: true },
      { x: -170, z: -165, exp: true },
      { x: -290, z: 265, exp: true },
      { x: 252, z: -206, exp: false },
    ];
    spots.forEach((s, i) => {
      const mat = new THREE.MeshStandardMaterial({
        color: s.exp ? 0xef4444 : 0xd97706,
        roughness: 0.5,
        metalness: s.exp ? 0.55 : 0.1,
      });
      const mesh = new THREE.Mesh(
        s.exp ? new THREE.CylinderGeometry(0.45, 0.45, 1.1, 8) : new THREE.BoxGeometry(1.0, 1.0, 1.0),
        mat,
      );
      const y = groundHeightAt(s.x, s.z) + 0.55;
      mesh.position.set(s.x, y, s.z);
      this.worldGroup.add(mesh);
      this.props.push({
        id: `prop_${i}`,
        label: s.exp ? 'Volatile Barrel' : 'Cargo Crate',
        mesh,
        x: s.x,
        y,
        z: s.z,
        vx: 0,
        vy: 0,
        vz: 0,
        thrown: false,
        isExplosive: s.exp,
      });
    });
  }

  private spawnCollectiblesAndEggs(): void {
    COLLECTIBLES.forEach((c) => {
      if (this.save.collectedIds.includes(c.id)) return;
      const color =
        c.kind === 'shard'
          ? 0x38bdf8
          : c.kind === 'totem'
            ? 0x22c55e
            : c.kind === 'fossil'
              ? 0xf59e0b
              : c.kind === 'pearl'
                ? 0xf8fafc
                : 0xc084fc;
      const m = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.65, 0),
        new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.75, roughness: 0.2 }),
      );
      m.position.set(c.x, c.y, c.z);
      if (c.inCave) this.caveGroup.add(m);
      else this.worldGroup.add(m);
      this.collectibleMeshes.set(c.id, m);
    });

    EASTER_EGGS.forEach((e) => {
      if (this.save.discoveredEasterEggs.includes(e.id)) return;
      const m = new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.7, 0),
        new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xf59e0b, emissiveIntensity: 0.9 }),
      );
      m.position.set(e.x, e.y, e.z);
      if (e.inCave) this.caveGroup.add(m);
      else this.worldGroup.add(m);
      this.easterEggMeshes.set(e.id, m);
    });
  }

  private bindEvents(): void {
    window.addEventListener('resize', this.onResize);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);

    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
  }

  private onResize = (): void => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    const pr = this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 1.5) * this.gfx.resolutionScale;
    this.renderer.setPixelRatio(Math.max(0.5, pr));
  };

  private onBlur = (): void => {
    this.keys = {};
    this.joyX = 0;
    this.joyY = 0;
    this.blockHeld = false;
  };

  private onKeyDown = (e: KeyboardEvent): void => {
    if (this.titleMode) return;
    this.audio.unlock();
    const code = e.code;
    const wasDown = this.keys[code];
    this.keys[code] = true;

    if (code === 'Escape') {
      this.callbacks.onPauseRequest();
      return;
    }
    if (this.paused || wasDown) return;

    if (code === 'Space') this.triggerAction('jump');
    else if (code === 'KeyJ') this.triggerAction('melee');
    else if (code === 'KeyE' || code === 'ShiftLeft') this.setSwingHeld(true);
    else if (code === 'KeyQ') this.triggerAction('web_shot');
    else if (code === 'KeyR') this.triggerAction('web_bullet');
    else if (code === 'KeyF') this.triggerAction('web_boom');
    else if (code === 'KeyC') this.triggerAction('stun');
    else if (code === 'KeyK' || code === 'AltLeft') this.triggerAction('dodge');
    else if (code === 'KeyB') this.blockHeld = true;
    else if (code === 'KeyX') this.triggerAction('special');
    else if (code === 'KeyG') this.triggerAction('grab');
    else if (code === 'KeyZ') this.triggerAction('stealth');
    else if (code === 'KeyV') this.toggleVehicle();
    else if (code === 'KeyH') this.useMedkit();
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keys[e.code] = false;
    if (e.code === 'KeyE' || e.code === 'ShiftLeft') {
      this.setSwingHeld(false);
    }
    if (e.code === 'KeyB') {
      this.blockHeld = false;
    }
  };

  private onPointerDown = (e: PointerEvent): void => {
    if (this.titleMode || (this.paused && !this.photoMode)) return;
    this.audio.unlock();
    // Right half / drag anywhere on canvas orbits camera
    this.pointerDownLook = true;
    this.touchLookActive = true;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
  };

  private onPointerMove = (e: PointerEvent): void => {
    if (!this.pointerDownLook || !this.touchLookActive || (this.paused && !this.photoMode) || this.titleMode) return;
    const dx = e.clientX - this.lastPointerX;
    const dy = e.clientY - this.lastPointerY;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
    const sens = 0.0048 * this.ctrl.cameraSensitivity;
    this.camYaw -= dx * sens;
    this.camPitch = THREE.MathUtils.clamp(this.camPitch + dy * sens, -0.45, 1.25);
  };

  private onPointerUp = (): void => {
    this.pointerDownLook = false;
    this.touchLookActive = false;
  };

  public setPhotoMode(active: boolean): void {
    this.photoMode = active;
    if (active) {
      this.photoOffset.set(0, 1.5, 0);
      this.photoZoom = 7.4;
      this.photoFov = 62;
    } else {
      this.camera.fov = 62;
      this.camera.updateProjectionMatrix();
    }
  }

  public setPhotoParams(zoom: number, fov: number): void {
    this.photoZoom = THREE.MathUtils.clamp(zoom, 2.5, 24);
    this.photoFov = THREE.MathUtils.clamp(fov, 35, 95);
    this.camera.fov = this.photoFov;
    this.camera.updateProjectionMatrix();
  }

  public nudgePhotoOffset(dx: number, dy: number, dz: number): void {
    const sinCam = Math.sin(this.camYaw);
    const cosCam = Math.cos(this.camYaw);
    this.photoOffset.x = THREE.MathUtils.clamp(
      this.photoOffset.x + (-sinCam * dz + cosCam * dx),
      -18,
      18,
    );
    this.photoOffset.z = THREE.MathUtils.clamp(
      this.photoOffset.z + (-cosCam * dz - sinCam * dx),
      -18,
      18,
    );
    this.photoOffset.y = THREE.MathUtils.clamp(this.photoOffset.y + dy, -3, 18);
  }

  public captureScreenshot(): string {
    this.renderer.render(this.scene, this.camera);
    return this.renderer.domElement.toDataURL('image/png');
  }

  public triggerEmote(emote: EmoteType): void {
    if (this.titleMode || this.paused || this.activeVehicle || this.isSwinging) return;
    this.audio.unlock();
    this.activeEmote = emote;
    this.emoteTimer = 1.65;
    this.audio.playEmoteChime(emote !== 'taunt');

    if (this.emoteCooldown > 0) return;
    this.emoteCooldown = 3.0;

    // Check nearby NPCs for unique dialogue & reputation responses
    let nearestNpc: NpcEntity | null = null;
    let bestDist = 12;
    for (const npc of this.npcs) {
      if (npc.dead || npc.inCave !== this.inCave) continue;
      const d = Math.hypot(npc.x - this.px, npc.z - this.pz);
      if (d < bestDist) {
        bestDist = d;
        nearestNpc = npc;
      }
    }

    if (!nearestNpc) {
      this.showToast(`Emote: ${emote.toUpperCase()}`);
      return;
    }

    // Turn NPC toward hero politely/curiously
    nearestNpc.yaw = Math.atan2(this.px - nearestNpc.x, this.pz - nearestNpc.z);

    if (nearestNpc.role === 'civilian') {
      if (emote === 'wave' || emote === 'celebrate' || emote === 'salute') {
        this.save.heroRep = Math.min(100, this.save.heroRep + 2);
        this.save.points += 25;
        const lines: Record<string, string> = {
          wave: 'Hey Strand! Thanks for keeping New Meridian safe today!',
          celebrate: 'Woohoo! That aerial swing earlier was unbelievable!',
          salute: 'Right back at you, hero! My kids love your Vanguard suit!',
        };
        this.callbacks.onDialogue([
          { speaker: 'Meridian Citizen', role: 'Civilian', color: '#34d399', text: lines[emote] },
        ]);
        this.showToast('+2 Hero Reputation');
      } else {
        this.save.villainRep = Math.min(100, this.save.villainRep + 2);
        this.callbacks.onDialogue([
          { speaker: 'Startled Citizen', role: 'Civilian', color: '#fbbf24', text: 'Whoa, easy there! Are you turning rogue on us?!' },
        ]);
        this.showToast('+2 Villain Reputation');
      }
    } else if (nearestNpc.role === 'police') {
      if (emote === 'salute' || emote === 'wave') {
        this.save.heroRep = Math.min(100, this.save.heroRep + 2);
        this.callbacks.onDialogue([
          {
            speaker: 'NMPD Officer',
            role: 'Patrol Unit',
            color: '#38bdf8',
            text: this.policeWanted > 0
              ? 'Stand down and keep your hands visible, vigilante.'
              : 'Good to have you on patrol, Strand. Dispatch says the avenues are clear.',
          },
        ]);
      } else if (emote === 'taunt') {
        this.save.villainRep = Math.min(100, this.save.villainRep + 3);
        this.policeWanted = Math.min(3, this.policeWanted + 1);
        this.wantedDecay = 12;
        this.callbacks.onDialogue([
          { speaker: 'NMPD Officer', role: 'Patrol Unit', color: '#f87171', text: 'Careful, Strand! Taunting an officer will put you on the watch list.' },
        ]);
      } else {
        this.callbacks.onDialogue([
          { speaker: 'NMPD Officer', role: 'Patrol Unit', color: '#38bdf8', text: 'Appreciate the morale boost, Strand!' },
        ]);
      }
    } else {
      // Criminal or Boss
      if (emote === 'taunt') {
        this.registerTrick('Fearless Taunt', 30);
        this.callbacks.onDialogue([
          {
            speaker: nearestNpc.role === 'boss' ? (nearestNpc.bossId || 'Boss').toUpperCase() : 'Syndicate Raider',
            role: 'Hostile',
            color: '#f43f5e',
            text: 'You think this is a game, Tether-boy? Come closer and try that!',
          },
        ]);
      } else {
        this.callbacks.onDialogue([
          {
            speaker: 'Syndicate Raider',
            role: 'Hostile',
            color: '#fb923c',
            text: 'Wait—is he waving at us right before a fight?!',
          },
        ]);
      }
    }
  }

  // Public API for React UI & Touch Controls
  public setJoystick(x: number, y: number): void {
    this.joyX = THREE.MathUtils.clamp(x, -1, 1);
    this.joyY = THREE.MathUtils.clamp(y, -1, 1);
  }

  public setSwingHeld(held: boolean): void {
    this.audio.unlock();
    if (held && !this.isSwinging && !this.activeVehicle && !this.insideInterior) {
      const anchor = this.findBestSwingAnchor();
      if (anchor) {
        this.isSwinging = true;
        this.swingAnchor.copy(anchor);
        this.swingRopeLen = THREE.MathUtils.clamp(
          Math.hypot(anchor.x - this.px, anchor.y - this.py, anchor.z - this.pz),
          8,
          36,
        );
        if (this.grounded) {
          this.vy = 9.5;
          this.grounded = false;
        }
        this.audio.playWebThwip();
        this.registerTrick('Tether Anchor', 15);
      }
    } else if (!held && this.isSwinging) {
      this.isSwinging = false;
      // Release boost
      const suit = this.getEquippedSuit();
      this.vy = Math.max(this.vy + 7.5 * suit.swingBonus, 8.5);
      this.registerTrick('Peak Release', 20);
    }
  }

  public setBlockHeld(held: boolean): void {
    this.blockHeld = held;
  }

  public triggerAction(action: ActionButtonId): void {
    if (this.titleMode || this.paused) return;
    this.audio.unlock();

    if (action === 'jump') {
      if (this.activeVehicle) {
        if (this.activeVehicle.type === 'helicopter') {
          this.activeVehicle.y += 1.8;
        }
        return;
      }
      if (this.underwater || this.swimming) {
        this.vy = 8.5;
        this.audio.playJump(false);
        return;
      }
      if (this.grounded || this.wallRunning) {
        const suit = this.getEquippedSuit();
        this.vy = 11.8 * suit.swingBonus;
        this.grounded = false;
        this.wallRunning = false;
        this.jumpsUsed = 1;
        this.audio.playJump(false);
      } else if (this.jumpsUsed < 2) {
        this.vy = 11.2;
        this.jumpsUsed = 2;
        this.audio.playJump(true);
        this.registerTrick('Double Flip', 15);
      }
      return;
    }

    if (action === 'dodge') {
      if (this.activeVehicle && this.activeVehicle.type === 'helicopter') {
        this.activeVehicle.y = Math.max(groundHeightAt(this.activeVehicle.x, this.activeVehicle.z) + 0.5, this.activeVehicle.y - 1.8);
        return;
      }
      if (this.dodgeCooldown <= 0) {
        this.dodgeTimer = 0.28;
        this.dodgeCooldown = 0.7;
        const speed = 22;
        this.vx = Math.sin(this.playerYaw) * speed;
        this.vz = Math.cos(this.playerYaw) * speed;
        this.audio.playJump(false);
      }
      return;
    }

    if (action === 'stealth') {
      this.isStealth = !this.isStealth;
      this.showToast(this.isStealth ? 'Stealth Cloak Active' : 'Stealth Disengaged');
      return;
    }

    if (action === 'melee') {
      if (this.meleeCooldown > 0) return;
      this.performMelee();
      return;
    }

    if (action === 'web_shot') {
      if (this.webAmmo < 10) return;
      this.webAmmo -= 10;
      this.fireProjectile('web_shot', 0);
      this.audio.playWebThwip();
      if (this.isSwinging || !this.grounded) {
        this.registerTrick('Air Tether Shot', 30);
      }
      return;
    }

    if (action === 'web_bullet') {
      if (this.webAmmo < 14) return;
      this.webAmmo -= 14;
      this.fireProjectile('web_bullet', 2);
      this.audio.playWebThwip();
      if (this.isSwinging) this.registerTrick('Swing Trick Dart', 40);
      return;
    }

    if (action === 'web_boom') {
      if (this.webAmmo < 25) return;
      this.webAmmo -= 25;
      this.performWebBoom();
      return;
    }

    if (action === 'stun') {
      if (this.webAmmo < 20) return;
      this.webAmmo -= 20;
      this.performStunPulse();
      return;
    }

    if (action === 'special') {
      if (this.specialCharge < 100) {
        this.showToast(`Special charging (${Math.floor(this.specialCharge)}%)`);
        return;
      }
      this.specialCharge = 0;
      this.performSpecialCyclone();
      return;
    }

    if (action === 'grab') {
      this.performGrabOrInteract();
    }
  }

  public toggleVehicle(): void {
    if (this.titleMode || this.paused) return;
    if (this.activeVehicle) {
      this.px = this.activeVehicle.x + 2.4;
      this.pz = this.activeVehicle.z;
      this.py = this.activeVehicle.y + 0.5;
      this.activeVehicle = null;
      this.heroRig.root.visible = true;
      this.showToast('Exited Vehicle');
      return;
    }
    if (this.nearbyVehicle) {
      this.activeVehicle = this.nearbyVehicle;
      this.isSwinging = false;
      this.heroRig.root.visible = false;
      this.showToast(`Entered ${this.nearbyVehicle.type.toUpperCase()}`);
    }
  }

  public summonVehicle(type: VehicleType): void {
    const existing = this.vehicles.find((v) => v.type === type);
    if (!existing) return;
    const sx = this.px + Math.sin(this.playerYaw) * 5;
    const sz = this.pz + Math.cos(this.playerYaw) * 5;
    const sy = type === 'boat' ? WATER_LEVEL : groundHeightAt(sx, sz, this.inCave);
    existing.x = sx;
    existing.y = sy;
    existing.z = sz;
    existing.speed = 0;
    existing.mesh.position.set(sx, sy, sz);
    this.showToast(`Summoned ${type.toUpperCase()}`);
  }

  public useMedkit(): void {
    if (this.save.medkits <= 0 || this.health >= this.maxHealth) return;
    this.save.medkits -= 1;
    this.health = Math.min(this.maxHealth, this.health + 55);
    this.audio.playPickup(false);
    this.showToast('Nano-Medkit Applied (+55 HP)');
  }

  public useGadget(): void {
    if (this.gadgetCooldown > 0) return;
    const g = GADGETS.find((gd) => gd.id === this.save.equippedGadgetId) || GADGETS[0];
    this.gadgetCooldown = g.cooldown;
    if (g.id === 'nano_med') {
      this.health = Math.min(this.maxHealth, this.health + 45);
      this.showToast('Nano-Repair Surge (+45 HP)');
    } else if (g.id === 'arc_mine') {
      this.performStunPulse(13);
      this.showToast('Arc Stun Mine Deployed');
    } else if (g.id === 'cyclone_core') {
      this.specialCharge = Math.min(100, this.specialCharge + 45);
      this.showToast('Cyclone Core Charged!');
    } else {
      this.performWebBoom();
    }
  }

  private performGrabOrInteract(): void {
    // 1. Check nearby shop
    const nearShop = SHOPS.find((s) => Math.hypot(s.x - this.px, s.z - this.pz) < 8 && !this.inCave);
    if (nearShop) {
      this.callbacks.onOpenShop(nearShop.id);
      return;
    }
    // 2. Check nearby safe house
    const nearSafe = SAFE_HOUSES.find((s) => Math.hypot(s.x - this.px, s.z - this.pz) < 8 && !this.inCave);
    if (nearSafe && this.save.ownedSafeHouses.includes(nearSafe.id)) {
      this.callbacks.onOpenSafeHouse();
      return;
    }
    // 3. Check enterable building doors
    if (this.insideInterior) {
      this.exitInterior();
      return;
    }
    const nearDoor = ENTERABLE_BUILDINGS.find(
      (b) => Math.hypot(b.x - this.px, b.z + 5.2 - this.pz) < 4.5 && !this.inCave,
    );
    if (nearDoor) {
      this.enterInterior(nearDoor.id);
      return;
    }
    // 4. Throw grabbed prop if holding one
    if (this.grabbedProp) {
      const p = this.grabbedProp;
      p.thrown = true;
      const aimX = Math.sin(this.playerYaw);
      const aimZ = Math.cos(this.playerYaw);
      p.vx = aimX * 32;
      p.vy = 5.5;
      p.vz = aimZ * 32;
      this.grabbedProp = null;
      this.audio.playWebThwip();
      this.registerTrick('Tether Throw', 35);
      return;
    }
    // 5. Grab nearest crate/barrel
    let best: GrabbableProp | null = null;
    let bestD = 16;
    for (const p of this.props) {
      const d = Math.hypot(p.x - this.px, p.z - this.pz);
      if (d < bestD && !this.inCave) {
        bestD = d;
        best = p;
      }
    }
    if (best) {
      this.grabbedProp = best;
      this.audio.playWebThwip();
      this.showToast(`Web-Grabbed ${best.label}`);
      return;
    }
    // 6. Web Pull nearest enemy
    const enemy = this.findNearestHostile(18);
    if (enemy) {
      const dx = this.px - enemy.x;
      const dz = this.pz - enemy.z;
      const dist = Math.max(1, Math.hypot(dx, dz));
      enemy.vx = (dx / dist) * 18;
      enemy.vz = (dz / dist) * 18;
      enemy.staggerTimer = 0.8;
      this.audio.playWebThwip();
      this.registerTrick('Tether Yank', 25);
    }
  }

  private performMelee(): void {
    this.meleeCooldown = 0.28;
    this.meleeComboStep = (this.meleeComboStep + 1) % 3;
    this.meleeComboWindow = 0.9;
    const isHeavy = this.meleeComboStep === 2 || !this.grounded;
    const suit = this.getEquippedSuit();
    const dmg = (isHeavy ? 32 : 18) * suit.damageBonus * (1 + this.save.upgrades.combatPower * 0.16);

    // Subtle forward lunge
    this.vx += Math.sin(this.playerYaw) * 6;
    this.vz += Math.cos(this.playerYaw) * 6;

    let hitAny = false;
    for (const npc of this.npcs) {
      if (npc.dead || npc.inCave !== this.inCave) continue;
      const dist = Math.hypot(npc.x - this.px, npc.z - this.pz);
      if (dist < 4.2 && Math.abs(npc.y - this.py) < 3.5) {
        // Silent Takedown check
        const silent = this.isStealth && npc.role === 'criminal' && this.stealthDetection < 55;
        const finalDmg = silent ? dmg * 3.5 : dmg;
        this.damageNpc(npc, finalDmg, isHeavy || silent);
        hitAny = true;
        if (silent) {
          this.save.stats.stealthTakedowns += 1;
          this.registerTrick('Silent Web Takedown', 60);
        }
      }
    }

    this.audio.playMeleeHit(isHeavy && hitAny);
    if (hitAny) {
      this.hitstopTimer = isHeavy ? 0.045 : 0.022;
      this.shakeIntensity = isHeavy ? 0.38 : 0.15;
      this.specialCharge = Math.min(100, this.specialCharge + 9);
      this.registerTrick(!this.grounded ? 'Air Strike' : 'Combo Hit', 18);
    }
  }

  private fireProjectile(kind: 'web_shot' | 'web_bullet', chainsLeft: number): void {
    const geo = new THREE.SphereGeometry(kind === 'web_bullet' ? 0.18 : 0.26, 6, 6);
    const mat = new THREE.MeshBasicMaterial({
      color: kind === 'web_bullet' ? 0x38bdf8 : 0xf8fafc,
    });
    const mesh = new THREE.Mesh(geo, mat);
    const px = this.px + Math.sin(this.playerYaw) * 0.8;
    const py = this.py + 1.35;
    const pz = this.pz + Math.cos(this.playerYaw) * 0.8;
    mesh.position.set(px, py, pz);
    this.scene.add(mesh);

    // Slight auto-aim assist toward nearest hostile in front
    let aimX = Math.sin(this.playerYaw);
    let aimY = -0.04;
    let aimZ = Math.cos(this.playerYaw);
    const target = this.findNearestHostile(28);
    if (target) {
      const dx = target.x - px;
      const dy = target.y + 1.1 - py;
      const dz = target.z - pz;
      const d = Math.max(0.1, Math.hypot(dx, dy, dz));
      aimX = dx / d;
      aimY = dy / d;
      aimZ = dz / d;
    }
    const speed = kind === 'web_bullet' ? 54 : 38;
    this.projectiles.push({
      mesh,
      x: px,
      y: py,
      z: pz,
      vx: aimX * speed,
      vy: aimY * speed,
      vz: aimZ * speed,
      life: 1.4,
      kind,
      chainsLeft,
    });
  }

  private performWebBoom(): void {
    this.audio.playWebBoom();
    this.shakeIntensity = 0.55;
    this.spawnBurst(this.px, this.py + 1, this.pz, 0xe0f2fe, 14);
    let hits = 0;
    for (const npc of this.npcs) {
      if (npc.dead || npc.inCave !== this.inCave) continue;
      const dx = npc.x - this.px;
      const dz = npc.z - this.pz;
      const dist = Math.hypot(dx, dz);
      if (dist < 10.5) {
        const push = 16 / Math.max(1.5, dist);
        npc.vx = dx * push;
        npc.vz = dz * push;
        this.damageNpc(npc, 28, true);
        hits++;
      }
    }
    if (hits > 1) this.registerTrick(`Multi-Web Blast x${hits}`, hits * 35);
  }

  private performStunPulse(radius = 9.5): void {
    this.audio.playStunZap();
    this.spawnBurst(this.px, this.py + 1, this.pz, 0x38bdf8, 12);
    let count = 0;
    for (const npc of this.npcs) {
      if (npc.dead || npc.inCave !== this.inCave) continue;
      if (Math.hypot(npc.x - this.px, npc.z - this.pz) < radius) {
        npc.stunTimer = 3.2;
        this.damageNpc(npc, 14, false);
        count++;
      }
    }
    if (count > 0) this.registerTrick(`Arc Stun x${count}`, count * 25);
  }

  private performSpecialCyclone(): void {
    this.audio.playWebBoom();
    this.hitstopTimer = 0.06;
    this.shakeIntensity = 0.75;
    this.spawnBurst(this.px, this.py + 1.2, this.pz, 0xfacc15, 18);
    for (const npc of this.npcs) {
      if (npc.dead || npc.inCave !== this.inCave) continue;
      if (Math.hypot(npc.x - this.px, npc.z - this.pz) < 14) {
        npc.stunTimer = 2.0;
        this.damageNpc(npc, 75, true);
      }
    }
    this.registerTrick('OVERDRIVE CYCLONE', 120);
  }

  private damageNpc(npc: NpcEntity, amount: number, heavy: boolean): void {
    npc.hp -= amount;
    npc.staggerTimer = heavy ? 0.65 : 0.3;
    this.spawnBurst(npc.x, npc.y + 1.1, npc.z, npc.role === 'boss' ? 0xfacc15 : 0xf87171, 6);

    // Civilian / Police attack increases Villain Reputation!
    if (npc.role === 'civilian' || npc.role === 'police') {
      this.save.villainRep = Math.min(100, this.save.villainRep + 3);
      this.policeWanted = Math.min(3, this.policeWanted + 1);
      this.wantedDecay = 18;
    }

    if (npc.role === 'boss' && npc.phase === 1 && npc.hp <= npc.maxHp * 0.5 && npc.hp > 0) {
      npc.phase = 2;
      this.showToast(`${npc.bossId?.replace('_', ' ').toUpperCase()} ENTERED PHASE 2!`);
    }

    if (npc.hp <= 0) {
      npc.dead = true;
      npc.mesh.visible = false;
      if (npc.role === 'criminal' || npc.role === 'boss') {
        this.save.heroRep = Math.min(100, this.save.heroRep + (npc.role === 'boss' ? 12 : 3));
        this.grantRewards(npc.role === 'boss' ? 180 : 35, npc.role === 'boss' ? 160 : 30);
        if (npc.role === 'boss') this.save.stats.bossesDefeated += 1;
      }
      this.checkMissionCompletion();
      this.checkCrimeCleared();
    }
  }

  private registerTrick(name: string, basePts: number): void {
    this.comboCount += 1;
    this.comboMultiplier = Math.min(5, 1 + Math.floor(this.comboCount / 3));
    this.comboTimer = 4.0;
    const pts = basePts * this.comboMultiplier;
    this.save.points += pts;
    this.save.xp += Math.round(pts * 0.25);
    this.save.stats.tricksLanded += 1;
    this.trickFeed = `${name} (+${pts})`;
    this.checkLevelUp();
  }

  private grantRewards(money: number, xp: number): void {
    this.save.money += money;
    this.save.xp += xp;
    this.checkLevelUp();
  }

  private checkLevelUp(): void {
    const needed = this.save.level * 220;
    if (this.save.xp >= needed) {
      this.save.xp -= needed;
      this.save.level += 1;
      this.save.skillPoints += 1;
      this.maxHealth += 12;
      this.health = this.maxHealth;
      this.audio.playPickup(true);
      this.showToast(`LEVEL UP! Level ${this.save.level} (+1 Skill Point)`);
    }
  }

  private findBestSwingAnchor(): THREE.Vector3 | null {
    const fwdX = Math.sin(this.playerYaw);
    const fwdZ = Math.cos(this.playerYaw);
    let bestScore = -999;
    let bestVec: THREE.Vector3 | null = null;

    // Check buildings
    for (const b of this.buildings) {
      const dx = b.x - this.px;
      const dz = b.z - this.pz;
      const dist = Math.hypot(dx, dz);
      if (dist > 46 || dist < 4) continue;
      const topY = b.baseY + b.h;
      if (topY < this.py + 2) continue;
      const dot = (dx * fwdX + dz * fwdZ) / dist;
      const score = dot * 25 + (topY - this.py) * 0.5 - dist * 0.25;
      if (score > bestScore) {
        bestScore = score;
        bestVec = new THREE.Vector3(b.x, Math.min(topY - 1, this.py + 22), b.z);
      }
    }

    // Check Jungle/Park trees
    for (const t of this.trees) {
      const dx = t.x - this.px;
      const dz = t.z - this.pz;
      const dist = Math.hypot(dx, dz);
      if (dist > 38 || dist < 4) continue;
      const topY = t.y + t.height * 0.85;
      if (topY < this.py + 2) continue;
      const dot = (dx * fwdX + dz * fwdZ) / dist;
      const score = dot * 24 - dist * 0.25;
      if (score > bestScore) {
        bestScore = score;
        bestVec = new THREE.Vector3(t.x, topY, t.z);
      }
    }

    // Sky-hook fallback in open fields if high jump/canyon
    if (!bestVec && !this.grounded && this.py > 4) {
      bestVec = new THREE.Vector3(this.px + fwdX * 14, this.py + 18, this.pz + fwdZ * 14);
    }
    return bestVec;
  }

  private findNearestHostile(maxDist: number): NpcEntity | null {
    let best: NpcEntity | null = null;
    let bestD = maxDist;
    for (const npc of this.npcs) {
      if (npc.dead || npc.inCave !== this.inCave) continue;
      if (npc.role !== 'criminal' && npc.role !== 'boss') continue;
      const d = Math.hypot(npc.x - this.px, npc.z - this.pz);
      if (d < bestD) {
        bestD = d;
        best = npc;
      }
    }
    return best;
  }

  // Mission Management
  public startMission(missionId: string): void {
    const m = MISSIONS.find((ms) => ms.id === missionId);
    if (!m) return;
    this.activeMission = m;
    this.missionTimer = m.timeLimit || 0;
    this.waypoint = { x: m.targetX, z: m.targetZ };
    this.missionProgressText = m.objectiveText;
    this.isStealth = Boolean(m.stealthRequired);

    // Clear old mission NPCs
    this.npcs.forEach((n) => {
      if (n.isMissionTarget) {
        n.dead = true;
        n.mesh.visible = false;
      }
    });

    // Spawn mission targets
    if (m.bossId) {
      const bossColor =
        m.bossId === 'volt_maw' ? 0xfacc15 : m.bossId === 'sand_viper' ? 0xf97316 : 0xa855f7;
      this.addNpc(
        `boss_${m.bossId}`,
        'boss',
        bossColor,
        m.targetX,
        m.targetZ,
        Boolean(m.inCave),
        true,
        false,
        m.bossId,
      );
    } else if (m.enemyCount && m.enemyCount > 0) {
      for (let i = 0; i < m.enemyCount; i++) {
        const ang = (i / m.enemyCount) * Math.PI * 2;
        this.addNpc(
          `m_enemy_${i}_${Date.now()}`,
          'criminal',
          0xef4444,
          m.targetX + Math.cos(ang) * 7,
          m.targetZ + Math.sin(ang) * 7,
          Boolean(m.inCave),
          true,
          false,
        );
      }
    }

    if (m.dialogueStart.length > 0) {
      this.callbacks.onDialogue(m.dialogueStart);
    }
    this.showToast(`Mission Started: ${m.title}`);
  }

  private checkMissionCompletion(): void {
    if (!this.activeMission) return;
    const m = this.activeMission;
    const remainingTargets = this.npcs.filter((n) => n.isMissionTarget && !n.dead);
    const dist = Math.hypot(this.px - m.targetX, this.pz - m.targetZ);

    const isCombatMission = Boolean(m.bossId || (m.enemyCount && m.enemyCount > 0));
    const done = isCombatMission
      ? remainingTargets.length === 0
      : dist < 12 && this.inCave === Boolean(m.inCave);

    if (!done) return;

    this.activeMission = null;
    this.waypoint = null;
    this.missionProgressText = '';
    this.grantRewards(m.rewardMoney, m.rewardXp);
    this.save.heroRep = Math.min(100, this.save.heroRep + m.heroDelta);
    this.save.villainRep = Math.min(100, this.save.villainRep + m.villainDelta);
    if (!this.save.completedMissions.includes(m.id)) {
      this.save.completedMissions.push(m.id);
    }
    if (m.type === 'story' || m.type === 'boss' || m.type === 'stealth' || m.type === 'boat_rescue') {
      this.save.storyProgress = Math.max(this.save.storyProgress, (m.chapter || 0));
    }
    this.audio.playPickup(true);
    if (m.dialogueComplete.length > 0) {
      this.callbacks.onDialogue(m.dialogueComplete);
    }
    this.showToast(`Mission Complete! +$${m.rewardMoney} +${m.rewardXp} XP`);
  }

  private checkCrimeCleared(): void {
    if (!this.activeCrime) return;
    const alive = this.npcs.some((n) => n.isCrimeTarget && !n.dead);
    if (!alive) {
      this.activeCrime = null;
      this.save.stats.crimesStopped += 1;
      this.save.heroRep = Math.min(100, this.save.heroRep + 6);
      this.grantRewards(120, 75);
      this.audio.playPickup(true);
      this.showToast('Street Crime Stopped! +$120');
    }
  }

  private spawnRandomCrime(): void {
    if (this.activeCrime || this.inCave) return;
    const spots = [
      { x: -30, z: 45, title: 'Armored Van Heist' },
      { x: 75, z: -30, title: 'Commercial Alley Robbery' },
      { x: -105, z: -40, title: 'Warehouse Ambush' },
      { x: 25, z: 75, title: 'Park Mugging Alert' },
    ];
    const pick = spots[Math.floor(Math.random() * spots.length)];
    this.activeCrime = pick;
    for (let i = 0; i < 3; i++) {
      this.addNpc(
        `crime_${Date.now()}_${i}`,
        'criminal',
        0xf43f5e,
        pick.x + (i - 1) * 4,
        pick.z + (i % 2) * 4,
        false,
        false,
        true,
      );
    }
    this.showToast(`Crime Alert: ${pick.title}`);
  }

  private enterInterior(id: string): void {
    this.savedExteriorPos = { x: this.px, y: this.py, z: this.pz };
    this.insideInterior = id;
    this.worldGroup.visible = false;
    this.caveGroup.visible = false;
    this.interiorGroup.visible = true;
    this.px = 0;
    this.py = 0.5;
    this.pz = 9;
    this.vx = 0;
    this.vz = 0;
    this.showToast(`Entered ${id.replace('_', ' ').toUpperCase()}`);
  }

  private exitInterior(): void {
    this.insideInterior = null;
    this.interiorGroup.visible = false;
    this.worldGroup.visible = !this.inCave;
    this.caveGroup.visible = this.inCave;
    this.px = this.savedExteriorPos.x;
    this.py = this.savedExteriorPos.y;
    this.pz = this.savedExteriorPos.z + 3;
    this.showToast('Returned to New Meridian');
  }

  private spawnBurst(x: number, y: number, z: number, color: number, count: number): void {
    const cap = this.gfx.effectsQuality === 'minimal' ? Math.min(5, count) : count;
    const geo = new THREE.BoxGeometry(0.24, 0.24, 0.24);
    const mat = new THREE.MeshBasicMaterial({ color });
    for (let i = 0; i < cap; i++) {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      this.scene.add(m);
      this.particles.push({
        mesh: m,
        vx: (Math.random() - 0.5) * 11,
        vy: Math.random() * 8 + 2,
        vz: (Math.random() - 0.5) * 11,
        life: 0.45,
        maxLife: 0.45,
      });
    }
  }

  private showToast(msg: string): void {
    this.toastMessage = msg;
    this.toastTimer = 3.0;
  }

  // Settings & State sync
  public setTitleMode(title: boolean): void {
    this.titleMode = title;
    this.paused = false;
  }

  public setPaused(p: boolean): void {
    this.paused = p;
  }

  public setWaypoint(x: number | null, z: number | null): void {
    if (x === null || z === null) {
      this.waypoint = null;
      this.waypointBeacon.visible = false;
    } else {
      this.waypoint = { x, z };
      this.showToast('Map Waypoint Set');
    }
  }

  public setTimeOfDay(hour: number): void {
    this.save.timeOfDay = ((hour % 24) + 24) % 24;
  }

  public setWeather(w: WeatherMode): void {
    this.save.weather = w;
  }

  public equipSuit(suitId: string): void {
    const suit = SUITS.find((s) => s.id === suitId);
    if (!suit) return;
    this.save.equippedSuitId = suitId;
    applySuitToHero(this.heroRig, suit);
    this.showToast(`Equipped ${suit.name}`);
  }

  public getSaveSnapshot(): SaveGameData {
    this.save.playerPos = {
      x: this.insideInterior ? this.savedExteriorPos.x : this.px,
      y: this.insideInterior ? this.savedExteriorPos.y : this.py,
      z: this.insideInterior ? this.savedExteriorPos.z : this.pz,
      inCave: this.inCave,
    };
    this.save.health = Math.round(this.health);
    this.save.maxHealth = Math.round(this.maxHealth);
    this.save.webAmmo = Math.round(this.webAmmo);
    this.save.maxWebAmmo = Math.round(this.maxWebAmmo);
    this.save.specialCharge = Math.round(this.specialCharge);
    return this.save;
  }

  public loadSaveSnapshot(data: SaveGameData): void {
    this.save = data;
    this.px = data.playerPos.x;
    this.py = data.playerPos.y;
    this.pz = data.playerPos.z;
    this.inCave = data.playerPos.inCave;
    this.insideInterior = null;
    this.worldGroup.visible = !this.inCave;
    this.caveGroup.visible = this.inCave;
    this.interiorGroup.visible = false;
    this.health = data.health;
    this.maxHealth = data.maxHealth;
    this.webAmmo = data.webAmmo;
    this.maxWebAmmo = data.maxWebAmmo;
    this.specialCharge = data.specialCharge;
    this.equipSuit(data.equippedSuitId);
  }

  public applyGraphicsSettings(gfx: GraphicsSettings): void {
    this.gfx = { ...gfx };
    const pr = this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 1.5) * gfx.resolutionScale;
    this.renderer.setPixelRatio(Math.max(0.5, pr));
    this.camera.far = gfx.viewDistance + 80;
    this.camera.updateProjectionMatrix();
    this.heroRig.contactShadow.visible = gfx.shadowQuality !== 'off';
  }

  public applyAudioSettings(audio: AudioSettings): void {
    this.audio.applySettings(audio);
  }

  public applyControlSettings(ctrl: ControlSettings): void {
    this.ctrl = ctrl;
  }

  private getEquippedSuit() {
    return SUITS.find((s) => s.id === this.save.equippedSuitId) || SUITS[0];
  }

  // Main Game Loop
  private startLoop(): void {
    this.running = true;
    this.lastTime = performance.now();
    this.lastRenderTime = this.lastTime;
    const tick = () => {
      if (!this.running) return;
      const now = performance.now();
      const rawDt = (now - this.lastTime) / 1000;
      const minFrameMs = 1000 / this.gfx.targetFps;

      if (!this.isSoftwareGl && now - this.lastRenderTime < minFrameMs * 0.92) {
        this.frameId = requestAnimationFrame(tick);
        return;
      }

      this.lastTime = now;
      this.lastRenderTime = now;
      const dt = Math.min(rawDt, 0.05);

      this.step(dt);
      this.renderer.render(this.scene, this.camera);

      // Software WebGL loop discipline
      if (this.isSoftwareGl) {
        this.afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };

    if (this.isSoftwareGl) {
      this.afterDraw(tick);
    } else {
      this.frameId = requestAnimationFrame(tick);
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (!this.running) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private step(dt: number): void {
    // Track FPS & Auto-Optimize for 1GB RAM devices
    if (dt > 0.001) {
      this.fpsSamples.push(1 / dt);
      if (this.fpsSamples.length > 20) this.fpsSamples.shift();
      const avg = this.fpsSamples.reduce((a, b) => a + b, 0) / this.fpsSamples.length;
      this.currentFps = Math.round(avg);
      if (this.gfx.autoOptimize && this.fpsSamples.length >= 20 && avg < 21 && !this.autoScaled) {
        this.autoScaled = true;
        this.gfx.wildlifeDensity = Math.min(this.gfx.wildlifeDensity, 0.25);
        this.gfx.effectsQuality = 'minimal';
        this.gfx.viewDistance = Math.min(this.gfx.viewDistance, 130);
        this.applyGraphicsSettings(this.gfx);
      }
    }

    if (this.titleMode) {
      this.titleOrbitAngle += dt * 0.16;
      const cx = Math.cos(this.titleOrbitAngle) * 58;
      const cz = Math.sin(this.titleOrbitAngle) * 58;
      this.camera.position.set(cx, 32, cz);
      this.camera.lookAt(0, 12, -10);
      this.updateDayNightAndWeather(dt * 0.2);
      return;
    }

    if (this.photoMode) {
      const moveX = (this.keys['KeyD'] ? 1 : 0) - (this.keys['KeyA'] ? 1 : 0) + this.joyX;
      const moveZ = (this.keys['KeyW'] ? 1 : 0) - (this.keys['KeyS'] ? 1 : 0) - this.joyY;
      const moveY = (this.keys['Space'] ? 1 : 0) - (this.keys['KeyC'] ? 1 : 0);
      this.nudgePhotoOffset(moveX * dt * 10, moveY * dt * 8, moveZ * dt * 10);
      this.updateCamera(dt);
      return;
    }

    if (this.paused) return;

    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
      return;
    }

    this.animTime += dt;
    this.updateTimers(dt);
    this.updateDayNightAndWeather(dt);

    if (this.activeVehicle) {
      this.updateVehicle(dt);
    } else {
      this.updateHeroMovement(dt);
    }

    this.updateStreamingLOD();
    this.updateGrabbedProp();
    this.updateProjectiles(dt);
    this.updateParticles(dt);
    this.updateNpcs(dt);
    this.updateLivingCritters(dt);
    this.updateCollectiblesAndPortals(dt);
    this.updateCamera(dt);

    const biome = getBiomeAt(this.px, this.pz, this.inCave);
    const inCombat = this.npcs.some((n) => !n.dead && (n.role === 'criminal' || n.role === 'boss') && Math.hypot(n.x - this.px, n.z - this.pz) < 22);
    const spd = Math.hypot(this.vx, this.vz);
    this.audio.update(dt, biome, this.save.weather, inCombat, this.isSwinging, spd, Boolean(this.activeVehicle));

    this.hudTimer += dt;
    if (this.hudTimer >= 0.08) {
      this.hudTimer = 0;
      this.emitHud();
    }
  }

  private updateTimers(dt: number): void {
    if (this.emoteTimer > 0) {
      this.emoteTimer -= dt;
      if (this.emoteTimer <= 0) this.activeEmote = null;
    }
    if (this.emoteCooldown > 0) this.emoteCooldown -= dt;
    const suit = this.getEquippedSuit();
    const regenRate = (5.5 + this.save.upgrades.webCapacity * 1.4) * suit.regenBonus;
    this.webAmmo = Math.min(this.maxWebAmmo, this.webAmmo + regenRate * dt);
    this.stamina = Math.min(100, this.stamina + 14 * dt);

    if (this.meleeCooldown > 0) this.meleeCooldown -= dt;
    if (this.meleeComboWindow > 0) this.meleeComboWindow -= dt;
    else this.meleeComboStep = 0;
    if (this.dodgeTimer > 0) this.dodgeTimer -= dt;
    if (this.dodgeCooldown > 0) this.dodgeCooldown -= dt;
    if (this.gadgetCooldown > 0) this.gadgetCooldown -= dt;
    if (this.shakeIntensity > 0) this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 1.8);
    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) this.toastMessage = null;
    }
    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) {
        this.comboCount = 0;
        this.comboMultiplier = 1;
        this.trickFeed = '';
      }
    }
    if (this.wantedDecay > 0) {
      this.wantedDecay -= dt;
      if (this.wantedDecay <= 0 && this.policeWanted > 0) {
        this.policeWanted -= 1;
        this.wantedDecay = 15;
      }
    }
    if (this.activeMission && this.activeMission.timeLimit) {
      this.missionTimer -= dt;
      if (this.missionTimer <= 0) {
        this.showToast(`Time Up: ${this.activeMission.title} Failed`);
        this.activeMission = null;
        this.waypoint = null;
      }
    }
    this.crimeSpawnTimer -= dt;
    if (this.crimeSpawnTimer <= 0) {
      this.crimeSpawnTimer = this.isNight() ? 18 : 30;
      this.spawnRandomCrime();
    }
  }

  private isNight(): boolean {
    return this.save.timeOfDay < 6 || this.save.timeOfDay >= 19.5;
  }

  private updateDayNightAndWeather(dt: number): void {
    // 1 game hour per ~18 real seconds
    this.save.timeOfDay = (this.save.timeOfDay + dt / 18) % 24;
    const h = this.save.timeOfDay;
    const sunAngle = ((h - 6) / 24) * Math.PI * 2;
    const sunY = Math.sin(sunAngle);
    const dayFactor = THREE.MathUtils.clamp((sunY + 0.25) / 0.9, 0, 1);

    if (this.inCave) {
      _colorA.setHex(0x090617);
      this.scene.background = _colorA;
      (this.scene.fog as THREE.FogExp2).color.copy(_colorA);
      (this.scene.fog as THREE.FogExp2).density = 0.012;
      this.sunLight.intensity = 0.35;
      this.hemiLight.intensity = 0.55;
      this.rainPoints.visible = false;
      return;
    }

    if (this.underwater) {
      _colorA.setHex(0x064e63);
      this.scene.background = _colorA;
      (this.scene.fog as THREE.FogExp2).color.copy(_colorA);
      (this.scene.fog as THREE.FogExp2).density = 0.025;
      return;
    }

    // Sky & Fog blend across Dawn, Day, Dusk, Night
    const daySky = 0x60a5fa;
    const duskSky = 0xfb923c;
    const nightSky = 0x0b132b;
    const isTwilight = Math.abs(sunY) < 0.24;

    if (isTwilight) {
      _colorA.setHex(nightSky).lerp(_colorB.setHex(duskSky), dayFactor);
    } else {
      _colorA.setHex(nightSky).lerp(_colorB.setHex(daySky), dayFactor);
    }

    if (this.save.weather === 'rain' || this.save.weather === 'storm') {
      _colorA.lerp(_colorB.setHex(0x334155), 0.55);
    }

    this.scene.background = _colorA;
    (this.scene.fog as THREE.FogExp2).color.copy(_colorA);
    (this.scene.fog as THREE.FogExp2).density =
      this.save.weather === 'storm' ? 0.008 : this.save.weather === 'rain' ? 0.0062 : 0.0042;

    this.sunLight.position.set(Math.cos(sunAngle) * 110, Math.max(-20, sunY * 120), 65);
    this.sunLight.intensity = 0.25 + dayFactor * 1.35;
    this.hemiLight.intensity = 0.32 + dayFactor * 0.6;

    const nightGlow = 1 - dayFactor;
    this.buildingMat.emissiveIntensity = 0.04 + nightGlow * 0.78;
    for (const bulb of this.lampBulbs) {
      (bulb.material as THREE.MeshStandardMaterial).emissiveIntensity = nightGlow > 0.45 ? 0.95 : 0.08;
    }

    // Animate water ripple UV
    this.textures.waterRipple.offset.x = (this.textures.waterRipple.offset.x + dt * 0.03) % 1;
    this.textures.waterRipple.offset.y = (this.textures.waterRipple.offset.y + dt * 0.02) % 1;

    // Rain particles
    const showRain =
      (this.save.weather === 'rain' || this.save.weather === 'storm') &&
      this.gfx.effectsQuality !== 'minimal' &&
      !this.insideInterior;
    this.rainPoints.visible = showRain;
    if (showRain) {
      this.rainPoints.position.set(this.px, 0, this.pz);
      const attr = this.rainPoints.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < attr.count; i++) {
        let ry = attr.getY(i) - dt * 36;
        if (ry < 0) ry = 40;
        attr.setY(i, ry);
      }
      attr.needsUpdate = true;
    }
  }

  private updateHeroMovement(dt: number): void {
    const suit = this.getEquippedSuit();
    const inX = (this.keys['KeyD'] ? 1 : 0) - (this.keys['KeyA'] ? 1 : 0) + this.joyX;
    const inY = (this.keys['KeyW'] ? 1 : 0) - (this.keys['KeyS'] ? 1 : 0) - this.joyY;
    const inputMag = Math.min(1, Math.hypot(inX, inY));

    const sinCam = Math.sin(this.camYaw);
    const cosCam = Math.cos(this.camYaw);
    // Forward vector is (-sinCam, -cosCam)
    const dirX = -sinCam * inY + cosCam * inX;
    const dirZ = -cosCam * inY - sinCam * inX;
    const dirLen = Math.hypot(dirX, dirZ);
    const moveX = dirLen > 0.01 ? dirX / dirLen : 0;
    const moveZ = dirLen > 0.01 ? dirZ / dirLen : 0;

    if (dirLen > 0.08 && this.dodgeTimer <= 0) {
      const targetYaw = Math.atan2(moveX, moveZ);
      let diff = targetYaw - this.playerYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.playerYaw += diff * (1 - Math.exp(-14 * dt));
    }

    const groundY = this.insideInterior ? 0 : groundHeightAt(this.px, this.pz, this.inCave);
    const inWater = !this.insideInterior && !this.inCave && groundY < WATER_LEVEL - 0.5 && this.py <= WATER_LEVEL + 0.2;
    this.swimming = inWater;
    this.underwater = inWater && this.py < WATER_LEVEL - 1.2;

    if (this.isSwinging) {
      // Pendulum Web Swinging Physics
      const toPlayerX = this.px - this.swingAnchor.x;
      const toPlayerY = this.py - this.swingAnchor.y;
      const toPlayerZ = this.pz - this.swingAnchor.z;
      const dist = Math.max(0.5, Math.hypot(toPlayerX, toPlayerY, toPlayerZ));
      const nx = toPlayerX / dist;
      const ny = toPlayerY / dist;
      const nz = toPlayerZ / dist;

      // Pump forward tangential thrust
      const swingBoost = (28 + this.save.upgrades.swingMastery * 3.5) * suit.swingBonus;
      this.vx += moveX * swingBoost * dt;
      this.vz += moveZ * swingBoost * dt;
      this.vy -= 21 * dt; // Gravity

      // Constrain along rope if taut
      if (dist >= this.swingRopeLen) {
        const radialVel = this.vx * nx + this.vy * ny + this.vz * nz;
        if (radialVel > 0) {
          this.vx -= radialVel * nx;
          this.vy -= radialVel * ny;
          this.vz -= radialVel * nz;
        }
        this.px = this.swingAnchor.x + nx * this.swingRopeLen;
        this.py = this.swingAnchor.y + ny * this.swingRopeLen;
        this.pz = this.swingAnchor.z + nz * this.swingRopeLen;
      }

      this.save.stats.distanceSwung += Math.hypot(this.vx, this.vz) * dt;

      // Update tether line visuals
      const tPos = this.tetherLine.geometry.attributes.position as THREE.BufferAttribute;
      tPos.setXYZ(0, this.px, this.py + 1.3, this.pz);
      tPos.setXYZ(1, this.swingAnchor.x, this.swingAnchor.y, this.swingAnchor.z);
      tPos.needsUpdate = true;
      this.tetherLine.visible = true;

      if (this.py <= groundY + 0.4) {
        this.isSwinging = false;
        this.tetherLine.visible = false;
      }
    } else {
      this.tetherLine.visible = false;

      if (this.dodgeTimer <= 0) {
        const sprinting = inputMag > 0.78 && !this.isStealth && !this.blockHeld;
        const baseSpeed = this.swimming
          ? 10.5 * suit.swimBonus
          : this.isStealth
            ? 5.8
            : sprinting
              ? 13.8 * suit.speedBonus
              : 9.2 * suit.speedBonus;

        const targetVx = moveX * baseSpeed * inputMag;
        const targetVz = moveZ * baseSpeed * inputMag;
        const accel = this.grounded ? 14 : 5.5;
        this.vx = THREE.MathUtils.damp(this.vx, targetVx, accel, dt);
        this.vz = THREE.MathUtils.damp(this.vz, targetVz, accel, dt);
      }

      if (this.swimming) {
        // Buoyancy + vertical dive
        const dive = this.keys['KeyC'] ? -8 : 0;
        const targetVy = dive !== 0 ? dive : (WATER_LEVEL - 0.85 - this.py) * 3.5;
        this.vy = THREE.MathUtils.damp(this.vy, targetVy, 6, dt);
      } else {
        this.vy -= 26 * dt; // Crisp superhero gravity
      }
    }

    // Integrate position
    this.px += this.vx * dt;
    this.py += this.vy * dt;
    this.pz += this.vz * dt;

    // Clamp world bounds
    const limit = this.insideInterior ? 12.5 : this.inCave ? 145 : WORLD_HALF_SIZE - 12;
    this.px = THREE.MathUtils.clamp(this.px, -limit, limit);
    this.pz = THREE.MathUtils.clamp(this.pz, -limit, limit);

    // Building AABB Collisions + Rooftop Landing + Wall Climb/Run
    this.wallRunning = false;
    let floorY = this.insideInterior ? 0 : groundHeightAt(this.px, this.pz, this.inCave);

    if (!this.inCave && !this.insideInterior) {
      // Bridge surface check
      if (this.px > 117 && this.px < 233 && Math.abs(this.pz - 85) < 6.2 && this.py >= 4.0) {
        floorY = Math.max(floorY, 4.9);
      }

      for (const b of this.buildings) {
        const halfW = b.w * 0.5 + 0.55;
        const halfD = b.d * 0.5 + 0.55;
        const dx = this.px - b.x;
        const dz = this.pz - b.z;
        if (Math.abs(dx) < halfW && Math.abs(dz) < halfD) {
          const roofY = b.baseY + b.h + 0.1;
          if (this.py >= roofY - 1.6 && this.vy <= 2) {
            floorY = Math.max(floorY, roofY);
          } else if (this.py < roofY - 0.8) {
            const penX = halfW - Math.abs(dx);
            const penZ = halfD - Math.abs(dz);
            if (penX < penZ) {
              this.px += dx > 0 ? penX : -penX;
              this.vx = 0;
            } else {
              this.pz += dz > 0 ? penZ : -penZ;
              this.vz = 0;
            }
            // Wall Climb / Wall Run when pushing into building wall!
            if (inputMag > 0.25 && !this.isSwinging) {
              this.wallRunning = true;
              this.vy = 7.5;
              this.jumpsUsed = 1;
            }
          }
        }
      }
    }

    if (this.py <= floorY) {
      this.py = floorY;
      this.vy = 0;
      this.grounded = true;
      this.jumpsUsed = 0;
    } else {
      this.grounded = false;
    }

    // Animate Hero Rig
    this.heroRig.root.position.set(this.px, this.py, this.pz);
    this.heroRig.root.rotation.y = this.playerYaw;
    this.heroRig.contactShadow.position.y = Math.max(0.03, floorY - this.py + 0.03);
    this.heroRig.contactShadow.visible =
      this.gfx.shadowQuality !== 'off' && !this.swimming && this.py - floorY < 16;

    const speedH = Math.hypot(this.vx, this.vz);
    const swingOsc = Math.sin(this.animTime * (speedH > 10 ? 13 : 8));
    if (this.isSwinging) {
      this.heroRig.bodyGroup.rotation.x = 0.45;
      this.heroRig.rightArm.rotation.x = -2.4;
      this.heroRig.leftArm.rotation.x = -0.6;
      this.heroRig.leftLeg.rotation.x = 0.5;
      this.heroRig.rightLeg.rotation.x = -0.35;
    } else if (this.swimming) {
      this.heroRig.bodyGroup.rotation.x = 1.2;
      this.heroRig.leftArm.rotation.x = -1.6 + Math.sin(this.animTime * 6) * 0.7;
      this.heroRig.rightArm.rotation.x = -1.6 - Math.sin(this.animTime * 6) * 0.7;
      this.heroRig.leftLeg.rotation.x = Math.sin(this.animTime * 8) * 0.4;
      this.heroRig.rightLeg.rotation.x = -Math.sin(this.animTime * 8) * 0.4;
    } else if (this.meleeCooldown > 0.08) {
      this.heroRig.bodyGroup.rotation.x = 0.25;
      this.heroRig.rightArm.rotation.x = -1.55;
      this.heroRig.leftArm.rotation.x = 0.4;
    } else if (this.blockHeld) {
      this.heroRig.bodyGroup.rotation.x = 0.1;
      this.heroRig.leftArm.rotation.x = -1.2;
      this.heroRig.rightArm.rotation.x = -1.2;
    } else if (!this.grounded) {
      this.heroRig.bodyGroup.rotation.x = this.wallRunning ? 0.35 : 0.12;
      this.heroRig.leftArm.rotation.x = -0.8;
      this.heroRig.rightArm.rotation.x = -0.8;
      this.heroRig.leftLeg.rotation.x = 0.45;
      this.heroRig.rightLeg.rotation.x = -0.25;
    } else if (this.activeEmote && speedH < 1.5 && this.grounded) {
      const t = this.animTime * 10;
      this.heroRig.bodyGroup.rotation.x = 0;
      if (this.activeEmote === 'wave') {
        this.heroRig.rightArm.rotation.x = -2.5;
        this.heroRig.rightArm.rotation.z = Math.sin(t) * 0.45 - 0.35;
        this.heroRig.leftArm.rotation.x = 0;
      } else if (this.activeEmote === 'celebrate') {
        this.heroRig.leftArm.rotation.x = -2.6 + Math.sin(t) * 0.25;
        this.heroRig.rightArm.rotation.x = -2.6 - Math.sin(t) * 0.25;
        this.heroRig.bodyGroup.position.y = Math.abs(Math.sin(t * 0.8)) * 0.28;
      } else if (this.activeEmote === 'salute') {
        this.heroRig.rightArm.rotation.x = -2.1;
        this.heroRig.rightArm.rotation.z = 0.45;
        this.heroRig.leftArm.rotation.x = 0.1;
      } else {
        // Taunt / Flex
        this.heroRig.leftArm.rotation.x = -1.4;
        this.heroRig.rightArm.rotation.x = -1.4;
        this.heroRig.leftArm.rotation.z = -0.5;
        this.heroRig.rightArm.rotation.z = 0.5;
      }
      this.heroRig.leftLeg.rotation.x = 0;
      this.heroRig.rightLeg.rotation.x = 0;
    } else {
      this.heroRig.rightArm.rotation.z = 0;
      this.heroRig.leftArm.rotation.z = 0;
      this.heroRig.bodyGroup.rotation.x = this.isStealth ? 0.35 : speedH > 10 ? 0.16 : 0;
      this.heroRig.bodyGroup.position.y = this.isStealth ? -0.22 : 0;
      const amp = Math.min(0.85, speedH * 0.075);
      this.heroRig.leftLeg.rotation.x = swingOsc * amp;
      this.heroRig.rightLeg.rotation.x = -swingOsc * amp;
      this.heroRig.leftArm.rotation.x = -swingOsc * amp * 0.85;
      this.heroRig.rightArm.rotation.x = swingOsc * amp * 0.85;
    }
  }

  private updateVehicle(dt: number): void {
    const v = this.activeVehicle!;
    const steerInput = (this.keys['KeyD'] ? 1 : 0) - (this.keys['KeyA'] ? 1 : 0) + this.joyX;
    const throttle = (this.keys['KeyW'] ? 1 : 0) - (this.keys['KeyS'] ? 1 : 0) - this.joyY;
    const tuneMult = 1 + this.save.upgrades.vehicleTuning * 0.12;

    if (Math.abs(throttle) > 0.05) {
      v.speed += throttle * v.accel * tuneMult * dt;
    } else {
      v.speed = THREE.MathUtils.damp(v.speed, 0, 3.2, dt);
    }
    v.speed = THREE.MathUtils.clamp(v.speed, -v.maxSpeed * 0.45, v.maxSpeed * tuneMult);

    const turnRate = v.type === 'helicopter' ? v.handling : v.handling * Math.min(1, Math.abs(v.speed) / 6 + 0.25);
    v.yaw -= steerInput * turnRate * dt;

    v.x += Math.sin(v.yaw) * v.speed * dt;
    v.z += Math.cos(v.yaw) * v.speed * dt;
    const limit = WORLD_HALF_SIZE - 16;
    v.x = THREE.MathUtils.clamp(v.x, -limit, limit);
    v.z = THREE.MathUtils.clamp(v.z, -limit, limit);

    if (v.type === 'helicopter') {
      const lift = (this.keys['Space'] ? 1 : 0) - (this.keys['KeyC'] ? 1 : 0);
      v.y += lift * 12 * dt;
      const minY = groundHeightAt(v.x, v.z) + 0.5;
      v.y = THREE.MathUtils.clamp(v.y, minY, 68);
      const rotor = v.mesh.getObjectByName('mainRotor');
      const tail = v.mesh.getObjectByName('tailRotor');
      if (rotor) rotor.rotation.y += dt * 22;
      if (tail) tail.rotation.x += dt * 26;
    } else if (v.type === 'boat') {
      const gh = groundHeightAt(v.x, v.z);
      if (gh > WATER_LEVEL + 0.2) {
        // Keep boats off dry land
        v.x -= Math.sin(v.yaw) * v.speed * dt * 1.2;
        v.z -= Math.cos(v.yaw) * v.speed * dt * 1.2;
        v.speed *= 0.4;
      }
      v.y = WATER_LEVEL + Math.sin(this.animTime * 4) * 0.12;
    } else {
      v.y = groundHeightAt(v.x, v.z);
    }

    v.mesh.position.set(v.x, v.y, v.z);
    v.mesh.rotation.y = v.yaw;
    this.px = v.x;
    this.py = v.y + 1.2;
    this.pz = v.z;
    this.playerYaw = v.yaw;
    this.vx = Math.sin(v.yaw) * v.speed;
    this.vz = Math.cos(v.yaw) * v.speed;
    this.checkMissionCompletion();
  }

  private updateStreamingLOD(): void {
    const viewDist = this.gfx.viewDistance;
    for (const b of this.buildingMeshes) {
      const d = Math.hypot(b.data.x - this.px, b.data.z - this.pz);
      b.group.visible = d < viewDist;
    }
    for (const t of this.treeMeshes) {
      const d = Math.hypot(t.data.x - this.px, t.data.z - this.pz);
      t.group.visible = d < viewDist * 0.88;
    }
    for (const l of this.streetLamps) {
      const d = Math.hypot(l.x - this.px, l.z - this.pz);
      l.group.visible = d < viewDist * 0.65;
    }

    // Track nearby vehicle for enter prompt
    this.nearbyVehicle = null;
    if (!this.activeVehicle && !this.inCave && !this.insideInterior) {
      let bestD = 5.5;
      for (const v of this.vehicles) {
        const d = Math.hypot(v.x - this.px, v.z - this.pz);
        if (d < bestD) {
          bestD = d;
          this.nearbyVehicle = v;
        }
      }
    }
  }

  private updateGrabbedProp(): void {
    if (this.grabbedProp) {
      this.grabbedProp.x = this.px + Math.sin(this.playerYaw) * 1.8;
      this.grabbedProp.y = this.py + 1.5;
      this.grabbedProp.z = this.pz + Math.cos(this.playerYaw) * 1.8;
      this.grabbedProp.mesh.position.set(this.grabbedProp.x, this.grabbedProp.y, this.grabbedProp.z);
    }
    for (const p of this.props) {
      if (!p.thrown) continue;
      p.vy -= 22 * 0.016;
      p.x += p.vx * 0.016;
      p.y += p.vy * 0.016;
      p.z += p.vz * 0.016;
      p.mesh.position.set(p.x, p.y, p.z);
      const gy = groundHeightAt(p.x, p.z);
      let detonated = p.y <= gy + 0.5;
      for (const npc of this.npcs) {
        if (!npc.dead && Math.hypot(npc.x - p.x, npc.z - p.z) < 2.5) {
          this.damageNpc(npc, p.isExplosive ? 75 : 45, true);
          detonated = true;
        }
      }
      if (detonated) {
        p.thrown = false;
        this.spawnBurst(p.x, p.y + 0.5, p.z, p.isExplosive ? 0xf97316 : 0xfde68a, 12);
        if (p.isExplosive) this.audio.playWebBoom();
        p.y = groundHeightAt(p.x, p.z) + 0.55;
        p.mesh.position.y = p.y;
      }
    }
  }

  private updateProjectiles(dt: number): void {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i];
      pr.life -= dt;
      pr.x += pr.vx * dt;
      pr.y += pr.vy * dt;
      pr.z += pr.vz * dt;
      pr.mesh.position.set(pr.x, pr.y, pr.z);

      let remove = pr.life <= 0;
      if (pr.kind === 'enemy_bolt') {
        if (Math.hypot(pr.x - this.px, pr.z - this.pz) < 1.5 && Math.abs(pr.y - (this.py + 1)) < 1.6) {
          this.damagePlayer(12);
          remove = true;
        }
      } else {
        for (const npc of this.npcs) {
          if (npc.dead || npc.inCave !== this.inCave) continue;
          if (Math.hypot(npc.x - pr.x, npc.z - pr.z) < 2.0 && Math.abs(npc.y + 1 - pr.y) < 2.0) {
            npc.stunTimer = Math.max(npc.stunTimer, pr.kind === 'web_bullet' ? 2.6 : 1.6);
            this.damageNpc(npc, pr.kind === 'web_bullet' ? 22 : 16, false);
            if (pr.chainsLeft > 0) {
              pr.chainsLeft -= 1;
              const next = this.npcs.find(
                (o) => o !== npc && !o.dead && o.inCave === this.inCave && (o.role === 'criminal' || o.role === 'boss') && Math.hypot(o.x - npc.x, o.z - npc.z) < 14,
              );
              if (next) {
                const dx = next.x - pr.x;
                const dz = next.z - pr.z;
                const d = Math.max(0.1, Math.hypot(dx, dz));
                pr.vx = (dx / d) * 44;
                pr.vz = (dz / d) * 44;
                pr.vy = 0;
                break;
              }
            }
            remove = true;
            break;
          }
        }
      }

      if (remove) {
        this.scene.remove(pr.mesh);
        this.projectiles.splice(i, 1);
      }
    }
  }

  private updateParticles(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life -= dt;
      pt.vy -= 18 * dt;
      pt.mesh.position.x += pt.vx * dt;
      pt.mesh.position.y += pt.vy * dt;
      pt.mesh.position.z += pt.vz * dt;
      pt.mesh.scale.setScalar(Math.max(0.01, pt.life / pt.maxLife));
      if (pt.life <= 0) {
        this.scene.remove(pt.mesh);
        this.particles.splice(i, 1);
      }
    }
  }

  private updateNpcs(dt: number): void {
    let maxDetect = 0;
    const suit = this.getEquippedSuit();
    const npcCap = Math.max(4, Math.round(this.npcs.length * this.gfx.npcDensity));

    for (let i = 0; i < this.npcs.length; i++) {
      const npc = this.npcs[i];
      if (npc.dead) continue;
      const dist = Math.hypot(npc.x - this.px, npc.z - this.pz);
      const visible =
        npc.inCave === this.inCave &&
        !this.insideInterior &&
        dist < this.gfx.viewDistance * 0.72 &&
        (i < npcCap || npc.isMissionTarget || npc.isCrimeTarget || npc.role === 'boss');
      npc.mesh.visible = visible;
      if (!visible) continue;

      if (npc.stunTimer > 0) {
        npc.stunTimer -= dt;
        continue;
      }
      if (npc.staggerTimer > 0) {
        npc.staggerTimer -= dt;
        npc.x += npc.vx * dt;
        npc.z += npc.vz * dt;
        npc.vx *= 0.88;
        npc.vz *= 0.88;
        npc.y = groundHeightAt(npc.x, npc.z, npc.inCave);
        npc.mesh.position.set(npc.x, npc.y, npc.z);
        continue;
      }
      if (npc.attackCooldown > 0) npc.attackCooldown -= dt;

      const isHostile =
        npc.role === 'criminal' ||
        npc.role === 'boss' ||
        (npc.role === 'police' && this.policeWanted > 0);

      if (isHostile && dist < 24) {
        // Vision Cone Stealth Detection
        if (this.isStealth && npc.role === 'criminal') {
          const toPlayerX = (this.px - npc.x) / Math.max(0.1, dist);
          const toPlayerZ = (this.pz - npc.z) / Math.max(0.1, dist);
          const fwdX = Math.sin(npc.yaw);
          const fwdZ = Math.cos(npc.yaw);
          const dot = toPlayerX * fwdX + toPlayerZ * fwdZ;
          const inCone = dot > 0.55 && dist < 11.5 && this.py < npc.y + 3.2;
          if (inCone) {
            maxDetect = Math.max(maxDetect, (1 - dist / 12) * (120 / suit.stealthBonus));
          }
        }

        const engaged = !this.isStealth || this.stealthDetection >= 70 || npc.role === 'boss' || dist < 3.5;
        if (engaged) {
          const dx = this.px - npc.x;
          const dz = this.pz - npc.z;
          npc.yaw = Math.atan2(dx, dz);
          const moveSpd = npc.role === 'boss' ? (npc.phase === 2 ? 7.8 : 5.6) : 4.8;
          if (dist > 2.6) {
            npc.x += (dx / dist) * moveSpd * dt;
            npc.z += (dz / dist) * moveSpd * dt;
          } else if (npc.attackCooldown <= 0) {
            npc.attackCooldown = npc.role === 'boss' ? (npc.phase === 2 ? 0.95 : 1.35) : 1.5;
            this.damagePlayer(npc.role === 'boss' ? (npc.phase === 2 ? 18 : 13) : 8);
          }
          // Boss ranged attack in phase 2 or at mid range
          if (npc.role === 'boss' && dist > 6 && npc.attackCooldown <= 0) {
            npc.attackCooldown = npc.phase === 2 ? 1.4 : 2.1;
            const geo = new THREE.SphereGeometry(0.32, 6, 6);
            const mat = new THREE.MeshBasicMaterial({ color: npc.bossId === 'volt_maw' ? 0xfacc15 : 0xc084fc });
            const bm = new THREE.Mesh(geo, mat);
            bm.position.set(npc.x, npc.y + 1.5, npc.z);
            this.scene.add(bm);
            this.projectiles.push({
              mesh: bm,
              x: npc.x,
              y: npc.y + 1.5,
              z: npc.z,
              vx: (dx / dist) * 22,
              vy: 0,
              vz: (dz / dist) * 22,
              life: 1.6,
              kind: 'enemy_bolt',
              chainsLeft: 0,
            });
          }
        } else {
          // Patrol gently
          npc.yaw += dt * 0.45;
        }
      } else {
        // Civilians & Police patrol or flee nearby combat
        const fleeing =
          npc.role === 'civilian' &&
          this.npcs.some((o) => !o.dead && o.role === 'criminal' && Math.hypot(o.x - npc.x, o.z - npc.z) < 12);
        const spd = fleeing ? 6.5 : 2.1;
        if (Math.hypot(npc.x - npc.homeX, npc.z - npc.homeZ) > 22) {
          npc.yaw = Math.atan2(npc.homeX - npc.x, npc.homeZ - npc.z);
        } else if (Math.random() < 0.015) {
          npc.yaw += (Math.random() - 0.5) * 1.8;
        }
        npc.x += Math.sin(npc.yaw) * spd * dt;
        npc.z += Math.cos(npc.yaw) * spd * dt;
      }

      npc.y = groundHeightAt(npc.x, npc.z, npc.inCave);
      npc.mesh.position.set(npc.x, npc.y, npc.z);
      npc.mesh.rotation.y = npc.yaw;
    }

    if (this.isStealth) {
      this.stealthDetection = THREE.MathUtils.clamp(
        maxDetect > 0 ? this.stealthDetection + maxDetect * dt : this.stealthDetection - 28 * dt,
        0,
        100,
      );
    } else {
      this.stealthDetection = 0;
    }
  }

  private damagePlayer(rawDmg: number): void {
    if (this.dodgeTimer > 0) {
      this.registerTrick('Perfect Dodge', 25);
      return;
    }
    const mult = this.blockHeld ? 0.2 : Math.max(0.55, 1 - this.save.upgrades.armorPlating * 0.08);
    this.health -= rawDmg * mult;
    this.shakeIntensity = 0.28;
    this.audio.playMeleeHit(false);
    if (this.health <= 0) {
      // Respawn safely at Downtown / Nearest Safe House without losing progress
      this.health = this.maxHealth;
      this.isSwinging = false;
      this.activeVehicle = null;
      this.heroRig.root.visible = true;
      this.inCave = false;
      this.worldGroup.visible = true;
      this.caveGroup.visible = false;
      this.px = 0;
      this.py = 3;
      this.pz = 18;
      this.vx = 0;
      this.vy = 0;
      this.vz = 0;
      this.showToast('Stabilized at New Meridian Medical Relay');
    }
  }

  private updateLivingCritters(dt: number): void {
    const cap = Math.round(this.critters.length * this.gfx.wildlifeDensity);
    for (let i = 0; i < this.critters.length; i++) {
      const c = this.critters[i];
      const allowed = i < cap && Boolean(c.inCave) === this.inCave && !this.insideInterior;
      c.mesh.visible = allowed;
      if (!allowed) continue;

      c.phase += dt * c.speed;
      if (c.kind === 'bird') {
        const x = c.baseX + Math.cos(c.phase) * c.radius;
        const z = c.baseZ + Math.sin(c.phase) * c.radius;
        const y = c.baseY + Math.sin(c.phase * 2) * 1.4;
        c.mesh.position.set(x, y, z);
        c.mesh.rotation.y = -c.phase;
        const lw = c.mesh.getObjectByName('lWing');
        const rw = c.mesh.getObjectByName('rWing');
        if (lw && rw) {
          const flap = Math.sin(this.animTime * 11 + i) * 0.55;
          lw.rotation.z = flap;
          rw.rotation.z = -flap;
        }
      } else if (c.kind === 'fish') {
        let x = c.baseX + Math.cos(c.phase) * c.radius;
        let z = c.baseZ + Math.sin(c.phase) * c.radius;
        const distPlayer = Math.hypot(x - this.px, z - this.pz);
        if (distPlayer < 8) {
          // Dart away from player
          x += ((x - this.px) / Math.max(0.5, distPlayer)) * 3.5;
          z += ((z - this.pz) / Math.max(0.5, distPlayer)) * 3.5;
        }
        c.mesh.position.set(x, c.baseY + Math.sin(c.phase * 3) * 0.3, z);
        c.mesh.rotation.y = -c.phase;
      } else {
        const x = c.baseX + Math.cos(c.phase * 0.7) * c.radius;
        const z = c.baseZ + Math.sin(c.phase * 0.7) * c.radius;
        const y = groundHeightAt(x, z);
        c.mesh.position.set(x, y, z);
        c.mesh.rotation.y = -c.phase * 0.7;
      }
    }
  }

  private updateCollectiblesAndPortals(dt: number): void {
    // Rotate & collect shards/totems/pearls/crystals
    COLLECTIBLES.forEach((c) => {
      const m = this.collectibleMeshes.get(c.id);
      if (!m) return;
      m.rotation.y += dt * 2.1;
      if (Boolean(c.inCave) !== this.inCave || this.insideInterior) return;
      if (Math.hypot(c.x - this.px, c.y - (this.py + 1), c.z - this.pz) < 3.2) {
        m.parent?.remove(m);
        this.collectibleMeshes.delete(c.id);
        this.save.collectedIds.push(c.id);
        this.grantRewards(c.rewardMoney, c.rewardXp);
        this.audio.playPickup(true);
        this.showToast(`Collected ${c.name}! +$${c.rewardMoney}`);
      }
    });

    // Easter Eggs
    EASTER_EGGS.forEach((e) => {
      const m = this.easterEggMeshes.get(e.id);
      if (!m) return;
      const condOk =
        Boolean(e.inCave) === this.inCave &&
        (!e.requiresNight || this.isNight()) &&
        (!e.underwater || this.underwater);
      m.visible = condOk && !this.insideInterior;
      if (!m.visible) return;
      m.rotation.y += dt * 1.6;
      if (Math.hypot(e.x - this.px, e.y - (this.py + 1), e.z - this.pz) < 3.6) {
        m.parent?.remove(m);
        this.easterEggMeshes.delete(e.id);
        this.save.discoveredEasterEggs.push(e.id);
        this.grantRewards(e.rewardMoney, e.rewardXp);
        this.audio.playPickup(true);
        this.showToast(`Easter Egg: ${e.title}! (+$${e.rewardMoney})`);
      }
    });

    // Cave Portals
    for (const p of this.cavePortals) {
      p.mesh.rotation.z += dt * 1.5;
      if (p.inCaveTarget === !this.inCave && !this.insideInterior && !this.activeVehicle) {
        if (Math.hypot(p.x - this.px, p.z - this.pz) < 3.5) {
          this.inCave = p.inCaveTarget;
          this.worldGroup.visible = !this.inCave;
          this.caveGroup.visible = this.inCave;
          this.px = p.targetX;
          this.pz = p.targetZ;
          this.py = groundHeightAt(this.px, this.pz, this.inCave) + 1.5;
          this.isSwinging = false;
          this.showToast(this.inCave ? 'Entered Abyssal Caves' : 'Returned to Surface');
          break;
        }
      }
    }

    // Waypoint Beacon & Non-Combat Mission Check
    if (this.waypoint && !this.insideInterior) {
      const wy = groundHeightAt(this.waypoint.x, this.waypoint.z, this.inCave);
      this.waypointBeacon.position.set(this.waypoint.x, wy + 30, this.waypoint.z);
      this.waypointBeacon.visible = true;
    } else {
      this.waypointBeacon.visible = false;
    }
    this.checkMissionCompletion();
  }

  private updateCamera(dt: number): void {
    const distBack = this.photoMode
      ? this.photoZoom
      : this.activeVehicle
        ? this.activeVehicle.type === 'helicopter'
          ? 14
          : 10
        : this.isSwinging
          ? 9.5
          : 7.4;

    const focusX = this.photoMode ? this.px + this.photoOffset.x : this.px;
    const focusY = this.photoMode ? this.py + this.photoOffset.y : this.py + 1.5;
    const focusZ = this.photoMode ? this.pz + this.photoOffset.z : this.pz;

    const targetX = focusX + Math.sin(this.camYaw) * Math.cos(this.camPitch) * distBack;
    const targetZ = focusZ + Math.cos(this.camYaw) * Math.cos(this.camPitch) * distBack;
    let targetY = focusY + 0.7 + Math.sin(this.camPitch) * distBack;

    const camGround = this.insideInterior ? 0.5 : groundHeightAt(targetX, targetZ, this.inCave) + 0.8;
    if (targetY < camGround) targetY = camGround;

    const k = 1 - Math.exp(-12 * dt);
    this.camera.position.lerp(_v1.set(targetX, targetY, targetZ), k);

    if (this.shakeIntensity > 0.01 && !this.photoMode) {
      this.camera.position.x += (Math.random() - 0.5) * this.shakeIntensity;
      this.camera.position.y += (Math.random() - 0.5) * this.shakeIntensity;
    }
    _v2.set(focusX, focusY, focusZ);
    this.camera.lookAt(_v2);
  }

  private emitHud(): void {
    const nearShop = !this.inCave && !this.insideInterior
      ? SHOPS.find((s) => Math.hypot(s.x - this.px, s.z - this.pz) < 8) || null
      : null;
    const nearSafe = !this.inCave && !this.insideInterior
      ? SAFE_HOUSES.find((s) => Math.hypot(s.x - this.px, s.z - this.pz) < 8) || null
      : null;
    const nearDoor = !this.inCave && !this.insideInterior
      ? ENTERABLE_BUILDINGS.find((b) => Math.hypot(b.x - this.px, b.z + 5.2 - this.pz) < 4.5)?.name || null
      : null;
    const boss = this.npcs.find((n) => n.role === 'boss' && !n.dead && n.inCave === this.inCave);

    this.callbacks.onHudUpdate({
      health: Math.round(this.health),
      maxHealth: Math.round(this.maxHealth),
      webAmmo: Math.round(this.webAmmo),
      maxWebAmmo: Math.round(this.maxWebAmmo),
      stamina: Math.round(this.stamina),
      specialCharge: Math.round(this.specialCharge),
      money: this.save.money,
      xp: this.save.xp,
      xpToNext: this.save.level * 220,
      level: this.save.level,
      skillPoints: this.save.skillPoints,
      points: this.save.points,
      heroRep: this.save.heroRep,
      villainRep: this.save.villainRep,
      biome: getBiomeAt(this.px, this.pz, this.inCave),
      inCave: this.inCave,
      underwater: this.underwater,
      timeOfDay: this.save.timeOfDay,
      weather: this.save.weather,
      fps: this.currentFps,
      autoScaled: this.autoScaled,
      comboCount: this.comboCount,
      comboMultiplier: this.comboMultiplier,
      comboTimer: this.comboTimer,
      trickFeed: this.trickFeed,
      stealthDetection: Math.round(this.stealthDetection),
      isStealth: this.isStealth,
      isSwinging: this.isSwinging,
      activeVehicle: this.activeVehicle?.type || null,
      nearbyVehicle: this.nearbyVehicle?.type || null,
      nearbyShop: nearShop,
      nearbySafeHouse: nearSafe,
      nearbyEnterable: nearDoor,
      insideInterior: this.insideInterior,
      activeMission: this.activeMission,
      missionProgressText: this.missionProgressText,
      missionTimer: Math.max(0, Math.ceil(this.missionTimer)),
      bossName: boss?.bossId ? boss.bossId.replace('_', ' ').toUpperCase() : null,
      bossHealth: boss ? Math.max(0, Math.round(boss.hp)) : 0,
      bossMaxHealth: boss ? boss.maxHp : 1,
      bossPhase: boss ? boss.phase : 1,
      policeWanted: this.policeWanted,
      grabbedObjectLabel: this.grabbedProp?.label || null,
      medkits: this.save.medkits,
      foodSnacks: this.save.foodSnacks,
      playerX: this.px,
      playerZ: this.pz,
      playerYaw: this.playerYaw,
      waypoint: this.waypoint,
      activeCrime: this.activeCrime,
      toastMessage: this.toastMessage,
      radioStation: this.audio.currentStation,
      activeEmote: this.activeEmote,
      nearbyNpcs: this.npcs
        .filter((n) => !n.dead && n.inCave === this.inCave && Math.hypot(n.x - this.px, n.z - this.pz) < 75)
        .slice(0, 16)
        .map((n) => ({ x: n.x, z: n.z, role: n.role })),
    });
  }

  public dispose(): void {
    this.running = false;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    const dom = this.renderer.domElement;
    dom.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);

    this.textures.dispose();
    this.audio.dispose();
    this.renderer.dispose();
    void _v3;
  }
}
