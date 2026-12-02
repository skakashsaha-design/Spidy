export type BiomeId =
  | 'downtown'
  | 'commercial'
  | 'residential'
  | 'industrial'
  | 'jungle'
  | 'desert'
  | 'beach'
  | 'ocean'
  | 'island'
  | 'caves';

export type WeatherMode = 'clear' | 'clouds' | 'rain' | 'storm';

export type GraphicsPreset = 'very_low' | 'low' | 'medium';

export type VehicleType = 'bike' | 'motorcycle' | 'car' | 'boat' | 'helicopter';

export type ShopCategory =
  | 'suit'
  | 'gadget'
  | 'vehicle'
  | 'general'
  | 'food'
  | 'upgrade'
  | 'safehouse';

export type ActionButtonId =
  | 'melee'
  | 'jump'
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

export type ControlLayoutPreset = 'compact' | 'pro' | 'left_handed';

export interface ButtonConfig {
  id: ActionButtonId;
  label: string;
  keyHint: string;
  xPercent: number; // distance from right edge (or left if left_handed) in %
  yPercent: number; // distance from bottom edge in %
  scale: number;
  visible: boolean;
}

export interface GraphicsSettings {
  preset: GraphicsPreset;
  resolutionScale: number; // 0.5 - 1.0
  targetFps: 20 | 24 | 30 | 40 | 60;
  textureQuality: 'low' | 'medium';
  shadowQuality: 'off' | 'blob' | 'low';
  effectsQuality: 'minimal' | 'normal';
  viewDistance: number; // 110 - 260
  npcDensity: number; // 0 - 1
  trafficDensity: number; // 0 - 1
  wildlifeDensity: number; // 0 - 1
  autoOptimize: boolean;
}

export interface AudioSettings {
  master: number;
  music: number;
  sfx: number;
  dialogue: number;
  ambient: number;
  musicEnabled: boolean;
  radioEnabled: boolean;
}

export type EmoteType = 'wave' | 'celebrate' | 'salute' | 'taunt';

export type RadioStation =
  | 'City Synthwave'
  | 'Jungle Pulse'
  | 'Sunstone Acoustic'
  | 'Coral Horizon'
  | 'Turbo Drive FM'
  | 'Abyssal Echo'
  | 'Radio Off';

export interface ControlSettings {
  preset: ControlLayoutPreset;
  showTouchControls: 'auto' | 'always' | 'off';
  cameraSensitivity: number;
  aimSensitivity: number;
  buttonScale: number;
  buttons: Record<ActionButtonId, ButtonConfig>;
}

export interface SuitDef {
  id: string;
  name: string;
  tagline: string;
  primaryColor: number;
  secondaryColor: number;
  accentColor: number;
  visorColor: number;
  cost: number;
  requiredLevel: number;
  bonusText: string;
  swingBonus: number;
  speedBonus: number;
  swimBonus: number;
  stealthBonus: number;
  damageBonus: number;
  regenBonus: number;
}

export interface GadgetDef {
  id: string;
  name: string;
  description: string;
  cost: number;
  cooldown: number;
  power: number;
  icon: string;
}

export interface VehicleDef {
  id: string;
  type: VehicleType;
  name: string;
  description: string;
  cost: number;
  maxSpeed: number;
  accel: number;
  handling: number;
  primaryColor: number;
}

export interface SafeHouseDef {
  id: string;
  name: string;
  district: string;
  cost: number;
  x: number;
  z: number;
}

export interface ShopLocation {
  id: string;
  name: string;
  category: ShopCategory;
  x: number;
  z: number;
  color: number;
}

export interface UpgradeState {
  swingMastery: number; // 0-5
  webCapacity: number; // 0-5
  combatPower: number; // 0-5
  armorPlating: number; // 0-5
  vehicleTuning: number; // 0-5
}

