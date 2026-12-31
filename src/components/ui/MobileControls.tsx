import { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Crosshair,
  Fish,
  Footprints,
  Hand,
  RotateCcw,
  Sparkles,
  Sword,
  Waves,
  X,
} from 'lucide-react';
import { useGameStore } from '../../store/useGameStore';
import { useLoadingStore } from '../../store/useLoadingStore';
import { mobileInput, resetMobileInput } from '../../utils/mobileInput';
import { fishingRuntime, interactableRegistry, playerRuntime } from '../../utils/playerState';
import { fishingActions } from '../world/FishingSystem';
import { wildlifeActions } from '../wildlife/WildlifeWorld';

const JOY_MAX_RADIUS = 44;
const JOY_DEADZONE = 0.1;

function VirtualJoystick() {
  const baseRef = useRef<HTMLDivElement>(null);
  const thumbRef = useRef<HTMLDivElement>(null);
  const pointerIdRef = useRef<number | null>(null);
  const centerRef = useRef({ x: 0, y: 0 });
  const [active, setActive] = useState(false);

  const updateThumb = (dx: number, dy: number) => {
    if (thumbRef.current) {
      thumbRef.current.style.transform = `translate3d(${dx}px, ${dy}px, 0)`;
    }
  };

  const handleMove = (clientX: number, clientY: number) => {
    const rawX = clientX - centerRef.current.x;
    const rawY = clientY - centerRef.current.y;
    const dist = Math.hypot(rawX, rawY);
    const clamped = Math.min(dist, JOY_MAX_RADIUS);
    const angle = Math.atan2(rawY, rawX);
    const px = Math.cos(angle) * clamped;
    const py = Math.sin(angle) * clamped;
    updateThumb(px, py);

    const mag = clamped / JOY_MAX_RADIUS;
    if (mag < JOY_DEADZONE) {
      mobileInput.moveX = 0;
      mobileInput.moveY = 0;
      mobileInput.magnitude = 0;
    } else {
      const normalized = (mag - JOY_DEADZONE) / (1 - JOY_DEADZONE);
      mobileInput.moveX = Math.cos(angle) * normalized;
      mobileInput.moveY = -Math.sin(angle) * normalized; // Forward is up (-screenY)
      mobileInput.magnitude = Math.min(1, normalized);
    }
  };

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== null) return;
    e.stopPropagation();
    pointerIdRef.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    const rect = baseRef.current!.getBoundingClientRect();
    centerRef.current = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    setActive(true);
    handleMove(e.clientX, e.clientY);
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== pointerIdRef.current) return;
    e.stopPropagation();
    handleMove(e.clientX, e.clientY);
  };

  const onRelease = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== pointerIdRef.current) return;
    e.stopPropagation();
    pointerIdRef.current = null;
    setActive(false);
    updateThumb(0, 0);
    mobileInput.moveX = 0;
    mobileInput.moveY = 0;
    mobileInput.magnitude = 0;
  };

  useEffect(() => () => resetMobileInput(), []);

  return (
    <div
      ref={baseRef}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onRelease}
      onPointerCancel={onRelease}
      aria-label="Virtual movement joystick"
      className={`touch-none-strict pointer-events-auto relative w-28 h-28 sm:w-32 sm:h-32 rounded-full flex items-center justify-center border transition-colors ${
        active
          ? 'bg-[#1a1610]/70 border-[#e8c67a]/85 shadow-[0_0_24px_rgba(214,177,106,0.3)]'
          : 'bg-[#0b0d0f]/48 border-[#d6b16a]/42'
      }`}
    >
      {/* Subtle compass notches for 8-direction intuition */}
      <span className="absolute top-1.5 w-1.5 h-1.5 rounded-full bg-[#e6c57a]/55" />
      <span className="absolute bottom-1.5 w-1.5 h-1.5 rounded-full bg-[#e6c57a]/35" />
      <span className="absolute left-1.5 w-1.5 h-1.5 rounded-full bg-[#e6c57a]/35" />
      <span className="absolute right-1.5 w-1.5 h-1.5 rounded-full bg-[#e6c57a]/35" />

      <div
        ref={thumbRef}
        className="w-12 h-12 rounded-full border border-[#f2d28a]/85 bg-gradient-to-br from-[#d6b16a]/55 to-[#5e4620]/75 shadow-[0_6px_16px_rgba(0,0,0,0.65)] pointer-events-none"
      />
    </div>
  );
}

