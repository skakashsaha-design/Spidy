import { useCallback, useEffect, useRef, useState } from 'react';
import { GameHUD } from './components/GameHUD';
import { PauseOverlay, PauseTab } from './components/PauseOverlay';
import { PhotoModeOverlay } from './components/PhotoModeOverlay';
import { SettingsControlsModal } from './components/SettingsControlsModal';
import { ShopModal } from './components/ShopModal';
import { TitleScreen } from './components/TitleScreen';
import { WorldMapModal } from './components/WorldMapModal';
import {
  GADGETS,
  SAFE_HOUSES,
  SUITS,
  VEHICLES,
  createInitialSaveGame,
} from './data/worldData';
import { GameEngine } from './engine/GameEngine';
import {
  detectDefaultGraphics,
  hasSavedGame,
  loadAudioSettings,
  loadControlSettings,
  loadSaveGame,
  saveAudioSettings,
  saveControlSettings,
  saveGameData,
  saveGraphicsSettings,
} from './engine/saveSystem';
import {
  AudioSettings,
  ControlSettings,
  DialogueLine,
  GraphicsSettings,
  HudSnapshot,
  SaveGameData,
  SuitCustomization,
  VehicleType,
  WeatherMode,
} from './types/game';

const INITIAL_HUD: HudSnapshot = {
  health: 100,
  maxHealth: 100,
  webAmmo: 100,
  maxWebAmmo: 100,
  stamina: 100,
  specialCharge: 40,
  money: 350,
  xp: 0,
  xpToNext: 220,
  level: 1,
  skillPoints: 1,
  points: 0,
  heroRep: 15,
  villainRep: 0,
  biome: 'downtown',
  inCave: false,
  inSubway: false,
  underwater: false,
  timeOfDay: 11.5,
  weather: 'clear',
  fps: 30,
  autoScaled: false,
  comboCount: 0,
  comboMultiplier: 1,
  comboTimer: 0,
  trickFeed: '',
  stealthDetection: 0,
  isStealth: false,
  isSwinging: false,
  activeVehicle: null,
  nearbyVehicle: null,
  nearbyShop: null,
  nearbySafeHouse: null,
  nearbyEnterable: null,
  nearbySubway: null,
  nearbySocialNpc: null,
  insideInterior: null,
  activeMission: null,
  missionProgressText: '',
  missionTimer: 0,
  activeJob: null,
  jobProgressText: '',
  jobTimer: 0,
  bossName: null,
  bossSubtitle: null,
  bossHealth: 0,
  bossMaxHealth: 1,
  bossPhase: 1,
  bossIntroBanner: null,
  policeWanted: 0,
  policeChopperActive: false,
  roadblockActive: false,
  grabbedObjectLabel: null,
  medkits: 2,
  foodSnacks: 2,
  playerX: 0,
  playerZ: 18,
  playerYaw: Math.PI,
  waypoint: null,
  activeCrime: null,
  worldEventTitle: null,
  toastMessage: null,
  radioStation: 'City Synthwave',
  activeEmote: null,
  nearbyNpcs: [],
};

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);

  const [screen, setScreen] = useState<'title' | 'playing'>('title');
  const [hasSave, setHasSave] = useState<boolean>(() => hasSavedGame());
  const [saveSnapshot, setSaveSnapshot] = useState<SaveGameData>(() => loadSaveGame());
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);

  const [gfx, setGfx] = useState<GraphicsSettings>(() => detectDefaultGraphics());
  const [audio, setAudio] = useState<AudioSettings>(() => loadAudioSettings());
  const [ctrl, setCtrl] = useState<ControlSettings>(() => loadControlSettings());

  const [pauseOpen, setPauseOpen] = useState(false);
  const [pauseTab, setPauseTab] = useState<PauseTab>('menu');
  const [safeHouseMode, setSafeHouseMode] = useState(false);
  const [mapOpen, setMapOpen] = useState(false);
  const [shopId, setShopId] = useState<string | null>(null);
  const [settingsTab, setSettingsTab] = useState<'graphics' | 'audio' | 'controls' | null>(null);
  const [photoMode, setPhotoMode] = useState(false);
  const [galleryPhotos, setGalleryPhotos] = useState<string[]>([]);

  const [dialogue, setDialogue] = useState<DialogueLine[] | null>(null);
  const [dialogueIdx, setDialogueIdx] = useState(0);

  // Sync story music ducking when dialogue opens or closes
  useEffect(() => {
    engineRef.current?.setStoryActive(Boolean(dialogue));
  }, [dialogue]);

  // Sync paused state to Three.js simulation
  useEffect(() => {
    const anyModal = pauseOpen || mapOpen || Boolean(shopId) || Boolean(settingsTab) || photoMode;
    engineRef.current?.setPaused(anyModal);
    engineRef.current?.setPhotoMode(photoMode);
    if (anyModal && engineRef.current) {
      setSaveSnapshot({ ...engineRef.current.getSaveSnapshot() });
    }
  }, [pauseOpen, mapOpen, shopId, settingsTab, photoMode]);

  // Initialize Three.js Engine once on mount
  useEffect(() => {
    if (!canvasMountRef.current) return;
    const initial = loadSaveGame();
    const engine = new GameEngine(
      canvasMountRef.current,
      initial,
      gfx,
      audio,
      ctrl,
      {
        onHudUpdate: (nextHud) => setHud(nextHud),
        onDialogue: (lines) => {
          setDialogue(lines);
          setDialogueIdx(0);
        },
        onPauseRequest: () => {
          setSafeHouseMode(false);
          setPauseTab('menu');
          setPauseOpen((prev) => !prev);
        },
        onOpenShop: (id) => setShopId(id),
        onOpenSafeHouse: () => {
          setSafeHouseMode(true);
          setPauseTab('suits');
          setPauseOpen(true);
        },
      },
    );
    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
    // Mount once so React state changes never reset the WebGL canvas
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const startNewGame = useCallback(() => {
    const fresh = createInitialSaveGame();
    saveGameData(fresh);
    setHasSave(true);
    setSaveSnapshot(fresh);
    engineRef.current?.loadSaveSnapshot(fresh);
    engineRef.current?.setTitleMode(false);
    setScreen('playing');
    engineRef.current?.startMission('m_ch1_skyline');
  }, []);

  const continueGame = useCallback(() => {
    const loaded = loadSaveGame();
    setSaveSnapshot(loaded);
    engineRef.current?.loadSaveSnapshot(loaded);
    engineRef.current?.setTitleMode(false);
    setScreen('playing');
  }, []);

  // Enter / Space quick-start from Title Screen
  useEffect(() => {
    if (screen !== 'title' || mapOpen || settingsTab || pauseOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        if (hasSave) continueGame();
        else startNewGame();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [screen, hasSave, mapOpen, settingsTab, pauseOpen, continueGame, startNewGame]);

  const handleUpdateGfx = (next: GraphicsSettings) => {
    setGfx(next);
    saveGraphicsSettings(next);
    engineRef.current?.applyGraphicsSettings(next);
  };

  const handleUpdateAudio = (next: AudioSettings) => {
    setAudio(next);
    saveAudioSettings(next);
    engineRef.current?.applyAudioSettings(next);
  };

  const handleUpdateCtrl = (next: ControlSettings) => {
    setCtrl(next);
    saveControlSettings(next);
    engineRef.current?.applyControlSettings(next);
  };

  const refreshSave = () => {
    if (!engineRef.current) return;
    const snap = { ...engineRef.current.getSaveSnapshot() };
    setSaveSnapshot(snap);
    saveGameData(snap);
    setHasSave(true);
  };

  const handleBuyOrEquipSuit = (suitId: string) => {
    const eng = engineRef.current;
    if (!eng) return;
    const snap = eng.getSaveSnapshot();
    const suit = SUITS.find((s) => s.id === suitId);
    if (!suit) return;
    if (!snap.unlockedSuits.includes(suitId)) {
      if (snap.money < suit.cost) return;
      snap.money -= suit.cost;
      snap.unlockedSuits.push(suitId);
    }
    eng.equipSuit(suitId);
    refreshSave();
  };

  const handleCustomizeSuit = (suitId: string, custom: SuitCustomization) => {
    engineRef.current?.customizeSuit(suitId, custom);
    refreshSave();
  };

  const handleBuyOrEquipGadget = (gadgetId: string) => {
    const eng = engineRef.current;
    if (!eng) return;
    const snap = eng.getSaveSnapshot();
    const g = GADGETS.find((gd) => gd.id === gadgetId);
    if (!g) return;
    if (!snap.unlockedGadgets.includes(gadgetId)) {
      if (snap.money < g.cost) return;
      snap.money -= g.cost;
      snap.unlockedGadgets.push(gadgetId);
    }
    snap.equippedGadgetId = gadgetId;
    refreshSave();
  };

  const handleBuyVehicle = (vehType: VehicleType) => {
    const eng = engineRef.current;
    if (!eng) return;
    const snap = eng.getSaveSnapshot();
    const v = VEHICLES.find((vh) => vh.type === vehType);
    if (!v) return;
    if (!snap.ownedVehicles.includes(vehType)) {
      if (snap.money < v.cost) return;
      snap.money -= v.cost;
      snap.ownedVehicles.push(vehType);
    }
    eng.summonVehicle(v.type);
    refreshSave();
  };

  const handleBuyShopItem = (itemId: string) => {
    if (engineRef.current?.buyShopItem(itemId)) {
      refreshSave();
    }
  };

  const handleSellShopItem = (itemId: string) => {
    if (engineRef.current?.sellInventoryItem(itemId)) {
      refreshSave();
    }
  };

  const handleUseInventoryItem = (itemId: string) => {
    if (engineRef.current?.useInventoryItem(itemId)) {
      refreshSave();
    }
  };

  const handleBuySafeHouse = (shId: string) => {
    const eng = engineRef.current;
    if (!eng) return;
    const snap = eng.getSaveSnapshot();
    const sh = SAFE_HOUSES.find((s) => s.id === shId);
    if (!sh || snap.ownedSafeHouses.includes(shId) || snap.money < sh.cost) return;
    snap.money -= sh.cost;
    snap.ownedSafeHouses.push(shId);
    refreshSave();
  };

  const handleUpgradeStat = (key: keyof SaveGameData['upgrades']) => {
    const eng = engineRef.current;
    if (!eng) return;
    const snap = eng.getSaveSnapshot();
    if (snap.skillPoints <= 0 || snap.upgrades[key] >= 5) return;
    snap.skillPoints -= 1;
    snap.upgrades[key] += 1;
    if (key === 'armorPlating') {
      snap.maxHealth += 15;
      snap.health = snap.maxHealth;
    }
    if (key === 'webCapacity') {
      snap.maxWebAmmo += 15;
    }
    eng.loadSaveSnapshot(snap);
    refreshSave();
  };

  const handleSocialAction = (
    companionId: string,
    action: 'greet' | 'gift' | 'patrol' | 'joke',
  ) => {
    engineRef.current?.interactWithSocialNpc(companionId, action);
    refreshSave();
  };

  const handleSetWeather = (w: WeatherMode) => {
    engineRef.current?.setWeather(w);
    refreshSave();
  };

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#070b14]">
      {/* Isolated WebGL Mount Container */}
      <div ref={canvasMountRef} className="fixed inset-0 w-screen h-screen" />

      {screen === 'title' && (
        <TitleScreen
          hasSave={hasSave}
          onNewGame={startNewGame}
          onContinue={continueGame}
          onOpenStory={() => {
            continueGame();
            setPauseTab('story');
            setPauseOpen(true);
          }}
          onOpenMap={() => setMapOpen(true)}
          onOpenSettings={() => setSettingsTab('graphics')}
          onOpenControls={() => setSettingsTab('controls')}
        />
      )}

      {screen === 'playing' && !photoMode && (
        <GameHUD
          hud={hud}
          ctrl={ctrl}
          dialogue={dialogue}
          dialogueIndex={dialogueIdx}
          onAdvanceDialogue={() => {
            if (!dialogue) return;
            if (dialogueIdx + 1 < dialogue.length) setDialogueIdx(dialogueIdx + 1);
            else setDialogue(null);
          }}
          onSkipDialogue={() => setDialogue(null)}
          onPause={() => {
            setSafeHouseMode(false);
            setPauseTab('menu');
            setPauseOpen(true);
          }}
          onOpenMap={() => setMapOpen(true)}
          onJoystick={(x, y) => engineRef.current?.setJoystick(x, y)}
          onAction={(a) => engineRef.current?.triggerAction(a)}
          onSwingHeld={(h) => engineRef.current?.setSwingHeld(h)}
          onBlockHeld={(b) => engineRef.current?.setBlockHeld(b)}
          onToggleVehicle={() => engineRef.current?.toggleVehicle()}
          onUseMedkit={() => engineRef.current?.useMedkit()}
          onUseGadget={() => engineRef.current?.useGadget()}
          onEmote={(emote) => engineRef.current?.triggerEmote(emote)}
          onToggleRadio={() => handleUpdateAudio({ ...audio, radioEnabled: !audio.radioEnabled })}
          onSocialAction={handleSocialAction}
        />
      )}

      {photoMode && (
        <PhotoModeOverlay
          photos={galleryPhotos}
          onChangeParams={(zoom, fov) => engineRef.current?.setPhotoParams(zoom, fov)}
          onCapture={() => {
            const url = engineRef.current?.captureScreenshot();
            if (!url) return;
            setGalleryPhotos((prev) => [url, ...prev]);
            const a = document.createElement('a');
            a.href = url;
            a.download = `strand_new_meridian_${Date.now()}.png`;
            a.click();
          }}
          onExit={() => setPhotoMode(false)}
        />
      )}

      {pauseOpen && (
        <PauseOverlay
          initialTab={pauseTab}
          isSafeHouse={safeHouseMode}
          save={saveSnapshot}
          onResume={() => setPauseOpen(false)}
          onOpenPhotoMode={() => {
            setPauseOpen(false);
            setPhotoMode(true);
          }}
          onOpenMap={() => {
            setPauseOpen(false);
            setMapOpen(true);
          }}
          onOpenSettings={() => setSettingsTab('graphics')}
          onOpenControls={() => setSettingsTab('controls')}
          onSaveGame={refreshSave}
          onQuitToTitle={() => {
            refreshSave();
            setPauseOpen(false);
            engineRef.current?.setTitleMode(true);
            setScreen('title');
          }}
          onStartMission={(id) => {
            if (screen === 'title') {
              continueGame();
            }
            engineRef.current?.startMission(id);
          }}
          onStartJob={(id) => {
            if (screen === 'title') {
              continueGame();
            }
            engineRef.current?.startJob(id);
          }}
          onEquipSuit={handleBuyOrEquipSuit}
          onCustomizeSuit={handleCustomizeSuit}
          onBuyOrEquipGadget={handleBuyOrEquipGadget}
          onUpgradeStat={handleUpgradeStat}
          onSummonVehicle={(type: VehicleType) => engineRef.current?.summonVehicle(type)}
          onUseInventoryItem={handleUseInventoryItem}
          onSocialAction={handleSocialAction}
          onSetTime={(h) => engineRef.current?.setTimeOfDay(h)}
          onSetWeather={handleSetWeather}
        />
      )}

      {mapOpen && (
        <WorldMapModal
          playerX={hud.playerX}
          playerZ={hud.playerZ}
          inCave={hud.inCave}
          waypoint={hud.waypoint}
          completedMissions={saveSnapshot.completedMissions}
          collectedIds={saveSnapshot.collectedIds}
          activeCrime={hud.activeCrime}
          onSetWaypoint={(x, z) => engineRef.current?.setWaypoint(x, z)}
          onSelectMission={(id) => {
            if (screen === 'title') continueGame();
            engineRef.current?.startMission(id);
          }}
          onClose={() => setMapOpen(false)}
        />
      )}

      {shopId && (
        <ShopModal
          shopId={shopId}
          save={saveSnapshot}
          onBuySuit={handleBuyOrEquipSuit}
          onBuyGadget={handleBuyOrEquipGadget}
          onBuyVehicle={handleBuyVehicle}
          onBuyShopItem={handleBuyShopItem}
          onSellShopItem={handleSellShopItem}
          onBuySafeHouse={handleBuySafeHouse}
          onClose={() => setShopId(null)}
        />
      )}

      {settingsTab && (
        <SettingsControlsModal
          initialTab={settingsTab}
          gfx={gfx}
          audio={audio}
          ctrl={ctrl}
          onUpdateGfx={handleUpdateGfx}
          onUpdateAudio={handleUpdateAudio}
          onUpdateCtrl={handleUpdateCtrl}
          onClose={() => setSettingsTab(null)}
        />
      )}
    </div>
  );
}