export type MissionType =
  | 'story'
  | 'side'
  | 'crime'
  | 'rescue'
  | 'stealth'
  | 'vehicle_race'
  | 'boat_rescue'
  | 'helicopter'
  | 'swing_trial'
  | 'boss';

export interface MissionDef {
  id: string;
  title: string;
  type: MissionType;
  chapter?: number;
  giver: string;
  giverRole: 'ally' | 'police' | 'rogue' | 'system';
  description: string;
  objectiveText: string;
  startX: number;
  startZ: number;
  targetX: number;
  targetZ: number;
  targetY?: number;
  inCave?: boolean;
  rewardMoney: number;
  rewardXp: number;
  heroDelta: number;
  villainDelta: number;
  requiredStoryIndex?: number;
  reputationBranch?: 'any' | 'hero' | 'villain';
  enemyCount?: number;
  bossId?: 'volt_maw' | 'sand_viper' | 'abyssal_sovereign';
  timeLimit?: number;
  stealthRequired?: boolean;
  vehicleRequired?: VehicleType;
  dialogueStart: DialogueLine[];
  dialogueComplete: DialogueLine[];
}

export interface DialogueLine {
  speaker: string;
  role: string;
  color: string;
  text: string;
}

export interface CollectibleDef {
  id: string;
  name: string;
  kind: 'shard' | 'totem' | 'fossil' | 'pearl' | 'crystal';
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
  discoveryText: string;
  x: number;
  y: number;
  z: number;
  requiresNight?: boolean;
  inCave?: boolean;
  underwater?: boolean;
  rewardMoney: number;
  rewardXp: number;
}

export interface SaveGameData {
  version: number;
  timestamp: number;
  playerPos: { x: number; y: number; z: number; inCave: boolean };
  health: number;
  maxHealth: number;
  webAmmo: number;
  maxWebAmmo: number;
  specialCharge: number;
  money: number;
  xp: number;
  level: number;
  skillPoints: number;
  points: number;
  heroRep: number;
  villainRep: number;
  equippedSuitId: string;
  unlockedSuits: string[];
  suitLevels: Record<string, number>;
  equippedGadgetId: string;
  unlockedGadgets: string[];
  unlockedVehicles: string[];
  ownedSafeHouses: string[];
  medkits: number;
  foodSnacks: number;
  upgrades: UpgradeState;
  storyProgress: number;
  completedMissions: string[];
  collectedIds: string[];
  discoveredEasterEggs: string[];
  timeOfDay: number; // 0-24
  weather: WeatherMode;
  stats: {
    crimesStopped: number;
    tricksLanded: number;
    stealthTakedowns: number;
    distanceSwung: number;
    bossesDefeated: number;
  };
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
  underwater: boolean;
  timeOfDay: number;
  weather: WeatherMode;
  fps: number;
  autoScaled: boolean;
  comboCount: number;
  comboMultiplier: number;
  comboTimer: number;
  trickFeed: string;
  stealthDetection: number; // 0-100
  isStealth: boolean;
  isSwinging: boolean;
  activeVehicle: VehicleType | null;
  nearbyVehicle: VehicleType | null;
  nearbyShop: ShopLocation | null;
  nearbySafeHouse: SafeHouseDef | null;
  nearbyEnterable: string | null;
  insideInterior: string | null;
  activeMission: MissionDef | null;
  missionProgressText: string;
  missionTimer: number;
  bossName: string | null;
  bossHealth: number;
  bossMaxHealth: number;
  bossPhase: number;
  policeWanted: number; // 0-3
  grabbedObjectLabel: string | null;
  medkits: number;
  foodSnacks: number;
  playerX: number;
  playerZ: number;
  playerYaw: number;
  waypoint: { x: number; z: number } | null;
  activeCrime: { x: number; z: number; title: string } | null;
  toastMessage: string | null;
  radioStation: RadioStation;
  activeEmote: EmoteType | null;
  nearbyNpcs: { x: number; z: number; role: 'civilian' | 'police' | 'criminal' | 'boss' }[];
}
