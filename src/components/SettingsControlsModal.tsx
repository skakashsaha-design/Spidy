import React, { useState } from 'react';
import { X } from 'lucide-react';
import {
  GRAPHICS_PRESETS,
  createButtonsForPreset,
} from '../data/worldData';
import {
  ActionButtonId,
  AudioSettings,
  ControlLayoutPreset,
  ControlSettings,
  GraphicsPreset,
  GraphicsSettings,
} from '../types/game';

interface SettingsControlsModalProps {
  initialTab: 'graphics' | 'audio' | 'controls';
  gfx: GraphicsSettings;
  audio: AudioSettings;
  ctrl: ControlSettings;
  onUpdateGfx: (g: GraphicsSettings) => void;
  onUpdateAudio: (a: AudioSettings) => void;
  onUpdateCtrl: (c: ControlSettings) => void;
  onClose: () => void;
}

export const SettingsControlsModal: React.FC<SettingsControlsModalProps> = ({
  initialTab,
  gfx,
  audio,
  ctrl,
  onUpdateGfx,
  onUpdateAudio,
  onUpdateCtrl,
  onClose,
}) => {
  const [tab, setTab] = useState<'graphics' | 'audio' | 'controls'>(initialTab);
  const [selectedBtn, setSelectedBtn] = useState<ActionButtonId>('melee');

  const applyPreset = (preset: GraphicsPreset) => {
    onUpdateGfx({ ...GRAPHICS_PRESETS[preset] });
  };

  const applyCtrlPreset = (preset: ControlLayoutPreset) => {
    onUpdateCtrl({
      ...ctrl,
      preset,
      buttons: createButtonsForPreset(preset),
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center ui-backdrop p-3 sm:p-6">
      <div className="w-full max-w-2xl max-h-[90vh] flex flex-col rounded-xl bg-[#0b1324] border border-[#475569] text-[#f1f5f9] overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-800">
          <div className="flex gap-2">
            {(['graphics', 'audio', 'controls'] as const).map((t) => (
              <button
                key={t}
                onClick={() => setTab(t)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold uppercase cursor-pointer ${
                  tab === t ? 'bg-sky-600 text-white' : 'bg-slate-800 text-slate-300'
                }`}
              >
                {t}
              </button>
            ))}
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4 text-xs text-slate-200">
          {tab === 'graphics' && (
            <>
              <div className="space-y-2">
                <div className="font-bold text-slate-400 uppercase">Device Preset (1 GB RAM Safe Default: Very Low)</div>
                <div className="grid grid-cols-3 gap-2">
                  {(['very_low', 'low', 'medium'] as GraphicsPreset[]).map((p) => (
                    <button
                      key={p}
                      onClick={() => applyPreset(p)}
                      className={`py-2 rounded-lg font-bold uppercase border cursor-pointer ${
                        gfx.preset === p
                          ? 'bg-sky-600 border-sky-400 text-white'
                          : 'bg-slate-900 border-slate-700 text-slate-300'
                      }`}
                    >
                      {p.replace('_', ' ')}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="space-y-1 block">
                  <div className="flex justify-between">
                    <span>Resolution Scale</span>
                    <span className="tabular-nums font-bold">{Math.round(gfx.resolutionScale * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min="0.5"
                    max="1.0"
                    step="0.05"
                    value={gfx.resolutionScale}
                    onChange={(e) => onUpdateGfx({ ...gfx, resolutionScale: Number(e.target.value) })}
                    className="w-full accent-sky-500"
                  />
                </label>

                <label className="space-y-1 block">
                  <div className="flex justify-between">
                    <span>Target FPS</span>
                    <span className="tabular-nums font-bold">{gfx.targetFps} FPS</span>
                  </div>
                  <div className="grid grid-cols-5 gap-1">
                    {([20, 24, 30, 40, 60] as const).map((f) => (
                      <button
                        key={f}
                        onClick={() => onUpdateGfx({ ...gfx, targetFps: f })}
                        className={`py-1 rounded font-bold cursor-pointer ${
                          gfx.targetFps === f ? 'bg-sky-600 text-white' : 'bg-slate-800 text-slate-300'
                        }`}
                      >
                        {f}
                      </button>
                    ))}
                  </div>
                </label>

                <label className="space-y-1 block">
                  <div className="flex justify-between">
                    <span>View Distance</span>
                    <span className="tabular-nums font-bold">{gfx.viewDistance}m</span>
                  </div>
                  <input
                    type="range"
                    min="110"
                    max="260"
                    step="10"
                    value={gfx.viewDistance}
                    onChange={(e) => onUpdateGfx({ ...gfx, viewDistance: Number(e.target.value) })}
                    className="w-full accent-sky-500"
                  />
                </label>

                <label className="space-y-1 block">
                  <div className="flex justify-between">
                    <span>NPC Density</span>
                    <span className="tabular-nums font-bold">{Math.round(gfx.npcDensity * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min="0.1"
                    max="1.0"
                    step="0.05"
                    value={gfx.npcDensity}
                    onChange={(e) => onUpdateGfx({ ...gfx, npcDensity: Number(e.target.value) })}
                    className="w-full accent-sky-500"
                  />
                </label>

                <label className="space-y-1 block">
                  <div className="flex justify-between">
                    <span>Wildlife & Fish Density</span>
                    <span className="tabular-nums font-bold">{Math.round(gfx.wildlifeDensity * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="1.0"
                    step="0.05"
                    value={gfx.wildlifeDensity}
                    onChange={(e) => onUpdateGfx({ ...gfx, wildlifeDensity: Number(e.target.value) })}
                    className="w-full accent-sky-500"
                  />
                </label>

                <label className="space-y-1 block">
                  <span>Shadow Quality</span>
                  <div className="grid grid-cols-3 gap-1">
                    {(['off', 'blob', 'low'] as const).map((sq) => (
                      <button
                        key={sq}
                        onClick={() => onUpdateGfx({ ...gfx, shadowQuality: sq })}
                        className={`py-1 rounded font-bold uppercase cursor-pointer ${
                          gfx.shadowQuality === sq ? 'bg-sky-600 text-white' : 'bg-slate-800 text-slate-300'
                        }`}
                      >
                        {sq}
                      </button>
                    ))}
                  </div>
                </label>
              </div>

              <label className="flex items-center justify-between p-3 rounded-lg bg-slate-900 border border-slate-800 cursor-pointer">
                <div>
                  <div className="font-bold">Auto-Optimize on Low FPS</div>
                  <div className="text-[11px] text-slate-400">Automatically trims wildlife & draw distance if FPS drops below 21.</div>
                </div>
                <input
                  type="checkbox"
                  checked={gfx.autoOptimize}
                  onChange={(e) => onUpdateGfx({ ...gfx, autoOptimize: e.target.checked })}
                  className="w-4 h-4 accent-sky-500"
                />
              </label>
            </>
          )}

          {tab === 'audio' && (
            <div className="space-y-3">
              <label className="flex items-center justify-between p-3 rounded-lg bg-slate-900 border border-slate-800 cursor-pointer">
                <div>
                  <div className="font-bold text-[#fb7185]">Mute All Audio</div>
                  <div className="text-[11px] text-slate-400">Silences music, footsteps, combat SFX, and ambience immediately.</div>
                </div>
                <input
                  type="checkbox"
                  checked={audio.muted}
                  onChange={(e) => onUpdateAudio({ ...audio, muted: e.target.checked })}
                  className="w-4 h-4 accent-rose-500"
                />
              </label>
              <label className="flex items-center justify-between p-3 rounded-lg bg-slate-900 border border-slate-800 cursor-pointer">
                <div>
                  <div className="font-bold">Dynamic In-Game Radio</div>
                  <div className="text-[11px] text-slate-400">
                    Plays City Synthwave, Jungle Pulse, Sunstone Acoustic, or Turbo Drive FM when driving.
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={audio.radioEnabled}
                  onChange={(e) => onUpdateAudio({ ...audio, radioEnabled: e.target.checked })}
                  className="w-4 h-4 accent-sky-500"
                />
              </label>
              <label className="flex items-center justify-between p-3 rounded-lg bg-slate-900 border border-slate-800 cursor-pointer">
                <span className="font-bold">Enable Music Master</span>
                <input
                  type="checkbox"
                  checked={audio.musicEnabled}
                  onChange={(e) => onUpdateAudio({ ...audio, musicEnabled: e.target.checked })}
                  className="w-4 h-4 accent-sky-500"
                />
              </label>
              {(
                [
                  ['master', 'Master Volume'],
                  ['music', 'Music Volume'],
                  ['sfx', 'Combat & Web SFX'],
                  ['dialogue', 'Dialogue Chimes'],
                  ['ambient', 'World Ambience (Ocean/Jungle/City/Wind)'],
                ] as const
              ).map(([key, label]) => (
                <label key={key} className="block space-y-1">
                  <div className="flex justify-between">
                    <span>{label}</span>
                    <span className="tabular-nums font-bold">{Math.round(audio[key] * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="1"
                    step="0.05"
                    value={audio[key]}
                    onChange={(e) => onUpdateAudio({ ...audio, [key]: Number(e.target.value) })}
                    className="w-full accent-sky-500"
                  />
                </label>
              ))}
            </div>
          )}

          {tab === 'controls' && (
            <div className="space-y-4">
              <div>
                <div className="font-bold text-slate-400 uppercase mb-1.5">Touch Layout Preset</div>
                <div className="grid grid-cols-3 gap-2">
                  {(['pro', 'compact', 'left_handed'] as ControlLayoutPreset[]).map((pr) => (
                    <button
                      key={pr}
                      onClick={() => applyCtrlPreset(pr)}
                      className={`py-2 rounded-lg font-bold uppercase border cursor-pointer ${
                        ctrl.preset === pr ? 'bg-sky-600 border-sky-400 text-white' : 'bg-slate-900 border-slate-700'
                      }`}
                    >
                      {pr.replace('_', ' ')}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <div className="flex justify-between">
                    <span>Camera Sensitivity</span>
                    <span className="tabular-nums">{ctrl.cameraSensitivity.toFixed(1)}x</span>
                  </div>
                  <input
                    type="range"
                    min="0.4"
                    max="2.2"
                    step="0.1"
                    value={ctrl.cameraSensitivity}
                    onChange={(e) => onUpdateCtrl({ ...ctrl, cameraSensitivity: Number(e.target.value) })}
                    className="w-full accent-sky-500"
                  />
                </label>

                <label className="block space-y-1">
                  <div className="flex justify-between">
                    <span>Global Button Size</span>
                    <span className="tabular-nums">{Math.round(ctrl.buttonScale * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min="0.7"
                    max="1.4"
                    step="0.05"
                    value={ctrl.buttonScale}
                    onChange={(e) => onUpdateCtrl({ ...ctrl, buttonScale: Number(e.target.value) })}
                    className="w-full accent-sky-500"
                  />
                </label>
              </div>

              <div>
                <div className="font-bold text-slate-400 uppercase mb-1.5">On-Screen Touch HUD</div>
                <div className="grid grid-cols-3 gap-2">
                  {(['auto', 'always', 'off'] as const).map((m) => (
                    <button
                      key={m}
                      onClick={() => onUpdateCtrl({ ...ctrl, showTouchControls: m })}
                      className={`py-1.5 rounded font-bold uppercase cursor-pointer ${
                        ctrl.showTouchControls === m ? 'bg-sky-600 text-white' : 'bg-slate-800 text-slate-300'
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>

              {/* Per-Button Position & Scale Remapper */}
              <div className="p-3 rounded-lg bg-slate-900 border border-slate-800 space-y-3">
                <div className="font-bold text-sky-300">Customize Individual Touch Button</div>
                <div className="flex flex-wrap gap-1.5">
                  {(Object.keys(ctrl.buttons) as ActionButtonId[]).map((bid) => (
                    <button
                      key={bid}
                      onClick={() => setSelectedBtn(bid)}
                      className={`px-2 py-1 rounded text-[11px] font-bold cursor-pointer ${
                        selectedBtn === bid ? 'bg-amber-500 text-slate-950' : 'bg-slate-800 text-slate-300'
                      }`}
                    >
                      {ctrl.buttons[bid].label}
                    </button>
                  ))}
                </div>

                {ctrl.buttons[selectedBtn] && (
                  <div className="grid grid-cols-2 gap-3 pt-1">
                    <label className="space-y-1">
                      <span>Horizontal Offset ({ctrl.buttons[selectedBtn].xPercent}%)</span>
                      <input
                        type="range"
                        min="4"
                        max="55"
                        value={ctrl.buttons[selectedBtn].xPercent}
                        onChange={(e) =>
                          onUpdateCtrl({
                            ...ctrl,
                            buttons: {
                              ...ctrl.buttons,
                              [selectedBtn]: { ...ctrl.buttons[selectedBtn], xPercent: Number(e.target.value) },
                            },
                          })
                        }
                        className="w-full accent-amber-500"
                      />
                    </label>
                    <label className="space-y-1">
                      <span>Bottom Offset ({ctrl.buttons[selectedBtn].yPercent}%)</span>
                      <input
                        type="range"
                        min="6"
                        max="62"
                        value={ctrl.buttons[selectedBtn].yPercent}
                        onChange={(e) =>
                          onUpdateCtrl({
                            ...ctrl,
                            buttons: {
                              ...ctrl.buttons,
                              [selectedBtn]: { ...ctrl.buttons[selectedBtn], yPercent: Number(e.target.value) },
                            },
                          })
                        }
                        className="w-full accent-amber-500"
                      />
                    </label>
                    <label className="space-y-1">
                      <span>Button Scale ({ctrl.buttons[selectedBtn].scale.toFixed(2)}x)</span>
                      <input
                        type="range"
                        min="0.65"
                        max="1.5"
                        step="0.05"
                        value={ctrl.buttons[selectedBtn].scale}
                        onChange={(e) =>
                          onUpdateCtrl({
                            ...ctrl,
                            buttons: {
                              ...ctrl.buttons,
                              [selectedBtn]: { ...ctrl.buttons[selectedBtn], scale: Number(e.target.value) },
                            },
                          })
                        }
                        className="w-full accent-amber-500"
                      />
                    </label>
                    <label className="flex items-center gap-2 pt-4 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={ctrl.buttons[selectedBtn].visible}
                        onChange={(e) =>
                          onUpdateCtrl({
                            ...ctrl,
                            buttons: {
                              ...ctrl.buttons,
                              [selectedBtn]: { ...ctrl.buttons[selectedBtn], visible: e.target.checked },
                            },
                          })
                        }
                        className="w-4 h-4 accent-amber-500"
                      />
                      <span>Visible on HUD</span>
                    </label>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
