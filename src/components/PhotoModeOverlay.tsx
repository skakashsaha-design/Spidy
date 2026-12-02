import React, { useState } from 'react';
import { Camera, Download, Eye, EyeOff, Image as ImageIcon, X } from 'lucide-react';

interface PhotoModeOverlayProps {
  photos: string[];
  onChangeParams: (zoom: number, fov: number) => void;
  onCapture: () => void;
  onExit: () => void;
}

export const PhotoModeOverlay: React.FC<PhotoModeOverlayProps> = ({
  photos,
  onChangeParams,
  onCapture,
  onExit,
}) => {
  const [zoom, setZoom] = useState(7.4);
  const [fov, setFov] = useState(62);
  const [hideUi, setHideUi] = useState(false);
  const [showGallery, setShowGallery] = useState(false);
  const [flash, setFlash] = useState(false);

  const handleShutter = () => {
    setFlash(true);
    onCapture();
    setTimeout(() => setFlash(false), 160);
  };

  return (
    <div className="fixed inset-0 z-40 pointer-events-none flex flex-col justify-between p-4">
      {flash && <div className="fixed inset-0 bg-white/75 pointer-events-none z-50" />}

      {/* Top Row */}
      <div className="flex items-center justify-between">
        {!hideUi ? (
          <div className="pointer-events-auto bg-[#070b14]/88 border border-sky-500/50 rounded-lg px-3 py-1.5 text-xs text-slate-200">
            <span className="font-extrabold text-sky-300 mr-2">PHOTO MODE</span>
            <span className="text-[11px] text-slate-400">Drag viewport to orbit · WASD / Space / C to pan</span>
          </div>
        ) : (
          <div />
        )}

        <div className="pointer-events-auto flex items-center gap-2">
          <button
            onClick={() => setHideUi((v) => !v)}
            className="p-2 rounded-lg bg-[#070b14]/88 border border-slate-700 text-slate-200 hover:bg-slate-800 cursor-pointer"
            title={hideUi ? 'Show Controls' : 'Hide Controls'}
          >
            {hideUi ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
          </button>
          {!hideUi && (
            <button
              onClick={onExit}
              className="px-3 py-2 rounded-lg bg-rose-700 hover:bg-rose-600 text-white font-bold text-xs flex items-center gap-1 cursor-pointer"
            >
              <X className="w-4 h-4" /> EXIT
            </button>
          )}
        </div>
      </div>

      {/* Bottom Control Bar */}
      {!hideUi && (
        <div className="pointer-events-auto self-center w-full max-w-2xl bg-[#070b14]/92 border border-slate-700 rounded-xl p-3 flex flex-col sm:flex-row items-center gap-3">
          <div className="flex-1 w-full grid grid-cols-2 gap-3 text-xs text-slate-200">
            <label className="space-y-1">
              <div className="flex justify-between">
                <span>Zoom</span>
                <span className="tabular-nums text-sky-300">{zoom.toFixed(1)}m</span>
              </div>
              <input
                type="range"
                min="2.5"
                max="24"
                step="0.5"
                value={zoom}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setZoom(val);
                  onChangeParams(val, fov);
                }}
                className="w-full accent-sky-500"
              />
            </label>

            <label className="space-y-1">
              <div className="flex justify-between">
                <span>Lens FOV</span>
                <span className="tabular-nums text-sky-300">{fov}°</span>
              </div>
              <input
                type="range"
                min="35"
                max="95"
                step="1"
                value={fov}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setFov(val);
                  onChangeParams(zoom, val);
                }}
                className="w-full accent-sky-500"
              />
            </label>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => setShowGallery((s) => !s)}
              className="px-3 py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <ImageIcon className="w-4 h-4 text-amber-400" />
              Gallery ({photos.length})
            </button>
            <button
              onClick={handleShutter}
              className="px-4 py-2.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-extrabold text-xs flex items-center gap-1.5 cursor-pointer"
            >
              <Camera className="w-4 h-4" />
              SNAP & SAVE
            </button>
          </div>
        </div>
      )}

      {/* Local Gallery Drawer */}
      {showGallery && !hideUi && (
        <div className="pointer-events-auto fixed inset-x-4 bottom-24 max-w-2xl mx-auto bg-[#0b1324] border border-slate-700 rounded-xl p-3 space-y-2 max-h-60 overflow-y-auto">
          <div className="flex justify-between items-center text-xs font-bold text-slate-200">
            <span>Saved Screenshots (Downloaded to Device Gallery)</span>
            <button onClick={() => setShowGallery(false)} className="text-slate-400 hover:text-white cursor-pointer">
              Close
            </button>
          </div>
          {photos.length === 0 ? (
            <p className="text-xs text-slate-400">No snapshots yet. Tap SNAP & SAVE to save a PNG screenshot.</p>
          ) : (
            <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
              {photos.map((src, i) => (
                <a
                  key={i}
                  href={src}
                  download={`strand_new_meridian_${i + 1}.png`}
                  className="group relative rounded overflow-hidden border border-slate-700 block"
                >
                  <img src={src} alt={`Snapshot ${i + 1}`} className="w-full h-20 object-cover" />
                  <span className="absolute bottom-1 right-1 p-1 rounded bg-black/75 text-white">
                    <Download className="w-3 h-3" />
                  </span>
                </a>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
