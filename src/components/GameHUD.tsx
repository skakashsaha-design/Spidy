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
  Train,
  Users,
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
  onSocialAction: (companionId: string, action: 'greet' | 'gift' | 'patrol' | 'joke') => void;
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
  onSocialAction,
}) => {
  const [joyOffset, setJoyOffset] = useState({ x: 0, y: 0 });
  const joyPointerId = useRef<number | null>(null);
  const joyCenter = useRef({ x: 0, y: 0 });
  const [isTouchDevice, setIsTouchDevice] = useState(false);
  const [viewportH, setViewportH] = useState<number>(() => window.innerHeight || 420);
  const [emoteWheelOpen, setEmoteWheelOpen] = useState(false);
  const miniMapRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    setIsTouchDevice('ontouchstart' in window || navigator.maxTouchPoints > 0);
    const onRes = () => setViewportH(window.innerHeight || 420);
    window.addEventListener('resize', onRes);
    return () => window.removeEventListener('resize', onRes);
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

    const biomeBg = hud.inSubway
      ? '#172554'
      : hud.inCave
        ? '#1e1b4b'
        : hud.biome === 'jungle' || hud.biome === 'forest'
          ? '#14532d'
          : hud.biome === 'desert'
            ? '#78350f'
            : hud.biome === 'chinatown'
              ? '#4c0519'
              : hud.biome === 'ocean' || hud.biome === 'beach' || hud.biome === 'waterfront'
                ? '#0e7490'
                : '#0f172a';
    ctx.fillStyle = biomeBg;
    ctx.fillRect(0, 0, s, s);

    ctx.strokeStyle = 'rgba(56, 189, 248, 0.25)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(half, half, half * 0.45, 0, Math.PI * 2);
    ctx.arc(half, half, half * 0.85, 0, Math.PI * 2);
    ctx.stroke();

    if (!hud.inCave && !hud.inSubway && Math.abs(hud.playerX) < 160 && Math.abs(hud.playerZ) < 160) {
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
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
      ctx.arc(nx, nz, n.role === 'boss' ? 3.5 : 2.3, 0, Math.PI * 2);
      ctx.fill();
    });

    if (hud.activeCrime) {
      const cx = Math.max(5, Math.min(s - 5, half + (hud.activeCrime.x - hud.playerX) * scale));
      const cz = Math.max(5, Math.min(s - 5, half + (hud.activeCrime.z - hud.playerZ) * scale));
      ctx.fillStyle = '#fb7185';
      ctx.fillRect(cx - 3, cz - 3, 6, 6);
    }

    if (hud.waypoint) {
      const wx = Math.max(5, Math.min(s - 5, half + (hud.waypoint.x - hud.playerX) * scale));
      const wz = Math.max(5, Math.min(s - 5, half + (hud.waypoint.z - hud.playerZ) * scale));
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.arc(wx, wz, 3.8, 0, Math.PI * 2);
      ctx.fill();
    }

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
  }, [hud.playerX, hud.playerZ, hud.playerYaw, hud.biome, hud.inCave, hud.inSubway, hud.nearbyNpcs, hud.waypoint, hud.activeCrime]);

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
    const maxR = 36;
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
  const responsiveFactor = Math.max(0.76, Math.min(1.0, viewportH / 430));
  const btnList = (Object.keys(ctrl.buttons) as ActionButtonId[]).filter(
    (id) => ctrl.buttons[id].visible,
  );

  const activeLine = dialogue && dialogue[dialogueIndex] ? dialogue[dialogueIndex] : null;

  return (
    <div className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between p-2 sm:p-3 text-[#f1f5f9]">
      {/* TOP PERIMETER BAR */}
      <div className="flex items-start justify-between gap-2">
        {/* Top-Left: Compact Vitals, Radio, Reputation */}
        <div className="ui-panel-dark rounded-lg px-2.5 py-1.5 w-44 sm:w-54 space-y-1 shadow-md">
          <div className="flex items-center justify-between text-[10px] font-bold">
            <span className="text-[#7dd3fc]">LVL {hud.level}</span>
            <span className="text-[#34d399] tabular-nums">${hud.money}</span>
            <span className="text-[#cbd5e1] uppercase">{hud.inSubway ? 'SUBWAY' : hud.biome}</span>
          </div>

          <div className="space-y-0.5">
            <div className="flex justify-between text-[9px] text-[#e2e8f0] tabular-nums">
              <span>HP</span>
              <span>{hud.health}/{hud.maxHealth}</span>
            </div>
            <div className="h-1.5 rounded-full bg-[#1e293b] overflow-hidden">
              <div
                className="h-full bg-[#10b981] transition-all duration-100"
                style={{ width: `${Math.max(0, (hud.health / hud.maxHealth) * 100)}%` }}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            <div>
              <div className="h-1.5 rounded-full bg-[#1e293b] overflow-hidden">
                <div className="h-full bg-[#38bdf8]" style={{ width: `${Math.max(0, (hud.webAmmo / hud.maxWebAmmo) * 100)}%` }} />
              </div>
              <div className="text-[9px] text-[#7dd3fc] mt-0.5 tabular-nums">WEB {hud.webAmmo}%</div>
            </div>
            <div>
              <div className="h-1.5 rounded-full bg-[#1e293b] overflow-hidden">
                <div className="h-full bg-[#fbbf24]" style={{ width: `${hud.specialCharge}%` }} />
              </div>
              <div className="text-[9px] text-[#fcd34d] mt-0.5 tabular-nums">SPEC {hud.specialCharge}%</div>
            </div>
          </div>

          <div className="flex items-center justify-between gap-1 text-[9px] pt-0.5 border-t border-[#1e293b]">
            <span className="text-[#38bdf8] font-bold tabular-nums">H:{hud.heroRep}</span>
            <span className="text-[#cbd5e1] tabular-nums">{formatTime(hud.timeOfDay)} · {hud.fps}FPS</span>
            <span className="text-[#fb7185] font-bold tabular-nums">V:{hud.villainRep}</span>
          </div>

          <button
            onClick={onToggleRadio}
            className="pointer-events-auto w-full flex items-center justify-between px-2 py-0.5 rounded bg-[#0f172a] border border-[#334155] text-[9px] text-[#7dd3fc] hover:bg-[#1e293b] cursor-pointer"
            title="Toggle In-Game Radio"
          >
            <span className="flex items-center gap-1 truncate font-bold">
              <Radio className="w-2.5 h-2.5 text-[#fbbf24] shrink-0" />
              {hud.radioStation}
            </span>
            <span className="text-[#cbd5e1] uppercase">{hud.radioStation === 'Radio Off' ? 'OFF' : 'FM'}</span>
          </button>
        </div>

        {/* Top-Center: Boss Bar / Stealth / Combo / Police / World Events / Toast */}
        <div className="flex flex-col items-center gap-1 max-w-[240px] sm:max-w-sm">
          {hud.bossName && (
            <div className="ui-panel-dark border-[#e11d48] rounded-lg px-3 py-1.5 w-52 sm:w-68">
              <div className="flex justify-between text-[10px] font-extrabold text-[#fda4af]">
                <span>{hud.bossName}</span>
                <span>PHASE {hud.bossPhase}</span>
              </div>
              {hud.bossSubtitle && (
                <div className="text-[9px] text-[#cbd5e1] truncate">{hud.bossSubtitle}</div>
              )}
              <div className="h-2 mt-1 rounded bg-[#1e293b] overflow-hidden">
                <div
                  className="h-full bg-[#f43f5e]"
                  style={{ width: `${(hud.bossHealth / Math.max(1, hud.bossMaxHealth)) * 100}%` }}
                />
              </div>
            </div>
          )}

          {hud.isStealth && (
            <div className="ui-panel-dark border-[#8b5cf6] rounded px-2.5 py-1 flex items-center gap-2 text-[10px]">
              <span className="font-bold text-[#c4b5fd]">CROUCH / STEALTH</span>
              <div className="w-14 h-1.5 rounded bg-[#1e293b] overflow-hidden">
                <div
                  className={`h-full ${hud.stealthDetection > 65 ? 'bg-[#f43f5e]' : 'bg-[#fbbf24]'}`}
                  style={{ width: `${hud.stealthDetection}%` }}
                />
              </div>
              <span className="tabular-nums text-[#e2e8f0]">{hud.stealthDetection}%</span>
            </div>
          )}

          {hud.comboCount > 0 && (
            <div className="ui-panel-dark border-[#f59e0b] rounded px-3 py-1 text-center">
              <div className="text-[11px] font-black text-[#fbbf24] tabular-nums">
                {hud.comboCount} HIT · x{hud.comboMultiplier}
              </div>
              {hud.trickFeed && <div className="text-[9px] font-bold text-[#7dd3fc]">{hud.trickFeed}</div>}
            </div>
          )}

          {hud.policeWanted > 0 && (
            <div className="bg-[#4c0519] border border-[#f43f5e] rounded px-2.5 py-0.5 text-[10px] font-bold text-[#fecdd3] flex items-center gap-1.5">
              <ShieldAlert className="w-3 h-3 shrink-0" />
              <span>NMPD ALERT {hud.policeWanted}</span>
              {hud.roadblockActive && <span className="px-1 rounded bg-[#881337] text-[9px]">ROADBLOCK</span>}
              {hud.policeChopperActive && <span className="px-1 rounded bg-[#881337] text-[9px]">CHOPPER</span>}
            </div>
          )}

          {hud.worldEventTitle && (
            <div className="bg-[#082f49] border border-[#38bdf8] rounded px-2.5 py-0.5 text-[10px] font-bold text-[#e0f2fe]">
              {hud.worldEventTitle}
            </div>
          )}

          {hud.toastMessage && (
            <div className="bg-[#0f172a] border border-[#0ea5e9] rounded-lg px-3 py-1 text-[11px] font-bold text-[#bae6fd] shadow-lg text-center">
              {hud.toastMessage}
            </div>
          )}
        </div>

        {/* Top-Right: Live Canvas Mini Map + Fullscreen + Pause + Mission/Job Cards */}
        <div className="flex flex-col items-end gap-1">
          <div className="flex items-start gap-1.5 pointer-events-auto">
            <button
              onClick={onOpenMap}
              className="rounded-lg bg-[#082f49] border border-[#0ea5e9] relative overflow-hidden cursor-pointer p-0.5"
              title="Open Big Map"
            >
              <canvas ref={miniMapRef} width={72} height={72} className="w-14 h-14 sm:w-18 sm:h-18 rounded block" />
              <span className="absolute bottom-1 right-1 px-1 rounded bg-[#020617] text-[8px] font-bold text-[#bae6fd]">
                MAP
              </span>
            </button>

            <div className="flex flex-col gap-1">
              <button
                onClick={onPause}
                className="p-2 rounded-lg ui-panel-dark hover:bg-[#1e293b] text-[#f8fafc] cursor-pointer"
                title="Pause Menu (Esc)"
              >
                <Pause className="w-4 h-4" />
              </button>
              <button
                onClick={requestLandscapeFullscreen}
                className="p-2 rounded-lg ui-panel-dark hover:bg-[#1e293b] text-[#7dd3fc] cursor-pointer"
                title="Landscape Fullscreen"
              >
                <Maximize2 className="w-4 h-4" />
              </button>
            </div>
          </div>

          {hud.activeMission && (
            <div className="ui-panel-dark border-[#f59e0b] rounded-lg px-2 py-1 max-w-[165px] sm:max-w-[205px] text-right">
              <div className="text-[10px] font-extrabold text-[#fbbf24] uppercase truncate">
                {hud.activeMission.title}
              </div>
              <div className="text-[9px] text-[#f1f5f9] leading-tight mt-0.5">
                {hud.missionProgressText}
              </div>
              {hud.missionTimer > 0 && (
                <div className="text-[10px] font-bold text-[#fb7185] tabular-nums mt-0.5">
                  {hud.missionTimer}s
                </div>
              )}
            </div>
          )}

          {hud.activeJob && (
            <div className="ui-panel-dark border-[#fb923c] rounded-lg px-2 py-1 max-w-[165px] sm:max-w-[205px] text-right">
              <div className="text-[10px] font-extrabold text-[#fb923c] uppercase truncate">
                JOB: {hud.activeJob.title}
              </div>
              <div className="text-[9px] text-[#f1f5f9] leading-tight mt-0.5">
                {hud.jobProgressText}
              </div>
              {hud.jobTimer > 0 && (
                <div className="text-[10px] font-bold text-[#fcd34d] tabular-nums mt-0.5">
                  {hud.jobTimer}s left
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* BOSS INTRO SEQUENCE BANNER */}
      {hud.bossIntroBanner && (
        <div
          className="self-center my-auto px-6 py-3 rounded-xl bg-[#070b14] border-2 text-center shadow-2xl"
          style={{ borderColor: hud.bossIntroBanner.color }}
        >
          <div className="text-[10px] font-bold uppercase tracking-widest text-[#cbd5e1]">
            BOSS ENCOUNTER INITIATED
          </div>
          <div
            className="text-xl sm:text-2xl font-black tracking-wider uppercase"
            style={{ color: hud.bossIntroBanner.color }}
          >
            {hud.bossIntroBanner.name}
          </div>
          <div className="text-xs text-[#f1f5f9] font-semibold mt-0.5">
            {hud.bossIntroBanner.subtitle}
          </div>
        </div>
      )}

      {/* EMOTE WHEEL POPUP */}
      {emoteWheelOpen && !activeLine && (
        <div className="pointer-events-auto self-center my-auto relative w-48 h-48 flex items-center justify-center">
          <div className="absolute inset-4 rounded-full ui-panel-dark border-2 border-[#0ea5e9]" />
          <button
            onClick={() => {
              onEmote('wave');
              setEmoteWheelOpen(false);
            }}
            className="absolute top-0 px-3 py-1.5 rounded-lg bg-[#059669] hover:bg-[#10b981] text-white text-xs font-extrabold cursor-pointer"
          >
            Wave
          </button>
          <button
            onClick={() => {
              onEmote('celebrate');
              setEmoteWheelOpen(false);
            }}
            className="absolute right-0 px-3 py-1.5 rounded-lg bg-[#f59e0b] hover:bg-[#fbbf24] text-[#020617] text-xs font-extrabold cursor-pointer"
          >
            Celebrate
          </button>
          <button
            onClick={() => {
              onEmote('salute');
              setEmoteWheelOpen(false);
            }}
            className="absolute bottom-0 px-3 py-1.5 rounded-lg bg-[#0284c7] hover:bg-[#0ea5e9] text-white text-xs font-extrabold cursor-pointer"
          >
            Salute
          </button>
          <button
            onClick={() => {
              onEmote('taunt');
              setEmoteWheelOpen(false);
            }}
            className="absolute left-0 px-3 py-1.5 rounded-lg bg-[#e11d48] hover:bg-[#f43f5e] text-white text-xs font-extrabold cursor-pointer"
          >
            Taunt
          </button>
          <button
            onClick={() => setEmoteWheelOpen(false)}
            className="relative z-10 w-12 h-12 rounded-full bg-[#1e293b] border border-[#475569] text-[10px] font-bold text-[#e2e8f0] cursor-pointer"
          >
            CLOSE
          </button>
        </div>
      )}

      {/* BOTTOM INTERACTIVE BAR + DIALOGUE + NON-OVERLAPPING TOUCH CONTROLS */}
      <div className="relative flex-1 flex flex-col justify-end">
        {/* Companion Social Menu when standing near an Ally */}
        {hud.nearbySocialNpc && !activeLine && (
          <div className="pointer-events-auto self-center mb-1.5 ui-panel-dark border-[#34d399] rounded-xl px-3 py-2 max-w-[46vw] sm:max-w-md space-y-1.5 shadow-xl">
            <div className="flex items-center justify-between gap-3 text-[11px]">
              <span className="font-extrabold flex items-center gap-1" style={{ color: hud.nearbySocialNpc.color }}>
                <Users className="w-3.5 h-3.5" />
                {hud.nearbySocialNpc.name}
              </span>
              <span className="text-[#34d399] font-bold tabular-nums">
                Bond {hud.nearbySocialNpc.relationship}/100
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <button
                onClick={() => onSocialAction(hud.nearbySocialNpc!.id, 'greet')}
                className="px-2 py-1 rounded bg-[#0284c7] hover:bg-[#0ea5e9] text-white text-[10px] font-bold cursor-pointer"
              >
                Greet
              </button>
              <button
                onClick={() => onSocialAction(hud.nearbySocialNpc!.id, 'joke')}
                className="px-2 py-1 rounded bg-[#059669] hover:bg-[#10b981] text-white text-[10px] font-bold cursor-pointer"
              >
                Joke
              </button>
              <button
                onClick={() => onSocialAction(hud.nearbySocialNpc!.id, 'gift')}
                className="px-2 py-1 rounded bg-[#f59e0b] hover:bg-[#fbbf24] text-[#020617] text-[10px] font-bold cursor-pointer"
              >
                Give Gift
              </button>
              <button
                onClick={() => onSocialAction(hud.nearbySocialNpc!.id, 'patrol')}
                className="px-2 py-1 rounded bg-[#7c3aed] hover:bg-[#8b5cf6] text-white text-[10px] font-bold cursor-pointer"
              >
                Patrol Ally
              </button>
            </div>
          </div>
        )}

        {/* Centered bottom strip strictly clear of Left Joystick and Right Action Arc */}
        <div
          className="pointer-events-auto self-center mb-1 flex flex-wrap items-center justify-center gap-1 max-w-[36vw] sm:max-w-[44vw]"
        >
          {(hud.nearbyVehicle || hud.activeVehicle) && (
            <button
              onClick={onToggleVehicle}
              className="flex items-center gap-1 px-2 py-1 rounded-lg bg-[#f59e0b] hover:bg-[#fbbf24] text-[#020617] font-extrabold text-[10px] cursor-pointer"
            >
              <Car className="w-3 h-3" />
              {hud.activeVehicle ? 'EXIT [V]' : `ENTER ${hud.nearbyVehicle?.toUpperCase()} [V]`}
            </button>
          )}
          {hud.nearbyShop && (
            <button
              onClick={() => onAction('grab')}
              className="flex items-center gap-1 px-2 py-1 rounded-lg bg-[#10b981] hover:bg-[#34d399] text-[#020617] font-extrabold text-[10px] cursor-pointer"
            >
              <Store className="w-3 h-3" />
              {hud.nearbyShop.name.toUpperCase()} [G]
            </button>
          )}
          {hud.nearbySafeHouse && (
            <button
              onClick={() => onAction('grab')}
              className="flex items-center gap-1 px-2 py-1 rounded-lg bg-[#0ea5e9] hover:bg-[#38bdf8] text-[#020617] font-extrabold text-[10px] cursor-pointer"
            >
              <Home className="w-3 h-3" />
              SAFE HOUSE [G]
            </button>
          )}
          {(hud.nearbySubway || hud.inSubway) && (
            <button
              onClick={() => onAction('grab')}
              className="flex items-center gap-1 px-2 py-1 rounded-lg bg-[#0284c7] hover:bg-[#0ea5e9] text-white font-extrabold text-[10px] cursor-pointer"
            >
              <Train className="w-3 h-3" />
              {hud.inSubway
                ? hud.nearbySubway
                  ? `EXIT TO ${hud.nearbySubway.name.toUpperCase()} [G]`
                  : 'SUBWAY TRANSIT'
                : `SUBWAY: ${hud.nearbySubway?.name.toUpperCase()} [G]`}
            </button>
          )}
          {(hud.nearbyEnterable || hud.insideInterior) && (
            <button
              onClick={() => onAction('grab')}
              className="flex items-center gap-1 px-2 py-1 rounded-lg bg-[#8b5cf6] hover:bg-[#a78bfa] text-white font-extrabold text-[10px] cursor-pointer"
            >
              <DoorOpen className="w-3 h-3" />
              {hud.insideInterior ? 'EXIT [G]' : `ENTER ${hud.nearbyEnterable?.toUpperCase()} [G]`}
            </button>
          )}
          {hud.grabbedObjectLabel && (
            <div className="px-2 py-1 rounded-lg bg-[#0c4a6e] border border-[#38bdf8] text-[10px] font-bold text-[#e0f2fe] flex items-center gap-1">
              <Crosshair className="w-3 h-3" /> {hud.grabbedObjectLabel} [G]
            </div>
          )}

          <button
            onClick={() => setEmoteWheelOpen((o) => !o)}
            className={`flex items-center gap-1 px-2 py-1 rounded-lg border text-[10px] font-bold cursor-pointer ${
              emoteWheelOpen
                ? 'bg-[#f59e0b] border-[#fde68a] text-[#020617]'
                : 'ui-panel-dark border-[#d97706] text-[#fcd34d]'
            }`}
          >
            <Smile className="w-3 h-3" /> EMOTES
          </button>
          <button
            onClick={onUseMedkit}
            className="flex items-center gap-1 px-2 py-1 rounded-lg ui-panel-dark border-[#059669] text-[#6ee7b7] text-[10px] font-bold cursor-pointer"
          >
            <Heart className="w-3 h-3" /> MED ({hud.medkits})
          </button>
          <button
            onClick={onUseGadget}
            className="flex items-center gap-1 px-2 py-1 rounded-lg ui-panel-dark border-[#0284c7] text-[#7dd3fc] text-[10px] font-bold cursor-pointer"
          >
            <Zap className="w-3 h-3" /> GADGET
          </button>
        </div>

        {/* Story / NPC Dialogue Box */}
        {activeLine && (
          <div className="pointer-events-auto self-center w-full max-w-xl mb-1 ui-panel-dark border-[#0ea5e9] rounded-xl p-3 space-y-1.5 shadow-xl">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="text-xs font-extrabold uppercase tracking-wide" style={{ color: activeLine.color }}>
                  {activeLine.speaker}
                </span>
                <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#1e293b] text-[#cbd5e1]">
                  {activeLine.role}
                </span>
              </div>
              <div className="flex gap-2">
                <button onClick={onSkipDialogue} className="text-[11px] text-[#94a3b8] hover:text-[#e2e8f0] cursor-pointer">
                  Skip
                </button>
                <button
                  onClick={onAdvanceDialogue}
                  className="px-2.5 py-0.5 rounded bg-[#0284c7] hover:bg-[#0ea5e9] text-[11px] font-bold text-white cursor-pointer"
                >
                  Next
                </button>
              </div>
            </div>
            <p className="text-xs sm:text-sm text-[#f1f5f9] leading-relaxed">{activeLine.text}</p>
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
              style={{ backgroundColor: 'rgba(7, 11, 20, 0.72)', borderColor: 'rgba(148, 163, 184, 0.75)' }}
              className={`pointer-events-auto absolute bottom-3 ${
                isLeftHanded ? 'right-4' : 'left-3'
              } w-22 h-22 sm:w-26 sm:h-26 rounded-full border-2 flex items-center justify-center touch-none`}
            >
              <div
                className="w-9 h-9 rounded-full bg-[#38bdf8] border-2 border-white shadow-md"
                style={{ transform: `translate(${joyOffset.x}px, ${joyOffset.y}px)` }}
              />
            </div>

            {btnList.map((id) => {
              const b = ctrl.buttons[id];
              const sizePx = Math.max(32, Math.round(42 * b.scale * ctrl.buttonScale * responsiveFactor));
              const style: React.CSSProperties = {
                width: `${sizePx}px`,
                height: `${sizePx}px`,
                bottom: `${b.yPercent}%`,
                ...(isLeftHanded ? { left: `${b.xPercent}%` } : { right: `${b.xPercent}%` }),
                backgroundColor:
                  id === 'melee'
                    ? 'rgba(225, 29, 72, 0.9)'
                    : id === 'swing'
                      ? 'rgba(14, 165, 233, 0.9)'
                      : id === 'special'
                        ? 'rgba(245, 158, 11, 0.92)'
                        : id === 'stealth' && hud.isStealth
                          ? 'rgba(124, 58, 237, 0.92)'
                          : 'rgba(15, 23, 42, 0.88)',
                borderColor:
                  id === 'melee'
                    ? '#fda4af'
                    : id === 'swing'
                      ? '#bae6fd'
                      : id === 'special'
                        ? '#fde68a'
                        : id === 'stealth' && hud.isStealth
                          ? '#c4b5fd'
                          : '#94a3b8',
                color: id === 'special' ? '#020617' : '#ffffff',
              };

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
                    className="pointer-events-auto absolute rounded-full border-2 flex flex-col items-center justify-center font-extrabold text-[8px] sm:text-[9px] active:scale-90 touch-none"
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
                    className="pointer-events-auto absolute rounded-full border-2 flex flex-col items-center justify-center font-extrabold text-[8px] sm:text-[9px] active:scale-90 touch-none"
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
                  className="pointer-events-auto absolute rounded-full border-2 flex flex-col items-center justify-center font-extrabold text-[8px] sm:text-[9px] active:scale-90 touch-none"
                >
                  {id === 'special' && <Sparkles className="w-2.5 h-2.5" />}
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
