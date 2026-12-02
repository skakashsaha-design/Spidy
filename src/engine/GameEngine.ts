import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  BOSS_META,
  COLLECTIBLES,
  COMPANIONS,
  EASTER_EGGS,
  ENTERABLE_BUILDINGS,
  GADGETS,
  JOBS,
  MISSIONS,
  SAFE_HOUSES,
  SHOP_ITEMS,
  SHOPS,
  SUBWAY_STATIONS,
  SUITS,
  VEHICLES,
  WATER_LEVEL,
  WORLD_HALF_SIZE,
} from '../data/worldData';
import {
  ActionButtonId,
  AudioSettings,
  ControlSettings,
  DialogueLine,
  EmoteType,
  EnemyClass,
  GraphicsSettings,
  HudSnapshot,
  JobDef,
  MissionDef,
  SaveGameData,
  SuitCustomization,
  VehicleType,
  WeatherMode,
} from '../types/game';
import { AnimalAnimator, BirdAnimator, CharacterAnimator } from './animator';
import { AssetManager } from './assetManager';
import { ProceduralAudio, SurfaceType } from './audio';
import { TrafficCar, buildStylizedCity } from './cityBuilder';
import {
  createCompositeTree,
  createFishMesh,
  createVehicleMesh,
} from './models';
import {
  RiggedAnimal,
  RiggedBird,
  SkinnedHumanoidRig,
  applySuitToSkinnedHero,
  createRiggedAnimalMesh,
  createRiggedBirdMesh,
  createSkinnedHeroRig,
  createSkinnedNpcRig,
} from './skeletonRig';
import {
  BuildingCollider,
  TreeAnchor,
  generateWorldLayout,
  getBiomeAt,
  groundHeightAt,
} from './terrain';
import { ProceduralTexturePack, createProceduralTextures } from './textures';
import { ShotStrand, SwingStrandRenderer, WebShotEffectsPool } from './webSystem';

interface NpcEntity {
  id: string;
  name?: string;
  role: 'civilian' | 'police' | 'criminal' | 'boss';
  enemyClass?: EnemyClass;
  companionId?: string;
  bossId?: 'volt_maw' | 'sand_viper' | 'abyssal_sovereign';
  rig: SkinnedHumanoidRig;
  animator: CharacterAnimator;
  visionCone?: THREE.Mesh;
  bindRing?: THREE.Mesh;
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
  knockedDown: boolean;
  behaviorTimer: number;
  behaviorMode: 'patrol' | 'look' | 'talk' | 'sit';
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

interface ParticleBurst {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
}

interface BirdCritter {
  kind: 'bird';
  rig: RiggedBird;
  animator: BirdAnimator;
  baseX: number;
  baseY: number;
  baseZ: number;
  perchY: number;
  phase: number;
  radius: number;
  speed: number;
  state: 'fly' | 'land' | 'perch' | 'takeoff';
  stateTimer: number;
  x: number;
  y: number;
  z: number;
}

interface FishCritter {
  kind: 'fish';
  mesh: THREE.Group;
  baseX: number;
  baseY: number;
  baseZ: number;
  phase: number;
  radius: number;
  speed: number;
  inCave?: boolean;
}

interface AnimalCritter {
  kind: 'animal';
  rig: RiggedAnimal;
  animator: AnimalAnimator;
  homeX: number;
  homeZ: number;
  x: number;
  z: number;
  yaw: number;
  mode: 'idle' | 'walk' | 'run' | 'eat' | 'rest' | 'react';
  modeTimer: number;
}

type LivingCritter = BirdCritter | FishCritter | AnimalCritter;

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
const _handWorld = new THREE.Vector3();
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
  private assetManager: AssetManager;
  private isSoftwareGl = false;

  private sunLight!: THREE.DirectionalLight;
  private hemiLight!: THREE.HemisphereLight;
  private ambientLight!: THREE.AmbientLight;
  private buildingMat!: THREE.MeshStandardMaterial;
  private waterMesh!: THREE.Mesh;
  private lampBulbs: THREE.Mesh[] = [];
  private billboardMats: THREE.MeshStandardMaterial[] = [];
  private lanternMats: THREE.MeshStandardMaterial[] = [];
  private rainPoints!: THREE.Points;
  private snowPoints!: THREE.Points;

  private worldGroup = new THREE.Group();
  private caveGroup = new THREE.Group();
  private subwayGroup = new THREE.Group();
  private interiorGroup = new THREE.Group();
  private roadblockGroup = new THREE.Group();
  private policeChopper: THREE.Group | null = null;
  private chopperAngle = 0;

  // Skeletal Hero + Web Strand Renderer + Pooled Projectile Effects
  private heroRig!: SkinnedHumanoidRig;
  private heroAnimator!: CharacterAnimator;
  private swingStrand!: SwingStrandRenderer;
  private webEffects!: WebShotEffectsPool;
  private waypointBeacon!: THREE.Mesh;

  private buildings: BuildingCollider[] = [];
  private buildingMeshes: { data: BuildingCollider; group: THREE.Group }[] = [];
  private trees: TreeAnchor[] = [];
  private treeMeshes: { data: TreeAnchor; group: THREE.Group }[] = [];
  private streetLamps: { x: number; z: number; group: THREE.Group }[] = [];
  private trafficCars: TrafficCar[] = [];
  private policeCruisers: TrafficCar[] = [];
  private cavePortals: { x: number; z: number; targetX: number; targetZ: number; inCaveTarget: boolean; mesh: THREE.Mesh }[] = [];

  private npcs: NpcEntity[] = [];
  private vehicles: VehicleEntity[] = [];
  private props: GrabbableProp[] = [];
  private particles: ParticleBurst[] = [];
  private critters: LivingCritter[] = [];
  private collectibleMeshes: Map<string, THREE.Mesh> = new Map();
  private easterEggMeshes: Map<string, THREE.Mesh> = new Map();

  private save: SaveGameData;
  private gfx: GraphicsSettings;
  private ctrl: ControlSettings;

  // Loop & pacing
  private frameId = 0;
  private frameCounter = 0;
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
  private prevVy = 0;
  private wasGrounded = true;
  private lastMoveInputX = 0;
  private lastMoveInputZ = 1;
  private playerYaw = Math.PI;
  private camYaw = Math.PI;
  private camPitch = 0.28;
  private grounded = true;
  private jumpsUsed = 0;
  private wallRunning = false;
  private swimming = false;
  private underwater = false;
  private inCave = false;
  private inSubway = false;
  private savedSubwayReturn = { x: 18, z: -8 };
  private insideInterior: string | null = null;
  private savedExteriorPos = { x: -45, y: 2, z: -26 };

  // Swing state
  private isSwinging = false;
  private swingTime = 0;
  private swingAnchor = new THREE.Vector3();
  private swingRopeLen = 14;
  private animTime = 0;
  private footstepAccum = 0;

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

  // Active Mission, Jobs, Boss Intro, Crime & Weather
  private activeMission: MissionDef | null = null;
  private missionTimer = 0;
  private missionProgressText = '';
  private activeJob: JobDef | null = null;
  private jobTimer = 0;
  private jobProgressText = '';
  private activeCrime: { x: number; z: number; title: string } | null = null;
  private crimeSpawnTimer = 18;
  private waypoint: { x: number; z: number } | null = null;
  private policeWanted = 0;
  private wantedDecay = 0;
  private toastMessage: string | null = null;
  private toastTimer = 0;
  private bossIntroBanner: { name: string; subtitle: string; color: string } | null = null;
  private bossIntroTimer = 0;
  private lightningTimer = 6;
  private storyActive = false;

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

