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
  Briefcase,
  Users,
} from 'lucide-react';
import {
  COLLECTIBLES,
  COMPANIONS,
  EASTER_EGGS,
  GADGETS,
  JOBS,
  MISSIONS,
  SHOP_ITEMS,
  SUITS,
  VEHICLES,
} from '../data/worldData';
import {
  SaveGameData,
  SuitAccessory,
  SuitCustomization,
  VehicleType,
  WeatherMode,
} from '../types/game';

export type PauseTab =
  | 'menu'
  | 'story'
  | 'missions'
  | 'jobs'
  | 'social'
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
  onStartJob: (id: string) => void;
  onEquipSuit: (id: string) => void;
  onCustomizeSuit: (suitId: string, custom: SuitCustomization) => void;
  onBuyOrEquipGadget: (id: string) => void;
  onUpgradeStat: (key: keyof SaveGameData['upgrades']) => void;
  onSummonVehicle: (type: VehicleType) => void;
  onUseInventoryItem: (itemId: string) => void;
  onSocialAction: (companionId: string, action: 'greet' | 'gift' | 'patrol' | 'joke') => void;
  onSetTime: (hour: number) => void;
  onSetWeather: (weather: WeatherMode) => void;
}

const CHROMA_SWATCHES = [
  { label: 'Cyan', hex: 0x0ea5e9 },
  { label: 'Crimson', hex: 0xbe123c },
  { label: 'Gold', hex: 0xfacc15 },
  { label: 'Emerald', hex: 0x10b981 },
  { label: 'Obsidian', hex: 0x18181b },
  { label: 'Violet', hex: 0x8b5cf6 },
];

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
  onStartJob,
  onEquipSuit,
  onCustomizeSuit,
  onBuyOrEquipGadget,
  onUpgradeStat,
  onSummonVehicle,
  onUseInventoryItem,
  onSocialAction,
  onSetTime,
  onSetWeather,
}) => {
  const [tab, setTab] = useState<PauseTab>(initialTab);
  const [savedNotice, setSavedNotice] = useState(false);

  const handleSave = () => {
    onSaveGame();
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 1800);
  };

  const equippedSuitCustom: SuitCustomization =
    save.suitCustomizations[save.equippedSuitId] || { accessory: 'none' };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center ui-backdrop p-2 sm:p-5">
      <div className="w-full max-w-4xl max-h-[92vh] flex flex-col rounded-xl bg-[#0b1324] border border-[#475569] text-[#f1f5f9] overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-2.5 border-b border-[#1e293b] bg-[#070b14]">
          <div>
            <h2 className="text-sm sm:text-base font-extrabold text-[#f8fafc]">
              {isSafeHouse ? 'SAFE HOUSE COMMAND HUB' : 'GAME PAUSED'}
            </h2>
            <div className="text-[11px] text-[#cbd5e1] tabular-nums">
              Level {save.level} · <span className="text-[#34d399] font-bold">${save.money}</span> · Skill Pts:{' '}
              <span className="text-[#fbbf24] font-bold">{save.skillPoints}</span> · Hero {save.heroRep} / Villain {save.villainRep}
            </div>
          </div>
          <div className="flex items-center gap-2">
            {savedNotice && <span className="text-xs font-bold text-[#34d399]">SAVED!</span>}
            <button
              onClick={onResume}
              className="px-4 py-1.5 rounded-lg bg-[#0ea5e9] hover:bg-[#38bdf8] text-[#020617] font-extrabold text-xs flex items-center gap-1.5 cursor-pointer"
            >
              <Play className="w-3.5 h-3.5 fill-current" /> RESUME
            </button>
          </div>
        </div>

        <div className="flex-1 flex flex-col sm:flex-row overflow-hidden">
          {/* Navigation Rail */}
          <div className="sm:w-48 border-b sm:border-b-0 sm:border-r border-[#1e293b] p-2 grid grid-cols-4 sm:flex sm:flex-col gap-1 overflow-y-auto bg-[#090f1d]">
            <NavBtn icon={<Play className="w-3.5 h-3.5 text-[#38bdf8]" />} label="Resume" active={false} onClick={onResume} />
            <NavBtn icon={<Camera className="w-3.5 h-3.5 text-[#38bdf8]" />} label="Photo Mode" active={false} onClick={onOpenPhotoMode} />
            <NavBtn icon={<BookOpen className="w-3.5 h-3.5 text-[#fbbf24]" />} label="Story" active={tab === 'story'} onClick={() => setTab('story')} />
            <NavBtn icon={<Compass className="w-3.5 h-3.5 text-[#34d399]" />} label="Big Map" active={false} onClick={onOpenMap} />
            <NavBtn icon={<Flag className="w-3.5 h-3.5 text-[#f59e0b]" />} label="Missions" active={tab === 'missions'} onClick={() => setTab('missions')} />
            <NavBtn icon={<Briefcase className="w-3.5 h-3.5 text-[#fb923c]" />} label="Jobs" active={tab === 'jobs'} onClick={() => setTab('jobs')} />
            <NavBtn icon={<Users className="w-3.5 h-3.5 text-[#34d399]" />} label="Social" active={tab === 'social'} onClick={() => setTab('social')} />
            <NavBtn icon={<Package className="w-3.5 h-3.5 text-[#a78bfa]" />} label="Inventory" active={tab === 'inventory'} onClick={() => setTab('inventory')} />
            <NavBtn icon={<Shield className="w-3.5 h-3.5 text-[#60a5fa]" />} label="Suits" active={tab === 'suits'} onClick={() => setTab('suits')} />
            <NavBtn icon={<Zap className="w-3.5 h-3.5 text-[#facc15]" />} label="Gadgets" active={tab === 'gadgets'} onClick={() => setTab('gadgets')} />
            <NavBtn icon={<ArrowUpCircle className="w-3.5 h-3.5 text-[#34d399]" />} label="Upgrades" active={tab === 'upgrades'} onClick={() => setTab('upgrades')} />
            <NavBtn icon={<Car className="w-3.5 h-3.5 text-[#fb923c]" />} label="Vehicles" active={tab === 'vehicles'} onClick={() => setTab('vehicles')} />
            <NavBtn icon={<Settings className="w-3.5 h-3.5 text-[#cbd5e1]" />} label="Settings" active={false} onClick={onOpenSettings} />
            <NavBtn icon={<Sliders className="w-3.5 h-3.5 text-[#cbd5e1]" />} label="Controls" active={false} onClick={onOpenControls} />
            <NavBtn icon={<Save className="w-3.5 h-3.5 text-[#34d399]" />} label="Save" active={false} onClick={handleSave} />
            <NavBtn icon={<LogOut className="w-3.5 h-3.5 text-[#fb7185]" />} label="Quit" active={false} onClick={onQuitToTitle} />
          </div>

          {/* Content Panel */}
          <div className="flex-1 p-3 sm:p-4 overflow-y-auto text-xs text-[#e2e8f0] space-y-3 bg-[#0b1324]">
            {tab === 'menu' && (
              <div className="space-y-3">
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  <StatBox label="Crimes Stopped" val={save.stats.crimesStopped} />
                  <StatBox label="Bosses Defeated" val={save.stats.bossesDefeated} />
                  <StatBox label="Jobs Completed" val={save.stats.jobsCompleted} />
                  <StatBox label="Tricks Landed" val={save.stats.tricksLanded} />
                  <StatBox label="Collectibles" val={`${save.collectedIds.length}/${COLLECTIBLES.length}`} />
                  <StatBox label="Easter Eggs" val={`${save.discoveredEasterEggs.length}/${EASTER_EGGS.length}`} />
                </div>

                <div className="p-3 rounded-lg bg-[#0f172a] border border-[#334155] space-y-2">
                  <div className="font-bold text-[#7dd3fc]">Time of Day Quick Shift</div>
                  <div className="flex flex-wrap gap-2">
                    <button onClick={() => onSetTime(8)} className="px-3 py-1.5 rounded bg-[#1e293b] hover:bg-[#334155] text-[#f8fafc] font-semibold cursor-pointer">Morning</button>
                    <button onClick={() => onSetTime(13)} className="px-3 py-1.5 rounded bg-[#1e293b] hover:bg-[#334155] text-[#f8fafc] font-semibold cursor-pointer">Noon</button>
                    <button onClick={() => onSetTime(18.5)} className="px-3 py-1.5 rounded bg-[#1e293b] hover:bg-[#334155] text-[#f8fafc] font-semibold cursor-pointer">Sunset</button>
                    <button onClick={() => onSetTime(22.5)} className="px-3 py-1.5 rounded bg-[#1e293b] hover:bg-[#334155] text-[#f8fafc] font-semibold cursor-pointer">Night</button>
                  </div>
                </div>

                <div className="p-3 rounded-lg bg-[#0f172a] border border-[#334155] space-y-2">
                  <div className="font-bold text-[#7dd3fc]">Dynamic Weather Control</div>
                  <div className="flex flex-wrap gap-1.5">
                    {(['clear', 'clouds', 'rain', 'snow', 'fog', 'storm'] as WeatherMode[]).map((w) => (
                      <button
                        key={w}
                        onClick={() => onSetWeather(w)}
                        className={`px-3 py-1.5 rounded font-bold uppercase cursor-pointer ${
                          save.weather === w
                            ? 'bg-[#0284c7] text-white'
                            : 'bg-[#1e293b] hover:bg-[#334155] text-[#f8fafc]'
                        }`}
                      >
                        {w}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="p-3 rounded-lg bg-[#0f172a] border border-[#334155] space-y-1.5">
                  <div className="font-bold text-[#fcd34d]">Alignment & Story Outcome</div>
                  <p className="text-[#cbd5e1] leading-relaxed">
                    {save.heroRep >= save.villainRep
                      ? 'Current Path: Protector of New Meridian (Allies trust you, NMPD assists in pursuits).'
                      : 'Current Path: Shadow Rogue (Black Market unlocked, NMPD stays on high alert).'}
                  </p>
                </div>
              </div>
            )}

            {tab === 'story' && (
              <div className="space-y-2.5">
                <div className="p-3 rounded-lg bg-[#0f172a] border border-[#0284c7] space-y-1">
                  <div className="font-extrabold text-sm text-[#7dd3fc]">
                    CAMPAIGN: SHADOWS OVER NEW MERIDIAN ({save.storyProgress}/5 Chapters)
                  </div>
                  <p className="text-[#cbd5e1]">
                    Reputation Alignment:{' '}
                    <span className="font-bold text-[#fcd34d]">
                      {save.heroRep >= save.villainRep ? 'Heroic Guardian Path' : 'Shadow Rogue Path'}
                    </span>
                  </p>
                </div>
                {MISSIONS.filter((m) => m.chapter).map((m) => {
                  const done = save.completedMissions.includes(m.id);
                  const unlocked = (m.chapter ? m.chapter - 1 : 0) <= save.storyProgress || done;
                  return (
                    <div
                      key={m.id}
                      className={`p-3 rounded-lg border flex items-center justify-between gap-3 ${
                        unlocked ? 'bg-[#0f172a] border-[#334155]' : 'bg-[#070b14] border-[#1e293b]'
                      }`}
                    >
                      <div>
                        <div className="text-[10px] font-bold uppercase text-[#fbbf24]">
                          Chapter {m.chapter} · {m.district}
                        </div>
                        <div className="font-bold text-sm text-[#f8fafc]">{m.title}</div>
                        <div className="text-[11px] text-[#cbd5e1]">{m.description}</div>
                      </div>
                      <button
                        disabled={!unlocked}
                        onClick={() => {
                          onStartMission(m.id);
                          onResume();
                        }}
                        className="px-3 py-1.5 rounded-lg bg-[#0284c7] hover:bg-[#0ea5e9] disabled:bg-[#1e293b] disabled:text-[#64748b] text-white font-bold shrink-0 cursor-pointer"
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
                    <div key={m.id} className="p-3 rounded-lg bg-[#0f172a] border border-[#334155] flex items-center justify-between gap-3">
                      <div className="space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-sm text-[#f8fafc]">{m.title}</span>
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#1e293b] uppercase text-[#fcd34d]">{m.type}</span>
                          {done && <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#064e3b] text-[#6ee7b7]">COMPLETED</span>}
                        </div>
                        <div className="text-[#cbd5e1]">{m.description}</div>
                        <div className="text-[11px] text-[#7dd3fc]">Reward: ${m.rewardMoney} · {m.rewardXp} XP</div>
                      </div>
                      <button
                        onClick={() => {
                          onStartMission(m.id);
                          onResume();
                        }}
                        className="px-3 py-1.5 rounded-lg bg-[#0284c7] hover:bg-[#0ea5e9] font-bold text-white shrink-0 cursor-pointer"
                      >
                        {done ? 'Replay' : 'Start'}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            {tab === 'jobs' && (
              <div className="space-y-2">
                <div className="p-3 rounded-lg bg-[#0f172a] border border-[#334155] flex items-center justify-between">
                  <div>
                    <div className="font-bold text-[#fb923c]">City Work & Side Contracts</div>
                    <div className="text-[11px] text-[#94a3b8]">Earn steady cash & hero reputation across New Meridian.</div>
                  </div>
                  <div className="font-bold text-[#34d399] tabular-nums">
                    Done: {save.completedJobs.length}/{JOBS.length}
                  </div>
                </div>
                {JOBS.map((j) => {
                  const done = save.completedJobs.includes(j.id);
                  return (
                    <div key={j.id} className="p-3 rounded-lg bg-[#0f172a] border border-[#334155] flex items-center justify-between gap-3">
                      <div className="space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-sm text-[#f8fafc]">{j.title}</span>
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#1e293b] uppercase text-[#fb923c]">{j.kind}</span>
                          {done && <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#064e3b] text-[#6ee7b7]">DONE</span>}
                        </div>
                        <div className="text-[#cbd5e1]">{j.description}</div>
                        <div className="text-[11px] text-[#7dd3fc]">
                          {j.district} · Timer {j.timeLimit}s · Pay ${j.rewardMoney} + {j.rewardXp} XP
                        </div>
                      </div>
                      <button
                        onClick={() => {
                          onStartJob(j.id);
                          onResume();
                        }}
                        className="px-3 py-1.5 rounded-lg bg-[#d97706] hover:bg-[#f59e0b] text-[#020617] font-extrabold shrink-0 cursor-pointer"
                      >
                        Start Job
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            {tab === 'social' && (
              <div className="space-y-2.5">
                <div className="p-3 rounded-lg bg-[#0f172a] border border-[#334155]">
                  <div className="font-bold text-[#34d399]">Allies & Social Bonds</div>
                  <div className="text-[11px] text-[#94a3b8]">
                    Meet companions in the city to greet, joke, exchange gifts, or recruit them onto active patrol!
                  </div>
                </div>
                {COMPANIONS.map((c) => {
                  const bond = save.relationships[c.id] ?? 15;
                  const isPatrol = save.activeCompanionId === c.id;
                  const favItem = SHOP_ITEMS.find((i) => i.id === c.favoriteItemId);
                  return (
                    <div key={c.id} className="p-3 rounded-lg bg-[#0f172a] border border-[#334155] space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <span
                              className="w-3 h-3 rounded-full inline-block"
                              style={{ backgroundColor: c.color }}
                            />
                            <span className="font-bold text-sm text-[#f8fafc]">{c.name}</span>
                            {isPatrol && (
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#064e3b] text-[#6ee7b7] font-bold">
                                ACTIVE PATROL ALLY
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-[#7dd3fc]">{c.role} · {c.district}</div>
                          <p className="text-[11px] text-[#cbd5e1] mt-1">{c.bio}</p>
                          {favItem && (
                            <div className="text-[10px] text-[#fbbf24] mt-0.5">Favorite Gift: {favItem.name}</div>
                          )}
                        </div>
                        <div className="text-right shrink-0">
                          <div className="text-[11px] font-bold text-[#34d399] tabular-nums">Bond {bond}/100</div>
                          <div className="w-20 h-1.5 mt-1 rounded bg-[#1e293b] overflow-hidden">
                            <div className="h-full bg-[#10b981]" style={{ width: `${bond}%` }} />
                          </div>
                        </div>
                      </div>
                      <div className="flex gap-2">
                        <button
                          onClick={() => onSocialAction(c.id, 'patrol')}
                          className={`px-3 py-1 rounded font-bold cursor-pointer ${
                            isPatrol ? 'bg-[#be123c] text-white' : 'bg-[#0284c7] text-white'
                          }`}
                        >
                          {isPatrol ? 'Dismiss Patrol' : 'Call Patrol Ally'}
                        </button>
                        <button
                          onClick={() => onSocialAction(c.id, 'gift')}
                          className="px-3 py-1 rounded bg-[#f59e0b] text-[#020617] font-bold cursor-pointer"
                        >
                          Send Gift
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {tab === 'inventory' && (
              <div className="space-y-3">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <StatBox label="Nano-Medkits" val={save.medkits} />
                  <StatBox label="Energy Rations" val={save.foodSnacks} />
                  <StatBox label="Safe Houses" val={save.ownedSafeHouses.length} />
                  <StatBox label="Total Points" val={save.points} />
                </div>

                <div className="font-bold text-[#94a3b8] uppercase pt-1">Field Bag & Loot</div>
                <div className="space-y-1.5">
                  {SHOP_ITEMS.filter((it) => (save.itemInventory[it.id] || 0) > 0).length === 0 ? (
                    <div className="p-3 rounded bg-[#0f172a] border border-[#334155] text-[#94a3b8]">
                      No special rations, tech loot, or gifts in bag. Visit shops or stop crimes!
                    </div>
                  ) : (
                    SHOP_ITEMS.filter((it) => (save.itemInventory[it.id] || 0) > 0).map((it) => {
                      const count = save.itemInventory[it.id] || 0;
                      const usable = it.effectKind !== 'loot_or_gift';
                      return (
                        <div key={it.id} className="p-2.5 rounded bg-[#0f172a] border border-[#334155] flex items-center justify-between gap-2">
                          <div>
                            <div className="font-bold text-[#f8fafc]">{it.name} (x{count})</div>
                            <div className="text-[11px] text-[#cbd5e1]">{it.description}</div>
                          </div>
                          {usable ? (
                            <button
                              onClick={() => onUseInventoryItem(it.id)}
                              className="px-3 py-1 rounded bg-[#059669] hover:bg-[#10b981] text-white font-bold shrink-0 cursor-pointer"
                            >
                              USE
                            </button>
                          ) : (
                            <span className="text-[11px] text-[#fbbf24] font-bold shrink-0">Sell ${it.sellPrice}</span>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>

                <div className="font-bold text-[#94a3b8] uppercase pt-2">Discovered Easter Eggs</div>
                {EASTER_EGGS.map((e) => {
                  const found = save.discoveredEasterEggs.includes(e.id);
                  return (
                    <div key={e.id} className="p-2.5 rounded bg-[#0f172a] border border-[#334155] flex justify-between gap-2">
                      <div>
                        <div className="font-bold text-[#f8fafc]">{found ? e.title : '??? Hidden Secret'}</div>
                        <div className="text-[11px] text-[#cbd5e1]">
                          {found ? `Discovered! (+$${e.rewardMoney} / +${e.rewardXp} XP)` : e.hint}
                        </div>
                      </div>
                      <span className={found ? 'text-[#34d399] font-bold shrink-0' : 'text-[#94a3b8] shrink-0'}>
                        {found ? 'FOUND' : 'LOCKED'}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}

            {tab === 'suits' && (
              <div className="space-y-3">
                {/* Suit Customization Studio */}
                <div className="p-3 rounded-lg bg-[#0f172a] border border-[#0284c7] space-y-2.5">
                  <div className="font-bold text-[#7dd3fc]">Customize Active Suit ({SUITS.find((s) => s.id === save.equippedSuitId)?.name})</div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[11px] text-[#cbd5e1] mr-1">Primary Chroma:</span>
                    {CHROMA_SWATCHES.map((sw) => (
                      <button
                        key={sw.label}
                        title={sw.label}
                        onClick={() =>
                          onCustomizeSuit(save.equippedSuitId, {
                            ...equippedSuitCustom,
                            primaryColor: sw.hex,
                          })
                        }
                        className="w-5 h-5 rounded-full border-2 border-white cursor-pointer"
                        style={{ backgroundColor: `#${sw.hex.toString(16).padStart(6, '0')}` }}
                      />
                    ))}
                    <button
                      onClick={() =>
                        onCustomizeSuit(save.equippedSuitId, {
                          ...equippedSuitCustom,
                          primaryColor: undefined,
                          accentColor: undefined,
                        })
                      }
                      className="px-2 py-0.5 rounded bg-[#1e293b] text-[10px] font-bold text-[#cbd5e1] cursor-pointer"
                    >
                      Reset Default
                    </button>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] text-[#cbd5e1] mr-1">Accessory:</span>
                    {(['none', 'cape', 'wings', 'scarf'] as SuitAccessory[]).map((acc) => (
                      <button
                        key={acc}
                        onClick={() =>
                          onCustomizeSuit(save.equippedSuitId, {
                            ...equippedSuitCustom,
                            accessory: acc,
                          })
                        }
                        className={`px-2.5 py-1 rounded text-[11px] font-bold uppercase cursor-pointer ${
                          equippedSuitCustom.accessory === acc
                            ? 'bg-[#f59e0b] text-[#020617]'
                            : 'bg-[#1e293b] text-[#e2e8f0]'
                        }`}
                      >
                        {acc}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {SUITS.map((s) => {
                    const unlocked = save.unlockedSuits.includes(s.id);
                    const equipped = save.equippedSuitId === s.id;
                    const statText = `Speed x${s.speedBonus.toFixed(2)} · Swing x${s.swingBonus.toFixed(2)} · Dmg x${s.damageBonus.toFixed(2)}`;
                    return (
                      <div key={s.id} className="p-3 rounded-lg bg-[#0f172a] border border-[#334155] space-y-1.5">
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-sm text-[#f8fafc]">{s.name}</span>
                          <span
                            className="w-4 h-4 rounded-full border border-white"
                            style={{ backgroundColor: `#${s.primaryColor.toString(16).padStart(6, '0')}` }}
                          />
                        </div>
                        <p className="text-[11px] text-[#cbd5e1]">{s.description}</p>
                        <div className="text-[11px] text-[#7dd3fc] font-semibold">{statText}</div>
                        <button
                          disabled={!unlocked && save.money < s.cost}
                          onClick={() => onEquipSuit(s.id)}
                          className={`w-full py-1.5 rounded font-bold cursor-pointer ${
                            equipped
                              ? 'bg-[#059669] text-white'
                              : unlocked
                                ? 'bg-[#0284c7] hover:bg-[#0ea5e9] text-white'
                                : save.money >= s.cost
                                  ? 'bg-[#f59e0b] text-[#020617]'
                                  : 'bg-[#1e293b] text-[#64748b] cursor-not-allowed'
                          }`}
                        >
                          {equipped ? 'EQUIPPED' : unlocked ? 'EQUIP' : `BUY $${s.cost}`}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {tab === 'gadgets' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {GADGETS.map((g) => {
                  const unlocked = save.unlockedGadgets.includes(g.id);
                  const equipped = save.equippedGadgetId === g.id;
                  return (
                    <div key={g.id} className="p-3 rounded-lg bg-[#0f172a] border border-[#334155] space-y-1.5">
                      <div className="font-bold text-sm text-[#f8fafc]">{g.name}</div>
                      <p className="text-[11px] text-[#cbd5e1]">{g.description}</p>
                      <button
                        disabled={!unlocked && save.money < g.cost}
                        onClick={() => onBuyOrEquipGadget(g.id)}
                        className={`w-full py-1.5 rounded font-bold cursor-pointer ${
                          equipped
                            ? 'bg-[#059669] text-white'
                            : unlocked
                              ? 'bg-[#0284c7] text-white'
                              : save.money >= g.cost
                                ? 'bg-[#f59e0b] text-[#020617]'
                                : 'bg-[#1e293b] text-[#64748b]'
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
                <div className="text-[#7dd3fc] font-bold">Available Skill Points: {save.skillPoints}</div>
                {(
                  [
                    ['swingMastery', 'Tether Swing Mastery', 'Boosts pendulum velocity & jump arc'],
                    ['webCapacity', 'Bio-Reel Regeneration', 'Faster Web Shot & Web Boom recharge'],
                    ['combatPower', 'Kinetic Strike Power', 'Increases melee & finisher damage'],
                    ['armorPlating', 'Weave Armor Plating', 'Reduces incoming enemy & boss damage'],
                    ['vehicleTuning', 'Engine & Rotor Tuning', 'Increases top speed of all vehicles'],
                  ] as [keyof SaveGameData['upgrades'], string, string][]
                ).map(([key, title, desc]) => {
                  const lvl = save.upgrades[key];
                  return (
                    <div key={key} className="p-3 rounded-lg bg-[#0f172a] border border-[#334155] flex items-center justify-between gap-2">
                      <div>
                        <div className="font-bold text-[#f8fafc]">{title} (Lv. {lvl}/5)</div>
                        <div className="text-[11px] text-[#cbd5e1]">{desc}</div>
                      </div>
                      <button
                        disabled={lvl >= 5 || save.skillPoints <= 0}
                        onClick={() => onUpgradeStat(key)}
                        className="px-3 py-1.5 rounded bg-[#f59e0b] disabled:bg-[#1e293b] disabled:text-[#64748b] text-[#020617] font-bold cursor-pointer"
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
                  const unlocked = save.ownedVehicles.includes(v.type);
                  return (
                    <div key={v.type} className="p-3 rounded-lg bg-[#0f172a] border border-[#334155] space-y-1.5">
                      <div className="font-bold text-sm text-[#f8fafc]">{v.name}</div>
                      <div className="text-[11px] text-[#cbd5e1]">{v.description}</div>
                      <button
                        disabled={!unlocked && save.money < v.cost}
                        onClick={() => {
                          onSummonVehicle(v.type);
                          if (unlocked) onResume();
                        }}
                        className="w-full py-1.5 rounded bg-[#0284c7] hover:bg-[#0ea5e9] disabled:bg-[#1e293b] disabled:text-[#64748b] text-white font-bold cursor-pointer"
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
    className={`flex items-center gap-1.5 px-2.5 py-2 rounded-lg text-[11px] sm:text-xs font-bold cursor-pointer border ${
      active
        ? 'bg-[#0284c7] border-[#38bdf8] text-white'
        : 'bg-[#0f172a] hover:bg-[#1e293b] border-[#1e293b] text-[#e2e8f0]'
    }`}
  >
    {icon}
    <span className="truncate">{label}</span>
  </button>
);

const StatBox: React.FC<{ label: string; val: string | number }> = ({ label, val }) => (
  <div className="p-2.5 rounded-lg bg-[#0f172a] border border-[#334155]">
    <div className="text-[10px] text-[#94a3b8] uppercase">{label}</div>
    <div className="text-base font-extrabold text-[#f8fafc] tabular-nums">{val}</div>
  </div>
);
