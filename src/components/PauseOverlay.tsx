import React, { useState } from 'react';
import {
  Play,
  Compass,
  Flag,
  Package,
  Shield,
  Zap,
  ArrowUpCircle,
  Car,
  Settings,
  Sliders,
  Save,
  LogOut,
  Camera,
  BookOpen,
} from 'lucide-react';
import {
  COLLECTIBLES,
  EASTER_EGGS,
  GADGETS,
  MISSIONS,
  SUITS,
  VEHICLES,
} from '../data/worldData';
import { SaveGameData, UpgradeState, VehicleType } from '../types/game';

export type PauseTab =
  | 'menu'
  | 'story'
  | 'missions'
  | 'inventory'
  | 'suits'
  | 'gadgets'
  | 'upgrades'
  | 'vehicles';

interface PauseOverlayProps {
  initialTab?: PauseTab;
  isSafeHouse?: boolean;
  save: SaveGameData;
  onResume: () => void;
  onOpenMap: () => void;
  onOpenPhotoMode: () => void;
  onOpenSettings: () => void;
  onOpenControls: () => void;
  onSaveGame: () => void;
  onQuitToTitle: () => void;
  onStartMission: (id: string) => void;
  onEquipSuit: (id: string) => void;
  onBuyOrEquipGadget: (id: string) => void;
  onUpgradeStat: (key: keyof UpgradeState) => void;
  onSummonVehicle: (type: VehicleType) => void;
  onSetTime: (hour: number) => void;
}

