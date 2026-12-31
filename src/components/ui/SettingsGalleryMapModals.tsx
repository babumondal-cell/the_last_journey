import { useState } from 'react';
import { Home, MapPin, RotateCcw, X } from 'lucide-react';
import { GALLERY_BACKDROPS } from '../../data/gameData';
import { LIGHTING_PRESETS, QUALITY_PROFILES } from '../../data/lightingPresets';
import { ZONE_METADATA, type LightingPresetId, type QualityId, type WeatherId, type ZoneId } from '../../data/worldLayout';
import { getSavedZone, hasSavedGame, useGameStore, type FacialExpressionId } from '../../store/useGameStore';
import { runSceneLoad } from '../../systems/LoadingManager';
import { playerRuntime } from '../../utils/playerState';

export function SettingsModal() {
  const showSettings = useGameStore((s) => s.showSettings);
  const toggleSettings = useGameStore((s) => s.toggleSettings);
  const quality = useGameStore((s) => s.quality);
  const setQuality = useGameStore((s) => s.setQuality);
  const recommendedQuality = useGameStore((s) => s.recommendedQuality);
  const qualityReason = useGameStore((s) => s.qualityReason);
  const adaptiveQuality = useGameStore((s) => s.adaptiveQuality);
  const setAdaptiveQuality = useGameStore((s) => s.setAdaptiveQuality);
  const touchControlsMode = useGameStore((s) => s.touchControlsMode);
  const setTouchControlsMode = useGameStore((s) => s.setTouchControlsMode);
  const touchSensitivity = useGameStore((s) => s.touchSensitivity);
  const setTouchSensitivity = useGameStore((s) => s.setTouchSensitivity);
  const touchSensitivityY = useGameStore((s) => s.touchSensitivityY);
  const setTouchSensitivityY = useGameStore((s) => s.setTouchSensitivityY);
  const saveGame = useGameStore((s) => s.saveGame);
  const loadGame = useGameStore((s) => s.loadGame);
  const renderScale = useGameStore((s) => s.renderScale);
  const setRenderScale = useGameStore((s) => s.setRenderScale);
  const exposure = useGameStore((s) => s.exposure);
  const setExposure = useGameStore((s) => s.setExposure);
  const lightingPreset = useGameStore((s) => s.lightingPreset);
  const setLightingPreset = useGameStore((s) => s.setLightingPreset);
  const autoLightingByZone = useGameStore((s) => s.autoLightingByZone);
  const setAutoLightingByZone = useGameStore((s) => s.setAutoLightingByZone);
  const weather = useGameStore((s) => s.weather);
  const setWeather = useGameStore((s) => s.setWeather);
  const showBackdropVistas = useGameStore((s) => s.showBackdropVistas);
  const setShowBackdropVistas = useGameStore((s) => s.setShowBackdropVistas);
  const expressionOverride = useGameStore((s) => s.expressionOverride);
  const setExpressionOverride = useGameStore((s) => s.setExpressionOverride);
  const cameraDistance = useGameStore((s) => s.cameraDistance);
  const setCameraDistance = useGameStore((s) => s.setCameraDistance);
  const mouseSensitivity = useGameStore((s) => s.mouseSensitivity);
  const setMouseSensitivity = useGameStore((s) => s.setMouseSensitivity);
  const mouseSensitivityY = useGameStore((s) => s.mouseSensitivityY);
  const setMouseSensitivityY = useGameStore((s) => s.setMouseSensitivityY);
  const musicVolume = useGameStore((s) => s.musicVolume);
  const ambienceVolume = useGameStore((s) => s.ambienceVolume);
  const sfxVolume = useGameStore((s) => s.sfxVolume);
  const setVolume = useGameStore((s) => s.setVolume);
  const resetGame = useGameStore((s) => s.resetGame);
  const returnToTitle = useGameStore((s) => s.returnToTitle);
  const pushToast = useGameStore((s) => s.pushToast);
  const phase = useGameStore((s) => s.phase);

  if (!showSettings) return null;

  const presetKeys = Object.keys(LIGHTING_PRESETS) as LightingPresetId[];
  const qualityKeys = Object.keys(QUALITY_PROFILES) as QualityId[];
  const weathers: Array<{ id: WeatherId; label: string }> = [
    { id: 'clear', label: 'Clear' },
    { id: 'mist', label: 'Valley Mist' },
    { id: 'rain', label: 'Rain' },
  ];

  return (
    <div className="absolute inset-0 z-50 flex items-center justify-center p-4 bg-black/72 backdrop-blur-sm">
      <div className="relative glass-panel max-w-2xl w-full max-h-[88vh] overflow-y-auto scrollbar-thin rounded-sm p-7 animate-fade-up">
        <button
          onClick={() => toggleSettings(false)}
          className="absolute top-4 right-4 p-1.5 text-[#cbbda4] hover:text-white transition"
        >
          <X className="w-5 h-5" />
        </button>

        <h2 className="font-display text-xl tracking-[0.22em] uppercase text-[#e6c57a] border-b border-[#d6b16a]/25 pb-3 mb-5">
          Graphics, Atmosphere & Audio
        </h2>

        <div className="space-y-6 text-xs">
          {/* Quality Preset + Adaptive Device Suggestion */}
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
              <span className="uppercase tracking-[0.18em] text-[#cbbda4]">
                Quality Preset <span className="text-[#e6c57a]/85">(Recommended: {recommendedQuality})</span>
              </span>
              <label className="flex items-center gap-2 text-[11px] text-[#e6c57a] cursor-pointer">
                <input
                  type="checkbox"
                  checked={adaptiveQuality}
                  onChange={(e) => setAdaptiveQuality(e.target.checked)}
                />
                Auto-adjust on low FPS
              </label>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {qualityKeys.map((q) => (
                <button
                  key={q}
                  onClick={() => setQuality(q)}
                  className={`py-2.5 min-h-[40px] rounded-sm border font-display tracking-[0.18em] uppercase transition ${
                    quality === q
                      ? 'border-[#e6c57a] bg-[#d6b16a]/24 text-[#faf0da]'
                      : 'border-white/15 hover:border-[#d6b16a]/55 text-[#cfc2aa]'
                  }`}
                >
                  {QUALITY_PROFILES[q].label}
                </button>
              ))}
            </div>
            <div className="text-[10px] text-[#c7b99e]/75 mt-1.5">{qualityReason}</div>
          </div>

          {/* Mobile / Touch Controls */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 border-t border-white/10 pt-4">
            <div>
              <div className="uppercase tracking-[0.18em] text-[#cbbda4] mb-2">Touch Controls</div>
              <div className="grid grid-cols-3 gap-1.5">
                {(['auto', 'on', 'off'] as const).map((mode) => (
                  <button
                    key={mode}
                    onClick={() => setTouchControlsMode(mode)}
                    className={`py-2 min-h-[38px] rounded-sm border text-[10px] tracking-[0.12em] uppercase transition ${
                      touchControlsMode === mode
                        ? 'border-[#e6c57a] bg-[#d6b16a]/24 text-[#faf0da]'
                        : 'border-white/15 hover:border-[#d6b16a]/55 text-[#cfc2aa]'
                    }`}
                  >
                    {mode}
                  </button>
                ))}
              </div>
            </div>
            <div className="space-y-3">
              <div>
                <div className="flex justify-between mb-1 text-[#cbbda4]">
                  <span>Touch Aim Horizontal</span>
                  <span>{touchSensitivity.toFixed(1)}×</span>
                </div>
                <input
                  type="range"
                  min={0.5}
                  max={2.0}
                  step={0.1}
                  value={touchSensitivity}
                  onChange={(e) => setTouchSensitivity(parseFloat(e.target.value))}
                  className="medieval-slider"
                />
              </div>
              <div>
                <div className="flex justify-between mb-1 text-[#cbbda4]">
                  <span>Touch Aim Vertical</span>
                  <span>{touchSensitivityY.toFixed(1)}×</span>
                </div>
                <input
                  type="range"
                  min={0.4}
                  max={2.0}
                  step={0.1}
                  value={touchSensitivityY}
                  onChange={(e) => setTouchSensitivityY(parseFloat(e.target.value))}
                  className="medieval-slider"
                />
              </div>
            </div>
          </div>

          {/* Elias Facial Expression Selector */}
          <div>
            <div className="uppercase tracking-[0.18em] text-[#cbbda4] mb-2">
              Elias Facial Expression <span className="text-[#e6c57a]/75">(Auto blinks &amp; reacts)</span>
            </div>
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
              {([
                ['auto', 'Auto'],
                ['neutral', 'Neutral'],
                ['smile', 'Smile'],
                ['sad', 'Sad'],
                ['fear', 'Fear'],
                ['determined', 'Focus'],
              ] as Array<[FacialExpressionId, string]>).map(([id, label]) => (
                <button
                  key={id}
                  onClick={() => setExpressionOverride(id)}
                  className={`py-2 min-h-[38px] rounded-sm border text-[10px] tracking-[0.12em] uppercase transition ${
                    expressionOverride === id
                      ? 'border-[#e6c57a] bg-[#d6b16a]/24 text-[#faf0da]'
                      : 'border-white/15 hover:border-[#d6b16a]/55 text-[#cfc2aa]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* Lighting Preset */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="uppercase tracking-[0.18em] text-[#cbbda4]">Lighting Preset</span>
              <label className="flex items-center gap-2 text-[11px] text-[#e6c57a] cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoLightingByZone}
                  onChange={(e) => setAutoLightingByZone(e.target.checked)}
                />
                Auto by Location
              </label>
            </div>
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
              {presetKeys.map((p) => (
                <button
                  key={p}
                  onClick={() => setLightingPreset(p, true)}
                  className={`py-2 px-1 rounded-sm border text-[10px] tracking-[0.12em] uppercase transition ${
                    lightingPreset === p
                      ? 'border-[#e6c57a] bg-[#d6b16a]/24 text-[#faf0da]'
                      : 'border-white/15 hover:border-[#d6b16a]/55 text-[#cfc2aa]'
                  }`}
                >
                  {LIGHTING_PRESETS[p].label}
                </button>
              ))}
            </div>
          </div>

          {/* Weather */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <div className="uppercase tracking-[0.18em] text-[#cbbda4] mb-2">Weather</div>
              <div className="grid grid-cols-3 gap-1.5">
                {weathers.map((w) => (
                  <button
                    key={w.id}
                    onClick={() => setWeather(w.id)}
                    className={`py-2 rounded-sm border text-[10px] tracking-[0.12em] uppercase transition ${
                      weather === w.id
                        ? 'border-[#e6c57a] bg-[#d6b16a]/24 text-[#faf0da]'
                        : 'border-white/15 hover:border-[#d6b16a]/55 text-[#cfc2aa]'
                    }`}
                  >
                    {w.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-end">
              <label className="flex items-center gap-2.5 text-xs text-[#e8dcc4] cursor-pointer py-2">
                <input
                  type="checkbox"
                  checked={showBackdropVistas}
                  onChange={(e) => setShowBackdropVistas(e.target.checked)}
                />
                Painted Horizon Background Vistas
              </label>
            </div>
          </div>

          {/* Rendering Sliders */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-1">
            <div>
              <div className="flex justify-between mb-1.5 text-[#cbbda4]">
                <span>Render Scale</span>
                <span>{Math.round(renderScale * 100)}%</span>
              </div>
              <input
                type="range"
                min={0.6}
                max={1.4}
                step={0.05}
                value={renderScale}
                onChange={(e) => setRenderScale(parseFloat(e.target.value))}
                className="medieval-slider"
              />
            </div>
            <div>
              <div className="flex justify-between mb-1.5 text-[#cbbda4]">
                <span>Exposure</span>
                <span>{exposure.toFixed(2)}</span>
              </div>
              <input
                type="range"
                min={0.7}
                max={1.45}
                step={0.02}
                value={exposure}
                onChange={(e) => setExposure(parseFloat(e.target.value))}
                className="medieval-slider"
              />
            </div>
            <div>
              <div className="flex justify-between mb-1.5 text-[#cbbda4]">
                <span>Camera Distance</span>
                <span>{cameraDistance.toFixed(1)}m</span>
              </div>
              <input
                type="range"
                min={3.2}
                max={10.5}
                step={0.2}
                value={cameraDistance}
                onChange={(e) => setCameraDistance(parseFloat(e.target.value))}
                className="medieval-slider"
              />
            </div>
            <div>
              <div className="flex justify-between mb-1.5 text-[#cbbda4]">
                <span>Mouse Aim Horizontal</span>
                <span>{mouseSensitivity.toFixed(1)}×</span>
              </div>
              <input
                type="range"
                min={0.4}
                max={2.2}
                step={0.1}
                value={mouseSensitivity}
                onChange={(e) => setMouseSensitivity(parseFloat(e.target.value))}
                className="medieval-slider"
              />
            </div>
            <div>
              <div className="flex justify-between mb-1.5 text-[#cbbda4]">
                <span>Mouse Aim Vertical</span>
                <span>{mouseSensitivityY.toFixed(1)}×</span>
              </div>
              <input
                type="range"
                min={0.4}
                max={2.2}
                step={0.1}
                value={mouseSensitivityY}
                onChange={(e) => setMouseSensitivityY(parseFloat(e.target.value))}
                className="medieval-slider"
              />
            </div>
          </div>

          {/* Audio Sliders */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 border-t border-white/10 pt-5">
            {([
              ['music', 'Music', musicVolume],
              ['ambience', 'Ambience', ambienceVolume],
              ['sfx', 'Effects', sfxVolume],
            ] as const).map(([key, label, val]) => (
              <div key={key}>
                <div className="flex justify-between mb-1.5 text-[#cbbda4]">
                  <span>{label}</span>
                  <span>{Math.round(val * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.02}
                  value={val}
                  onChange={(e) => setVolume(key, parseFloat(e.target.value))}
                  className="medieval-slider"
                />
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-4">
            <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
              <button
                onClick={() => saveGame(playerRuntime.x, playerRuntime.y, playerRuntime.z, playerRuntime.yaw)}
                className="px-3.5 py-2 min-h-[40px] rounded-sm border border-[#d6b16a]/50 hover:bg-[#d6b16a]/18 text-[11px] uppercase tracking-[0.14em] text-[#e8dcc4] transition"
              >
                Save
              </button>
              <button
                onClick={() => {
                  if (!hasSavedGame()) {
                    pushToast('No Saved Game', 'Save your journey first using F5 or the Save button.');
                    return;
                  }
                  toggleSettings(false);
                  if (phase === 'title') {
                    void runSceneLoad('enter_game', getSavedZone(), () => {
                      loadGame();
                    });
                  } else {
                    loadGame();
                  }
                }}
                className="px-3.5 py-2 min-h-[40px] rounded-sm border border-white/20 hover:border-[#d6b16a]/50 text-[11px] uppercase tracking-[0.14em] text-[#d6c8b0] transition"
              >
                Load
              </button>
              <button
                onClick={() => {
                  resetGame();
                  toggleSettings(false);
                }}
                className="flex items-center gap-1.5 px-2.5 py-2 min-h-[40px] text-[11px] uppercase tracking-[0.14em] text-[#cf9a72] hover:text-[#f0c098] transition"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Restart
              </button>
              {phase !== 'title' && (
                <button
                  onClick={() => returnToTitle()}
                  className="flex items-center gap-1.5 px-2.5 py-2 min-h-[40px] rounded-sm border border-white/15 hover:border-[#d6b16a]/50 text-[11px] uppercase tracking-[0.14em] text-[#e0d2b8] transition"
                >
                  <Home className="w-3.5 h-3.5 text-[#d6b16a]" />
                  Main Menu
                </button>
              )}
            </div>
            <button
              onClick={() => toggleSettings(false)}
              className="px-6 py-2 min-h-[40px] rounded-sm border border-[#d6b16a]/70 bg-[#d6b16a]/18 hover:bg-[#d6b16a]/30 font-display text-xs tracking-[0.2em] uppercase text-[#faf0da] transition"
            >
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// Showcases all 11 user-supplied background artworks with full-screen preview
export function GalleryModal() {
  const showGallery = useGameStore((s) => s.showGallery);
  const toggleGallery = useGameStore((s) => s.toggleGallery);
  const setTitleSlideIndex = useGameStore((s) => s.setTitleSlideIndex);
  const [selected, setSelected] = useState(0);

  if (!showGallery) return null;
  const active = GALLERY_BACKDROPS[selected];

  return (
    <div className="absolute inset-0 z-50 flex flex-col overflow-hidden bg-[#0a0c0e]">
      <img
        src={active.file}
        alt={active.title}
        className="absolute inset-0 w-full h-full object-cover"
      />
      <div
        className="absolute inset-0"
        style={{
          background:
            'linear-gradient(to top, rgba(7,8,10,0.94) 4%, rgba(7,8,10,0.22) 48%, rgba(7,8,10,0.68) 100%)',
        }}
      />

      {/* Top bar */}
      <div className="relative z-10 flex items-center justify-between px-5 sm:px-8 pt-[max(20px,env(safe-area-inset-top))] pb-4">
        <div>
          <div className="font-display text-sm tracking-[0.24em] uppercase text-[#e6c57a]">
            Background Art & Vistas
          </div>
          <div className="text-xs text-[#d6c8b0]/80">
            {selected + 1} / {GALLERY_BACKDROPS.length} — {active.location}
          </div>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={() => {
              setTitleSlideIndex(selected);
              toggleGallery(false);
            }}
            className="glass-panel px-4 py-2 rounded-sm text-xs uppercase tracking-[0.16em] text-[#e6c57a] hover:border-[#e6c57a]/80 transition"
          >
            Set as Menu Backdrop
          </button>
          <button
            onClick={() => toggleGallery(false)}
            className="glass-panel p-2 rounded-sm text-[#e8dcc4] hover:border-[#e6c57a]/80 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Caption & Thumbnail Strip */}
      <div className="relative z-10 mt-auto px-5 sm:px-8 pb-[max(24px,env(safe-area-inset-bottom))] flex flex-col gap-4">
        <div className="max-w-2xl">
          <h3 className="font-display text-2xl sm:text-3xl tracking-[0.14em] text-[#faf0da]">
            {active.title}
          </h3>
          <p className="font-lore italic text-lg text-[#e0d2b8]/90 mt-1">{active.caption}</p>
        </div>

        <div className="flex items-center gap-2.5 overflow-x-auto touch-pan-x no-scrollbar pb-1">
          {GALLERY_BACKDROPS.map((bg, i) => (
            <button
              key={bg.id}
              onClick={() => setSelected(i)}
              className={`relative shrink-0 w-28 h-16 rounded-sm overflow-hidden border transition ${
                i === selected
                  ? 'border-[#e6c57a] scale-105 shadow-[0_0_16px_rgba(230,197,122,0.5)]'
                  : 'border-white/20 opacity-65 hover:opacity-100'
              }`}
            >
              <img src={bg.file} alt={bg.title} className="w-full h-full object-cover" />
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

// Fast Travel Map showcasing the five connected medieval locations
export function MapModal() {
  const showMap = useGameStore((s) => s.showMap);
  const toggleMap = useGameStore((s) => s.toggleMap);
  const teleportTo = useGameStore((s) => s.teleportTo);
  const currentZone = useGameStore((s) => s.currentZone);

  if (!showMap) return null;

  const destinations: Array<{ zone: ZoneId; pos: string }> = [
    { zone: 'ancient_ruins', pos: 'top-[18%] left-[48%]' },
    { zone: 'dark_forest', pos: 'top-[38%] left-[42%]' },
    { zone: 'ravenbrook', pos: 'top-[62%] left-[38%]' },
    { zone: 'family_house', pos: 'top-[54%] left-[78%]' },
    { zone: 'mountain_road', pos: 'top-[83%] left-[26%]' },
  ];

  return (
    <div className="absolute inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
      <div className="relative glass-panel max-w-3xl w-full rounded-sm overflow-hidden animate-fade-up">
        <div className="relative h-[440px]">
          <img
            src="/assets/backgrounds/ravenbrook-panorama.jpg"
            alt="Ravenbrook Valley"
            className="w-full h-full object-cover opacity-50"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0b0d0f] via-[#0b0d0f]/35 to-[#0b0d0f]/65" />

          <div className="absolute top-4 left-6 right-4 flex items-center justify-between">
            <div>
              <h2 className="font-display text-lg tracking-[0.22em] uppercase text-[#e6c57a]">
                Ravenbrook Valley
              </h2>
              <div className="text-xs text-[#d6c8b0]/80">Select a location to fast travel</div>
            </div>
            <button onClick={() => toggleMap(false)} className="p-2 text-[#e8dcc4] hover:text-white">
              <X className="w-5 h-5" />
            </button>
          </div>

          {destinations.map(({ zone, pos }) => {
            const meta = ZONE_METADATA[zone];
            const ft = meta.fastTravel!;
            const isHere = currentZone === zone;
            return (
              <button
                key={zone}
                onClick={() => teleportTo(ft.x, ft.z, ft.yaw, zone)}
                className={`absolute -translate-x-1/2 -translate-y-1/2 ${pos} group flex items-center gap-2 glass-panel px-3.5 py-2 rounded-sm border transition ${
                  isHere
                    ? 'border-[#e6c57a] bg-[#d6b16a]/28'
                    : 'border-[#d6b16a]/45 hover:border-[#f0d38c] hover:bg-[#d6b16a]/20'
                }`}
              >
                <MapPin className="w-4 h-4 text-[#e6c57a]" />
                <div className="text-left">
                  <div className="font-display text-[11px] tracking-[0.14em] uppercase text-[#faf0da]">
                    {meta.title}
                  </div>
                  <div className="text-[10px] text-[#d6c8b0]/75">{meta.subtitle}</div>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
