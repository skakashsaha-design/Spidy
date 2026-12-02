export type BiomeId =
  | 'downtown'
  | 'commercial'
  | 'residential'
  | 'industrial'
  | 'chinatown'
  | 'waterfront'
  | 'park'
  | 'forest'
  | 'subway'
  | 'jungle'
  | 'desert'
  | 'beach'
  | 'ocean'
  | 'island'
  | 'caves';

export type WeatherMode = 'clear' | 'clouds' | 'rain' | 'snow' | 'fog' | 'storm';

export type GraphicsPreset = 'very_low' | 'low' | 'medium';

export type ControlLayoutPreset = 'pro' | 'compact' | 'left_handed';

export type VehicleType = 'bike' | 'motorcycle' | 'car' | 'boat' | 'helicopter';

export type EmoteType = 'wave' | 'celebrate' | 'salute' | 'taunt';

export type EnemyClass =
  | 'street_criminal'
  | 'gang_member'
  | 'armed_enemy'
  | 'fast_enemy'
  | 'heavy_enemy'
  | 'elite_enemy';

export type SuitAccessory = 'none' | 'cape' | 'wings' | 'scarf';

export interface SuitCustomization {
  primaryColor?: number;
  secondaryColor?: number;
  accentColor?: number;
  visorColor?: number;
  accessory: SuitAccessory;
}

export type ShopCategory =
  | 'clothing'
  | 'supermarket'
  | 'restaurant'
  | 'electronics'
  | 'garage'
  | 'equipment'
  | 'general'
  | 'upgrade'
  | 'safehouse';

export type ActionButtonId =
  | 'jump'
  | 'melee'
  | 'swing'
  | 'web_shot'
  | 'web_bullet'
  | 'web_boom'
  | 'stun'
  | 'dodge'
  | 'block'
  | 'special'
  | 'grab'
  | 'stealth';

export interface TouchButtonConfig {
  id: ActionButtonId;
  label: string;
  xPercent: number;
  yPercent: number;
  scale: number;
  visible: boolean;
}

export interface ControlSettings {
  preset: ControlLayoutPreset;
  cameraSensitivity: number;
  buttonScale: number;
  showTouchControls: 'auto' | 'always' | 'off';
  buttons: Record<ActionButtonId, TouchButtonConfig>;
}

export interface GraphicsSettings {
  preset: GraphicsPreset;
  resolutionScale: number;
  targetFps: 20 | 24 | 30 | 40 | 60;
  viewDistance: number;
  shadowQuality: 'off' | 'blob' | 'low';
  textureQuality: 'low' | 'medium';
  npcDensity: number;
  wildlifeDensity: number;
  effectsQuality: 'minimal' | 'balanced';
  autoOptimize: boolean;
}

export interface AudioSettings {
  muted: boolean;
  master: number;
  music: number;
  sfx: number;
  dialogue: number;
  ambient: number;
  musicEnabled: boolean;
  radioEnabled: boolean;
}

export interface SuitDef {
  id: string;
  name: string;
  cost: number;
  primaryColor: number;
  secondaryColor: number;
  accentColor: number;
  visorColor: number;
  speedBonus: number;
  swingBonus: number;
  damageBonus: number;
  stealthBonus: number;
  regenBonus: number;
  swimBonus: number;
  description: string;
}

export interface GadgetDef {
  id: string;
  name: string;
  cost: number;
  cooldown: number;
  description: string;
}

export interface VehicleDef {
  type: VehicleType;
  name: string;
  cost: number;
  maxSpeed: number;
  accel: number;
  handling: number;
  description: string;
}

export interface ShopDef {
  id: string;
  name: string;
  category: ShopCategory;
  x: number;
  z: number;
  color: number;
  district: string;
  keeperName: string;
  description: string;
}

export interface ShopItemDef {
  id: string;
  name: string;
  categories: ShopCategory[];
  price: number;
  sellPrice: number;
  description: string;
  effectKind: 'heal' | 'ammo' | 'special' | 'loot_or_gift';
  effectValue: number;
}

export interface SafeHouseDef {
  id: string;
  name: string;
  x: number;
  z: number;
  cost: number;
  district: string;
}

export interface CollectibleDef {
  id: string;
  kind: 'shard' | 'totem' | 'fossil' | 'pearl' | 'crystal';
  name: string;
  x: number;
  y: number;
  z: number;
  inCave?: boolean;
  rewardMoney: number;
  rewardXp: number;
}

export interface EasterEggDef {
  id: string;
  title: string;
  hint: string;
  x: number;
  y: number;
  z: number;
  inCave?: boolean;
  requiresNight?: boolean;
  underwater?: boolean;
  rewardMoney: number;
  rewardXp: number;
}

export interface DialogueLine {
  speaker: string;
  role: string;
  text: string;
  color?: string;
}