  // Shared particle/stun geometries for zero per-hit allocations
  private readonly sharedParticleGeo = new THREE.BoxGeometry(0.2, 0.2, 0.2);
  private readonly sharedBindGeo = new THREE.TorusGeometry(0.45, 0.045, 5, 12);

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
    this.assetManager = new AssetManager();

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
    this.buildSubwayNetwork();
    this.buildInteriorRoom();
    this.spawnVehicles();
    this.spawnLivingWorld();
    this.spawnGrabbables();
    this.spawnCollectiblesAndEggs();
    this.registerGlbAssetTemplates();
    this.applyGraphicsSettings(this.gfx);
    this.bindEvents();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.startLoop();
  }

  private registerGlbAssetTemplates(): void {
    // Package composite models through GLTFLoader/GLTFExporter pipeline without blocking startup or making 404 requests
    void this.assetManager.registerProceduralAsGlb('vehicle_car', () =>
      createVehicleMesh('car', 0x38bdf8, this.textures.contactShadow),
    );
    void this.assetManager.registerProceduralAsGlb('vehicle_boat', () =>
      createVehicleMesh('boat', 0x06b6d4, this.textures.contactShadow),
    );
    void this.assetManager.registerProceduralAsGlb('tree_jungle', () => createCompositeTree(18, true));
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
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.shadowMap.enabled = false;
    this.renderer.setSize(this.container.clientWidth || window.innerWidth, this.container.clientHeight || window.innerHeight);

    this.container.innerHTML = '';
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x5ea9fa);
    // Crisp distance fog matched to view distance (eliminates hazy washout near camera)
    this.scene.fog = new THREE.Fog(0x5ea9fa, this.gfx.viewDistance * 0.45, this.gfx.viewDistance * 1.08);

    const aspect = (this.container.clientWidth || window.innerWidth) / Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera = new THREE.PerspectiveCamera(62, aspect, 0.25, 420);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.textures = createProceduralTextures(this.renderer, this.gfx.textureQuality === 'low');

    this.hemiLight = new THREE.HemisphereLight(0xbae6fd, 0x334155, 0.92);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfffbeb, 1.55);
    this.sunLight.position.set(85, 130, 65);
    this.scene.add(this.sunLight);

    this.ambientLight = new THREE.AmbientLight(0x1e293b, 0.28);
    this.scene.add(this.ambientLight);

    this.scene.add(this.worldGroup);
    this.scene.add(this.caveGroup);
    this.scene.add(this.subwayGroup);
    this.scene.add(this.interiorGroup);
    this.worldGroup.add(this.roadblockGroup);
    this.roadblockGroup.visible = false;
    this.caveGroup.visible = this.inCave;
    this.subwayGroup.visible = false;
    this.worldGroup.visible = !this.inCave;
    this.interiorGroup.visible = false;

    // Skinned Skeletal Hero Rig with hex-carbon suit texture weave + customizations
    const suit = SUITS.find((s) => s.id === this.save.equippedSuitId) || SUITS[0];
    this.heroRig = createSkinnedHeroRig(
      suit,
      this.textures.contactShadow,
      this.textures.suitWeaveMap,
      this.textures.suitWeaveBump,
    );
    applySuitToSkinnedHero(this.heroRig, suit, this.save.suitCustomizations[suit.id]);
    this.heroAnimator = new CharacterAnimator(this.heroRig.root);
    this.scene.add(this.heroRig.root);

    // Procedural Web Strand Renderer + Pooled Shot/Burst System (ZERO spheres!)
    this.swingStrand = new SwingStrandRenderer(this.scene);
    this.webEffects = new WebShotEffectsPool(this.scene);

    // Waypoint Sky Beacon
    const beaconGeo = new THREE.CylinderGeometry(0.42, 0.85, 65, 8, 1, true);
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
    const segs = 82;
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
      let c = 0x475569; // paved urban stone base under blocks
      if (b === 'jungle') c = 0x15803d;
      else if (b === 'forest') c = 0x166534;
      else if (b === 'chinatown') c = 0x78350f;
      else if (b === 'waterfront') c = 0x334155;
      else if (b === 'desert') c = 0xd97706;
      else if (b === 'beach') c = 0xfde68a;
      else if (b === 'ocean') c = 0x0e7490;
      else if (b === 'island') c = 0x4d7c0f;
      else if (b === 'industrial') c = 0x3f3f46;
      else if (b === 'park') c = 0x22c55e;

      _colorA.setHex(c);
      const jitter = Math.sin(vx * 0.13 + vz * 0.09) * 0.04;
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
    this.worldGroup.add(new THREE.Mesh(terrainGeo, terrainMat));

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

    // 3. Stylized City (Roads, Chinatown, Waterfront, Subway Totems, Cruisers)
    const layout = generateWorldLayout();
    this.buildings = layout.buildings;
    this.trees = layout.trees;

    const city = buildStylizedCity(this.worldGroup, this.buildings, this.textures);
    this.buildingMat = city.buildingMat;
    this.lampBulbs = city.lampBulbs;
    this.streetLamps = city.streetLamps;
    this.buildingMeshes = city.buildingGroups;
    this.trafficCars = city.trafficCars;
    this.policeCruisers = city.policeCruisers;
    this.billboardMats = city.billboardMats;
    this.lanternMats = city.lanternMats;

    // Golden Suspension Bridge spanning toward Coast/Islands
    const bridgeGroup = new THREE.Group();
    const bridgeMat = new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.38, metalness: 0.65 });
    const bridgeRoadMat = new THREE.MeshStandardMaterial({ map: this.textures.roadAsphalt, roughness: 0.8 });
    const deck = new THREE.Mesh(new THREE.BoxGeometry(115, 1.4, 12), bridgeRoadMat);
    deck.position.set(175, 4.2, 85);
    bridgeGroup.add(deck);
    [142, 208].forEach((bx) => {
      const pylonL = new THREE.Mesh(new THREE.BoxGeometry(2.4, 24, 2.4), bridgeMat);
      pylonL.position.set(bx, 12, 79.5);
      const pylonR = pylonL.clone();
      pylonR.position.z = 90.5;
      const cross = new THREE.Mesh(new THREE.BoxGeometry(2.2, 2.2, 13), bridgeMat);
      cross.position.set(bx, 22, 85);
      bridgeGroup.add(pylonL, pylonR, cross);
    });
    this.worldGroup.add(bridgeGroup);

    // 4. Composite Trees (Jungle, Park, Beach)
    this.trees.forEach((t) => {
      const treeGroup = createCompositeTree(t.height, t.biome === 'jungle');
      treeGroup.position.set(t.x, t.biome === 'park' ? 0.22 : t.y, t.z);
      this.worldGroup.add(treeGroup);
      this.treeMeshes.push({ data: t, group: treeGroup });
    });

    // 5. Jungle Waterfall & Ancient Ruins + Lighthouse Island Tower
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

    // 6. Shops, Safe Houses & Enterable Door Portals
    SHOPS.forEach((shop) => {
      const sy = this.surfaceFloorAt(shop.x, shop.z, false);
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
      const sy = this.surfaceFloorAt(sh.x, sh.z, false);
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(1.6, 0.16, 6, 16),
        new THREE.MeshBasicMaterial({ color: 0x34d399 }),
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.set(sh.x, sy + 0.15, sh.z);
      this.worldGroup.add(ring);
    });

    ENTERABLE_BUILDINGS.forEach((eb) => {
      const ey = this.surfaceFloorAt(eb.x, eb.z, false);
      const door = new THREE.Mesh(
        new THREE.BoxGeometry(2.6, 3.8, 0.6),
        new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.72 }),
      );
      door.position.set(eb.x, ey + 1.9, eb.z + 5.2);
      this.worldGroup.add(door);
    });

    // 7. Cave Entrances
    const portalGeo = new THREE.TorusGeometry(2.6, 0.45, 6, 12);
    const portalMat = new THREE.MeshStandardMaterial({
      color: 0x7c3aed,
      emissive: 0x8b5cf6,
      emissiveIntensity: 0.8,
    });
    const entrances = [
      { x: 225, z: -140, tx: 45, tz: -45 },
      { x: -255, z: 255, tx: -55, tz: 55 },
      { x: 185, z: 120, tx: 10, tz: -70 },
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

    // 8. Weather Rain & Snow Particles + NMPD Roadblocks & Pursuit Helicopter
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

    const snowCount = 300;
    const snowPos = new Float32Array(snowCount * 3);
    for (let i = 0; i < snowCount; i++) {
      snowPos[i * 3] = (Math.random() - 0.5) * 95;
      snowPos[i * 3 + 1] = Math.random() * 42;
      snowPos[i * 3 + 2] = (Math.random() - 0.5) * 95;
    }
    const snowGeo = new THREE.BufferGeometry();
    snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
    const snowMat = new THREE.PointsMaterial({
      color: 0xf8fafc,
      size: 0.55,
      transparent: true,
      opacity: 0.85,
    });
    this.snowPoints = new THREE.Points(snowGeo, snowMat);
    this.snowPoints.visible = false;
    this.scene.add(this.snowPoints);

    // Police Roadblock Barricades (activated at Wanted >= 2)
    const rbMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.5 });
    const rbStripeMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    [
      [0, 60],
      [60, 0],
      [-60, 0],
    ].forEach(([rx, rz]) => {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(10, 1.3, 1.2), rbMat);
      bar.position.set(rx, 0.72, rz);
      const barLight = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.3, 1.3), rbStripeMat);
      barLight.position.set(rx, 1.45, rz);
      this.roadblockGroup.add(bar, barLight);
    });

    // NMPD Pursuit Helicopter (activated at Wanted 3)
    const chopper = createVehicleMesh('helicopter', 0x0f172a, this.textures.contactShadow);
    const searchCone = new THREE.Mesh(
      new THREE.ConeGeometry(7, 28, 12, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xe0f2fe,
        transparent: true,
        opacity: 0.16,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    searchCone.position.set(0, -14, 0);
    chopper.add(searchCone);
    chopper.visible = false;
    this.policeChopper = chopper;
    this.worldGroup.add(chopper);
  }

  private buildCaveNetwork(): void {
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

    const pool = new THREE.Mesh(
      new THREE.CircleGeometry(24, 18),
      new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.15, transparent: true, opacity: 0.78 }),
    );
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(10, -1.4, -85);
    this.caveGroup.add(pool);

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

  private buildSubwayNetwork(): void {
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(96, 64),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.72 }),
    );
    floor.rotation.x = -Math.PI / 2;
    this.subwayGroup.add(floor);

    const wallMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.8 });
    const yellowLine = new THREE.Mesh(
      new THREE.BoxGeometry(92, 0.08, 0.8),
      new THREE.MeshBasicMaterial({ color: 0xfacc15 }),
    );
    yellowLine.position.set(0, 0.04, -10);
    this.subwayGroup.add(yellowLine);

    // Back tunnel wall + ceiling arches + Metro Train Car
    const tunnelWall = new THREE.Mesh(new THREE.BoxGeometry(96, 9, 1.5), wallMat);
    tunnelWall.position.set(0, 4.5, -24);
    const frontWall = new THREE.Mesh(new THREE.BoxGeometry(96, 9, 1.5), wallMat);
    frontWall.position.set(0, 4.5, 26);
    const ceiling = new THREE.Mesh(new THREE.BoxGeometry(96, 1, 52), wallMat);
    ceiling.position.set(0, 9.2, 1);
    this.subwayGroup.add(tunnelWall, frontWall, ceiling);

    for (let x = -36; x <= 36; x += 18) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.6, 8.8, 8), wallMat);
      col.position.set(x, 4.4, 4);
      this.subwayGroup.add(col);
    }

    // Parked Metro Train Cars on Underground Track
    const trainMat = new THREE.MeshStandardMaterial({ color: 0x0ea5e9, metalness: 0.55, roughness: 0.35 });
    [-18, 8].forEach((tx) => {
      const car = new THREE.Mesh(new THREE.BoxGeometry(22, 3.6, 4.2), trainMat);
      car.position.set(tx, 1.9, -15);
      const win = new THREE.Mesh(
        new THREE.BoxGeometry(19, 1.1, 4.3),
        new THREE.MeshBasicMaterial({ color: 0xfef08a }),
      );
      win.position.set(tx, 2.3, -15);
      this.subwayGroup.add(car, win);
    });

    // Exit Portals for each city station
    SUBWAY_STATIONS.forEach((st) => {
      const portal = new THREE.Mesh(
        new THREE.BoxGeometry(3.6, 4.0, 0.7),
        new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.78 }),
      );
      portal.position.set(st.targetX, 2.0, st.targetZ + 3);
      this.subwayGroup.add(portal);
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

    const bench = new THREE.Mesh(
      new THREE.BoxGeometry(6.5, 1.2, 2.2),
      new THREE.MeshStandardMaterial({ color: 0x0ea5e9, emissive: 0x0284c7, emissiveIntensity: 0.45 }),
    );
    bench.position.set(0, 0.6, -9);
    const shelfL = new THREE.Mesh(new THREE.BoxGeometry(1.4, 3.8, 10), wallMat);
    shelfL.position.set(-10, 1.9, -2);
    const shelfR = shelfL.clone();
    shelfR.position.x = 10;
    this.interiorGroup.add(bench, shelfL, shelfR);

    const exitDoor = new THREE.Mesh(
      new THREE.BoxGeometry(3, 4, 0.6),
      new THREE.MeshBasicMaterial({ color: 0x34d399 }),
    );
    exitDoor.position.set(0, 2, 13.2);
    this.interiorGroup.add(exitDoor);
  }

  /**
   * Returns accurate walkable floor Y accounting for city raised sidewalks/roads
   */
  private surfaceFloorAt(x: number, z: number, inCave: boolean): number {
    if (this.inSubway || this.insideInterior) return 0;
    if (inCave) return groundHeightAt(x, z, true);
    const base = groundHeightAt(x, z, false);
    if (Math.abs(x) <= 135 && Math.abs(z) <= 135) {
      const nearRoadNS = Math.abs(x) < 6.5 || Math.abs(Math.abs(x) - 60) < 6.5;
      const nearRoadEW = Math.abs(z) < 6.5 || Math.abs(Math.abs(z) - 60) < 6.5;
      if (nearRoadNS || nearRoadEW) return Math.max(base, 0.09);
      return Math.max(base, 0.22);
    }
    return base;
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
      const y = p.type === 'boat' ? WATER_LEVEL : this.surfaceFloorAt(p.x, p.z, false);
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
    // 1. Civilians, Companions, Police, and 6 Enemy Classes
    const civColors = [0x38bdf8, 0xf472b6, 0xa3e635, 0xfbbf24, 0xc084fc];
    const civSpawnSpots: [number, number][] = [
      [14, 14], [26, 26], [36, 28], [-12, 16], [12, -16],
      [-28, 22], [72, 14], [74, -22], [-72, 24], [14, 72],
      [-24, -24], [48, 32], [-48, 36], [10, 44],
      [-86, 36], [-98, 32], [136, 60], // Chinatown & Waterfront residents
    ];
    for (let i = 0; i < civSpawnSpots.length; i++) {
      const [x, z] = civSpawnSpots[i];
      this.addNpc(`civ_${i}`, 'civilian', civColors[i % civColors.length], x, z, false, false, false);
    }

    // Named Companion & Friend NPCs
    COMPANIONS.forEach((comp) => {
      const npc = this.addNpc(
        `comp_${comp.id}`,
        'civilian',
        comp.accentHex,
        comp.homeX,
        comp.homeZ,
        false,
        false,
        false,
      );
      npc.name = comp.name;
      npc.companionId = comp.id;
    });

    for (let i = 0; i < 6; i++) {
      const x = 35 + ((i % 3) - 1) * 28;
      const z = -15 + (Math.floor(i / 3) - 0.5) * 35;
      this.addNpc(`cop_${i}`, 'police', 0x38bdf8, x, z, false, false, false);
    }

    const enemyClasses: EnemyClass[] = [
      'street_criminal',
      'gang_member',
      'armed_enemy',
      'fast_enemy',
      'heavy_enemy',
      'elite_enemy',
    ];
    for (let i = 0; i < 10; i++) {
      const x = i >= 8 ? -92 + (i - 8) * 14 : -95 + ((i % 4) - 1.5) * 22;
      const z = i >= 8 ? 38 : -95 + (Math.floor(i / 4) - 0.5) * 26;
      const cls = enemyClasses[i % enemyClasses.length];
      this.addNpc(`crim_${i}`, 'criminal', 0xef4444, x, z, false, false, false, undefined, cls);
    }

    // 2. Rigged Animated Birds (Park, Beach, Jungle, Downtown, Forest)
    const birdSpots = [
      [30, 18, 30],
      [210, 20, 175],
      [250, 26, -180],
      [-10, 32, -10],
      [310, 24, 280],
    ];
    birdSpots.forEach(([bx, by, bz], idx) => {
      for (let k = 0; k < 2; k++) {
        const rig = createRiggedBirdMesh();
        const animator = new BirdAnimator(rig.root);
        const perchY = this.surfaceFloorAt(bx + k * 4, bz, false);
        this.worldGroup.add(rig.root);
        this.critters.push({
          kind: 'bird',
          rig,
          animator,
          baseX: bx + k * 6,
          baseY: by + k * 3,
          baseZ: bz,
          perchY,
          phase: idx * 1.4 + k,
          radius: 12 + k * 5,
          speed: 0.72 + k * 0.14,
          state: 'fly',
          stateTimer: 4 + idx * 1.5 + k * 2,
          x: bx + k * 6,
          y: by + k * 3,
          z: bz,
        });
      }
    });

    // 3. Fish in ocean, jungle river, and cave pool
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
        kind: 'fish',
        mesh,
        baseX: fx,
        baseY: fy,
        baseZ: fz,
        phase: i * 0.9,
        radius: 6 + (i % 4) * 3,
        speed: 1.1,
        inCave: isCaveFish,
      });
    }

    // 4. Rigged Animals (City Stray Dogs + Forest/Jungle Foxes + Desert Jackals)
    const animalSpawns: { kind: 'stray_dog' | 'forest_fox' | 'desert_jackal'; x: number; z: number }[] = [
      { kind: 'stray_dog', x: 24, z: 34 },
      { kind: 'stray_dog', x: -12, z: 26 },
      { kind: 'stray_dog', x: -86, z: 42 },
      { kind: 'forest_fox', x: 215, z: -135 },
      { kind: 'forest_fox', x: 35, z: -175 },
      { kind: 'desert_jackal', x: -235, z: 175 },
      { kind: 'desert_jackal', x: -265, z: 215 },
    ];
    animalSpawns.forEach((sp, i) => {
      const rig = createRiggedAnimalMesh(sp.kind);
      const animator = new AnimalAnimator(rig.root);
      const y = this.surfaceFloorAt(sp.x, sp.z, false);
      rig.root.position.set(sp.x, y, sp.z);
      this.worldGroup.add(rig.root);
      this.critters.push({
        kind: 'animal',
        rig,
        animator,
        homeX: sp.x,
        homeZ: sp.z,
        x: sp.x,
        z: sp.z,
        yaw: i * 1.1,
        mode: i % 2 === 0 ? 'walk' : 'idle',
        modeTimer: 2 + (i % 3),
      });
    });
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
    enemyClass?: EnemyClass,
  ): NpcEntity {
    const scale =
      role === 'boss'
        ? bossId === 'abyssal_sovereign'
          ? 1.68
          : bossId === 'volt_maw'
            ? 1.62
            : 1.52
        : 1.0;
    const resolvedClass: EnemyClass | undefined =
      role === 'criminal' ? enemyClass || 'street_criminal' : undefined;
    const rig = createSkinnedNpcRig(
      role,
      color,
      this.textures.contactShadow,
      scale,
      resolvedClass,
      bossId,
    );
    const animator = new CharacterAnimator(rig.root);
    const y = this.surfaceFloorAt(x, z, inCave);
    rig.root.position.set(x, y, z);

    let visionCone: THREE.Mesh | undefined;
    if (role === 'criminal') {
      const coneGeo = new THREE.CircleGeometry(11, 10, -Math.PI / 5, (Math.PI * 2) / 5);
      coneGeo.rotateX(-Math.PI / 2);
      const coneMat = new THREE.MeshBasicMaterial({
        color: 0xfacc15,
        transparent: true,
        opacity: 0.2,
        depthWrite: false,
      });
      visionCone = new THREE.Mesh(coneGeo, coneMat);
      visionCone.position.y = 0.08;
      rig.root.add(visionCone);
    }

    let bindRing: THREE.Mesh | undefined;
    if (role === 'criminal' || role === 'boss' || role === 'police') {
      bindRing = new THREE.Mesh(
        this.sharedBindGeo,
        new THREE.MeshBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.85 }),
      );
      bindRing.rotation.x = Math.PI / 2;
      bindRing.position.y = 1.05;
      bindRing.visible = false;
      rig.root.add(bindRing);
    }

    if (inCave) this.caveGroup.add(rig.root);
    else this.worldGroup.add(rig.root);

    const classHp =
      resolvedClass === 'heavy_enemy'
        ? 135
        : resolvedClass === 'elite_enemy'
          ? 120
          : resolvedClass === 'armed_enemy'
            ? 75
            : resolvedClass === 'fast_enemy'
              ? 60
              : resolvedClass === 'gang_member'
                ? 80
                : 65;

    const maxHp =
      role === 'boss' ? 480 : role === 'criminal' ? classHp : role === 'police' ? 95 : 40;
    const npc: NpcEntity = {
      id,
      role,
      enemyClass: resolvedClass,
      bossId,
      rig,
      animator,
      visionCone,
      bindRing,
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
      knockedDown: false,
      behaviorTimer: 2 + Math.random() * 4,
      behaviorMode: 'patrol',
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
      { x: 9, z: 22, exp: false },
      { x: 52, z: 14, exp: true },
      { x: -135, z: -115, exp: true },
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
      const y = this.surfaceFloorAt(s.x, s.z, false) + 0.55;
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
    if (this.activeJob && this.activeJob.kind === 'photo') {
      const dist = Math.hypot(this.px - this.activeJob.targetX, this.pz - this.activeJob.targetZ);
      if (dist < 28) {
        this.completeActiveJob();
      }
    }
    return this.renderer.domElement.toDataURL('image/png');
  }

  public triggerEmote(emote: EmoteType): void {
    if (this.titleMode || this.paused || this.activeVehicle || this.isSwinging) return;
    this.audio.unlock();
    this.activeEmote = emote;
    this.emoteTimer = 1.45;
    const clip =
      emote === 'wave'
        ? 'emote_wave'
        : emote === 'celebrate'
          ? 'emote_celebrate'
          : emote === 'salute'
            ? 'emote_salute'
            : 'emote_taunt';
    this.heroAnimator.playOneShot(clip, { fadeIn: 0.1 });
    this.audio.playEmoteChime(emote !== 'taunt');

    if (this.emoteCooldown > 0) return;
    this.emoteCooldown = 3.0;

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

    nearestNpc.yaw = Math.atan2(this.px - nearestNpc.x, this.pz - nearestNpc.z);

    if (nearestNpc.role === 'civilian') {
      if (emote === 'wave' || emote === 'celebrate' || emote === 'salute') {
        nearestNpc.animator.playOneShot('emote_wave', { fadeIn: 0.12 });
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
        nearestNpc.animator.playOneShot('hit_react', { fadeIn: 0.1 });
        this.save.villainRep = Math.min(100, this.save.villainRep + 2);
        this.callbacks.onDialogue([
          { speaker: 'Startled Citizen', role: 'Civilian', color: '#fbbf24', text: 'Whoa, easy there! Are you turning rogue on us?!' },
        ]);
        this.showToast('+2 Villain Reputation');
      }
    } else if (nearestNpc.role === 'police') {
      if (emote === 'salute' || emote === 'wave') {
        nearestNpc.animator.playOneShot('emote_salute', { fadeIn: 0.12 });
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

  private getHeroHandWorldPos(out: THREE.Vector3): THREE.Vector3 {
    this.heroRig.root.updateMatrixWorld(true);
    this.heroRig.rightHandAttach.getWorldPosition(out);
    return out;
  }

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
        this.swingTime = 0;
        this.swingAnchor.copy(anchor);
        this.swingRopeLen = THREE.MathUtils.clamp(
          Math.hypot(anchor.x - this.px, anchor.y - this.py, anchor.z - this.pz),
          8,
          36,
        );
        if (this.grounded) {
          this.vy = 10.2;
          this.grounded = false;
        }
        this.heroAnimator.stopOneShot(0.08);
        this.heroAnimator.setBaseState('swing_reach', 1.0, 0.1);
        this.getHeroHandWorldPos(_handWorld);
        this.swingStrand.startSwing(_handWorld, this.swingAnchor);
        this.audio.playWebThwip();
        this.registerTrick('Tether Anchor', 15);
      }
    } else if (!held && this.isSwinging) {
      this.isSwinging = false;
      this.swingStrand.endSwing();
      const suit = this.getEquippedSuit();
      this.vy = Math.max(this.vy + 7.5 * suit.swingBonus, 8.8);
      this.heroAnimator.playOneShot('swing_release', { fadeIn: 0.08, timeScale: 1.05 });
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
        this.vy = 12.0 * suit.swingBonus;
        this.grounded = false;
        this.wallRunning = false;
        this.jumpsUsed = 1;
        this.heroAnimator.stopOneShot(0.08);
        this.audio.playJump(false);
      } else if (this.jumpsUsed < 2) {
        this.vy = 11.4;
        this.jumpsUsed = 2;
        this.heroAnimator.playOneShot('aerial_trick', { fadeIn: 0.06, timeScale: 1.15 });
        this.audio.playJump(true);
        this.registerTrick('Double Flip', 15);
      }
      return;
    }

    if (action === 'dodge') {
      if (this.activeVehicle && this.activeVehicle.type === 'helicopter') {
        this.activeVehicle.y = Math.max(this.surfaceFloorAt(this.activeVehicle.x, this.activeVehicle.z, false) + 0.5, this.activeVehicle.y - 1.8);
        return;
      }
      if (this.dodgeCooldown <= 0) {
        this.dodgeTimer = 0.34;
        this.dodgeCooldown = 0.68;

        // Directional dodge animation matching input vs facing yaw
        const fwdX = Math.sin(this.playerYaw);
        const fwdZ = Math.cos(this.playerYaw);
        const rightX = -fwdZ;
        const rightZ = fwdX;
        const dotFwd = this.lastMoveInputX * fwdX + this.lastMoveInputZ * fwdZ;
        const dotRight = this.lastMoveInputX * rightX + this.lastMoveInputZ * rightZ;

        let dodgeClip: 'dodge_forward' | 'dodge_back' | 'dodge_left' | 'dodge_right' = 'dodge_back';
        let dashX = -fwdX;
        let dashZ = -fwdZ;
        if (Math.hypot(this.lastMoveInputX, this.lastMoveInputZ) > 0.2) {
          if (Math.abs(dotRight) > Math.abs(dotFwd)) {
            dodgeClip = dotRight > 0 ? 'dodge_right' : 'dodge_left';
            dashX = dotRight > 0 ? rightX : -rightX;
            dashZ = dotRight > 0 ? rightZ : -rightZ;
          } else {
            dodgeClip = dotFwd >= 0 ? 'dodge_forward' : 'dodge_back';
            dashX = dotFwd >= 0 ? fwdX : -fwdX;
            dashZ = dotFwd >= 0 ? fwdZ : -fwdZ;
          }
        }
        this.vx = dashX * 21;
        this.vz = dashZ * 21;
        this.heroAnimator.playOneShot(dodgeClip, { fadeIn: 0.05 });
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
      this.heroAnimator.playOneShot('web_shoot', {
        fadeIn: 0.05,
        hitNormalizedTime: 0.24,
        onHit: () => {
          this.fireWebStrand('web_shot', 0);
          this.audio.playWebThwip();
        },
      });
      if (this.isSwinging || !this.grounded) {
        this.registerTrick('Air Tether Shot', 30);
      }
      return;
    }

    if (action === 'web_bullet') {
      if (this.webAmmo < 14) return;
      this.webAmmo -= 14;
      this.heroAnimator.playOneShot('web_shoot', {
        fadeIn: 0.05,
        timeScale: 1.15,
        hitNormalizedTime: 0.24,
        onHit: () => {
          this.fireWebStrand('web_bullet', 2);
          this.audio.playWebThwip();
        },
      });
      if (this.isSwinging) this.registerTrick('Swing Trick Dart', 40);
      return;
    }

    if (action === 'web_boom') {
      if (this.webAmmo < 25) return;
      this.webAmmo -= 25;
      this.heroAnimator.playOneShot('web_boom', {
        fadeIn: 0.08,
        hitNormalizedTime: 0.45,
        onHit: () => this.performWebBoom(),
      });
      return;
    }

    if (action === 'stun') {
      if (this.webAmmo < 20) return;
      this.webAmmo -= 20;
      this.heroAnimator.playOneShot('stun_attack', {
        fadeIn: 0.06,
        hitNormalizedTime: 0.42,
        onHit: () => this.performStunPulse(),
      });
      return;
    }

    if (action === 'special') {
      if (this.specialCharge < 100) {
        this.showToast(`Special charging (${Math.floor(this.specialCharge)}%)`);
        return;
      }
      this.specialCharge = 0;
      this.heroAnimator.playOneShot('finisher', {
        fadeIn: 0.08,
        hitNormalizedTime: 0.46,
        onHit: () => this.performSpecialCyclone(),
      });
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
      this.swingStrand.endSwing();
      this.heroRig.root.visible = false;
      this.showToast(`Entered ${this.nearbyVehicle.type.toUpperCase()}`);
    }
  }

  public summonVehicle(type: VehicleType): void {
    const existing = this.vehicles.find((v) => v.type === type);
    if (!existing) return;
    const sx = this.px + Math.sin(this.playerYaw) * 5;
    const sz = this.pz + Math.cos(this.playerYaw) * 5;
    const sy = type === 'boat' ? WATER_LEVEL : this.surfaceFloorAt(sx, sz, this.inCave);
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
    const nearShop = SHOPS.find((s) => Math.hypot(s.x - this.px, s.z - this.pz) < 8 && !this.inCave && !this.inSubway);
    if (nearShop) {
      this.callbacks.onOpenShop(nearShop.id);
      return;
    }
    const nearSafe = SAFE_HOUSES.find((s) => Math.hypot(s.x - this.px, s.z - this.pz) < 8 && !this.inCave && !this.inSubway);
    if (nearSafe && this.save.ownedSafeHouses.includes(nearSafe.id)) {
      this.callbacks.onOpenSafeHouse();
      return;
    }
    if (this.inSubway) {
      const exitSt = SUBWAY_STATIONS.find((st) => Math.hypot(st.targetX - this.px, st.targetZ + 3 - this.pz) < 4.5);
      if (exitSt) {
        this.exitSubway(exitSt.id);
        return;
      }
    } else if (!this.inCave && !this.insideInterior) {
      const sub = SUBWAY_STATIONS.find((st) => Math.hypot(st.x - this.px, st.z - this.pz) < 5.5);
      if (sub) {
        this.enterSubway(sub.id);
        return;
      }
    }
    if (this.insideInterior) {
      this.exitInterior();
      return;
    }
    const nearDoor = ENTERABLE_BUILDINGS.find(
      (b) => Math.hypot(b.x - this.px, b.z + 5.2 - this.pz) < 4.5 && !this.inCave && !this.inSubway,
    );
    if (nearDoor) {
      this.enterInterior(nearDoor.id);
      return;
    }
    if (this.grabbedProp) {
      const p = this.grabbedProp;
      p.thrown = true;
      const aimX = Math.sin(this.playerYaw);
      const aimZ = Math.cos(this.playerYaw);
      p.vx = aimX * 32;
      p.vy = 5.5;
      p.vz = aimZ * 32;
      this.grabbedProp = null;
      this.heroAnimator.playOneShot('web_attack', { fadeIn: 0.06 });
      this.audio.playWebThwip();
      this.registerTrick('Tether Throw', 35);
      return;
    }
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
      this.heroAnimator.playOneShot('web_pull', {
        fadeIn: 0.06,
        hitNormalizedTime: 0.3,
        onHit: () => {
          this.grabbedProp = best;
          this.audio.playWebThwip();
          this.showToast(`Web-Grabbed ${best!.label}`);
        },
      });
      return;
    }
    const enemy = this.findNearestHostile(18);
    if (enemy) {
      this.heroAnimator.playOneShot('web_pull', {
        fadeIn: 0.06,
        hitNormalizedTime: 0.35,
        onHit: () => {
          this.fireWebStrand('web_pull', 0);
          const dx = this.px - enemy.x;
          const dz = this.pz - enemy.z;
          const dist = Math.max(1, Math.hypot(dx, dz));
          enemy.vx = (dx / dist) * 18;
          enemy.vz = (dz / dist) * 18;
          enemy.staggerTimer = 0.85;
          enemy.animator.playOneShot('hit_react', { fadeIn: 0.06 });
          this.audio.playWebThwip();
          this.registerTrick('Tether Yank', 25);
        },
      });
    }
  }

  private performMelee(): void {
    this.meleeCooldown = 0.32;
    const step = this.meleeComboStep;
    this.meleeComboStep = (this.meleeComboStep + 1) % 4;
    this.meleeComboWindow = 1.0;

    const inAir = !this.grounded && !this.swimming;
    const isHeavy = step === 3 || inAir;

    let clip: 'punch_left' | 'punch_right' | 'kick' | 'punch_heavy' | 'jump_attack' | 'aerial_attack' | 'finisher';
    if (inAir) {
      clip = this.vy < -1.5 ? 'aerial_attack' : 'jump_attack';
    } else if (this.isStealth && this.findNearestHostile(4.2)) {
      clip = 'finisher';
    } else if (step === 0) {
      clip = 'punch_left';
    } else if (step === 1) {
      clip = 'punch_right';
    } else if (step === 2) {
      clip = 'kick';
    } else {
      clip = 'punch_heavy';
    }

    // Subtle step-in lunge toward target
    const nearest = this.findNearestHostile(5.5);
    if (nearest) {
      this.playerYaw = Math.atan2(nearest.x - this.px, nearest.z - this.pz);
    }
    this.vx += Math.sin(this.playerYaw) * 6.5;
    this.vz += Math.cos(this.playerYaw) * 6.5;

    this.heroAnimator.playOneShot(clip, {
      fadeIn: 0.06,
      hitNormalizedTime: 0.42,
      onHit: () => this.executeMeleeHit(isHeavy, clip === 'finisher'),
    });
  }

  private executeMeleeHit(isHeavy: boolean, isFinisher: boolean): void {
    const suit = this.getEquippedSuit();
    const dmg = (isHeavy ? 32 : 18) * suit.damageBonus * (1 + this.save.upgrades.combatPower * 0.16);

    let hitAny = false;
    for (const npc of this.npcs) {
      if (npc.dead || npc.inCave !== this.inCave) continue;
      const dist = Math.hypot(npc.x - this.px, npc.z - this.pz);
      if (dist < 4.4 && Math.abs(npc.y - this.py) < 3.6) {
        const silent = (this.isStealth && npc.role === 'criminal' && this.stealthDetection < 55) || isFinisher;
        const finalDmg = silent ? dmg * 3.2 : dmg;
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
      this.shakeIntensity = isHeavy ? 0.36 : 0.15;
      this.specialCharge = Math.min(100, this.specialCharge + 9);
      this.registerTrick(!this.grounded ? 'Air Strike' : isHeavy ? 'Heavy Strike' : 'Combo Hit', isHeavy ? 28 : 18);
    }
  }

  private fireWebStrand(kind: 'web_shot' | 'web_bullet' | 'web_pull', chainsLeft: number): void {
    this.getHeroHandWorldPos(_handWorld);
    let aimX = Math.sin(this.playerYaw);
    let aimY = -0.02;
    let aimZ = Math.cos(this.playerYaw);
    const target = this.findNearestHostile(30);
    if (target) {
      const dx = target.x - _handWorld.x;
      const dy = target.y + 1.15 - _handWorld.y;
      const dz = target.z - _handWorld.z;
      const d = Math.max(0.1, Math.hypot(dx, dy, dz));
      aimX = dx / d;
      aimY = dy / d;
      aimZ = dz / d;
    }
    const speed = kind === 'web_bullet' ? 58 : kind === 'web_pull' ? 48 : 42;
    _v1.set(aimX * speed, aimY * speed, aimZ * speed);
    this.webEffects.spawnShot(kind, _handWorld, _v1, chainsLeft);
  }

  private performWebBoom(): void {
    this.audio.playWebBoom();
    this.shakeIntensity = 0.55;
    this.webEffects.spawnShockwave(this.px, this.py + 0.35, this.pz, 0xe0f2fe, 9.5);
    this.spawnBurst(this.px, this.py + 1, this.pz, 0xe0f2fe, 12);
    let hits = 0;
    for (const npc of this.npcs) {
      if (npc.dead || npc.inCave !== this.inCave) continue;
      const dx = npc.x - this.px;
      const dz = npc.z - this.pz;
      const dist = Math.hypot(dx, dz);
      if (dist < 10.5) {
        const push = 18 / Math.max(1.5, dist);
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
    this.webEffects.spawnShockwave(this.px, this.py + 0.35, this.pz, 0x38bdf8, radius * 0.9);
    this.spawnBurst(this.px, this.py + 1, this.pz, 0x38bdf8, 10);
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
    this.webEffects.spawnShockwave(this.px, this.py + 0.4, this.pz, 0xfacc15, 13.5);
    this.spawnBurst(this.px, this.py + 1.2, this.pz, 0xfacc15, 16);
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
    npc.staggerTimer = heavy ? 0.9 : 0.36;
    if (heavy && npc.role !== 'boss') {
      npc.knockedDown = true;
      npc.animator.playOneShot('knockback', { fadeIn: 0.06 });
    } else {
      npc.animator.playOneShot('hit_react', { fadeIn: 0.05 });
    }
    if (Math.random() < 0.35) this.audio.playEnemyReaction();
    this.spawnBurst(npc.x, npc.y + 1.1, npc.z, npc.role === 'boss' ? 0xfacc15 : 0xf87171, 6);

    if (npc.role === 'civilian' || npc.role === 'police') {
      this.save.villainRep = Math.min(100, this.save.villainRep + 3);
      this.policeWanted = Math.min(3, this.policeWanted + 1);
      this.wantedDecay = 18;
    }

    if (npc.role === 'boss' && npc.phase === 1 && npc.hp <= npc.maxHp * 0.5 && npc.hp > 0) {
      npc.phase = 2;
      const meta = npc.bossId ? BOSS_META[npc.bossId] : null;
      this.showToast(`${meta ? meta.name : 'BOSS'} ENTERED PHASE 2!`);
      this.webEffects.spawnShockwave(npc.x, npc.y + 0.5, npc.z, meta ? meta.hex : 0xfacc15, 11);
      this.audio.playWebBoom();
      if (npc.bossId === 'abyssal_sovereign') {
        // Phase 2 summons 2 Elite Void Guards!
        [-6, 6].forEach((ox, idx) => {
          this.addNpc(
            `boss_guard_${Date.now()}_${idx}`,
            'criminal',
            0xa855f7,
            npc.x + ox,
            npc.z + 4,
            npc.inCave,
            true,
            false,
            undefined,
            'elite_enemy',
          );
        });
      }
    }

    if (npc.hp <= 0) {
      npc.dead = true;
      npc.rig.root.visible = false;
      if (npc.role === 'criminal' || npc.role === 'boss') {
        this.save.heroRep = Math.min(100, this.save.heroRep + (npc.role === 'boss' ? 12 : 3));
        this.grantRewards(npc.role === 'boss' ? 220 : 38, npc.role === 'boss' ? 180 : 32);

        // Guaranteed Boss / Chance Criminal Loot Drops (sellable in Shops!)
        if (npc.role === 'boss') {
          this.save.stats.bossesDefeated += 1;
          const bossLabel = npc.bossId ? BOSS_META[npc.bossId].name : 'BOSS';
          this.save.itemInventory.syndicate_drive = (this.save.itemInventory.syndicate_drive || 0) + 2;
          this.save.itemInventory.jade_token = (this.save.itemInventory.jade_token || 0) + 1;
          this.showToast(`VICTORY! ${bossLabel} Defeated + Rare Loot Acquired!`);
          this.audio.playPickup(true);
        } else if (Math.random() < 0.45) {
          const dropId =
            npc.enemyClass === 'elite_enemy' || npc.enemyClass === 'armed_enemy'
              ? 'syndicate_drive'
              : npc.enemyClass === 'gang_member'
                ? 'gold_watch'
                : 'jade_token';
          this.save.itemInventory[dropId] = (this.save.itemInventory[dropId] || 0) + 1;
        }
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

    this.npcs.forEach((n) => {
      if (n.isMissionTarget) {
        n.dead = true;
        n.rig.root.visible = false;
      }
    });

    if (m.bossId) {
      const meta = BOSS_META[m.bossId];
      this.addNpc(
        `boss_${m.bossId}`,
        'boss',
        meta.hex,
        m.targetX,
        m.targetZ,
        Boolean(m.inCave),
        true,
        false,
        m.bossId,
      );
      this.bossIntroBanner = { name: meta.name, subtitle: meta.subtitle, color: meta.color };
      this.bossIntroTimer = 4.2;
      this.audio.playWebBoom();
    } else if (m.enemyCount && m.enemyCount > 0) {
      const classes: EnemyClass[] = ['street_criminal', 'gang_member', 'armed_enemy', 'fast_enemy', 'heavy_enemy', 'elite_enemy'];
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
          undefined,
          classes[(i + (m.chapter || 1)) % classes.length],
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
      this.save.storyProgress = Math.max(this.save.storyProgress, m.chapter || 0);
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
    if (this.activeCrime || this.inCave || this.inSubway) return;
    const spots: { x: number; z: number; title: string; cls: EnemyClass }[] = [
      { x: -30, z: 45, title: 'Armored Bank Van Heist', cls: 'heavy_enemy' },
      { x: 75, z: -30, title: 'Vehicle Theft Pursuit', cls: 'fast_enemy' },
      { x: -94, z: 38, title: 'Chinatown Market Extortion', cls: 'gang_member' },
      { x: -105, z: -40, title: 'Foundry Armed Robbery', cls: 'armed_enemy' },
      { x: 25, z: 75, title: 'Rooftop Syndicate Ambush', cls: 'elite_enemy' },
    ];
    const pick = spots[Math.floor(Math.random() * spots.length)];
    this.activeCrime = { x: pick.x, z: pick.z, title: pick.title };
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
        undefined,
        i === 0 ? pick.cls : i === 1 ? 'gang_member' : 'street_criminal',
      );
    }
    this.showToast(`NMPD Dispatch: ${pick.title}`);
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
    const cap = this.gfx.effectsQuality === 'minimal' ? Math.min(4, count) : count;
    const mat = new THREE.MeshBasicMaterial({ color });
    for (let i = 0; i < cap; i++) {
      const m = new THREE.Mesh(this.sharedParticleGeo, mat);
      m.position.set(x, y, z);
      this.scene.add(m);
      this.particles.push({
        mesh: m,
        vx: (Math.random() - 0.5) * 11,
        vy: Math.random() * 8 + 2,
        vz: (Math.random() - 0.5) * 11,
        life: 0.42,
        maxLife: 0.42,
      });
    }
  }

  private showToast(msg: string): void {
    this.toastMessage = msg;
    this.toastTimer = 3.0;
  }

  // Settings & State sync
  public setStoryActive(active: boolean): void {
    this.storyActive = active;
  }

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
    applySuitToSkinnedHero(this.heroRig, suit, this.save.suitCustomizations[suitId]);
    this.showToast(`Equipped ${suit.name}`);
  }

  public customizeSuit(suitId: string, custom: SuitCustomization): void {
    this.save.suitCustomizations[suitId] = custom;
    if (this.save.equippedSuitId === suitId) {
      const suit = this.getEquippedSuit();
      applySuitToSkinnedHero(this.heroRig, suit, custom);
    }
    this.showToast('Suit Customization Updated');
  }

  public enterSubway(stationId: string): void {
    const st = SUBWAY_STATIONS.find((s) => s.id === stationId) || SUBWAY_STATIONS[0];
    this.savedSubwayReturn = { x: st.x, z: st.z + 4 };
    this.inSubway = true;
    this.inCave = false;
    this.insideInterior = null;
    this.worldGroup.visible = false;
    this.caveGroup.visible = false;
    this.interiorGroup.visible = false;
    this.subwayGroup.visible = true;
    this.px = st.targetX;
    this.py = 0.4;
    this.pz = st.targetZ;
    this.vx = 0;
    this.vz = 0;
    this.isSwinging = false;
    this.swingStrand.endSwing();
    this.showToast(`Entered ${st.name} Subway`);
  }

  public exitSubway(stationId?: string): void {
    const st =
      SUBWAY_STATIONS.find((s) => s.id === stationId) ||
      SUBWAY_STATIONS.find((s) => Math.hypot(s.targetX - this.px, s.targetZ + 3 - this.pz) < 6) ||
      null;
    this.inSubway = false;
    this.subwayGroup.visible = false;
    this.worldGroup.visible = true;
    this.px = st ? st.x : this.savedSubwayReturn.x;
    this.pz = st ? st.z + 4.5 : this.savedSubwayReturn.z;
    this.py = this.surfaceFloorAt(this.px, this.pz, false) + 0.3;
    this.showToast(st ? `Emerged at ${st.name}` : 'Returned to Street Level');
  }

  public startJob(jobId: string): void {
    const j = JOBS.find((jb) => jb.id === jobId);
    if (!j) return;
    this.activeJob = j;
    this.jobTimer = j.timeLimit;
    this.jobProgressText = j.description;
    this.waypoint = { x: j.targetX, z: j.targetZ };
    this.showToast(`Job Started: ${j.title}`);
  }

  private completeActiveJob(): void {
    if (!this.activeJob) return;
    const j = this.activeJob;
    this.activeJob = null;
    this.jobProgressText = '';
    this.waypoint = null;
    if (!this.save.completedJobs.includes(j.id)) {
      this.save.completedJobs.push(j.id);
    }
    this.save.stats.jobsCompleted += 1;
    this.grantRewards(j.rewardMoney, j.rewardXp);
    this.save.heroRep = Math.min(100, this.save.heroRep + 5);
    this.audio.playPickup(true);
    this.showToast(`Job Complete: ${j.title}! +$${j.rewardMoney}`);
  }

  public interactWithSocialNpc(
    companionId: string,
    action: 'greet' | 'gift' | 'patrol' | 'joke',
  ): void {
    const comp = COMPANIONS.find((c) => c.id === companionId);
    if (!comp) return;
    const curBond = this.save.relationships[companionId] ?? 15;

    if (action === 'greet') {
      this.save.relationships[companionId] = Math.min(100, curBond + 5);
      this.audio.playEmoteChime(true);
      this.callbacks.onDialogue([
        { speaker: comp.name, role: comp.role, color: comp.color, text: `Good to see you out here, Strand! Keep up the patrols in ${comp.district}.` },
      ]);
    } else if (action === 'joke') {
      this.save.relationships[companionId] = Math.min(100, curBond + 8);
      this.audio.playEmoteChime(true);
      this.callbacks.onDialogue([
        { speaker: comp.name, role: comp.role, color: comp.color, text: 'Haha! Even with the Syndicate breathing down our necks, you still crack jokes mid-swing.' },
      ]);
    } else if (action === 'gift') {
      const favCount = this.save.itemInventory[comp.favoriteItemId] || 0;
      const fallbackGift = this.save.itemInventory.silk_scarf_gift || 0;
      const giftId = favCount > 0 ? comp.favoriteItemId : fallbackGift > 0 ? 'silk_scarf_gift' : null;
      if (!giftId) {
        this.showToast('No gift items in inventory — visit a store!');
        return;
      }
      this.save.itemInventory[giftId] -= 1;
      const bonus = giftId === comp.favoriteItemId ? 22 : 14;
      this.save.relationships[companionId] = Math.min(100, curBond + bonus);
      this.audio.playPickup(true);
      this.callbacks.onDialogue([
        { speaker: comp.name, role: comp.role, color: comp.color, text: `Whoa, is this for me?! Thank you so much, Kaelen (+${bonus} Bond)!` },
      ]);
    } else if (action === 'patrol') {
      this.save.activeCompanionId =
        this.save.activeCompanionId === companionId ? null : companionId;
      this.audio.playEmoteChime(true);
      this.showToast(
        this.save.activeCompanionId
          ? `${comp.name} joined your city patrol!`
          : `${comp.name} returned to ${comp.district}.`,
      );
    }
  }

  public buyShopItem(itemId: string): boolean {
    const item = SHOP_ITEMS.find((i) => i.id === itemId);
    if (!item || this.save.money < item.price) return false;
    this.save.money -= item.price;
    if (item.id === 'medkit_pack') {
      this.save.medkits += 1;
    } else if (item.id === 'snack_pack') {
      this.save.foodSnacks += 1;
    } else {
      this.save.itemInventory[item.id] = (this.save.itemInventory[item.id] || 0) + 1;
    }
    this.audio.playPickup(false);
    this.showToast(`Purchased ${item.name}`);
    return true;
  }

  public sellInventoryItem(itemId: string): boolean {
    const item = SHOP_ITEMS.find((i) => i.id === itemId);
    if (!item) return false;
    if (item.id === 'medkit_pack') {
      if (this.save.medkits <= 0) return false;
      this.save.medkits -= 1;
    } else if (item.id === 'snack_pack') {
      if (this.save.foodSnacks <= 0) return false;
      this.save.foodSnacks -= 1;
    } else {
      const count = this.save.itemInventory[item.id] || 0;
      if (count <= 0) return false;
      this.save.itemInventory[item.id] = count - 1;
    }
    this.save.money += item.sellPrice;
    this.audio.playPickup(false);
    this.showToast(`Sold ${item.name} (+$${item.sellPrice})`);
    return true;
  }

  public useInventoryItem(itemId: string): boolean {
    const item = SHOP_ITEMS.find((i) => i.id === itemId);
    if (!item) return false;
    const count = this.save.itemInventory[itemId] || 0;
    if (count <= 0) return false;
    if (item.effectKind === 'heal') {
      this.save.itemInventory[itemId] = count - 1;
      this.health = Math.min(this.maxHealth, this.health + item.effectValue);
      this.showToast(`Used ${item.name} (+${item.effectValue} HP)`);
      this.audio.playPickup(false);
      return true;
    }
    if (item.effectKind === 'ammo') {
      this.save.itemInventory[itemId] = count - 1;
      this.health = Math.min(this.maxHealth, this.health + 25);
      this.webAmmo = Math.min(this.maxWebAmmo, this.webAmmo + item.effectValue);
      this.showToast(`Drank ${item.name} (+Web & HP)`);
      this.audio.playPickup(false);
      return true;
    }
    if (item.effectKind === 'special') {
      this.save.itemInventory[itemId] = count - 1;
      this.specialCharge = Math.min(100, this.specialCharge + item.effectValue);
      this.showToast(`Used ${item.name} (+Special Charge)`);
      this.audio.playStunZap();
      return true;
    }
    return false;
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
    this.camera.far = gfx.viewDistance + 120;
    this.camera.updateProjectionMatrix();
    this.heroRig.contactShadow.visible = gfx.shadowQuality !== 'off';
    const fog = this.scene.fog as THREE.Fog;
    if (fog && fog.isFog) {
      fog.near = gfx.viewDistance * 0.45;
      fog.far = gfx.viewDistance * 1.08;
    }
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
    this.frameCounter++;
    if (dt > 0.001) {
      this.fpsSamples.push(1 / dt);
      if (this.fpsSamples.length > 20) this.fpsSamples.shift();
      const avg = this.fpsSamples.reduce((a, b) => a + b, 0) / this.fpsSamples.length;
      this.currentFps = Math.round(avg);
      if (this.gfx.autoOptimize && this.fpsSamples.length >= 20 && avg < 21 && !this.autoScaled) {
        this.autoScaled = true;
        this.gfx.wildlifeDensity = Math.min(this.gfx.wildlifeDensity, 0.25);
        this.gfx.effectsQuality = 'minimal';
        this.gfx.viewDistance = Math.min(this.gfx.viewDistance, 145);
        this.applyGraphicsSettings(this.gfx);
      }
    }

    if (this.titleMode) {
      this.titleOrbitAngle += dt * 0.16;
      const cx = Math.cos(this.titleOrbitAngle) * 58;
      const cz = Math.sin(this.titleOrbitAngle) * 58;
      this.camera.position.set(cx, 32, cz);
      this.camera.lookAt(0, 12, -10);
      this.heroAnimator.update(dt);
      this.updateTraffic(dt);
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
      this.swingStrand.update(dt, _handWorld, this.swingAnchor, this.animTime);
    } else {
      this.updateHeroMovement(dt);
    }

    this.updateStreamingLOD();
    this.updateTraffic(dt);
    this.updateGrabbedProp(dt);
    this.updateWebStrandsAndProjectiles(dt);
    this.updateParticles(dt);
    this.updateNpcs(dt);
    this.updateLivingCritters(dt);
    this.updateCollectiblesAndPortals(dt);
    this.updateCamera(dt);

    const biome = getBiomeAt(this.px, this.pz, this.inCave, this.inSubway);
    const inCombat = this.npcs.some((n) => !n.dead && (n.role === 'criminal' || n.role === 'boss') && Math.hypot(n.x - this.px, n.z - this.pz) < 22);
    const inBoss = this.npcs.some((n) => !n.dead && n.role === 'boss' && n.inCave === this.inCave && Math.hypot(n.x - this.px, n.z - this.pz) < 35);
    const spd = Math.hypot(this.vx, this.vz);
    this.audio.update(dt, biome, this.save.weather, inCombat, this.isSwinging, spd, Boolean(this.activeVehicle), {
      inBoss,
      inStory: this.storyActive,
      inTitle: this.titleMode,
      wantedLevel: this.policeWanted,
      insideInterior: Boolean(this.insideInterior),
    });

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
    if (this.activeJob) {
      this.jobTimer -= dt;
      if (this.jobTimer <= 0) {
        this.showToast(`Job Expired: ${this.activeJob.title}`);
        this.activeJob = null;
        this.jobProgressText = '';
        this.waypoint = null;
      }
    }
    if (this.bossIntroTimer > 0) {
      this.bossIntroTimer -= dt;
      if (this.bossIntroTimer <= 0) this.bossIntroBanner = null;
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
    this.save.timeOfDay = (this.save.timeOfDay + dt / 18) % 24;
    const h = this.save.timeOfDay;
    const sunAngle = ((h - 6) / 24) * Math.PI * 2;
    const sunY = Math.sin(sunAngle);
    const dayFactor = THREE.MathUtils.clamp((sunY + 0.25) / 0.9, 0, 1);

    const fog = this.scene.fog as THREE.Fog;
    const vd = this.gfx.viewDistance;

    if (this.inCave || this.inSubway) {
      _colorA.setHex(this.inSubway ? 0x0f172a : 0x090617);
      this.scene.background = _colorA;
      fog.color.copy(_colorA);
      fog.near = 20;
      fog.far = 135;
      this.sunLight.intensity = 0.45;
      this.hemiLight.intensity = 0.65;
      this.rainPoints.visible = false;
      this.snowPoints.visible = false;
      return;
    }

    if (this.underwater) {
      _colorA.setHex(0x064e63);
      this.scene.background = _colorA;
      fog.color.copy(_colorA);
      fog.near = 6;
      fog.far = 55;
      return;
    }

    const daySky = 0x5ea9fa;
    const duskSky = 0xfb923c;
    const nightSky = 0x0b132b;
    const isTwilight = Math.abs(sunY) < 0.24;

    if (isTwilight) {
      _colorA.setHex(nightSky).lerp(_colorB.setHex(duskSky), dayFactor);
    } else {
      _colorA.setHex(nightSky).lerp(_colorB.setHex(daySky), dayFactor);
    }

    const rainy = this.save.weather === 'rain' || this.save.weather === 'storm';
    const snowy = this.save.weather === 'snow';
    const foggy = this.save.weather === 'fog';

    if (rainy) {
      _colorA.lerp(_colorB.setHex(0x334155), 0.5);
    } else if (snowy) {
      _colorA.lerp(_colorB.setHex(0xdbeafe), 0.42);
    } else if (foggy) {
      _colorA.lerp(_colorB.setHex(0xcbd5e1), 0.58);
    } else if (this.save.weather === 'clouds') {
      _colorA.lerp(_colorB.setHex(0x94a3b8), 0.28);
    }

    // Periodic lightning flash in Storm
    let lightningFlash = 0;
    if (this.save.weather === 'storm') {
      this.lightningTimer -= dt;
      if (this.lightningTimer <= 0) {
        this.lightningTimer = 7 + Math.random() * 9;
        lightningFlash = 1.4;
        this.audio.playThunder();
      }
    }

    this.scene.background = _colorA;
    fog.color.copy(_colorA);
    if (this.save.weather === 'storm') {
      fog.near = vd * 0.22;
      fog.far = vd * 0.78;
    } else if (foggy) {
      fog.near = vd * 0.14;
      fog.far = vd * 0.58;
    } else if (this.save.weather === 'rain' || snowy) {
      fog.near = vd * 0.28;
      fog.far = vd * 0.86;
    } else {
      fog.near = vd * 0.45;
      fog.far = vd * 1.08;
    }

    this.sunLight.position.set(Math.cos(sunAngle) * 110, Math.max(-20, sunY * 120), 65);
    this.sunLight.intensity = 0.28 + dayFactor * 1.38 + lightningFlash;
    this.hemiLight.intensity = 0.36 + dayFactor * 0.62;

    const nightGlow = 1 - dayFactor;
    this.buildingMat.emissiveIntensity = 0.06 + nightGlow * 0.8;
    for (const bulb of this.lampBulbs) {
      (bulb.material as THREE.MeshStandardMaterial).emissiveIntensity = nightGlow > 0.45 ? 0.95 : 0.12;
    }
    for (const bb of this.billboardMats) {
      bb.emissiveIntensity = 0.45 + nightGlow * 0.55;
    }
    for (const lm of this.lanternMats) {
      lm.emissiveIntensity = 0.55 + nightGlow * 0.55;
    }

    this.textures.waterRipple.offset.x = (this.textures.waterRipple.offset.x + dt * 0.03) % 1;
    this.textures.waterRipple.offset.y = (this.textures.waterRipple.offset.y + dt * 0.02) % 1;

    const showRain = rainy && this.gfx.effectsQuality !== 'minimal' && !this.insideInterior;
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

    const showSnow = snowy && !this.insideInterior;
    this.snowPoints.visible = showSnow;
    if (showSnow) {
      this.snowPoints.position.set(this.px, 0, this.pz);
      const attr = this.snowPoints.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < attr.count; i++) {
        let sy = attr.getY(i) - dt * 6.5;
        let sx = attr.getX(i) + Math.sin(this.animTime * 1.4 + i) * dt * 1.6;
        if (sy < 0) {
          sy = 40;
          sx = (Math.random() - 0.5) * 95;
        }
        attr.setY(i, sy);
        attr.setX(i, sx);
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
    const dirX = -sinCam * inY + cosCam * inX;
    const dirZ = -cosCam * inY - sinCam * inX;
    const dirLen = Math.hypot(dirX, dirZ);
    const moveX = dirLen > 0.01 ? dirX / dirLen : 0;
    const moveZ = dirLen > 0.01 ? dirZ / dirLen : 0;
    if (dirLen > 0.05) {
      this.lastMoveInputX = moveX;
      this.lastMoveInputZ = moveZ;
    }

    let yawTurnRate = 0;
    if (dirLen > 0.08 && this.dodgeTimer <= 0) {
      const targetYaw = Math.atan2(moveX, moveZ);
      let diff = targetYaw - this.playerYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      yawTurnRate = diff;
      this.playerYaw += diff * (1 - Math.exp(-14 * dt));
    }

    const groundY = this.insideInterior ? 0 : this.surfaceFloorAt(this.px, this.pz, this.inCave);
    const inWater = !this.insideInterior && !this.inCave && groundHeightAt(this.px, this.pz, false) < WATER_LEVEL - 0.5 && this.py <= WATER_LEVEL + 0.2;
    this.swimming = inWater;
    this.underwater = inWater && this.py < WATER_LEVEL - 1.2;

    if (this.isSwinging) {
      this.swingTime += dt;
      const toPlayerX = this.px - this.swingAnchor.x;
      const toPlayerY = this.py - this.swingAnchor.y;
      const toPlayerZ = this.pz - this.swingAnchor.z;
      const dist = Math.max(0.5, Math.hypot(toPlayerX, toPlayerY, toPlayerZ));
      const nx = toPlayerX / dist;
      const ny = toPlayerY / dist;
      const nz = toPlayerZ / dist;

      const swingBoost = (30 + this.save.upgrades.swingMastery * 3.5) * suit.swingBonus;
      this.vx += moveX * swingBoost * dt;
      this.vz += moveZ * swingBoost * dt;
      this.vy -= 21 * dt;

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

      // Face along swing velocity vector when moving fast
      const hSpd = Math.hypot(this.vx, this.vz);
      if (hSpd > 2.2) {
        const velYaw = Math.atan2(this.vx, this.vz);
        let diff = velYaw - this.playerYaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        this.playerYaw += diff * (1 - Math.exp(-8 * dt));
      }

      this.save.stats.distanceSwung += hSpd * dt;

      if (this.py <= groundY + 0.4) {
        this.isSwinging = false;
        this.swingStrand.endSwing();
      }
    } else {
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
        const dive = this.keys['KeyC'] ? -8 : 0;
        const targetVy = dive !== 0 ? dive : (WATER_LEVEL - 0.85 - this.py) * 3.5;
        this.vy = THREE.MathUtils.damp(this.vy, targetVy, 6, dt);
      } else {
        this.vy -= 26 * dt;
      }
    }

    this.prevVy = this.vy;
    this.px += this.vx * dt;
    this.py += this.vy * dt;
    this.pz += this.vz * dt;

    const limit = this.insideInterior
      ? 12.5
      : this.inSubway
        ? 44
        : this.inCave
          ? 145
          : WORLD_HALF_SIZE - 12;
    this.px = THREE.MathUtils.clamp(this.px, -limit, limit);
    this.pz = THREE.MathUtils.clamp(this.pz, -(this.inSubway ? 20 : limit), this.inSubway ? 22 : limit);

    this.wallRunning = false;
    let floorY = this.insideInterior || this.inSubway ? 0 : this.surfaceFloorAt(this.px, this.pz, this.inCave);

    if (!this.inCave && !this.inSubway && !this.insideInterior) {
      if (this.px > 117 && this.px < 233 && Math.abs(this.pz - 85) < 6.2 && this.py >= 4.0) {
        floorY = Math.max(floorY, 4.9);
      }

      for (const b of this.buildings) {
        const halfW = b.w * 0.5 + 0.55;
        const halfD = b.d * 0.5 + 0.55;
        const dx = this.px - b.x;
        const dz = this.pz - b.z;
        if (Math.abs(dx) < halfW && Math.abs(dz) < halfD) {
          const roofY = b.baseY + b.h + 0.52;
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
            if (inputMag > 0.25 && !this.isSwinging) {
              this.wallRunning = true;
              this.vy = 8.2;
              this.jumpsUsed = 1;
            }
          }
        }
      }
    }

    if (this.py <= floorY) {
      if (!this.wasGrounded && this.prevVy < -11 && !this.swimming) {
        this.heroAnimator.playOneShot('land', { fadeIn: 0.05 });
        this.audio.playLand(this.prevVy < -19);
        this.spawnBurst(this.px, floorY + 0.15, this.pz, 0xcbd5e1, 4);
      }
      this.py = floorY;
      this.vy = 0;
      this.grounded = true;
      this.jumpsUsed = 0;
    } else {
      this.grounded = false;
    }
    this.wasGrounded = this.grounded;

    // Surface-aware footsteps
    const moveSpdH = Math.hypot(this.vx, this.vz);
    if (this.grounded && moveSpdH > 1.2 && !this.swimming) {
      this.footstepAccum += moveSpdH * dt;
      if (this.footstepAccum >= 2.65) {
        this.footstepAccum = 0;
        const bId = getBiomeAt(this.px, this.pz, this.inCave, this.inSubway);
        const surf: SurfaceType =
          this.inCave
            ? 'cave'
            : this.inSubway || bId === 'industrial' || bId === 'waterfront'
              ? 'metal'
              : bId === 'park' || bId === 'jungle' || bId === 'forest'
                ? 'grass'
                : 'concrete';
        this.audio.playFootstep(surf);
      }
    } else if (this.swimming && moveSpdH > 1.5) {
      this.footstepAccum += moveSpdH * dt;
      if (this.footstepAccum >= 3.2) {
        this.footstepAccum = 0;
        this.audio.playFootstep('water');
      }
    }

    // Position Hero Root & Contact Shadow
    this.heroRig.root.position.set(this.px, this.py, this.pz);
    this.heroRig.root.rotation.y = this.playerYaw;
    this.heroRig.contactShadow.position.y = Math.max(0.03, floorY - this.py + 0.03);
    this.heroRig.contactShadow.visible =
      this.gfx.shadowQuality !== 'off' && !this.swimming && this.py - floorY < 16;

    // Drive Skinned Skeletal Animation State Machine
    const speedH = Math.hypot(this.vx, this.vz);
    if (this.isSwinging) {
      this.heroAnimator.setBaseState(this.swingTime < 0.2 ? 'swing_reach' : 'swing_hang', 1.0, 0.14);
      this.heroRig.skinnedMesh.rotation.x = THREE.MathUtils.clamp(-this.vy * 0.018, -0.28, 0.3);
    } else {
      this.heroRig.skinnedMesh.rotation.x = THREE.MathUtils.damp(this.heroRig.skinnedMesh.rotation.x, 0, 10, dt);
      if (this.swimming) {
        const diving = this.keys['KeyC'] || this.vy < -2.2;
        this.heroAnimator.setBaseState(diving ? 'dive' : 'swim', THREE.MathUtils.clamp(speedH / 7, 0.75, 1.4), 0.18);
      } else if (!this.grounded) {
        if (this.wallRunning) {
          this.heroAnimator.setBaseState('climb', THREE.MathUtils.clamp(Math.abs(this.vy) / 6, 0.85, 1.5), 0.1);
        } else if (this.vy > 1.2) {
          this.heroAnimator.setBaseState('jump', 1.0, 0.1);
        } else {
          this.heroAnimator.setBaseState('fall', 1.0, 0.14);
        }
      } else if (this.blockHeld) {
        this.heroAnimator.setBaseState('block', 1.0, 0.1);
      } else if (this.isStealth) {
        if (speedH > 0.5) {
          this.heroAnimator.setBaseState('crouch_walk', THREE.MathUtils.clamp(speedH / 4.5, 0.7, 1.45), 0.14);
        } else {
          this.heroAnimator.setBaseState('crouch_idle', 1.0, 0.14);
        }
      } else if (speedH > 10.2) {
        this.heroAnimator.setBaseState('sprint', THREE.MathUtils.clamp(speedH / 12.6, 0.85, 1.4), 0.14);
      } else if (speedH > 4.6) {
        this.heroAnimator.setBaseState('run', THREE.MathUtils.clamp(speedH / 8.5, 0.75, 1.35), 0.14);
      } else if (speedH > 0.55) {
        this.heroAnimator.setBaseState('walk', THREE.MathUtils.clamp(speedH / 3.4, 0.65, 1.35), 0.14);
      } else if (Math.abs(yawTurnRate) > 0.45) {
        this.heroAnimator.setBaseState(yawTurnRate > 0 ? 'turn_left' : 'turn_right', 1.1, 0.1);
      } else {
        this.heroAnimator.setBaseState('idle', 1.0, 0.18);
      }
    }

    this.heroAnimator.update(dt);

    // Sync Web Swing Strand to real animated RightHand bone in world space!
    this.getHeroHandWorldPos(_handWorld);
    this.swingStrand.update(dt, _handWorld, this.swingAnchor, this.animTime);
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
      const minY = this.surfaceFloorAt(v.x, v.z, false) + 0.5;
      v.y = THREE.MathUtils.clamp(v.y, minY, 68);
      const rotor = v.mesh.getObjectByName('mainRotor');
      const tail = v.mesh.getObjectByName('tailRotor');
      if (rotor) rotor.rotation.y += dt * 22;
      if (tail) tail.rotation.x += dt * 26;
    } else if (v.type === 'boat') {
      const gh = groundHeightAt(v.x, v.z);
      if (gh > WATER_LEVEL + 0.2) {
        v.x -= Math.sin(v.yaw) * v.speed * dt * 1.2;
        v.z -= Math.cos(v.yaw) * v.speed * dt * 1.2;
        v.speed *= 0.4;
      }
      v.y = WATER_LEVEL + Math.sin(this.animTime * 4) * 0.12;
    } else {
      v.y = this.surfaceFloorAt(v.x, v.z, false);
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

  private updateTraffic(dt: number): void {
    if (this.inCave || this.inSubway || this.insideInterior) return;

    this.roadblockGroup.visible = this.policeWanted >= 2;
    if (this.policeChopper) {
      this.policeChopper.visible = this.policeWanted >= 3;
      if (this.policeChopper.visible) {
        this.chopperAngle += dt * 0.75;
        const hx = this.px + Math.cos(this.chopperAngle) * 28;
        const hz = this.pz + Math.sin(this.chopperAngle) * 28;
        this.policeChopper.position.set(hx, 30, hz);
        this.policeChopper.rotation.y = Math.atan2(this.px - hx, this.pz - hz);
        const rMain = this.policeChopper.getObjectByName('mainRotor');
        if (rMain) rMain.rotation.y += dt * 24;
      }
    }

    for (const car of this.trafficCars) {
      const spdBoost = car.isPolice && this.policeWanted > 0 ? 1.45 : 1.0;
      car.pos += car.dir * car.speed * spdBoost * dt;
      if (car.pos > 125) car.pos = -125;
      if (car.pos < -125) car.pos = 125;

      if (car.axis === 'x') {
        car.x = car.pos;
        car.z = car.laneCoord;
      } else {
        car.x = car.laneCoord;
        car.z = car.pos;
      }
      car.mesh.position.set(car.x, 0.08, car.z);
      car.mesh.visible = Math.hypot(car.x - this.px, car.z - this.pz) < this.gfx.viewDistance * 0.85;

      if (car.sirenBar) {
        const flash = (car.isPolice && (this.policeWanted > 0 || Boolean(this.activeCrime)))
          ? Math.floor(this.animTime * 8) % 2 === 0
            ? 0xef4444
            : 0x38bdf8
          : 0x0ea5e9;
        (car.sirenBar.material as THREE.MeshBasicMaterial).color.setHex(flash);
      }

      if (!this.activeVehicle && car.mesh.visible && this.py < 2.2) {
        const dist = Math.hypot(car.x - this.px, car.z - this.pz);
        if (dist < 2.4) {
          const nx = (this.px - car.x) / Math.max(0.2, dist);
          const nz = (this.pz - car.z) / Math.max(0.2, dist);
          this.px = car.x + nx * 2.5;
          this.pz = car.z + nz * 2.5;
          this.vx += nx * 8;
          this.vz += nz * 8;
        }
      }
    }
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

  private updateGrabbedProp(dt: number): void {
    if (this.grabbedProp) {
      this.grabbedProp.x = this.px + Math.sin(this.playerYaw) * 1.8;
      this.grabbedProp.y = this.py + 1.5;
      this.grabbedProp.z = this.pz + Math.cos(this.playerYaw) * 1.8;
      this.grabbedProp.mesh.position.set(this.grabbedProp.x, this.grabbedProp.y, this.grabbedProp.z);
    }
    for (const p of this.props) {
      if (!p.thrown) continue;
      p.vy -= 22 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.mesh.position.set(p.x, p.y, p.z);
      const gy = this.surfaceFloorAt(p.x, p.z, false);
      let detonated = p.y <= gy + 0.5;
      for (const npc of this.npcs) {
        if (!npc.dead && Math.hypot(npc.x - p.x, npc.z - p.z) < 2.5) {
          this.damageNpc(npc, p.isExplosive ? 75 : 45, true);
          detonated = true;
        }
      }
      if (detonated) {
        p.thrown = false;
        if (p.isExplosive) {
          this.webEffects.spawnShockwave(p.x, gy + 0.3, p.z, 0xf97316, 7.5);
          this.audio.playWebBoom();
        }
        this.spawnBurst(p.x, p.y + 0.5, p.z, p.isExplosive ? 0xf97316 : 0xfde68a, 10);
        p.y = gy + 0.55;
        p.mesh.position.y = p.y;
      }
    }
  }

  private updateWebStrandsAndProjectiles(dt: number): void {
    this.webEffects.update(dt, (s: ShotStrand) => {
      if (s.kind === 'enemy_bolt') {
        if (Math.hypot(s.tip.x - this.px, s.tip.z - this.pz) < 1.5 && Math.abs(s.tip.y - (this.py + 1)) < 1.6) {
          this.damagePlayer(12);
          return true;
        }
        return false;
      }

      if (s.kind === 'web_pull') return false;

      for (const npc of this.npcs) {
        if (npc.dead || npc.inCave !== this.inCave) continue;
        if (Math.hypot(npc.x - s.tip.x, npc.z - s.tip.z) < 2.1 && Math.abs(npc.y + 1.0 - s.tip.y) < 2.0) {
          npc.stunTimer = Math.max(npc.stunTimer, s.kind === 'web_bullet' ? 2.6 : 1.7);
          this.damageNpc(npc, s.kind === 'web_bullet' ? 22 : 16, false);
          this.webEffects.spawnShockwave(npc.x, npc.y + 0.9, npc.z, 0xe0f2fe, 2.2);

          if (s.chainsLeft > 0) {
            s.chainsLeft -= 1;
            const next = this.npcs.find(
              (o) =>
                o !== npc &&
                !o.dead &&
                o.inCave === this.inCave &&
                (o.role === 'criminal' || o.role === 'boss') &&
                Math.hypot(o.x - npc.x, o.z - npc.z) < 14,
            );
            if (next) {
              s.origin.copy(s.tip);
              const dx = next.x - s.tip.x;
              const dy = next.y + 1.1 - s.tip.y;
              const dz = next.z - s.tip.z;
              const d = Math.max(0.1, Math.hypot(dx, dy, dz));
              s.vel.set((dx / d) * 46, (dy / d) * 46, (dz / d) * 46);
              return false;
            }
          }
          return true;
        }
      }
      return false;
    });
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

  private resolveBuildingPushOut(npc: NpcEntity): void {
    if (npc.inCave) return;
    for (const b of this.buildings) {
      const halfW = b.w * 0.5 + 0.75;
      const halfD = b.d * 0.5 + 0.75;
      const dx = npc.x - b.x;
      const dz = npc.z - b.z;
      if (Math.abs(dx) < halfW && Math.abs(dz) < halfD) {
        const penX = halfW - Math.abs(dx);
        const penZ = halfD - Math.abs(dz);
        if (penX < penZ) {
          npc.x += dx > 0 ? penX : -penX;
        } else {
          npc.z += dz > 0 ? penZ : -penZ;
        }
        npc.yaw += Math.PI * 0.55;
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
        !this.inSubway &&
        !this.insideInterior &&
        dist < this.gfx.viewDistance * 0.75 &&
        (i < npcCap || npc.isMissionTarget || npc.isCrimeTarget || npc.role === 'boss' || npc.companionId === this.save.activeCompanionId);
      npc.rig.root.visible = visible;
      if (!visible) continue;

      if (dist < 42 || (this.frameCounter + i) % 2 === 0) {
        npc.animator.update(dist < 42 ? dt : dt * 2);
      }

      if (npc.bindRing) {
        npc.bindRing.visible = npc.stunTimer > 0;
        if (npc.stunTimer > 0) npc.bindRing.rotation.z += dt * 4;
      }

      if (npc.stunTimer > 0) {
        npc.stunTimer -= dt;
        npc.animator.setBaseState('crouch_idle', 0.4, 0.15);
        continue;
      }
      if (npc.staggerTimer > 0) {
        npc.staggerTimer -= dt;
        npc.x += npc.vx * dt;
        npc.z += npc.vz * dt;
        npc.vx *= 0.88;
        npc.vz *= 0.88;
        this.resolveBuildingPushOut(npc);
        npc.y = this.surfaceFloorAt(npc.x, npc.z, npc.inCave);
        npc.rig.root.position.set(npc.x, npc.y, npc.z);
        continue;
      }
      if (npc.knockedDown) {
        npc.knockedDown = false;
        npc.animator.playOneShot('recover', { fadeIn: 0.08 });
        continue;
      }

      if (npc.attackCooldown > 0) npc.attackCooldown -= dt;

      // Active Companion Follow AI
      if (npc.companionId && npc.companionId === this.save.activeCompanionId) {
        if (dist > 5.5) {
          const dx = this.px - npc.x;
          const dz = this.pz - npc.z;
          npc.yaw = Math.atan2(dx, dz);
          const followSpd = dist > 16 ? 11.5 : 5.6;
          npc.x += (dx / dist) * followSpd * dt;
          npc.z += (dz / dist) * followSpd * dt;
          npc.animator.setBaseState(followSpd > 8 ? 'sprint' : 'run', 1.1, 0.15);
        } else {
          npc.yaw = Math.atan2(this.px - npc.x, this.pz - npc.z);
          npc.animator.setBaseState('idle', 1.0, 0.16);
        }
        this.resolveBuildingPushOut(npc);
        npc.y = this.surfaceFloorAt(npc.x, npc.z, npc.inCave);
        npc.rig.root.position.set(npc.x, npc.y, npc.z);
        npc.rig.root.rotation.y = npc.yaw;
        continue;
      }

      // Police pursue active nearby street criminals when hero is not wanted!
      if (npc.role === 'police' && this.policeWanted === 0) {
        const nearbyCrim = this.npcs.find(
          (c) => !c.dead && c.role === 'criminal' && Math.hypot(c.x - npc.x, c.z - npc.z) < 20,
        );
        if (nearbyCrim) {
          const cd = Math.max(0.5, Math.hypot(nearbyCrim.x - npc.x, nearbyCrim.z - npc.z));
          npc.yaw = Math.atan2(nearbyCrim.x - npc.x, nearbyCrim.z - npc.z);
          if (cd > 2.4) {
            npc.x += ((nearbyCrim.x - npc.x) / cd) * 5.2 * dt;
            npc.z += ((nearbyCrim.z - npc.z) / cd) * 5.2 * dt;
            npc.animator.setBaseState('run', 1.0, 0.16);
          } else if (npc.attackCooldown <= 0) {
            npc.attackCooldown = 1.6;
            npc.animator.playOneShot('punch_right', {
              fadeIn: 0.08,
              hitNormalizedTime: 0.45,
              onHit: () => {
                if (!nearbyCrim.dead) this.damageNpc(nearbyCrim, 14, false);
              },
            });
          }
          this.resolveBuildingPushOut(npc);
          npc.y = this.surfaceFloorAt(npc.x, npc.z, npc.inCave);
          npc.rig.root.position.set(npc.x, npc.y, npc.z);
          npc.rig.root.rotation.y = npc.yaw;
          continue;
        }
      }

      const isHostile =
        npc.role === 'criminal' ||
        npc.role === 'boss' ||
        (npc.role === 'police' && this.policeWanted > 0);

      if (isHostile && dist < 28) {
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

          const baseMoveSpd =
            npc.role === 'boss'
              ? npc.phase === 2
                ? npc.bossId === 'sand_viper'
                  ? 9.4
                  : 7.8
                : 5.8
              : npc.enemyClass === 'fast_enemy'
                ? 7.2
                : npc.enemyClass === 'heavy_enemy'
                  ? 3.7
                  : npc.enemyClass === 'elite_enemy'
                    ? 6.3
                    : 4.9;

          const preferRanged =
            (npc.enemyClass === 'armed_enemy' || npc.enemyClass === 'elite_enemy') &&
            dist > 7.5 &&
            dist < 23;

          if (!preferRanged && dist > 2.6) {
            npc.x += (dx / dist) * baseMoveSpd * dt;
            npc.z += (dz / dist) * baseMoveSpd * dt;
            npc.animator.setBaseState(
              baseMoveSpd > 6 ? 'sprint' : 'run',
              THREE.MathUtils.clamp(baseMoveSpd / 6.5, 0.75, 1.35),
              0.16,
            );
          } else {
            npc.animator.setBaseState('idle', 1.0, 0.14);
            if (preferRanged && npc.attackCooldown <= 0 && !npc.animator.isPlayingOneShot) {
              npc.attackCooldown = npc.enemyClass === 'elite_enemy' ? 1.5 : 2.1;
              npc.animator.playOneShot('web_shoot', {
                fadeIn: 0.06,
                hitNormalizedTime: 0.35,
                onHit: () => {
                  _v1.set(npc.x, npc.y + 1.4, npc.z);
                  _v2.set((dx / dist) * 24, 0, (dz / dist) * 24);
                  this.webEffects.spawnShot('enemy_bolt', _v1, _v2, 0);
                },
              });
            } else if (dist <= 3.0 && npc.attackCooldown <= 0 && !npc.animator.isPlayingOneShot) {
              npc.attackCooldown =
                npc.role === 'boss'
                  ? npc.phase === 2
                    ? 0.9
                    : 1.3
                  : npc.enemyClass === 'fast_enemy'
                    ? 1.05
                    : 1.55;
              const dmg =
                npc.role === 'boss'
                  ? npc.phase === 2
                    ? 19
                    : 13
                  : npc.enemyClass === 'heavy_enemy'
                    ? 15
                    : 8;
              const atkClip =
                npc.role === 'boss' || npc.enemyClass === 'heavy_enemy'
                  ? 'punch_heavy'
                  : Math.random() > 0.45
                    ? 'punch_right'
                    : 'kick';
              npc.animator.playOneShot(atkClip, {
                fadeIn: 0.08,
                hitNormalizedTime: 0.48,
                onHit: () => {
                  if (!npc.dead && Math.hypot(this.px - npc.x, this.pz - npc.z) < 3.6 && Math.abs(this.py - npc.y) < 3.0) {
                    this.damagePlayer(dmg);
                  }
                },
              });
            }
          }

          if (npc.role === 'boss' && dist > 6 && npc.attackCooldown <= 0) {
            npc.attackCooldown = npc.phase === 2 ? 1.25 : 2.0;
            npc.animator.playOneShot('web_shoot', {
              fadeIn: 0.08,
              hitNormalizedTime: 0.35,
              onHit: () => {
                _v1.set(npc.x, npc.y + 2.1, npc.z);
                _v2.set((dx / dist) * 26, 0, (dz / dist) * 26);
                this.webEffects.spawnShot('enemy_bolt', _v1, _v2, 0);
                if (npc.phase === 2 && npc.bossId === 'volt_maw') {
                  // Spread bolts in Phase 2
                  _v2.set((dx / dist) * 22 + 5, 0, (dz / dist) * 22 - 5);
                  this.webEffects.spawnShot('enemy_bolt', _v1, _v2, 0);
                }
              },
            });
          }
        } else {
          npc.yaw += dt * 0.45;
          npc.animator.setBaseState('npc_look', 0.9, 0.2);
        }
      } else {
        const fleeing =
          npc.role === 'civilian' &&
          !npc.companionId &&
          this.npcs.some((o) => !o.dead && (o.role === 'criminal' || o.role === 'boss') && Math.hypot(o.x - npc.x, o.z - npc.z) < 12);

        if (fleeing) {
          const threat = this.npcs.find((o) => !o.dead && (o.role === 'criminal' || o.role === 'boss') && Math.hypot(o.x - npc.x, o.z - npc.z) < 12)!;
          npc.yaw = Math.atan2(npc.x - threat.x, npc.z - threat.z);
          npc.x += Math.sin(npc.yaw) * 6.4 * dt;
          npc.z += Math.cos(npc.yaw) * 6.4 * dt;
          npc.animator.setBaseState('npc_panic', 1.1, 0.14);
        } else {
          npc.behaviorTimer -= dt;
          if (npc.behaviorTimer <= 0) {
            if (npc.behaviorMode !== 'patrol') {
              npc.behaviorMode = 'patrol';
              npc.behaviorTimer = 3.5 + Math.random() * 4;
            } else {
              const nearParkBench = npc.role === 'civilian' && npc.x > 16 && npc.x < 44 && npc.z > 20 && npc.z < 40;
              const partner = npc.role === 'civilian' && this.npcs.find((o) => o !== npc && !o.dead && o.role === 'civilian' && Math.hypot(o.x - npc.x, o.z - npc.z) < 3.6);
              if (partner) {
                npc.behaviorMode = 'talk';
                npc.yaw = Math.atan2(partner.x - npc.x, partner.z - npc.z);
                npc.behaviorTimer = 2.8;
              } else if (nearParkBench && Math.random() < 0.4) {
                npc.behaviorMode = 'sit';
                npc.behaviorTimer = 4.0;
              } else {
                npc.behaviorMode = 'look';
                npc.behaviorTimer = 2.2;
              }
            }
          }

          if (npc.behaviorMode === 'patrol') {
            const spd = npc.role === 'police' ? 2.6 : 2.1;
            if (Math.hypot(npc.x - npc.homeX, npc.z - npc.homeZ) > 22) {
              npc.yaw = Math.atan2(npc.homeX - npc.x, npc.homeZ - npc.z);
            } else if (Math.random() < 0.015) {
              npc.yaw += (Math.random() - 0.5) * 1.4;
            }
            npc.x += Math.sin(npc.yaw) * spd * dt;
            npc.z += Math.cos(npc.yaw) * spd * dt;
            npc.animator.setBaseState('walk', spd / 2.2, 0.2);
          } else if (npc.behaviorMode === 'talk') {
            npc.animator.setBaseState('npc_talk', 1.0, 0.22);
          } else if (npc.behaviorMode === 'sit') {
            npc.animator.setBaseState('npc_sit', 1.0, 0.22);
          } else {
            npc.animator.setBaseState('npc_look', 1.0, 0.22);
          }
        }
      }

      this.resolveBuildingPushOut(npc);
      npc.y = this.surfaceFloorAt(npc.x, npc.z, npc.inCave);
      npc.rig.root.position.set(npc.x, npc.y, npc.z);
      npc.rig.root.rotation.y = npc.yaw;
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
    if (!this.blockHeld && !this.isSwinging) {
      this.heroAnimator.playOneShot('hit_react', { fadeIn: 0.05 });
    }
    this.audio.playMeleeHit(false);
    if (this.health <= 0) {
      this.health = this.maxHealth;
      this.isSwinging = false;
      this.swingStrand.endSwing();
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
      const inCaveCritter = c.kind === 'fish' && Boolean(c.inCave);
      const allowed = i < cap && inCaveCritter === this.inCave && !this.insideInterior;

      if (c.kind === 'bird') {
        c.rig.root.visible = allowed;
        if (!allowed) continue;

        c.stateTimer -= dt;
        if (c.state === 'fly') {
          c.phase += dt * c.speed;
          c.x = c.baseX + Math.cos(c.phase) * c.radius;
          c.z = c.baseZ + Math.sin(c.phase) * c.radius;
          c.y = c.baseY + Math.sin(c.phase * 2) * 1.4;
          c.rig.root.rotation.y = -c.phase;
          c.animator.setState('bird_fly', 1.1);
          if (c.stateTimer <= 0) {
            c.state = 'land';
            c.stateTimer = 1.4;
          }
        } else if (c.state === 'land') {
          const groundTarget = this.surfaceFloorAt(c.x, c.z, false);
          c.y = THREE.MathUtils.damp(c.y, groundTarget, 2.8, dt);
          c.animator.setState('bird_land', 1.0);
          if (c.stateTimer <= 0 || Math.abs(c.y - groundTarget) < 0.25) {
            c.y = groundTarget;
            c.state = 'perch';
            c.stateTimer = 3.5 + (i % 3);
          }
        } else if (c.state === 'perch') {
          c.y = this.surfaceFloorAt(c.x, c.z, false);
          c.animator.setState(i % 2 === 0 ? 'bird_perch' : 'bird_idle', 1.0);
          if (c.stateTimer <= 0 || Math.hypot(c.x - this.px, c.z - this.pz) < 7) {
            c.state = 'takeoff';
            c.stateTimer = 0.7;
          }
        } else {
          c.y += dt * 10;
          c.animator.setState('bird_takeoff', 1.2);
          if (c.stateTimer <= 0) {
            c.state = 'fly';
            c.stateTimer = 7 + (i % 4) * 2;
          }
        }
        c.rig.root.position.set(c.x, c.y, c.z);
        c.animator.update(dt);
      } else if (c.kind === 'fish') {
        c.mesh.visible = allowed;
        if (!allowed) continue;
        c.phase += dt * c.speed;
        let x = c.baseX + Math.cos(c.phase) * c.radius;
        let z = c.baseZ + Math.sin(c.phase) * c.radius;
        const distPlayer = Math.hypot(x - this.px, z - this.pz);
        if (distPlayer < 8) {
          x += ((x - this.px) / Math.max(0.5, distPlayer)) * 3.5;
          z += ((z - this.pz) / Math.max(0.5, distPlayer)) * 3.5;
        }
        c.mesh.position.set(x, c.baseY + Math.sin(c.phase * 3) * 0.3, z);
        c.mesh.rotation.y = -c.phase;
      } else {
        // Street Dogs & Wildlife: strictly grounded at surfaceFloorAt + full skeletal state machine
        c.rig.root.visible = allowed;
        if (!allowed) continue;

        const distHero = Math.hypot(c.x - this.px, c.z - this.pz);
        if (distHero < 5.5 && c.mode !== 'react' && c.mode !== 'run') {
          c.mode = distHero < 3.2 ? 'run' : 'react';
          c.modeTimer = 1.8;
          c.yaw = Math.atan2(c.x - this.px, c.z - this.pz);
        } else {
          c.modeTimer -= dt;
          if (c.modeTimer <= 0) {
            const roll = (i + Math.floor(this.animTime)) % 4;
            c.mode = roll === 0 ? 'walk' : roll === 1 ? 'eat' : roll === 2 ? 'rest' : 'idle';
            c.modeTimer = 2.5 + Math.random() * 2.5;
            if (Math.hypot(c.x - c.homeX, c.z - c.homeZ) > 14) {
              c.yaw = Math.atan2(c.homeX - c.x, c.homeZ - c.z);
            } else {
              c.yaw += (Math.random() - 0.5) * 1.6;
            }
          }
        }

        if (c.mode === 'walk' || c.mode === 'run') {
          const spd = c.mode === 'run' ? 6.2 : 2.0;
          c.x += Math.sin(c.yaw) * spd * dt;
          c.z += Math.cos(c.yaw) * spd * dt;
          c.animator.setState(c.mode === 'run' ? 'animal_run' : 'animal_walk', c.mode === 'run' ? 1.25 : 1.0);
        } else if (c.mode === 'eat') {
          c.animator.setState('animal_eat', 1.0);
        } else if (c.mode === 'rest') {
          c.animator.setState('animal_rest', 1.0);
        } else if (c.mode === 'react') {
          c.animator.setState('animal_react', 1.1);
        } else {
          c.animator.setState('animal_idle', 1.0);
        }

        const ground = this.surfaceFloorAt(c.x, c.z, false);
        c.rig.root.position.set(c.x, ground, c.z);
        c.rig.root.rotation.y = c.yaw;
        c.animator.update(dt);
      }
    }
  }

  private updateCollectiblesAndPortals(dt: number): void {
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

    for (const p of this.cavePortals) {
      p.mesh.rotation.z += dt * 1.5;
      if (p.inCaveTarget === !this.inCave && !this.insideInterior && !this.activeVehicle) {
        if (Math.hypot(p.x - this.px, p.z - this.pz) < 3.5) {
          this.inCave = p.inCaveTarget;
          this.worldGroup.visible = !this.inCave;
          this.caveGroup.visible = this.inCave;
          this.px = p.targetX;
          this.pz = p.targetZ;
          this.py = this.surfaceFloorAt(this.px, this.pz, this.inCave) + 1.5;
          this.isSwinging = false;
          this.swingStrand.endSwing();
          this.showToast(this.inCave ? 'Entered Abyssal Caves' : 'Returned to Surface');
          break;
        }
      }
    }

    if (this.waypoint && !this.insideInterior && !this.inSubway) {
      const wy = this.surfaceFloorAt(this.waypoint.x, this.waypoint.z, this.inCave);
      this.waypointBeacon.position.set(this.waypoint.x, wy + 30, this.waypoint.z);
      this.waypointBeacon.visible = true;
    } else {
      this.waypointBeacon.visible = false;
    }
    this.checkMissionCompletion();
    if (this.activeJob && !this.inCave && !this.inSubway && !this.insideInterior) {
      const distJob = Math.hypot(this.px - this.activeJob.targetX, this.pz - this.activeJob.targetZ);
      if (this.activeJob.kind !== 'photo' && distJob < 10) {
        this.completeActiveJob();
      }
    }
  }

  private updateCamera(dt: number): void {
    const distBack = this.photoMode
      ? this.photoZoom
      : this.activeVehicle
        ? this.activeVehicle.type === 'helicopter'
          ? 14
          : 10
        : this.isSwinging
          ? 9.6
          : 7.4;

    const focusX = this.photoMode ? this.px + this.photoOffset.x : this.px;
    const focusY = this.photoMode ? this.py + this.photoOffset.y : this.py + 1.55;
    const focusZ = this.photoMode ? this.pz + this.photoOffset.z : this.pz;

    const targetX = focusX + Math.sin(this.camYaw) * Math.cos(this.camPitch) * distBack;
    const targetZ = focusZ + Math.cos(this.camYaw) * Math.cos(this.camPitch) * distBack;
    let targetY = focusY + 0.7 + Math.sin(this.camPitch) * distBack;

    const camGround = this.insideInterior ? 0.5 : groundHeightAt(targetX, targetZ, this.inCave) + 0.85;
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
    const nearShop = !this.inCave && !this.inSubway && !this.insideInterior
      ? SHOPS.find((s) => Math.hypot(s.x - this.px, s.z - this.pz) < 8) || null
      : null;
    const nearSafe = !this.inCave && !this.inSubway && !this.insideInterior
      ? SAFE_HOUSES.find((s) => Math.hypot(s.x - this.px, s.z - this.pz) < 8) || null
      : null;
    const nearDoor = !this.inCave && !this.inSubway && !this.insideInterior
      ? ENTERABLE_BUILDINGS.find((b) => Math.hypot(b.x - this.px, b.z + 5.2 - this.pz) < 4.5)?.name || null
      : null;
    const nearSub = this.inSubway
      ? SUBWAY_STATIONS.find((st) => Math.hypot(st.targetX - this.px, st.targetZ + 3 - this.pz) < 5) || null
      : !this.inCave && !this.insideInterior
        ? SUBWAY_STATIONS.find((st) => Math.hypot(st.x - this.px, st.z - this.pz) < 6) || null
        : null;

    let nearSocialNpc: HudSnapshot['nearbySocialNpc'] = null;
    if (!this.inCave && !this.inSubway && !this.insideInterior) {
      let bestDist = 7.5;
      for (const n of this.npcs) {
        if (n.dead || !n.companionId) continue;
        const d = Math.hypot(n.x - this.px, n.z - this.pz);
        if (d < bestDist) {
          const comp = COMPANIONS.find((c) => c.id === n.companionId);
          if (comp) {
            bestDist = d;
            nearSocialNpc = {
              id: comp.id,
              name: comp.name,
              role: comp.role,
              isCompanion: true,
              relationship: this.save.relationships[comp.id] ?? 15,
              color: comp.color,
            };
          }
        }
      }
    }

    const boss = this.npcs.find((n) => n.role === 'boss' && !n.dead && n.inCave === this.inCave);
    const bossMeta = boss?.bossId ? BOSS_META[boss.bossId] : null;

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
      biome: getBiomeAt(this.px, this.pz, this.inCave, this.inSubway),
      inCave: this.inCave,
      inSubway: this.inSubway,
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
      nearbySubway: nearSub ? { id: nearSub.id, name: nearSub.name } : null,
      nearbySocialNpc: nearSocialNpc,
      insideInterior: this.insideInterior,
      activeMission: this.activeMission,
      missionProgressText: this.missionProgressText,
      missionTimer: Math.max(0, Math.ceil(this.missionTimer)),
      activeJob: this.activeJob,
      jobProgressText: this.jobProgressText,
      jobTimer: Math.max(0, Math.ceil(this.jobTimer)),
      bossName: bossMeta ? bossMeta.name : null,
      bossSubtitle: bossMeta ? bossMeta.subtitle : null,
      bossHealth: boss ? Math.max(0, Math.round(boss.hp)) : 0,
      bossMaxHealth: boss ? boss.maxHp : 1,
      bossPhase: boss ? boss.phase : 1,
      bossIntroBanner: this.bossIntroBanner,
      policeWanted: this.policeWanted,
      policeChopperActive: this.policeWanted >= 3,
      roadblockActive: this.policeWanted >= 2,
      grabbedObjectLabel: this.grabbedProp?.label || null,
      medkits: this.save.medkits,
      foodSnacks: this.save.foodSnacks,
      playerX: this.px,
      playerZ: this.pz,
      playerYaw: this.playerYaw,
      waypoint: this.waypoint,
      activeCrime: this.activeCrime,
      worldEventTitle: this.activeCrime?.title || null,
      toastMessage: this.toastMessage,
      radioStation: this.audio.currentStation,
      activeEmote: this.activeEmote,
      nearbyNpcs: this.npcs
        .filter((n) => !n.dead && n.inCave === this.inCave && !this.inSubway && Math.hypot(n.x - this.px, n.z - this.pz) < 75)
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

    this.heroAnimator.dispose();
    this.npcs.forEach((n) => n.animator.dispose());
    this.swingStrand.dispose();
    this.webEffects.dispose();
    this.assetManager.dispose();
    this.sharedParticleGeo.dispose();
    this.sharedBindGeo.dispose();
    this.textures.dispose();
    this.audio.dispose();
    this.renderer.dispose();
    void _v3;
  }
}