export const PauseOverlay: React.FC<PauseOverlayProps> = ({
  initialTab = 'menu',
  isSafeHouse = false,
  save,
  onResume,
  onOpenMap,
  onOpenPhotoMode,
  onOpenSettings,
  onOpenControls,
  onSaveGame,
  onQuitToTitle,
  onStartMission,
  onEquipSuit,
  onBuyOrEquipGadget,
  onUpgradeStat,
  onSummonVehicle,
  onSetTime,
}) => {
  const [tab, setTab] = useState<PauseTab>(initialTab);
  const [savedNotice, setSavedNotice] = useState(false);

  const handleSave = () => {
    onSaveGame();
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 1800);
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/82 p-3 sm:p-6">
      <div className="w-full max-w-4xl max-h-[90vh] flex flex-col rounded-xl bg-[#0b1324] border border-slate-700 overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-800 bg-[#070b14]">
          <div>
            <h2 className="text-base font-extrabold text-slate-100">
              {isSafeHouse ? 'SAFE HOUSE COMMAND HUB' : 'GAME PAUSED'}
            </h2>
            <div className="text-[11px] text-slate-400 tabular-nums">
              Level {save.level} · ${save.money} · Skill Pts: {save.skillPoints} · Hero {save.heroRep} / Villain {save.villainRep}
            </div>
          </div>
          <div className="flex items-center gap-2">
            {savedNotice && <span className="text-xs font-bold text-emerald-400">SAVED!</span>}
            <button
              onClick={onResume}
              className="px-4 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-extrabold text-xs flex items-center gap-1.5 cursor-pointer"
            >
              <Play className="w-3.5 h-3.5 fill-current" /> RESUME
            </button>
          </div>
        </div>

        <div className="flex-1 flex flex-col sm:flex-row overflow-hidden">
          {/* Navigation Rail (Matches all requested Pause Menu items) */}
          <div className="sm:w-48 border-b sm:border-b-0 sm:border-r border-slate-800 p-2 grid grid-cols-3 sm:flex sm:flex-col gap-1 overflow-y-auto bg-[#090f1d]">
            <NavBtn icon={<Play className="w-3.5 h-3.5" />} label="Resume" active={false} onClick={onResume} />
            <NavBtn icon={<Camera className="w-3.5 h-3.5 text-sky-400" />} label="Photo Mode" active={false} onClick={onOpenPhotoMode} />
            <NavBtn icon={<BookOpen className="w-3.5 h-3.5 text-amber-400" />} label="Story" active={tab === 'story'} onClick={() => setTab('story')} />
            <NavBtn icon={<Compass className="w-3.5 h-3.5" />} label="Big Map" active={false} onClick={onOpenMap} />
            <NavBtn icon={<Flag className="w-3.5 h-3.5" />} label="Missions" active={tab === 'missions'} onClick={() => setTab('missions')} />
            <NavBtn icon={<Package className="w-3.5 h-3.5" />} label="Inventory" active={tab === 'inventory'} onClick={() => setTab('inventory')} />
            <NavBtn icon={<Shield className="w-3.5 h-3.5" />} label="Suits" active={tab === 'suits'} onClick={() => setTab('suits')} />
            <NavBtn icon={<Zap className="w-3.5 h-3.5" />} label="Gadgets" active={tab === 'gadgets'} onClick={() => setTab('gadgets')} />
            <NavBtn icon={<ArrowUpCircle className="w-3.5 h-3.5" />} label="Upgrades" active={tab === 'upgrades'} onClick={() => setTab('upgrades')} />
            <NavBtn icon={<Car className="w-3.5 h-3.5" />} label="Vehicles" active={tab === 'vehicles'} onClick={() => setTab('vehicles')} />
            <NavBtn icon={<Settings className="w-3.5 h-3.5" />} label="Settings" active={false} onClick={onOpenSettings} />
            <NavBtn icon={<Sliders className="w-3.5 h-3.5" />} label="Controls" active={false} onClick={onOpenControls} />
            <NavBtn icon={<Save className="w-3.5 h-3.5 text-emerald-400" />} label="Save" active={false} onClick={handleSave} />
            <NavBtn icon={<LogOut className="w-3.5 h-3.5 text-rose-400" />} label="Quit" active={false} onClick={onQuitToTitle} />
          </div>

          {/* Content Panel */}
          <div className="flex-1 p-4 overflow-y-auto text-xs text-slate-200 space-y-3">
            {tab === 'menu' && (
              <div className="space-y-4">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <StatBox label="Crimes Stopped" val={save.stats.crimesStopped} />
                  <StatBox label="Tricks Landed" val={save.stats.tricksLanded} />
                  <StatBox label="Collectibles" val={`${save.collectedIds.length}/${COLLECTIBLES.length}`} />
                  <StatBox label="Easter Eggs" val={`${save.discoveredEasterEggs.length}/${EASTER_EGGS.length}`} />
                </div>

                <div className="p-3 rounded-lg bg-slate-900 border border-slate-800 space-y-2">
                  <div className="font-bold text-sky-300">Time of Day Quick Shift</div>
                  <div className="flex gap-2">
                    <button onClick={() => onSetTime(8)} className="px-3 py-1.5 rounded bg-slate-800 hover:bg-slate-700 cursor-pointer">Morning</button>
                    <button onClick={() => onSetTime(13)} className="px-3 py-1.5 rounded bg-slate-800 hover:bg-slate-700 cursor-pointer">Noon</button>
                    <button onClick={() => onSetTime(18.5)} className="px-3 py-1.5 rounded bg-slate-800 hover:bg-slate-700 cursor-pointer">Sunset</button>
                    <button onClick={() => onSetTime(22.5)} className="px-3 py-1.5 rounded bg-slate-800 hover:bg-slate-700 cursor-pointer">Night</button>
                  </div>
                </div>

                <div className="p-3 rounded-lg bg-slate-900 border border-slate-800 space-y-1.5">
                  <div className="font-bold text-amber-300">Alignment & Story Outcome</div>
                  <p className="text-slate-300">
                    {save.heroRep >= save.villainRep
                      ? 'Current Path: Protector of New Meridian (Allies trust you, NMPD assists in pursuits).'
                      : 'Current Path: Shadow Rogue (Black Market unlocked, NMPD stays on high alert).'}
                  </p>
                </div>
              </div>
            )}

            {tab === 'story' && (
              <div className="space-y-3">
                <div className="p-3 rounded-lg bg-slate-900 border border-sky-500/40 space-y-1">
                  <div className="font-extrabold text-sm text-sky-300">
                    CAMPAIGN: SHADOWS OVER NEW MERIDIAN ({save.storyProgress}/7 Chapters)
                  </div>
                  <p className="text-slate-300">
                    Reputation Alignment:{' '}
                    <span className="font-bold text-amber-300">
                      {save.heroRep >= save.villainRep ? 'Heroic Guardian Path' : 'Shadow Rogue Path'}
                    </span>
                  </p>
                </div>
                {MISSIONS.filter((m) => m.chapter).map((m) => {
                  const done = save.completedMissions.includes(m.id);
                  const unlocked = (m.requiredStoryIndex ?? 0) <= save.storyProgress || done;
                  return (
                    <div
                      key={m.id}
                      className={`p-3 rounded-lg border flex items-center justify-between gap-3 ${
                        unlocked ? 'bg-slate-900 border-slate-700' : 'bg-slate-950/60 border-slate-800/70 opacity-65'
                      }`}
                    >
                      <div>
                        <div className="text-[10px] font-bold uppercase text-amber-400">
                          Chapter {m.chapter} · {m.giver}
                        </div>
                        <div className="font-bold text-sm text-slate-100">{m.title}</div>
                        <div className="text-[11px] text-slate-400">{m.description}</div>
                      </div>
                      <button
                        disabled={!unlocked}
                        onClick={() => {
                          onStartMission(m.id);
                          onResume();
                        }}
                        className="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 disabled:bg-slate-800 text-white font-bold shrink-0 cursor-pointer"
                      >
                        {done ? 'Replay' : unlocked ? 'Play' : 'Locked'}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            {tab === 'missions' && (
              <div className="space-y-2">
                {MISSIONS.map((m) => {
                  const done = save.completedMissions.includes(m.id);
                  return (
                    <div key={m.id} className="p-3 rounded-lg bg-slate-900 border border-slate-800 flex items-center justify-between gap-3">
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-sm text-slate-100">{m.title}</span>
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-800 uppercase text-amber-300">{m.type}</span>
                          {done && <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-900 text-emerald-300">COMPLETED</span>}
                        </div>
                        <div className="text-slate-400">{m.description}</div>
                        <div className="text-[11px] text-sky-300">Reward: ${m.rewardMoney} · {m.rewardXp} XP</div>
                      </div>
                      <button
                        onClick={() => {
                          onStartMission(m.id);
                          onResume();
                        }}
                        className="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 font-bold text-white shrink-0 cursor-pointer"
                      >
                        {done ? 'Replay' : 'Start'}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            {tab === 'inventory' && (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-2.5">
                  <StatBox label="Nano-Medkits" val={save.medkits} />
                  <StatBox label="Street Food Snacks" val={save.foodSnacks} />
                  <StatBox label="Owned Safe Houses" val={save.ownedSafeHouses.length} />
                  <StatBox label="Total Points" val={save.points} />
                </div>
                <div className="font-bold text-slate-400 uppercase pt-2">Discovered Easter Eggs</div>
                {EASTER_EGGS.map((e) => {
                  const found = save.discoveredEasterEggs.includes(e.id);
                  return (
                    <div key={e.id} className="p-2.5 rounded bg-slate-900 border border-slate-800 flex justify-between">
                      <div>
                        <div className="font-bold">{found ? e.title : '??? Hidden Secret'}</div>
                        <div className="text-[11px] text-slate-400">{found ? e.discoveryText : e.hint}</div>
                      </div>
                      <span className={found ? 'text-emerald-400 font-bold' : 'text-slate-500'}>
                        {found ? 'FOUND' : 'LOCKED'}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}

            {tab === 'suits' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {SUITS.map((s) => {
                  const unlocked = save.unlockedSuits.includes(s.id);
                  const equipped = save.equippedSuitId === s.id;
                  return (
                    <div key={s.id} className="p-3 rounded-lg bg-slate-900 border border-slate-800 space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-sm">{s.name}</span>
                        <span
                          className="w-4 h-4 rounded-full border border-white/40"
                          style={{ backgroundColor: `#${s.primaryColor.toString(16).padStart(6, '0')}` }}
                        />
                      </div>
                      <p className="text-[11px] text-slate-400">{s.tagline}</p>
                      <div className="text-[11px] text-sky-300 font-semibold">{s.bonusText}</div>
                      <button
                        disabled={!unlocked && save.money < s.cost}
                        onClick={() => onEquipSuit(s.id)}
                        className={`w-full py-1.5 rounded font-bold cursor-pointer ${
                          equipped
                            ? 'bg-emerald-600 text-white'
                            : unlocked
                              ? 'bg-sky-600 hover:bg-sky-500 text-white'
                              : save.money >= s.cost
                                ? 'bg-amber-500 text-slate-950'
                                : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                        }`}
                      >
                        {equipped ? 'EQUIPPED' : unlocked ? 'EQUIP' : `BUY $${s.cost}`}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            {tab === 'gadgets' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {GADGETS.map((g) => {
                  const unlocked = save.unlockedGadgets.includes(g.id);
                  const equipped = save.equippedGadgetId === g.id;
                  return (
                    <div key={g.id} className="p-3 rounded-lg bg-slate-900 border border-slate-800 space-y-1.5">
                      <div className="font-bold text-sm">{g.name}</div>
                      <p className="text-[11px] text-slate-400">{g.description}</p>
                      <button
                        disabled={!unlocked && save.money < g.cost}
                        onClick={() => onBuyOrEquipGadget(g.id)}
                        className={`w-full py-1.5 rounded font-bold cursor-pointer ${
                          equipped
                            ? 'bg-emerald-600 text-white'
                            : unlocked
                              ? 'bg-sky-600 text-white'
                              : save.money >= g.cost
                                ? 'bg-amber-500 text-slate-950'
                                : 'bg-slate-800 text-slate-500'
                        }`}
                      >
                        {equipped ? 'EQUIPPED' : unlocked ? 'EQUIP' : `UNLOCK $${g.cost}`}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            {tab === 'upgrades' && (
              <div className="space-y-2.5">
                <div className="text-sky-300 font-bold">Available Skill Points: {save.skillPoints}</div>
                {(
                  [
                    ['swingMastery', 'Tether Swing Mastery', 'Boosts pendulum velocity & jump arc'],
                    ['webCapacity', 'Bio-Reel Regeneration', 'Faster Web Shot & Web Boom recharge'],
                    ['combatPower', 'Kinetic Strike Power', 'Increases melee & finisher damage'],
                    ['armorPlating', 'Weave Armor Plating', 'Reduces incoming enemy & boss damage'],
                    ['vehicleTuning', 'Engine & Rotor Tuning', 'Increases top speed of all vehicles'],
                  ] as [keyof UpgradeState, string, string][]
                ).map(([key, title, desc]) => {
                  const lvl = save.upgrades[key];
                  return (
                    <div key={key} className="p-3 rounded-lg bg-slate-900 border border-slate-800 flex items-center justify-between gap-2">
                      <div>
                        <div className="font-bold">{title} (Lv. {lvl}/5)</div>
                        <div className="text-[11px] text-slate-400">{desc}</div>
                      </div>
                      <button
                        disabled={lvl >= 5 || save.skillPoints <= 0}
                        onClick={() => onUpgradeStat(key)}
                        className="px-3 py-1.5 rounded bg-amber-500 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 font-bold cursor-pointer"
                      >
                        {lvl >= 5 ? 'MAX' : 'UPGRADE (1 PT)'}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            {tab === 'vehicles' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {VEHICLES.map((v) => {
                  const unlocked = save.unlockedVehicles.includes(v.id);
                  return (
                    <div key={v.id} className="p-3 rounded-lg bg-slate-900 border border-slate-800 space-y-1.5">
                      <div className="font-bold text-sm">{v.name}</div>
                      <div className="text-[11px] text-slate-400">{v.description}</div>
                      <button
                        disabled={!unlocked && save.money < v.cost}
                        onClick={() => {
                          onSummonVehicle(v.type);
                          if (unlocked) onResume();
                        }}
                        className="w-full py-1.5 rounded bg-sky-600 hover:bg-sky-500 disabled:bg-slate-800 text-white font-bold cursor-pointer"
                      >
                        {unlocked ? 'SUMMON NEARBY' : `BUY AT GARAGE ($${v.cost})`}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

const NavBtn: React.FC<{ icon: React.ReactNode; label: string; active: boolean; onClick: () => void }> = ({
  icon,
  label,
  active,
  onClick,
}) => (
  <button
    onClick={onClick}
    className={`flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-bold cursor-pointer ${
      active ? 'bg-sky-600 text-white' : 'bg-slate-900/80 hover:bg-slate-800 text-slate-200'
    }`}
  >
    {icon}
    <span>{label}</span>
  </button>
);

const StatBox: React.FC<{ label: string; val: string | number }> = ({ label, val }) => (
  <div className="p-2.5 rounded-lg bg-slate-900 border border-slate-800">
    <div className="text-[10px] text-slate-400 uppercase">{label}</div>
    <div className="text-base font-extrabold text-slate-100 tabular-nums">{val}</div>
  </div>
);
