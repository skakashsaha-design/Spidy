import React, { useEffect, useRef, useState } from 'react';
import {
  Pause,
  ShieldAlert,
  Sparkles,
  Crosshair,
  Car,
  Store,
  Home,
  DoorOpen,
  Heart,
  Zap,
  Smile,
  Radio,
  Maximize2,
} from 'lucide-react';
import {
  ActionButtonId,
  ControlSettings,
  DialogueLine,
  EmoteType,
  HudSnapshot,
} from '../types/game';

interface GameHUDProps {
  hud: HudSnapshot;
  ctrl: ControlSettings;
  dialogue: DialogueLine[] | null;
  dialogueIndex: number;
  onAdvanceDialogue: () => void;
  onSkipDialogue: () => void;
  onPause: () => void;
  onOpenMap: () => void;
  onJoystick: (x: number, y: number) => void;
  onAction: (action: ActionButtonId) => void;
  onSwingHeld: (held: boolean) => void;
  onBlockHeld: (held: boolean) => void;
  onToggleVehicle: () => void;
  onUseMedkit: () => void;
  onUseGadget: () => void;
  onEmote: (emote: EmoteType) => void;
  onToggleRadio: () => void;
}

export const GameHUD: React.FC<GameHUDProps> = ({
  hud,
  ctrl,
  dialogue,
  dialogueIndex,
  onAdvanceDialogue,
  onSkipDialogue,
  onPause,
  onOpenMap,
  onJoystick,
  onAction,
  onSwingHeld,
  onBlockHeld,
  onToggleVehicle,
  onUseMedkit,
  onUseGadget,
  onEmote,
  onToggleRadio,
}) => {
  const [joyOffset, setJoyOffset] = useState({ x: 0, y: 0 });
  const joyPointerId = useRef<number | null>(null);
  const joyCenter = useRef({ x: 0, y: 0 });
  const [isTouchDevice, setIsTouchDevice] = useState(false);
  const [emoteWheelOpen, setEmoteWheelOpen] = useState(false);
  const miniMapRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    setIsTouchDevice('ontouchstart' in window || navigator.maxTouchPoints > 0);
  }, []);

  // Render live Canvas 2D Mini Map
  useEffect(() => {
    const canvas = miniMapRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const s = canvas.width;
    const half = s / 2;
    const scale = 0.52;

    const biomeBg =
      hud.inCave
        ? '#1e1b4b'
        : hud.biome === 'jungle'
          ? '#14532d'
          : hud.biome === 'desert'
            ? '#78350f'
            : hud.biome === 'ocean' || hud.biome === 'beach'
              ? '#0e7490'
              : '#0f172a';
    ctx.fillStyle = biomeBg;
    ctx.fillRect(0, 0, s, s);

    // Subtle radar rings
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.22)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(half, half, half * 0.45, 0, Math.PI * 2);
    ctx.arc(half, half, half * 0.85, 0, Math.PI * 2);
    ctx.stroke();

    // City street grid hint relative to player
    if (!hud.inCave && Math.abs(hud.playerX) < 160 && Math.abs(hud.playerZ) < 160) {
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
      ctx.lineWidth = 2;
      [-60, 0, 60].forEach((road) => {
        const rx = half + (road - hud.playerX) * scale;
        const rz = half + (road - hud.playerZ) * scale;
        ctx.beginPath();
        ctx.moveTo(rx, 0);
        ctx.lineTo(rx, s);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, rz);
        ctx.lineTo(s, rz);
        ctx.stroke();
      });
    }

    // Nearby NPCs
    hud.nearbyNpcs.forEach((n) => {
      const nx = half + (n.x - hud.playerX) * scale;
      const nz = half + (n.z - hud.playerZ) * scale;
      if (nx < 2 || nx > s - 2 || nz < 2 || nz > s - 2) return;
      ctx.fillStyle =
        n.role === 'boss' || n.role === 'criminal'
          ? '#f43f5e'
          : n.role === 'police'
            ? '#38bdf8'
            : '#34d399';
      ctx.beginPath();
      ctx.arc(nx, nz, n.role === 'boss' ? 3.5 : 2.2, 0, Math.PI * 2);
      ctx.fill();
    });

    // Active Crime
    if (hud.activeCrime) {
      const cx = Math.max(5, Math.min(s - 5, half + (hud.activeCrime.x - hud.playerX) * scale));
      const cz = Math.max(5, Math.min(s - 5, half + (hud.activeCrime.z - hud.playerZ) * scale));
      ctx.fillStyle = '#fb7185';
      ctx.fillRect(cx - 3, cz - 3, 6, 6);
    }

    // Waypoint
    if (hud.waypoint) {
      const wx = Math.max(5, Math.min(s - 5, half + (hud.waypoint.x - hud.playerX) * scale));
      const wz = Math.max(5, Math.min(s - 5, half + (hud.waypoint.z - hud.playerZ) * scale));
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.arc(wx, wz, 3.8, 0, Math.PI * 2);
      ctx.fill();
    }

    // Player heading arrow at center
    ctx.save();
    ctx.translate(half, half);
    ctx.rotate(-hud.playerYaw + Math.PI);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(0, -5);
    ctx.lineTo(4, 4);
    ctx.lineTo(-4, 4);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }, [hud.playerX, hud.playerZ, hud.playerYaw, hud.biome, hud.inCave, hud.nearbyNpcs, hud.waypoint, hud.activeCrime]);

  const showTouch =
    ctrl.showTouchControls === 'always' ||
    (ctrl.showTouchControls === 'auto' && isTouchDevice);

  const handleJoyDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    joyPointerId.current = e.pointerId;
    const rect = e.currentTarget.getBoundingClientRect();
    joyCenter.current = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    updateJoy(e.clientX, e.clientY);
  };

  const handleJoyMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (joyPointerId.current !== e.pointerId) return;
    e.stopPropagation();
    updateJoy(e.clientX, e.clientY);
  };

  const handleJoyUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (joyPointerId.current !== e.pointerId) return;
    e.stopPropagation();
    joyPointerId.current = null;
    setJoyOffset({ x: 0, y: 0 });
    onJoystick(0, 0);
  };

  const updateJoy = (cx: number, cy: number) => {
    const maxR = 40;
    const dx = cx - joyCenter.current.x;
    const dy = cy - joyCenter.current.y;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(maxR, dist);
    const ang = Math.atan2(dy, dx);
    const ox = Math.cos(ang) * clamped;
    const oy = Math.sin(ang) * clamped;
    setJoyOffset({ x: ox, y: oy });
    onJoystick(ox / maxR, oy / maxR);
  };

  const formatTime = (h: number) => {
    const hr = Math.floor(h);
    const min = Math.floor((h - hr) * 60);
    return `${String(hr).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
  };

  const requestLandscapeFullscreen = () => {
    try {
      const docEl = document.documentElement;
      if (!document.fullscreenElement && docEl.requestFullscreen) {
        void docEl.requestFullscreen().then(() => {
          const ori = screen.orientation as ScreenOrientation & { lock?: (mode: string) => Promise<void> };
          ori?.lock?.('landscape').catch(() => {});
        });
      } else if (document.fullscreenElement && document.exitFullscreen) {
        void document.exitFullscreen();
      }
    } catch {
      // ignore on unsupported browsers
    }
  };

  const isLeftHanded = ctrl.preset === 'left_handed';
  const btnList = (Object.keys(ctrl.buttons) as ActionButtonId[]).filter(
    (id) => ctrl.buttons[id].visible,
  );

  const activeLine = dialogue && dialogue[dialogueIndex] ? dialogue[dialogueIndex] : null;

  return (
    <div className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between p-2 sm:p-3">
      {/* TOP PERIMETER BAR */}
      <div className="flex items-start justify-between gap-2">
        {/* Top-Left: Vitals, Radio, Reputation, Money */}
        <div className="bg-[#070b14]/88 border border-slate-700/80 rounded-lg px-2.5 py-2 w-48 sm:w-56 space-y-1">
          <div className="flex items-center justify-between text-[10px] font-bold">
            <span className="text-sky-300">LVL {hud.level}</span>
            <span className="text-emerald-400 tabular-nums">${hud.money}</span>
            <span className="text-slate-400 uppercase">{hud.biome}</span>
          </div>

          <div className="space-y-0.5">
            <div className="flex justify-between text-[9px] text-slate-300 tabular-nums">
              <span>HP</span>
              <span>{hud.health}/{hud.maxHealth}</span>
            </div>
            <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-emerald-500 transition-all duration-100"
                style={{ width: `${Math.max(0, (hud.health / hud.maxHealth) * 100)}%` }}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            <div>
              <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                <div className="h-full bg-sky-400" style={{ width: `${Math.max(0, (hud.webAmmo / hud.maxWebAmmo) * 100)}%` }} />
              </div>
              <div className="text-[9px] text-sky-300 mt-0.5 tabular-nums">WEB {hud.webAmmo}%</div>
            </div>
            <div>
              <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                <div className="h-full bg-amber-400" style={{ width: `${hud.specialCharge}%` }} />
              </div>
              <div className="text-[9px] text-amber-300 mt-0.5 tabular-nums">SPEC {hud.specialCharge}%</div>
            </div>
          </div>

          <div className="flex items-center justify-between gap-1 text-[9px] pt-0.5 border-t border-slate-800">
            <span className="text-sky-400 font-bold tabular-nums">H:{hud.heroRep}</span>
            <span className="text-slate-400 tabular-nums">{formatTime(hud.timeOfDay)} · {hud.fps}FPS</span>
            <span className="text-rose-400 font-bold tabular-nums">V:{hud.villainRep}</span>
          </div>

          {/* Dynamic In-Game Radio Indicator */}
          <button
            onClick={onToggleRadio}
            className="pointer-events-auto w-full flex items-center justify-between px-2 py-0.5 rounded bg-slate-900/95 border border-slate-700/80 text-[9px] text-sky-300 hover:bg-slate-800 cursor-pointer"
            title="Toggle In-Game Radio"
          >
            <span className="flex items-center gap-1 truncate font-bold">
              <Radio className="w-2.5 h-2.5 text-amber-400 shrink-0" />
              {hud.radioStation}
            </span>
            <span className="text-slate-400 uppercase">{hud.radioStation === 'Radio Off' ? 'OFF' : 'FM'}</span>
          </button>
        </div>

        {/* Top-Center: Boss Bar / Stealth / Combo / Toast */}
        <div className="flex flex-col items-center gap-1 max-w-xs sm:max-w-sm">
          {hud.bossName && (
            <div className="bg-[#070b14]/92 border border-rose-600/70 rounded-lg px-3 py-1.5 w-52 sm:w-68">
              <div className="flex justify-between text-[10px] font-extrabold text-rose-300">
                <span>{hud.bossName}</span>
                <span>PHASE {hud.bossPhase}</span>
              </div>
              <div className="h-2 mt-1 rounded bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-rose-500"
                  style={{ width: `${(hud.bossHealth / Math.max(1, hud.bossMaxHealth)) * 100}%` }}
                />
              </div>
            </div>
          )}

          {hud.isStealth && (
            <div className="bg-[#070b14]/90 border border-violet-500/60 rounded px-3 py-1 flex items-center gap-2 text-[10px]">
              <span className="font-bold text-violet-300">STEALTH</span>
              <div className="w-16 h-1.5 rounded bg-slate-800 overflow-hidden">
                <div
                  className={`h-full ${hud.stealthDetection > 65 ? 'bg-rose-500' : 'bg-amber-400'}`}
                  style={{ width: `${hud.stealthDetection}%` }}
                />
              </div>
              <span className="tabular-nums text-slate-300">{hud.stealthDetection}%</span>
            </div>
          )}

          {hud.comboCount > 0 && (
            <div className="bg-[#070b14]/90 border border-amber-500/70 rounded px-3 py-1 text-center">
              <div className="text-[11px] font-black text-amber-400 tabular-nums">
                {hud.comboCount} HIT · x{hud.comboMultiplier}
              </div>
              {hud.trickFeed && <div className="text-[9px] font-bold text-sky-300">{hud.trickFeed}</div>}
            </div>
          )}

          {hud.policeWanted > 0 && (
            <div className="bg-rose-950/90 border border-rose-500 rounded px-2.5 py-0.5 text-[10px] font-bold text-rose-200 flex items-center gap-1">
              <ShieldAlert className="w-3 h-3" /> NMPD ALERT {hud.policeWanted}
            </div>
          )}

          {hud.toastMessage && (
            <div className="bg-[#0f172a]/95 border border-sky-500/70 rounded-lg px-3 py-1 text-xs font-bold text-sky-200 shadow-lg text-center">
              {hud.toastMessage}
            </div>
          )}
        </div>

        {/* Top-Right: Live Canvas Mini Map + Landscape Fullscreen + Pause */}
        <div className="flex flex-col items-end gap-1">
          <div className="flex items-start gap-1.5 pointer-events-auto">
            <button
              onClick={onOpenMap}
              className="rounded-lg bg-[#082f49]/95 border border-sky-500/60 relative overflow-hidden cursor-pointer p-0.5"
              title="Open Big Map"
            >
              <canvas ref={miniMapRef} width={76} height={76} className="w-16 h-16 sm:w-20 sm:h-20 rounded block" />
              <span className="absolute bottom-1 right-1 px-1 rounded bg-black/70 text-[8px] font-bold text-sky-200">
                BIG MAP
              </span>
            </button>

            <div className="flex flex-col gap-1">
              <button
                onClick={onPause}
                className="p-2 rounded-lg bg-[#070b14]/90 border border-slate-700 hover:bg-slate-800 text-slate-100 cursor-pointer"
                title="Pause Menu (Esc)"
              >
                <Pause className="w-4 h-4" />
              </button>
              <button
                onClick={requestLandscapeFullscreen}
                className="p-2 rounded-lg bg-[#070b14]/90 border border-slate-700 hover:bg-slate-800 text-sky-300 cursor-pointer"
                title="Landscape Fullscreen"
              >
                <Maximize2 className="w-4 h-4" />
              </button>
            </div>
          </div>

          {hud.activeMission && (
            <div className="bg-[#070b14]/88 border border-amber-500/50 rounded-lg px-2 py-1 max-w-[175px] sm:max-w-[210px] text-right">
              <div className="text-[10px] font-extrabold text-amber-400 uppercase truncate">
                {hud.activeMission.title}
              </div>
              <div className="text-[9px] text-slate-200 leading-tight mt-0.5">
                {hud.missionProgressText}
              </div>
              {hud.missionTimer > 0 && (
                <div className="text-[10px] font-bold text-rose-400 tabular-nums mt-0.5">
                  {hud.missionTimer}s
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* EMOTE WHEEL POPUP */}
      {emoteWheelOpen && !activeLine && (
        <div className="pointer-events-auto self-center my-auto relative w-48 h-48 flex items-center justify-center">
          <div className="absolute inset-4 rounded-full bg-[#070b14]/92 border-2 border-sky-500/70" />
          <button
            onClick={() => {
              onEmote('wave');
              setEmoteWheelOpen(false);
            }}
            className="absolute top-0 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold cursor-pointer"
          >
            Wave
          </button>
          <button
            onClick={() => {
              onEmote('celebrate');
              setEmoteWheelOpen(false);
            }}
            className="absolute right-0 px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-extrabold cursor-pointer"
          >
            Celebrate
          </button>
          <button
            onClick={() => {
              onEmote('salute');
              setEmoteWheelOpen(false);
            }}
            className="absolute bottom-0 px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-extrabold cursor-pointer"
          >
            Salute
          </button>
          <button
            onClick={() => {
              onEmote('taunt');
              setEmoteWheelOpen(false);
            }}
            className="absolute left-0 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-extrabold cursor-pointer"
          >
            Taunt
          </button>
          <button
            onClick={() => setEmoteWheelOpen(false)}
            className="relative z-10 w-12 h-12 rounded-full bg-slate-800 border border-slate-600 text-[10px] font-bold text-slate-300 cursor-pointer"
          >
            CLOSE
          </button>
        </div>
      )}

      {/* BOTTOM DIALOGUE + CONTEXT PROMPTS + TOUCH CONTROLS */}
      <div className="relative flex-1 flex flex-col justify-end">
        <div className="pointer-events-auto self-center mb-1.5 flex flex-wrap items-center justify-center gap-1.5">
          {(hud.nearbyVehicle || hud.activeVehicle) && (
            <button
              onClick={onToggleVehicle}
              className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-[11px] cursor-pointer"
            >
              <Car className="w-3.5 h-3.5" />
              {hud.activeVehicle ? 'EXIT [V]' : `ENTER ${hud.nearbyVehicle?.toUpperCase()} [V]`}
            </button>
          )}
          {hud.nearbyShop && (
            <button
              onClick={() => onAction('grab')}
              className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-[11px] cursor-pointer"
            >
              <Store className="w-3.5 h-3.5" />
              {hud.nearbyShop.name.toUpperCase()} [G]
            </button>
          )}
          {hud.nearbySafeHouse && (
            <button
              onClick={() => onAction('grab')}
              className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-extrabold text-[11px] cursor-pointer"
            >
              <Home className="w-3.5 h-3.5" />
              SAFE HOUSE [G]
            </button>
          )}
          {(hud.nearbyEnterable || hud.insideInterior) && (
            <button
              onClick={() => onAction('grab')}
              className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-violet-500 hover:bg-violet-400 text-white font-extrabold text-[11px] cursor-pointer"
            >
              <DoorOpen className="w-3.5 h-3.5" />
              {hud.insideInterior ? 'EXIT [G]' : `ENTER ${hud.nearbyEnterable?.toUpperCase()} [G]`}
            </button>
          )}
          {hud.grabbedObjectLabel && (
            <div className="px-2.5 py-1 rounded-lg bg-sky-900/95 border border-sky-400 text-[10px] font-bold text-sky-100 flex items-center gap-1">
              <Crosshair className="w-3 h-3" /> {hud.grabbedObjectLabel} [G]
            </div>
          )}

          {/* Emote Wheel Trigger + Medkit + Gadget */}
          <button
            onClick={() => setEmoteWheelOpen((o) => !o)}
            className={`flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-bold cursor-pointer ${
              emoteWheelOpen
                ? 'bg-amber-500 border-amber-300 text-slate-950'
                : 'bg-[#070b14]/90 border-amber-500/60 text-amber-300'
            }`}
          >
            <Smile className="w-3.5 h-3.5" /> EMOTES
          </button>
          <button
            onClick={onUseMedkit}
            className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#070b14]/90 border border-emerald-600/60 text-emerald-300 text-[11px] font-bold cursor-pointer"
          >
            <Heart className="w-3.5 h-3.5" /> MED ({hud.medkits})
          </button>
          <button
            onClick={onUseGadget}
            className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#070b14]/90 border border-sky-600/60 text-sky-300 text-[11px] font-bold cursor-pointer"
          >
            <Zap className="w-3.5 h-3.5" /> GADGET
          </button>
        </div>

        {/* Story / NPC Dialogue Box */}
        {activeLine && (
          <div className="pointer-events-auto self-center w-full max-w-xl mb-1 bg-[#070b14]/95 border border-sky-500/60 rounded-xl p-3 space-y-1.5 shadow-xl">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="text-xs font-extrabold uppercase tracking-wide" style={{ color: activeLine.color }}>
                  {activeLine.speaker}
                </span>
                <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-300">
                  {activeLine.role}
                </span>
              </div>
              <div className="flex gap-2">
                <button onClick={onSkipDialogue} className="text-[11px] text-slate-400 hover:text-slate-200 cursor-pointer">
                  Skip
                </button>
                <button
                  onClick={onAdvanceDialogue}
                  className="px-2.5 py-0.5 rounded bg-sky-600 hover:bg-sky-500 text-[11px] font-bold text-white cursor-pointer"
                >
                  Next
                </button>
              </div>
            </div>
            <p className="text-xs sm:text-sm text-slate-100 leading-relaxed">{activeLine.text}</p>
          </div>
        )}

        {/* TOUCHSCREEN VIRTUAL JOYSTICK & CUSTOMIZABLE ACTION BUTTONS */}
        {showTouch && !activeLine && (
          <>
            <div
              onPointerDown={handleJoyDown}
              onPointerMove={handleJoyMove}
              onPointerUp={handleJoyUp}
              onPointerCancel={handleJoyUp}
              className={`pointer-events-auto absolute bottom-4 ${
                isLeftHanded ? 'right-5' : 'left-4'
              } w-24 h-24 sm:w-28 sm:h-28 rounded-full bg-[#070b14]/65 border-2 border-slate-500/60 flex items-center justify-center touch-none`}
            >
              <div
                className="w-10 h-10 rounded-full bg-sky-400/85 border-2 border-white shadow-md"
                style={{ transform: `translate(${joyOffset.x}px, ${joyOffset.y}px)` }}
              />
            </div>

            {btnList.map((id) => {
              const b = ctrl.buttons[id];
              const sizePx = Math.round(44 * b.scale * ctrl.buttonScale);
              const style: React.CSSProperties = {
                width: `${sizePx}px`,
                height: `${sizePx}px`,
                bottom: `${b.yPercent}%`,
                ...(isLeftHanded ? { left: `${b.xPercent}%` } : { right: `${b.xPercent}%` }),
              };
              const isAccent =
                id === 'melee'
                  ? 'bg-rose-600/85 border-rose-300'
                  : id === 'swing'
                    ? 'bg-sky-500/85 border-sky-200'
                    : id === 'special'
                      ? 'bg-amber-500/85 border-amber-200 text-slate-950'
                      : 'bg-[#0b1324]/85 border-slate-400/70';

              if (id === 'swing') {
                return (
                  <button
                    key={id}
                    style={style}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      onSwingHeld(true);
                    }}
                    onPointerUp={(e) => {
                      e.stopPropagation();
                      onSwingHeld(false);
                    }}
                    onPointerCancel={() => onSwingHeld(false)}
                    className={`pointer-events-auto absolute rounded-full border-2 ${isAccent} flex flex-col items-center justify-center font-extrabold text-[9px] text-white active:scale-90 touch-none`}
                  >
                    {b.label}
                  </button>
                );
              }

              if (id === 'block') {
                return (
                  <button
                    key={id}
                    style={style}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      onBlockHeld(true);
                    }}
                    onPointerUp={(e) => {
                      e.stopPropagation();
                      onBlockHeld(false);
                    }}
                    onPointerCancel={() => onBlockHeld(false)}
                    className={`pointer-events-auto absolute rounded-full border-2 ${isAccent} flex flex-col items-center justify-center font-extrabold text-[9px] text-white active:scale-90 touch-none`}
                  >
                    {b.label}
                  </button>
                );
              }

              return (
                <button
                  key={id}
                  style={style}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    onAction(id);
                  }}
                  className={`pointer-events-auto absolute rounded-full border-2 ${isAccent} flex flex-col items-center justify-center font-extrabold text-[9px] text-white active:scale-90 touch-none`}
                >
                  {id === 'special' && <Sparkles className="w-3 h-3" />}
                  <span>{b.label}</span>
                </button>
              );
            })}
          </>
        )}
      </div>
    </div>
  );
};
