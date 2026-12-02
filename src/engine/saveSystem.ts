import {
  DEFAULT_AUDIO_SETTINGS,
  DEFAULT_CONTROL_SETTINGS,
  GRAPHICS_PRESETS,
  createInitialSaveGame,
} from '../data/worldData';
import {
  AudioSettings,
  ControlSettings,
  GraphicsSettings,
  SaveGameData,
} from '../types/game';

const SAVE_KEY = 'strand_new_meridian_save_v1';
const GRAPHICS_KEY = 'strand_new_meridian_gfx_v1';
const AUDIO_KEY = 'strand_new_meridian_audio_v1';
const CONTROLS_KEY = 'strand_new_meridian_controls_v2';

export function hasSavedGame(): boolean {
  try {
    return Boolean(localStorage.getItem(SAVE_KEY));
  } catch {
    return false;
  }
}

export function loadSaveGame(): SaveGameData {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return createInitialSaveGame();
    const parsed = JSON.parse(raw) as Partial<SaveGameData>;
    const base = createInitialSaveGame();
    return {
      ...base,
      ...parsed,
      upgrades: { ...base.upgrades, ...(parsed.upgrades || {}) },
      stats: { ...base.stats, ...(parsed.stats || {}) },
      playerPos: { ...base.playerPos, ...(parsed.playerPos || {}) },
      itemInventory: { ...base.itemInventory, ...(parsed.itemInventory || {}) },
      relationships: { ...base.relationships, ...(parsed.relationships || {}) },
      suitCustomizations: { ...base.suitCustomizations, ...(parsed.suitCustomizations || {}) },
      completedJobs: Array.isArray(parsed.completedJobs) ? parsed.completedJobs : base.completedJobs,
    };
  } catch {
    return createInitialSaveGame();
  }
}

export function saveGameData(data: SaveGameData): boolean {
  try {
    localStorage.setItem(
      SAVE_KEY,
      JSON.stringify({ ...data, timestamp: Date.now() }),
    );
    return true;
  } catch {
    return false;
  }
}

export function clearSaveGame(): void {
  try {
    localStorage.removeItem(SAVE_KEY);
  } catch {
    // ignore storage errors
  }
}

export function detectDefaultGraphics(): GraphicsSettings {
  try {
    const raw = localStorage.getItem(GRAPHICS_KEY);
    if (raw) {
      return { ...GRAPHICS_PRESETS.very_low, ...JSON.parse(raw) };
    }
  } catch {
    // ignore
  }
  // Auto-detect low-RAM / mobile hardware; default to stable Galaxy A2 Core profile on <=2GB or mobile
  const nav = navigator as Navigator & { deviceMemory?: number };
  const mem = nav.deviceMemory ?? 2;
  const isMobile = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);
  if (mem <= 1.5 || (isMobile && mem <= 2)) {
    return { ...GRAPHICS_PRESETS.very_low };
  }
  return isMobile ? { ...GRAPHICS_PRESETS.low } : { ...GRAPHICS_PRESETS.medium };
}

export function saveGraphicsSettings(settings: GraphicsSettings): void {
  try {
    localStorage.setItem(GRAPHICS_KEY, JSON.stringify(settings));
  } catch {
    // ignore
  }
}

export function loadAudioSettings(): AudioSettings {
  try {
    const raw = localStorage.getItem(AUDIO_KEY);
    if (!raw) return { ...DEFAULT_AUDIO_SETTINGS };
    return { ...DEFAULT_AUDIO_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_AUDIO_SETTINGS };
  }
}

export function saveAudioSettings(settings: AudioSettings): void {
  try {
    localStorage.setItem(AUDIO_KEY, JSON.stringify(settings));
  } catch {
    // ignore
  }
}

export function loadControlSettings(): ControlSettings {
  try {
    const raw = localStorage.getItem(CONTROLS_KEY);
    if (!raw) return { ...DEFAULT_CONTROL_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<ControlSettings>;
    return {
      ...DEFAULT_CONTROL_SETTINGS,
      ...parsed,
      buttons: {
        ...DEFAULT_CONTROL_SETTINGS.buttons,
        ...(parsed.buttons || {}),
      },
    };
  } catch {
    return { ...DEFAULT_CONTROL_SETTINGS };
  }
}

export function saveControlSettings(settings: ControlSettings): void {
  try {
    localStorage.setItem(CONTROLS_KEY, JSON.stringify(settings));
  } catch {
    // ignore
  }
}
