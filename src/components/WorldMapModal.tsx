import React, { useEffect, useRef, useState } from 'react';
import { X, ZoomIn, ZoomOut, Navigation } from 'lucide-react';
import {
  COLLECTIBLES,
  JOBS,
  MISSIONS,
  SAFE_HOUSES,
  SHOPS,
  SUBWAY_STATIONS,
  WORLD_HALF_SIZE,
} from '../data/worldData';

interface WorldMapModalProps {
  playerX: number;
  playerZ: number;
  inCave: boolean;
  waypoint: { x: number; z: number } | null;
  completedMissions: string[];
  collectedIds: string[];
  activeCrime: { x: number; z: number; title: string } | null;
  onSetWaypoint: (x: number | null, z: number | null) => void;
  onSelectMission: (missionId: string) => void;
  onClose: () => void;
}

export const WorldMapModal: React.FC<WorldMapModalProps> = ({
  playerX,
  playerZ,
  inCave,
  waypoint,
  completedMissions,
  collectedIds,
  activeCrime,
  onSetWaypoint,
  onSelectMission,
  onClose,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [zoom, setZoom] = useState(1.0);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const lastPos = useRef({ x: 0, y: 0 });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.fillStyle = '#082f49';
    ctx.fillRect(0, 0, w, h);

    const toScreen = (wx: number, wz: number) => {
      const normX = wx / (WORLD_HALF_SIZE * 2);
      const normY = wz / (WORLD_HALF_SIZE * 2);
      return {
        sx: w / 2 + pan.x + normX * w * 0.9 * zoom,
        sy: h / 2 + pan.y + normY * h * 0.9 * zoom,
      };
    };

    const drawZone = (x1: number, z1: number, x2: number, z2: number, color: string, label: string) => {
      const a = toScreen(x1, z1);
      const b = toScreen(x2, z2);
      ctx.fillStyle = color;
      ctx.fillRect(a.sx, a.sy, b.sx - a.sx, b.sy - a.sy);
      ctx.fillStyle = 'rgba(255,255,255,0.6)';
      ctx.font = 'bold 10px sans-serif';
      ctx.fillText(label, a.sx + 6, a.sy + 14);
    };

    // Biomes
    drawZone(-140, -140, 140, 120, '#334155', 'NEW MERIDIAN CITY');
    drawZone(-135, 10, -55, 85, '#881337', 'CHINATOWN');
    drawZone(110, -50, 170, 120, '#155e75', 'WATERFRONT');
    drawZone(-120, -280, 125, -145, '#14532d', 'FOREST OUTSKIRTS');
    drawZone(135, -360, 390, -70, '#166534', 'EMERALD JUNGLE');
    drawZone(-390, 90, -135, 360, '#b45309', 'SUNSTONE DESERT');
    drawZone(155, 110, 230, 240, '#d97706', 'CORAL BEACH');

    // Islands
    const drawCircleZone = (cx: number, cz: number, r: number, color: string, label: string) => {
      const c = toScreen(cx, cz);
      const sr = (r / (WORLD_HALF_SIZE * 2)) * w * 0.9 * zoom;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(c.sx, c.sy, sr, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#e2e8f0';
      ctx.font = '10px sans-serif';
      ctx.fillText(label, c.sx - 24, c.sy - sr - 4);
    };
    drawCircleZone(325, 295, 50, '#4d7c0f', 'Lighthouse Isle');
    drawCircleZone(345, -40, 54, '#4d7c0f', 'Syndicate Isle');

    // Main Roads
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = Math.max(1.5, 2.5 * zoom);
    [-60, 0, 60].forEach((ro) => {
      const p1 = toScreen(ro, -140);
      const p2 = toScreen(ro, 120);
      ctx.beginPath();
      ctx.moveTo(p1.sx, p1.sy);
      ctx.lineTo(p2.sx, p2.sy);
      ctx.stroke();

      const p3 = toScreen(-140, ro);
      const p4 = toScreen(140, ro);
      ctx.beginPath();
      ctx.moveTo(p3.sx, p3.sy);
      ctx.lineTo(p4.sx, p4.sy);
      ctx.stroke();
    });

    const drawMarker = (wx: number, wz: number, color: string, shape: 'dot' | 'square' | 'diamond', title?: string) => {
      const { sx, sy } = toScreen(wx, wz);
      ctx.fillStyle = color;
      if (shape === 'dot') {
        ctx.beginPath();
        ctx.arc(sx, sy, 5, 0, Math.PI * 2);
        ctx.fill();
      } else if (shape === 'square') {
        ctx.fillRect(sx - 4, sy - 4, 8, 8);
      } else {
        ctx.beginPath();
        ctx.moveTo(sx, sy - 6);
        ctx.lineTo(sx + 6, sy);
        ctx.lineTo(sx, sy + 6);
        ctx.lineTo(sx - 6, sy);
        ctx.closePath();
        ctx.fill();
      }
      if (title && zoom >= 1.1) {
        ctx.fillStyle = '#f8fafc';
        ctx.font = '10px sans-serif';
        ctx.fillText(title, sx + 7, sy + 3);
      }
    };

    // Collectibles
    COLLECTIBLES.forEach((c) => {
      if (!collectedIds.includes(c.id) && !c.inCave) {
        drawMarker(c.x, c.z, '#c084fc', 'dot');
      }
    });

    // Subway Stations, Shops, Safe Houses & Jobs
    SUBWAY_STATIONS.forEach((st) => drawMarker(st.x, st.z, '#22d3ee', 'square', st.name));
    SHOPS.forEach((s) => drawMarker(s.x, s.z, '#10b981', 'square', s.name));
    SAFE_HOUSES.forEach((sh) => drawMarker(sh.x, sh.z, '#34d399', 'diamond', sh.name));
    JOBS.forEach((j) => drawMarker(j.startX, j.startZ, '#fb923c', 'dot', j.title));

    // Missions
    MISSIONS.forEach((m) => {
      if (completedMissions.includes(m.id)) return;
      const color = m.type === 'boss' ? '#ef4444' : m.type === 'story' ? '#facc15' : '#38bdf8';
      drawMarker(m.targetX, m.targetZ, color, 'diamond', m.title);
    });

    // Active Crime
    if (activeCrime) {
      drawMarker(activeCrime.x, activeCrime.z, '#f43f5e', 'dot', activeCrime.title);
    }

    // Waypoint
    if (waypoint) {
      const wp = toScreen(waypoint.x, waypoint.z);
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(wp.sx, wp.sy, 10, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Player Position
    const pp = toScreen(playerX, playerZ);
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#0ea5e9';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(pp.sx, pp.sy, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }, [playerX, playerZ, waypoint, zoom, pan, completedMissions, collectedIds, activeCrime]);

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const cx = ((e.clientX - rect.left) / rect.width) * canvas.width;
    const cy = ((e.clientY - rect.top) / rect.height) * canvas.height;
    const wx = ((cx - canvas.width / 2 - pan.x) / (canvas.width * 0.9 * zoom)) * (WORLD_HALF_SIZE * 2);
    const wz = ((cy - canvas.height / 2 - pan.y) / (canvas.height * 0.9 * zoom)) * (WORLD_HALF_SIZE * 2);
    onSetWaypoint(Math.round(wx), Math.round(wz));
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center ui-backdrop p-3 sm:p-6">
      <div className="w-full max-w-4xl h-[88vh] flex flex-col rounded-xl bg-[#0b1324] border border-[#475569] text-[#f1f5f9] overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 border-b border-[#1e293b]">
          <div>
            <h2 className="text-base font-extrabold text-[#f8fafc]">
              NEW MERIDIAN TACTICAL MAP {inCave ? '(UNDERGROUND CAVES)' : ''}
            </h2>
            <p className="text-[11px] text-[#94a3b8]">Tap anywhere on map to place a 3D Sky Waypoint Beacon</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setZoom((z) => Math.max(0.7, z - 0.25))}
              className="p-2 rounded bg-[#1e293b] hover:bg-[#334155] text-[#e2e8f0] cursor-pointer"
              title="Zoom Out"
            >
              <ZoomOut className="w-4 h-4" />
            </button>
            <button
              onClick={() => setZoom((z) => Math.min(2.6, z + 0.25))}
              className="p-2 rounded bg-[#1e293b] hover:bg-[#334155] text-[#e2e8f0] cursor-pointer"
              title="Zoom In"
            >
              <ZoomIn className="w-4 h-4" />
            </button>
            {waypoint && (
              <button
                onClick={() => onSetWaypoint(null, null)}
                className="px-2.5 py-1.5 rounded bg-[#1e293b] hover:bg-[#334155] text-xs text-[#7dd3fc] cursor-pointer"
              >
                Clear WP
              </button>
            )}
            <button
              onClick={onClose}
              className="p-2 rounded bg-[#881337] hover:bg-[#be123c] text-[#ffe4e6] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 flex flex-col md:flex-row overflow-hidden">
          <div className="flex-1 relative bg-[#082f49]">
            <canvas
              ref={canvasRef}
              width={720}
              height={540}
              className="w-full h-full object-contain cursor-crosshair"
              onClick={handleCanvasClick}
              onPointerDown={(e) => {
                setDragging(true);
                lastPos.current = { x: e.clientX, y: e.clientY };
              }}
              onPointerMove={(e) => {
                if (!dragging) return;
                setPan((p) => ({
                  x: p.x + (e.clientX - lastPos.current.x),
                  y: p.y + (e.clientY - lastPos.current.y),
                }));
                lastPos.current = { x: e.clientX, y: e.clientY };
              }}
              onPointerUp={() => setDragging(false)}
            />
            <div className="absolute bottom-2 left-2 flex flex-wrap gap-2 ui-panel-dark px-2.5 py-1.5 rounded text-[10px] text-[#cbd5e1]">
              <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-white inline-block" /> You</span>
              <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-yellow-400 inline-block" /> Story</span>
              <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-red-500 inline-block" /> Boss</span>
              <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-emerald-400 inline-block" /> Shop/Safe</span>
              <span className="flex items-center gap-1"><span className="w-2 h-2 bg-[#22d3ee] inline-block" /> Subway</span>
              <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-[#fb923c] inline-block" /> Job</span>
              <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-purple-400 inline-block" /> Collectible</span>
            </div>
          </div>

          {/* Quick Mission Waypoint Sidebar */}
          <div className="w-full md:w-64 border-t md:border-t-0 md:border-l border-slate-800 p-3 overflow-y-auto space-y-2 bg-[#0f172a]">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-400">Available Missions</div>
            {MISSIONS.filter((m) => !completedMissions.includes(m.id)).map((m) => (
              <div key={m.id} className="p-2.5 rounded-lg bg-slate-900 border border-slate-800 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-100">{m.title}</span>
                  <span className="text-[10px] uppercase px-1.5 py-0.5 rounded bg-slate-800 text-amber-300">
                    {m.type}
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 line-clamp-2">{m.objectiveText}</p>
                <button
                  onClick={() => {
                    onSelectMission(m.id);
                    onClose();
                  }}
                  className="w-full mt-1 py-1.5 rounded bg-sky-600 hover:bg-sky-500 text-[11px] font-bold text-white flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Navigation className="w-3 h-3" /> Track & Start
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