export interface MissionDef {
  id: string;
  title: string;
  type: 'story' | 'side' | 'boss' | 'stealth' | 'boat_rescue' | 'vehicle';
  chapter?: number;
  district: string;
  description: string;
  objectiveText: string;
  targetX: number;
  targetZ: number;
  inCave?: boolean;
  bossId?: 'volt_maw' | 'sand_viper' | 'abyssal_sovereign';
  enemyCount?: number;
  stealthRequired?: boolean;
  timeLimit?: number;
  rewardMoney: number;
  rewardXp: number;
  heroDelta: number;
  villainDelta: number;
  dialogueStart: DialogueLine[];
  dialogueComplete: DialogueLine[];
}

export interface JobDef {
  id: string;
  title: string;
  kind: 'delivery' | 'courier' | 'rescue' | 'photo';
  district: string;
  description: string;
  startX: number;
  startZ: number;
  targetX: number;
  targetZ: number;
  timeLimit: number;
  rewardMoney: number;
  rewardXp: number;
}

export interface CompanionDef {
  id: string;
  name: string;
  role: string;
  color: string;
  accentHex: number;
  homeX: number;
  homeZ: number;
  district: string;
  favoriteItemId: string;
  bio: string;
}

export interface SaveGameData {
  version: number;
  timestamp: number;
  money: number;
  xp: number;
  level: number;
  skillPoints: number;
  points: number;
  heroRep: number;
  villainRep: number;
  storyProgress: number;
  completedMissions: string[];
  completedJobs: string[];
  collectedIds: string[];
  discoveredEasterEggs: string[];
  unlockedSuits: string[];
  equippedSuitId: string;
  suitCustomizations: Record<string, SuitCustomization>;
  unlockedGadgets: string[];
  equippedGadgetId: string;
  ownedVehicles: VehicleType[];
  ownedSafeHouses: string[];
  medkits: number;
  foodSnacks: number;
  itemInventory: Record<string, number>;
  relationships: Record<string, number>;
  activeCompanionId: string | null;
  upgrades: {
    swingMastery: number;
    webCapacity: number;
    combatPower: number;
    armorPlating: number;
    vehicleTuning: number;
  };
  stats: {
    crimesStopped: number;
    distanceSwung: number;
    tricksLanded: number;
    stealthTakedowns: number;
    bossesDefeated: number;
    jobsCompleted: number;
  };
  playerPos: { x: number; y: number; z: number; inCave: boolean };
  health: number;
  maxHealth: number;
  webAmmo: number;
  maxWebAmmo: number;
  specialCharge: number;
  timeOfDay: number;
  weather: WeatherMode;
}

export interface HudSnapshot {
  health: number;
  maxHealth: number;
  webAmmo: number;
  maxWebAmmo: number;
  stamina: number;
  specialCharge: number;
  money: number;
  xp: number;
  xpToNext: number;
  level: number;
  skillPoints: number;
  points: number;
  heroRep: number;
  villainRep: number;
  biome: BiomeId;
  inCave: boolean;
  inSubway: boolean;
  underwater: boolean;
  timeOfDay: number;
  weather: WeatherMode;
  fps: number;
  autoScaled: boolean;
  comboCount: number;
  comboMultiplier: number;
  comboTimer: number;
  trickFeed: string;
  stealthDetection: number;
  isStealth: boolean;
  isSwinging: boolean;
  activeVehicle: VehicleType | null;
  nearbyVehicle: VehicleType | null;
  nearbyShop: ShopDef | null;
  nearbySafeHouse: SafeHouseDef | null;
  nearbyEnterable: string | null;
  nearbySubway: { id: string; name: string } | null;
  nearbySocialNpc: {
    id: string;
    name: string;
    role: string;
    isCompanion: boolean;
    relationship: number;
    color: string;
  } | null;
  insideInterior: string | null;
  activeMission: MissionDef | null;
  missionProgressText: string;
  missionTimer: number;
  activeJob: JobDef | null;
  jobProgressText: string;
  jobTimer: number;
  bossName: string | null;
  bossSubtitle: string | null;
  bossHealth: number;
  bossMaxHealth: number;
  bossPhase: number;
  bossIntroBanner: { name: string; subtitle: string; color: string } | null;
  policeWanted: number;
  policeChopperActive: boolean;
  roadblockActive: boolean;
  grabbedObjectLabel: string | null;
  medkits: number;
  foodSnacks: number;
  playerX: number;
  playerZ: number;
  playerYaw: number;
  waypoint: { x: number; z: number } | null;
  activeCrime: { x: number; z: number; title: string } | null;
  worldEventTitle: string | null;
  toastMessage: string | null;
  radioStation: string;
  activeEmote: EmoteType | null;
  nearbyNpcs: { x: number; z: number; role: string }[];
}
