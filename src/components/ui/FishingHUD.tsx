import { Anchor, Fish, Waves, X } from 'lucide-react';
import { useGameStore } from '../../store/useGameStore';
import { fishingRuntime } from '../../utils/playerState';
import { fishingActions } from '../world/FishingSystem';

export function FishingHUD() {
  const phase = useGameStore((s) => s.phase);
  const fishingPhase = useGameStore((s) => s.fishingPhase);
  const fishingGear = useGameStore((s) => s.fishingGear);
  const setFishingGear = useGameStore((s) => s.setFishingGear);
  const fishingProgress = useGameStore((s) => s.fishingProgress);
  const fishingMessage = useGameStore((s) => s.fishingMessage);
  const nearFishSpotId = useGameStore((s) => s.nearFishSpotId);
  const activeDocumentId = useGameStore((s) => s.activeDocumentId);
  const activeDialogueId = useGameStore((s) => s.activeDialogueId);
  const showSettings = useGameStore((s) => s.showSettings);
  const showMap = useGameStore((s) => s.showMap);
  const showInventory = useGameStore((s) => s.showInventory);
  const isTouchDevice = useGameStore((s) => s.isTouchDevice);
  const touchControlsMode = useGameStore((s) => s.touchControlsMode);
  const showTouchUI = touchControlsMode === 'on' || (touchControlsMode === 'auto' && isTouchDevice);

  if (
    phase !== 'playing' ||
    activeDocumentId ||
    activeDialogueId ||
    showSettings ||
    showMap ||
    showInventory
  ) {
    return null;
  }

  const isBusy = fishingPhase !== 'idle';
  if (!isBusy && !nearFishSpotId) return null;
  // On touch/mobile UI, MobileControls renders large dedicated Rod/Net/Reel/Cancel thumb buttons directly!
  if (showTouchUI && !isBusy) return null;

  return (
    <div
      className={`pointer-events-none fixed inset-x-0 z-30 flex flex-col items-center px-4 ${
        showTouchUI ? 'top-20 sm:top-6' : 'bottom-24 sm:bottom-[6.75rem]'
      }`}
    >
      <div className="pointer-events-auto glass-panel rounded-sm px-4 py-2.5 border-[#d6b16a]/55 flex flex-col items-center gap-2 max-w-sm w-full animate-fade-up">
        {!isBusy ? (
          <div className="flex items-center justify-between gap-2 w-full">
            <div className="flex items-center gap-1.5">
              <button
                onPointerDown={(e) => {
                  e.stopPropagation();
                  setFishingGear('rod');
                }}
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-sm border text-[10px] uppercase tracking-[0.14em] transition ${
                  fishingGear === 'rod'
                    ? 'border-[#e6c57a] bg-[#d6b16a]/25 text-[#faf0da]'
                    : 'border-white/15 text-[#cfc2aa]'
                }`}
              >
                <Fish className="w-3.5 h-3.5" />
                Rod [F]
              </button>
              <button
                onPointerDown={(e) => {
                  e.stopPropagation();
                  setFishingGear('net');
                }}
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-sm border text-[10px] uppercase tracking-[0.14em] transition ${
                  fishingGear === 'net'
                    ? 'border-[#e6c57a] bg-[#d6b16a]/25 text-[#faf0da]'
                    : 'border-white/15 text-[#cfc2aa]'
                }`}
              >
                <Waves className="w-3.5 h-3.5" />
                Net [N]
              </button>
            </div>

            <button
              onPointerDown={(e) => {
                e.stopPropagation();
                if (fishingGear === 'rod') fishingActions.startRodCast();
                else fishingActions.startNetAction();
              }}
              className="flex items-center gap-1.5 px-3 py-1.5 min-h-[34px] rounded-sm border border-[#e6c57a]/75 bg-[#d6b16a]/22 hover:bg-[#d6b16a]/38 font-display text-[10px] tracking-[0.18em] uppercase text-[#faf1de] transition"
            >
              <Anchor className="w-3.5 h-3.5" />
              {fishingGear === 'rod' ? 'Cast' : 'Net'}
            </button>
          </div>
        ) : (
          <>
            <div className="flex items-center justify-between gap-2 w-full">
              <span
                className={`font-display text-xs tracking-[0.14em] uppercase ${
                  fishingPhase === 'bite' || fishingPhase === 'caught'
                    ? 'text-[#ffe082]'
                    : 'text-[#f2e8d4]'
                }`}
              >
                {fishingMessage}
              </span>
              {!showTouchUI && (
                <button
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    fishingActions.cancelFishing();
                  }}
                  className="p-1 text-[#cbbda4] hover:text-white transition"
                  aria-label="Stop fishing"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            {fishingPhase === 'reeling' && (
              <div className="w-full h-2 rounded-full bg-white/15 border border-[#d6b16a]/35 overflow-hidden">
                <div
                  className="h-full transition-[width] duration-75 rounded-full"
                  style={{
                    width: `${Math.round(fishingProgress * 100)}%`,
                    background: 'linear-gradient(90deg, #b88a3c 0%, #f0cf7a 100%)',
                  }}
                />
              </div>
            )}

            {!showTouchUI && (fishingPhase === 'bite' || fishingPhase === 'reeling') && (
              <button
                onPointerDown={() => {
                  if (fishingPhase === 'bite') fishingRuntime.strikePressed = true;
                  fishingRuntime.reelHeld = true;
                }}
                onPointerUp={() => {
                  fishingRuntime.reelHeld = false;
                }}
                onPointerCancel={() => {
                  fishingRuntime.reelHeld = false;
                }}
                onPointerLeave={() => {
                  fishingRuntime.reelHeld = false;
                }}
                className="w-full py-2 min-h-[40px] rounded-sm border border-[#f2d28a]/85 bg-[#d6b16a]/30 hover:bg-[#d6b16a]/45 font-display text-xs tracking-[0.2em] uppercase text-[#fff5dc] transition"
              >
                {fishingPhase === 'bite' ? 'Strike!' : 'Hold to Reel'}
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
}
