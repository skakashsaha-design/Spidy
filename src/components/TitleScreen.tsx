import React, { useState } from 'react';
import {
  BookOpen,
  Compass,
  Play,
  RotateCcw,
  Settings,
  Sliders,
  Info,
  Power,
} from 'lucide-react';

interface TitleScreenProps {
  hasSave: boolean;
  onNewGame: () => void;
  onContinue: () => void;
  onOpenStory: () => void;
  onOpenMap: () => void;
  onOpenSettings: () => void;
  onOpenControls: () => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  hasSave,
  onNewGame,
  onContinue,
  onOpenStory,
  onOpenMap,
  onOpenSettings,
  onOpenControls,
}) => {
  const [showCredits, setShowCredits] = useState(false);
  const [exited, setExited] = useState(false);

  if (exited) {
    return (
      <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#070b14] text-slate-100 p-6">
        <p className="text-lg font-semibold mb-4">Session Ended — Save Data Stored Locally</p>
        <button
          onClick={() => setExited(false)}
          className="px-6 py-3 rounded-lg bg-sky-600 hover:bg-sky-500 font-bold text-sm tracking-wide cursor-pointer"
        >
          Return to Title Screen
        </button>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-30 flex flex-col justify-between p-5 sm:p-8 bg-gradient-to-r from-[#060a14]/90 via-[#060a14]/55 to-transparent">
      {/* Top Badge */}
      <div className="flex items-center justify-between">
        <div className="px-3 py-1 rounded border border-sky-500/40 bg-[#0b1324]/90 text-[11px] font-semibold tracking-widest uppercase text-sky-300">
          Original 3D Open-World Action · Low-RAM Edition
        </div>
        <div className="px-3 py-1 rounded border border-slate-700 bg-[#0b1324]/90 text-[11px] text-slate-300">
          Target: 1 GB RAM · 30 FPS Stable
        </div>
      </div>

      {/* Bespoke Inline SVG Title Lockup + Main Menu */}
      <div className="max-w-md my-auto space-y-5">
        <div className="space-y-2">
          <svg
            viewBox="0 0 420 96"
            className="w-full max-w-[380px] h-auto drop-shadow-[0_6px_18px_rgba(14,165,233,0.35)]"
            aria-label="STRAND: New Meridian"
          >
            <defs>
              <linearGradient id="strandGrad" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#38bdf8" />
                <stop offset="55%" stopColor="#f8fafc" />
                <stop offset="100%" stopColor="#f59e0b" />
              </linearGradient>
            </defs>
            <path
              d="M12 18 L52 6 L38 42 L64 42 L20 84 L32 48 L8 48 Z"
              fill="#0ea5e9"
              stroke="#fde68a"
              strokeWidth="2"
            />
            <text
              x="76"
              y="52"
              fill="url(#strandGrad)"
              fontSize="44"
              fontWeight="900"
              letterSpacing="4"
              fontFamily="system-ui, sans-serif"
            >
              STRAND
            </text>
            <text
              x="79"
              y="76"
              fill="#cbd5e1"
              fontSize="14"
              fontWeight="700"
              letterSpacing="5"
              fontFamily="system-ui, sans-serif"
            >
              NEW MERIDIAN
            </text>
          </svg>
          <p className="text-xs sm:text-sm text-slate-300 max-w-sm leading-relaxed">
            Swing across towering skylines, emerald jungle canopies, ochre desert canyons, coral seas, and subterranean caves as Kaelen Vance.
          </p>
        </div>

        {/* Main Menu Buttons */}
        <div className="grid grid-cols-2 gap-2.5">
          {hasSave && (
            <button
              onClick={onContinue}
              className="col-span-2 flex items-center justify-center gap-2 py-3 px-4 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-extrabold text-sm tracking-wide shadow-lg cursor-pointer transition-transform active:scale-95"
            >
              <Play className="w-4 h-4 fill-current" />
              CONTINUE GAME
            </button>
          )}
          <button
            onClick={onNewGame}
            className={`${hasSave ? '' : 'col-span-2'} flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg ${
              hasSave
                ? 'bg-[#0f172a]/95 hover:bg-slate-800 border border-slate-700 text-slate-100'
                : 'bg-sky-500 hover:bg-sky-400 text-slate-950 font-extrabold'
            } font-bold text-xs sm:text-sm tracking-wide cursor-pointer`}
          >
            <RotateCcw className="w-4 h-4" />
            NEW GAME
          </button>
          <button
            onClick={onOpenStory}
            className="flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg bg-[#0f172a]/95 hover:bg-slate-800 border border-slate-700 text-slate-100 font-semibold text-xs sm:text-sm cursor-pointer"
          >
            <BookOpen className="w-4 h-4 text-amber-400" />
            STORY
          </button>
          <button
            onClick={onOpenMap}
            className="flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg bg-[#0f172a]/95 hover:bg-slate-800 border border-slate-700 text-slate-100 font-semibold text-xs sm:text-sm cursor-pointer"
          >
            <Compass className="w-4 h-4 text-emerald-400" />
            MAP
          </button>
          <button
            onClick={onOpenSettings}
            className="flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg bg-[#0f172a]/95 hover:bg-slate-800 border border-slate-700 text-slate-100 font-semibold text-xs sm:text-sm cursor-pointer"
          >
            <Settings className="w-4 h-4 text-sky-400" />
            SETTINGS
          </button>
          <button
            onClick={onOpenControls}
            className="flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg bg-[#0f172a]/95 hover:bg-slate-800 border border-slate-700 text-slate-100 font-semibold text-xs sm:text-sm cursor-pointer"
          >
            <Sliders className="w-4 h-4 text-violet-400" />
            CONTROLS
          </button>
          <button
            onClick={() => setShowCredits(true)}
            className="flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg bg-[#0f172a]/95 hover:bg-slate-800 border border-slate-700 text-slate-100 font-semibold text-xs sm:text-sm cursor-pointer"
          >
            <Info className="w-4 h-4 text-slate-400" />
            CREDITS
          </button>
          <button
            onClick={() => setExited(true)}
            className="flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg bg-[#0f172a]/95 hover:bg-rose-950 border border-slate-700 text-rose-300 font-semibold text-xs sm:text-sm cursor-pointer"
          >
            <Power className="w-4 h-4" />
            EXIT
          </button>
        </div>
      </div>

      {/* Single Flat Control-Hint Line */}
      <div className="text-[11px] sm:text-xs text-slate-300/90 font-medium tracking-wide bg-[#070b14]/80 px-3 py-1.5 rounded border border-slate-800 w-fit">
        WASD / Touch Stick Move · E / Swing · Space Jump · J Melee · Q/R/F/C Web Powers · G Grab/Enter · V Vehicle · Esc Pause
      </div>

      {showCredits && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
          <div className="max-w-md w-full rounded-xl bg-[#0f172a] border border-slate-700 p-6 space-y-3">
            <h2 className="text-lg font-extrabold text-sky-300">STRAND: NEW MERIDIAN</h2>
            <p className="text-xs text-slate-300 leading-relaxed">
              100% Original Open-World Superhero Universe. Designed for smooth 30 FPS performance on low-memory mobile hardware (1 GB RAM / Android 8.1 WebGL target) using region-based streaming, procedural textures, composite low-poly rigs, and offline local save persistence.
            </p>
            <div className="text-xs text-slate-400 space-y-1 pt-1 border-t border-slate-800">
              <div>Hero: Kaelen Vance (Strand)</div>
              <div>Allies: Capt. Mara Reyes, Dr. Aris Thorne, Lyra Chen</div>
              <div>Villains: Volt-Maw, Sand-Viper, Malakor</div>
            </div>
            <button
              onClick={() => setShowCredits(false)}
              className="w-full py-2 rounded-lg bg-sky-600 hover:bg-sky-500 font-bold text-xs text-white cursor-pointer"
            >
              CLOSE
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