// Right-side invisible multi-touch camera drag zone (isolated from joystick & action buttons)
function TouchCameraZone() {
  const pointerIdRef = useRef<number | null>(null);
  const lastRef = useRef({ x: 0, y: 0 });
  const touchSensitivity = useGameStore((s) => s.touchSensitivity);
  const touchSensitivityY = useGameStore((s) => s.touchSensitivityY);

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== null) return;
    pointerIdRef.current = e.pointerId;
    lastRef.current = { x: e.clientX, y: e.clientY };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== pointerIdRef.current) return;
    const dx = e.clientX - lastRef.current.x;
    const dy = e.clientY - lastRef.current.y;
    lastRef.current = { x: e.clientX, y: e.clientY };
    mobileInput.camDeltaX += dx * touchSensitivity;
    mobileInput.camDeltaY += dy * touchSensitivity * touchSensitivityY;
  };

  const onRelease = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== pointerIdRef.current) return;
    pointerIdRef.current = null;
  };

  return (
    <div
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onRelease}
      onPointerCancel={onRelease}
      className="touch-none-strict pointer-events-auto fixed top-16 bottom-0 left-[32%] sm:left-[38%] right-0 z-10"
      aria-label="Touch camera aim area"
    />
  );
}

export function LandscapeHint() {
  const [portrait, setPortrait] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const isTouchDevice = useGameStore((s) => s.isTouchDevice);

  useEffect(() => {
    const check = () => {
      setPortrait(window.innerHeight > window.innerWidth && window.innerWidth < 820);
    };
    check();
    window.addEventListener('resize', check);
    window.addEventListener('orientationchange', check);
    return () => {
      window.removeEventListener('resize', check);
      window.removeEventListener('orientationchange', check);
    };
  }, []);

  if (!isTouchDevice || !portrait || dismissed) return null;

  return (
    <div className="pointer-events-auto fixed top-16 left-1/2 -translate-x-1/2 z-30 glass-panel rounded-sm px-4 py-2 flex items-center gap-3 max-w-[92vw]">
      <RotateCcw className="w-4 h-4 text-[#e6c57a] shrink-0" />
      <span className="text-[11px] text-[#efe5d1] leading-tight">
        Rotate to <strong>landscape</strong> for the best cinematic view.
      </span>
      <button onClick={() => setDismissed(true)} className="p-1 text-[#cbbda4] hover:text-white" aria-label="Dismiss hint">
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}

export function MobileControls() {
  const phase = useGameStore((s) => s.phase);
  const currentZone = useGameStore((s) => s.currentZone);
  const playerDead = useGameStore((s) => s.playerDead);
  const isTouchDevice = useGameStore((s) => s.isTouchDevice);
  const touchControlsMode = useGameStore((s) => s.touchControlsMode);
  const waterState = useGameStore((s) => s.waterState);
  const interactPrompt = useGameStore((s) => s.interactPrompt);
  const isSittingAtFire = useGameStore((s) => s.isSittingAtFire);
  const setSittingAtFire = useGameStore((s) => s.setSittingAtFire);
  const activeDocumentId = useGameStore((s) => s.activeDocumentId);
  const activeDialogueId = useGameStore((s) => s.activeDialogueId);
  const showSettings = useGameStore((s) => s.showSettings);
  const showGallery = useGameStore((s) => s.showGallery);
  const showMap = useGameStore((s) => s.showMap);
  const showInventory = useGameStore((s) => s.showInventory);
  const nearFishSpotId = useGameStore((s) => s.nearFishSpotId);
  const fishingPhase = useGameStore((s) => s.fishingPhase);
  const loadingVisible = useLoadingStore((s) => s.visible);

  const [runLatched, setRunLatched] = useState(false);
  const [crouchLatched, setCrouchLatched] = useState(false);
  const [aimLatched, setAimLatched] = useState(false);

  const shouldShow =
    phase === 'playing' &&
    !loadingVisible &&
    !activeDocumentId &&
    !activeDialogueId &&
    !showSettings &&
    !showGallery &&
    !showMap &&
    !showInventory &&
    (touchControlsMode === 'on' || (touchControlsMode === 'auto' && isTouchDevice));

  useEffect(() => {
    if (!shouldShow) resetMobileInput();
  }, [shouldShow]);

  if (!shouldShow || playerDead) return null;

  const inDeepWater = waterState === 'deep' || waterState === 'underwater';
  const isFishingBusy = fishingPhase !== 'idle';
  const isOutdoor = currentZone !== 'tavern_interior' && currentZone !== 'house_interior';

  const triggerInteract = () => {
    if (isSittingAtFire) {
      playerRuntime.isSitting = false;
      setSittingAtFire(false);
      return;
    }
    const id = playerRuntime.nearestInteractableId;
    if (id) {
      playerRuntime.interactTimer = 0.45;
      interactableRegistry.get(id)?.onInteract();
    }
  };

  return (
    <>
      <TouchCameraZone />
      <LandscapeHint />

      {/* Bottom control dock */}
      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-20 flex items-end justify-between safe-hud-padding pb-5">
        {/* Left: Virtual Analog Joystick */}
        <div className="pl-2 pb-1">
          <VirtualJoystick />
        </div>

        {/* Right: Context-Aware Action Buttons (Land vs Swimming!) */}
        <div className="pointer-events-auto flex flex-col items-end gap-2.5 pr-1 pb-1">
          {/* Contextual Interact Button (glows gold whenever near NPC, door, chest, campfire, letter, rune!) */}
          {(interactPrompt || isSittingAtFire) && (
            <button
              onPointerDown={(e) => {
                e.stopPropagation();
                triggerInteract();
              }}
              className="mobile-btn touch-none-strict flex items-center gap-2 px-4 py-2.5 rounded-full border-[#f0cf80]/85 bg-[#d6b16a]/28 shadow-[0_0_20px_rgba(214,177,106,0.42)]"
            >
              <Hand className="w-4 h-4 text-[#fae4a8]" />
              <span className="font-display text-[10px] tracking-[0.14em] uppercase max-w-[140px] truncate">
                {isSittingAtFire ? 'Stand' : interactPrompt?.label ?? 'Use'}
              </span>
            </button>
          )}

          {/* Mobile Hunting Weapons (Aim toggle + Spear & Bow) on dry/shallow outdoor land when not fishing */}
          {!inDeepWater && !isFishingBusy && !nearFishSpotId && isOutdoor && (
            <div className="flex items-center gap-2">
              <button
                data-active={aimLatched}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  const next = !aimLatched;
                  setAimLatched(next);
                  mobileInput.aimToggled = next;
                  if (next) wildlifeActions.selectWeapon('bow');
                }}
                className={`mobile-btn touch-none-strict flex items-center gap-1.5 px-3 py-2 rounded-full ${
                  aimLatched
                    ? 'border-[#ffe08a]/90 bg-[#d6b16a]/34 shadow-[0_0_16px_rgba(255,220,120,0.35)]'
                    : 'border-[#d6b16a]/60 bg-[#231910]/68'
                }`}
                aria-label="Toggle bow aim reticle"
              >
                <Crosshair className={`w-3.5 h-3.5 ${aimLatched ? 'text-[#fff1c2]' : 'text-[#e6c57a]'}`} />
                <span className="font-display text-[10px] tracking-[0.14em] uppercase">{aimLatched ? 'Aiming' : 'Aim'}</span>
              </button>
              <button
                onPointerDown={(e) => {
                  e.stopPropagation();
                  wildlifeActions.meleeAttack();
                }}
                className="mobile-btn touch-none-strict flex items-center gap-1.5 px-3 py-2 rounded-full border-[#e6c57a]/70 bg-[#231910]/72"
                aria-label="Spear attack"
              >
                <Sword className="w-3.5 h-3.5 text-[#f0cf80]" />
                <span className="font-display text-[10px] tracking-[0.14em] uppercase">Spear</span>
              </button>
              <button
                onPointerDown={(e) => {
                  e.stopPropagation();
                  wildlifeActions.bowShot();
                }}
                className="mobile-btn touch-none-strict flex items-center gap-1.5 px-3 py-2 rounded-full border-[#e6c57a]/70 bg-[#231910]/72"
                aria-label="Fire bow arrow"
              >
                <Crosshair className="w-3.5 h-3.5 text-[#f0cf80]" />
                <span className="font-display text-[10px] tracking-[0.14em] uppercase">Shoot</span>
              </button>
            </div>
          )}

          {/* Mobile Fishing Rod & Net buttons (replaces F / N keyboard keys whenever near the river!) */}
          {!inDeepWater && !isFishingBusy && nearFishSpotId && (
            <div className="flex items-center gap-2">
              <button
                onPointerDown={(e) => {
                  e.stopPropagation();
                  fishingActions.startRodCast();
                }}
                className="mobile-btn touch-none-strict flex items-center gap-1.5 px-3.5 py-2 rounded-full border-[#e6c57a]/75 bg-[#201910]/68"
                aria-label="Cast fishing rod"
              >
                <Fish className="w-4 h-4 text-[#f0cf80]" />
                <span className="font-display text-[10px] tracking-[0.14em] uppercase">Rod</span>
              </button>
              <button
                onPointerDown={(e) => {
                  e.stopPropagation();
                  fishingActions.startNetAction();
                }}
                className="mobile-btn touch-none-strict flex items-center gap-1.5 px-3.5 py-2 rounded-full border-[#8fd4e0]/70 bg-[#102024]/68"
                aria-label="Use fishing net"
              >
                <Waves className="w-4 h-4 text-[#9be2ec]" />
                <span className="font-display text-[10px] tracking-[0.14em] uppercase">Net</span>
              </button>
            </div>
          )}

          {isFishingBusy ? (
            <div className="flex items-center gap-2.5">
              <button
                onPointerDown={(e) => {
                  e.stopPropagation();
                  fishingActions.cancelFishing();
                }}
                className="mobile-btn touch-none-strict w-12 h-12 rounded-full flex items-center justify-center"
                aria-label="Stop fishing"
              >
                <X className="w-5 h-5 text-[#e8dcc4]" />
              </button>

              {(fishingPhase === 'bite' || fishingPhase === 'reeling') && (
                <button
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    e.currentTarget.setPointerCapture(e.pointerId);
                    if (fishingPhase === 'bite') fishingRuntime.strikePressed = true;
                    fishingRuntime.reelHeld = true;
                  }}
                  onPointerUp={() => {
                    fishingRuntime.reelHeld = false;
                  }}
                  onPointerCancel={() => {
                    fishingRuntime.reelHeld = false;
                  }}
                  className="mobile-btn touch-none-strict w-20 h-20 rounded-full flex flex-col items-center justify-center gap-0.5 border-[#ffe082]/90 bg-[#d6b16a]/38 shadow-[0_0_24px_rgba(255,224,130,0.45)]"
                  aria-label={fishingPhase === 'bite' ? 'Strike fish' : 'Hold to reel'}
                >
                  <Fish className="w-6 h-6 text-[#fff0be]" />
                  <span className="font-display text-[9px] uppercase tracking-wider text-[#fff5dc]">
                    {fishingPhase === 'bite' ? 'Strike!' : 'Reel'}
                  </span>
                </button>
              )}
            </div>
          ) : inDeepWater ? (
            <div className="flex items-center gap-2.5">
              {/* Dive */}
              <button
                onPointerDown={(e) => {
                  e.stopPropagation();
                  e.currentTarget.setPointerCapture(e.pointerId);
                  mobileInput.diveHeld = true;
                }}
                onPointerUp={() => {
                  mobileInput.diveHeld = false;
                }}
                onPointerCancel={() => {
                  mobileInput.diveHeld = false;
                }}
                className="mobile-btn touch-none-strict w-14 h-14 rounded-full flex flex-col items-center justify-center gap-0.5"
                aria-label="Dive underwater"
              >
                <ArrowDown className="w-4 h-4 text-[#8fd4e0]" />
                <span className="text-[9px] uppercase tracking-wider">Dive</span>
              </button>

              {/* Swim Up / Climb Out */}
              <button
                onPointerDown={(e) => {
                  e.stopPropagation();
                  e.currentTarget.setPointerCapture(e.pointerId);
                  mobileInput.surfaceHeld = true;
                }}
                onPointerUp={() => {
                  mobileInput.surfaceHeld = false;
                }}
                onPointerCancel={() => {
                  mobileInput.surfaceHeld = false;
                }}
                className="mobile-btn touch-none-strict w-16 h-16 rounded-full flex flex-col items-center justify-center gap-0.5 border-[#8fd4e0]/70"
                aria-label="Swim upward or climb out"
              >
                <Waves className="w-5 h-5 text-[#a8e4ee]" />
                <span className="text-[9px] uppercase tracking-wider">
                  {playerRuntime.waterDepth < 1.25 ? 'Climb' : 'Up'}
                </span>
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2.5">
              {/* Crouch toggle */}
              <button
                data-active={crouchLatched}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  const next = !crouchLatched;
                  setCrouchLatched(next);
                  mobileInput.crouchLatched = next;
                  if (next) {
                    setRunLatched(false);
                    mobileInput.runLatched = false;
                  }
                }}
                className="mobile-btn touch-none-strict w-12 h-12 rounded-full flex flex-col items-center justify-center gap-0.5"
                aria-label="Toggle crouch"
              >
                <ArrowDown className={`w-3.5 h-3.5 ${crouchLatched ? 'text-[#ffe08a]' : 'text-[#d6b16a]'}`} />
                <span className="text-[8px] uppercase tracking-wider">{crouchLatched ? 'Low' : 'Crouch'}</span>
              </button>

              {/* Run toggle */}
              <button
                data-active={runLatched}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  const next = !runLatched;
                  setRunLatched(next);
                  mobileInput.runLatched = next;
                  if (next) {
                    setCrouchLatched(false);
                    mobileInput.crouchLatched = false;
                  }
                }}
                className="mobile-btn touch-none-strict w-14 h-14 rounded-full flex flex-col items-center justify-center gap-0.5"
                aria-label="Toggle run"
              >
                <Footprints className={`w-4 h-4 ${runLatched ? 'text-[#ffe08a]' : 'text-[#d6b16a]'}`} />
                <span className="text-[9px] uppercase tracking-wider">{runLatched ? 'Sprint' : 'Run'}</span>
              </button>

              {/* Jump */}
              <button
                onPointerDown={(e) => {
                  e.stopPropagation();
                  mobileInput.jumpPressed = true;
                }}
                className="mobile-btn touch-none-strict w-16 h-16 rounded-full flex flex-col items-center justify-center gap-0.5"
                aria-label="Jump"
              >
                <ArrowUp className="w-5 h-5 text-[#e6c57a]" />
                <span className="text-[9px] uppercase tracking-wider">Jump</span>
              </button>

              {/* Quick Interact fallback tap */}
              {!interactPrompt && (
                <button
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    triggerInteract();
                  }}
                  className="mobile-btn touch-none-strict w-12 h-12 rounded-full flex items-center justify-center opacity-55"
                  aria-label="Interact"
                >
                  <Sparkles className="w-4 h-4 text-[#d6b16a]" />
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </>
  );
}
