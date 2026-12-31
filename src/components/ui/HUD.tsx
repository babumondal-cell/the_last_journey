import { useEffect, useRef } from 'react';
import {
  Backpack,
  Compass,
  Flame,
  Heart,
  Image as ImageIcon,
  Map as MapIcon,
  Save,
  ScrollText,
  SlidersHorizontal,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { LANDMARKS, ZONE_METADATA, getRiverCenterZ } from '../../data/worldLayout';
import { useGameStore } from '../../store/useGameStore';
import { audioManager } from '../../systems/AudioManager';
import { interactableRegistry, playerRuntime } from '../../utils/playerState';

// Lightweight canvas minimap updated at ~20Hz straight from mutable playerRuntime
function MiniMap() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    let raf = 0;
    let last = 0;
    const draw = (now: number) => {
      raf = requestAnimationFrame(draw);
      if (now - last < 50) return;
      last = now;
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      ctx.save();
      ctx.beginPath();
      ctx.arc(w / 2, h / 2, w / 2 - 2, 0, Math.PI * 2);
      ctx.clip();

      ctx.fillStyle = 'rgba(18, 22, 20, 0.85)';
      ctx.fillRect(0, 0, w, h);

      if (playerRuntime.inInterior) {
        ctx.strokeStyle = 'rgba(214, 177, 106, 0.65)';
        ctx.lineWidth = 2;
        ctx.strokeRect(w * 0.25, h * 0.22, w * 0.5, h * 0.56);
        const ix = w * 0.5 + (playerRuntime.x / 18) * w * 0.5;
        const iz = h * 0.5 + (playerRuntime.z / 20) * h * 0.56;
        ctx.fillStyle = '#f2cc7e';
        ctx.beginPath();
        ctx.arc(ix, iz, 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        return;
      }

      const scale = 0.88; // pixels per world meter
      const toSX = (wx: number) => w / 2 + (wx - playerRuntime.x) * scale;
      const toSY = (wz: number) => h / 2 + (wz - playerRuntime.z) * scale;

      // River strip
      ctx.strokeStyle = 'rgba(72, 134, 148, 0.75)';
      ctx.lineWidth = 8;
      ctx.beginPath();
      for (let rx = -100; rx <= 100; rx += 8) {
        const sx = toSX(rx);
        const sy = toSY(getRiverCenterZ(rx));
        if (rx === -100) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      }
      ctx.stroke();

      // Key landmarks
      const pins: Array<{ x: number; z: number; col: string; r: number }> = [
        { x: LANDMARKS.bridge.x, z: LANDMARKS.bridge.z, col: '#c7b896', r: 3.5 },
        { x: LANDMARKS.villageWell.x, z: LANDMARKS.villageWell.z, col: '#e2c07a', r: 4 },
        { x: LANDMARKS.familyHouse.x, z: LANDMARKS.familyHouse.z, col: '#d98c4a', r: 3.8 },
        { x: LANDMARKS.campsite.x, z: LANDMARKS.campsite.z, col: '#e66c36', r: 3 },
        { x: LANDMARKS.ruinsPlaza.x, z: LANDMARKS.ruinsPlaza.z, col: '#84b4e8', r: 4.2 },
      ];
      pins.forEach((p) => {
        ctx.fillStyle = p.col;
        ctx.beginPath();
        ctx.arc(toSX(p.x), toSY(p.z), p.r, 0, Math.PI * 2);
        ctx.fill();
      });

      // Player heading arrow
      ctx.translate(w / 2, h / 2);
      ctx.rotate(-playerRuntime.yaw + Math.PI);
      ctx.fillStyle = '#f8e6b8';
      ctx.beginPath();
      ctx.moveTo(0, -6.5);
      ctx.lineTo(4.6, 5);
      ctx.lineTo(0, 2.5);
      ctx.lineTo(-4.6, 5);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <div className="relative w-20 h-20 sm:w-28 sm:h-28 shrink-0 rounded-full border border-[#d6b16a]/45 shadow-[0_10px_28px_rgba(0,0,0,0.65)] overflow-hidden glass-panel">
      <canvas ref={canvasRef} width={112} height={112} className="w-full h-full" />
      <span className="absolute top-0.5 sm:top-1 left-1/2 -translate-x-1/2 text-[8px] sm:text-[9px] font-display text-[#e6c57a] tracking-widest">
        N
      </span>
    </div>
  );
}

export function HUD() {
  const currentZone = useGameStore((s) => s.currentZone);
  const zoneBannerNonce = useGameStore((s) => s.zoneBannerNonce);
  const quests = useGameStore((s) => s.quests);
  const interactPrompt = useGameStore((s) => s.interactPrompt);
  const toast = useGameStore((s) => s.toast);
  const dismissToast = useGameStore((s) => s.dismissToast);
  const muted = useGameStore((s) => s.muted);
  const toggleMute = useGameStore((s) => s.toggleMute);
  const openDocument = useGameStore((s) => s.openDocument);
  const toggleMap = useGameStore((s) => s.toggleMap);
  const toggleGallery = useGameStore((s) => s.toggleGallery);
  const toggleSettings = useGameStore((s) => s.toggleSettings);
  const toggleInventory = useGameStore((s) => s.toggleInventory);
  const saveGame = useGameStore((s) => s.saveGame);
  const health = useGameStore((s) => s.health);
  const hunger = useGameStore((s) => s.hunger);
  const waterState = useGameStore((s) => s.waterState);
  const fpsEstimate = useGameStore((s) => s.fpsEstimate);
  const quality = useGameStore((s) => s.quality);
  const lightingPreset = useGameStore((s) => s.lightingPreset);
  const isTouchDevice = useGameStore((s) => s.isTouchDevice);
  const touchControlsMode = useGameStore((s) => s.touchControlsMode);
  const nearFishSpotId = useGameStore((s) => s.nearFishSpotId);
  const fishingPhase = useGameStore((s) => s.fishingPhase);
  const showTouchUI = touchControlsMode === 'on' || (touchControlsMode === 'auto' && isTouchDevice);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(dismissToast, 4600);
    return () => window.clearTimeout(id);
  }, [toast, dismissToast]);

  // Prioritize a location-relevant incomplete quest if the player skipped ahead past the opening letter
  const activeQuest =
    (currentZone !== 'mountain_road'
      ? quests.find((q) => !q.done && q.id !== 'read_letter')
      : null) ??
    quests.find((q) => !q.done) ??
    quests[quests.length - 1];
  const zoneMeta = ZONE_METADATA[currentZone];

  const handleInteractClick = () => {
    if (!interactPrompt) return;
    const it = interactableRegistry.get(interactPrompt.id);
    it?.onInteract();
  };

  return (
    <div className="pointer-events-none absolute inset-0 z-20 flex flex-col justify-between safe-hud-padding">
      {/* Subtle underwater tint when diving below river surface */}
      {waterState === 'underwater' && (
        <div
          className="absolute inset-0 pointer-events-none transition-opacity duration-300"
          style={{
            background: 'radial-gradient(circle, rgba(24, 78, 86, 0.25) 0%, rgba(10, 42, 48, 0.62) 100%)',
          }}
        />
      )}
      {/* Top Row */}
      <div className="flex items-start justify-between gap-4">
        {/* Left: Minimap & zone badge */}
        <div className="flex items-center gap-3.5 pointer-events-auto">
          <MiniMap />
          <div className="hidden sm:flex flex-col gap-1 glass-panel rounded-sm px-3 py-2">
            <span className="font-display text-xs tracking-[0.2em] uppercase text-[#e6c57a]">
              {zoneMeta.title}
            </span>
            <span className="text-[11px] text-[#e0d4bc]/90">{zoneMeta.subtitle}</span>
            <div className="flex items-center gap-2 mt-0.5">
              <Heart className="w-3 h-3 text-[#c85a4a] fill-[#c85a4a]" />
              <div className="w-20 h-1.5 bg-white/15 rounded-full overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-[#b84638] to-[#de785c] transition-all duration-300"
                  style={{ width: `${health}%` }}
                />
              </div>
              <Flame className="w-3 h-3 text-[#d89c4a] fill-[#d89c4a] ml-1" />
              <div className="w-16 h-1.5 bg-white/15 rounded-full overflow-hidden" title={`Hunger ${Math.round(hunger)}%`}>
                <div
                  className="h-full bg-gradient-to-r from-[#b37a32] to-[#ebc06a] transition-all duration-300"
                  style={{ width: `${hunger}%` }}
                />
              </div>
              {waterState !== 'dry' && (
                <span className="text-[9px] uppercase tracking-[0.14em] text-[#8fd4e0] font-semibold">
                  {waterState === 'shallow' ? 'Wading' : waterState === 'underwater' ? 'Underwater' : 'Swimming'}
                </span>
              )}
            </div>
            <div className="mt-0.5 flex items-center gap-2 text-[10px] tracking-[0.14em] uppercase text-[#cbbda4]/85">
              <span>{lightingPreset}</span>
              <span>•</span>
              <span>{quality}</span>
              <span>•</span>
              <span>{fpsEstimate} FPS</span>
            </div>
          </div>
        </div>

        {/* Right: Active quest tracker + quick buttons */}
        <div className="flex flex-col items-end gap-2.5 pointer-events-auto">
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => toggleInventory(true)}
              title="Traveller Satchel & Inventory [I]"
              className="glass-panel p-2 rounded-sm hover:border-[#d6b16a]/70 text-[#e8dcc4] transition"
            >
              <Backpack className="w-4 h-4 text-[#d6b16a]" />
            </button>
            <button
              onClick={() => saveGame(playerRuntime.x, playerRuntime.y, playerRuntime.z, playerRuntime.yaw)}
              title="Quick Save [F5]"
              className="glass-panel p-2 rounded-sm hover:border-[#d6b16a]/70 text-[#e8dcc4] transition"
            >
              <Save className="w-4 h-4 text-[#d6b16a]" />
            </button>
            <button
              onClick={() => {
                audioManager.playSfx('parchment');
                openDocument('opening_letter');
              }}
              title="Open Father's Letter [L]"
              className="glass-panel p-2 rounded-sm hover:border-[#d6b16a]/70 text-[#e8dcc4] transition"
            >
              <ScrollText className="w-4 h-4 text-[#d6b16a]" />
            </button>
            <button
              onClick={() => toggleMap(true)}
              title="Valley Map & Fast Travel [M]"
              className="glass-panel p-2 rounded-sm hover:border-[#d6b16a]/70 text-[#e8dcc4] transition"
            >
              <MapIcon className="w-4 h-4 text-[#d6b16a]" />
            </button>
            <button
              onClick={() => toggleGallery(true)}
              title="Background Art Gallery [G]"
              className="glass-panel p-2 rounded-sm hover:border-[#d6b16a]/70 text-[#e8dcc4] transition"
            >
              <ImageIcon className="w-4 h-4 text-[#d6b16a]" />
            </button>
            <button
              onClick={toggleMute}
              title={muted ? 'Unmute Audio' : 'Mute Audio'}
              className="glass-panel p-2 rounded-sm hover:border-[#d6b16a]/70 text-[#e8dcc4] transition"
            >
              {muted ? <VolumeX className="w-4 h-4 text-[#d6b16a]" /> : <Volume2 className="w-4 h-4 text-[#d6b16a]" />}
            </button>
            <button
              onClick={() => toggleSettings(true)}
              title="Graphics & Audio Settings [Esc]"
              className="glass-panel p-2 rounded-sm hover:border-[#d6b16a]/70 text-[#e8dcc4] transition"
            >
              <SlidersHorizontal className="w-4 h-4 text-[#d6b16a]" />
            </button>
          </div>

          {/* Slim active objective panel (tighter on landscape phones so touch camera zone stays spacious) */}
          {activeQuest && (
            <div className="hidden sm:block glass-panel rounded-sm px-2.5 py-2 lg:px-3.5 lg:py-2.5 max-w-[205px] lg:max-w-[260px] text-right">
              <div className="flex items-center justify-end gap-1.5 text-[9px] lg:text-[10px] tracking-[0.18em] lg:tracking-[0.2em] uppercase text-[#d6b16a] font-display">
                <Compass className="w-3 h-3" />
                <span>{quests.every((q) => q.done) ? 'Journey Complete' : 'Active Objective'}</span>
              </div>
              <div className="text-[11px] lg:text-xs font-medium text-[#f2e8d4] mt-0.5 leading-tight">{activeQuest.title}</div>
              <div className="hidden lg:block text-[11px] text-[#cbbda4]/80 mt-0.5 leading-snug">
                {activeQuest.description}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Center Location Entry Banner */}
      <div className="flex flex-col items-center gap-3 my-auto">
        {zoneBannerNonce > 0 && (
          <div key={zoneBannerNonce} className="location-banner text-center">
            <div className="font-display text-2xl sm:text-3xl tracking-[0.28em] uppercase text-[#f6ebd4]" style={{ textShadow: '0 4px 24px rgba(0,0,0,0.85)' }}>
              {zoneMeta.title}
            </div>
            <div className="font-lore italic text-sm text-[#e0d2b8]/90 mt-1">
              {zoneMeta.subtitle}
            </div>
          </div>
        )}
      </div>

      {/* Bottom Row: Toast + Interact Prompt + Subtle control legend */}
      <div className="flex flex-col items-center gap-3">
        {toast && (
          <div
            className={`glass-panel px-5 py-2.5 rounded-sm border-[#e2be73]/55 text-center animate-fade-up ${
              nearFishSpotId || fishingPhase !== 'idle'
                ? interactPrompt && !showTouchUI
                  ? 'mb-[4.75rem] sm:mb-[4.75rem]'
                  : 'mb-[7.5rem] sm:mb-[7.5rem]'
                : ''
            }`}
          >
            <div className="font-display text-xs tracking-[0.22em] uppercase text-[#e6c57a]">
              {toast.title}
            </div>
            {toast.body && <div className="text-xs text-[#e8dcc4]/90 mt-0.5">{toast.body}</div>}
          </div>
        )}

        {interactPrompt && !showTouchUI && (
          <button
            onClick={handleInteractClick}
            className="pointer-events-auto glass-panel flex items-center gap-2.5 px-4 py-2 rounded-sm border-[#e2be73]/65 hover:bg-[#d6b16a]/20 transition animate-fade-up"
          >
            <span className="inline-flex items-center justify-center w-6 h-6 rounded-sm bg-[#d6b16a]/25 border border-[#e2be73]/80 font-display text-xs text-[#faf0da]">
              {interactPrompt.hint ?? 'E'}
            </span>
            <span className="text-xs tracking-[0.08em] text-[#f4ebd8]">{interactPrompt.label}</span>
          </button>
        )}

        {!showTouchUI && (
          <div className="hidden sm:flex text-[10px] tracking-[0.16em] uppercase text-[#d8cbb2]/65 flex-wrap justify-center gap-3">
            <span>WASD Move/Swim</span>
            <span>Shift Run</span>
            <span>C/Ctrl Crouch</span>
            <span>Space Jump/Surface</span>
            <span>Ctrl Dive</span>
            <span>E Interact/Harvest</span>
            <span>Click Attack/Shoot</span>
            <span>RMB/V Aim</span>
            <span>Q Spear</span>
            <span>R Bow</span>
            <span>F Fish</span>
            <span>N Net</span>
            <span>I Satchel</span>
            <span>L Letter</span>
            <span>M Map</span>
            <span>F5 Save</span>
          </div>
        )}
      </div>
    </div>
  );
}
