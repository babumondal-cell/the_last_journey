import { useEffect, useState } from 'react';
import { useGameStore } from '../../store/useGameStore';
import { wildlifeRegistry } from '../../systems/wildlife/AnimalRegistry';
import { playerRuntime } from '../../utils/playerState';

interface ReticleState {
  visible: boolean;
  aiming: boolean;
  locked: boolean;
  weapon: 'spear' | 'bow';
  targetName: string | null;
  targetDist: number;
}

// Lightweight crosshair & pointer-lock indicator polled at ~12Hz (zero per-frame React overhead!).
export function AimCrosshair() {
  const phase = useGameStore((s) => s.phase);
  const currentZone = useGameStore((s) => s.currentZone);
  const playerDead = useGameStore((s) => s.playerDead);
  const activeDocumentId = useGameStore((s) => s.activeDocumentId);
  const activeDialogueId = useGameStore((s) => s.activeDialogueId);
  const showSettings = useGameStore((s) => s.showSettings);
  const showMap = useGameStore((s) => s.showMap);
  const showInventory = useGameStore((s) => s.showInventory);
  const showGallery = useGameStore((s) => s.showGallery);
  const fishingPhase = useGameStore((s) => s.fishingPhase);
  const isTouchDevice = useGameStore((s) => s.isTouchDevice);

  const [reticle, setReticle] = useState<ReticleState>({
    visible: false,
    aiming: false,
    locked: false,
    weapon: 'spear',
    targetName: null,
    targetDist: 0,
  });

  useEffect(() => {
    if (phase !== 'playing') {
      setReticle((r) => (r.visible ? { ...r, visible: false } : r));
      return;
    }
    const id = window.setInterval(() => {
      setReticle({
        visible:
          playerRuntime.isAiming ||
          playerRuntime.pointerLocked ||
          wildlifeRegistry.activeWeapon === 'bow',
        aiming: playerRuntime.isAiming,
        locked: playerRuntime.pointerLocked,
        weapon: wildlifeRegistry.activeWeapon,
        targetName: playerRuntime.aimTargetAnimalName,
        targetDist: Math.round(playerRuntime.aimTargetDist),
      });
    }, 80);
    return () => window.clearInterval(id);
  }, [phase]);

  const isInterior = currentZone === 'tavern_interior' || currentZone === 'house_interior';
  if (
    phase !== 'playing' ||
    playerDead ||
    isInterior ||
    fishingPhase !== 'idle' ||
    activeDocumentId ||
    activeDialogueId ||
    showSettings ||
    showMap ||
    showInventory ||
    showGallery ||
    !reticle.visible
  ) {
    return null;
  }

  const hasTarget = Boolean(reticle.targetName);
  const color = hasTarget ? '#ff7c5e' : reticle.aiming ? '#ffe092' : '#fff1cd';
  const gap = hasTarget ? 5 : reticle.aiming ? 7 : 10;

  return (
    <div aria-label="Aiming reticle" className="pointer-events-none fixed inset-0 z-25">
      <div className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 flex items-center justify-center">
        <div className="relative w-10 h-10 flex items-center justify-center">
          <span
            className="rounded-full transition-colors duration-100"
            style={{
              width: hasTarget ? 5 : 4,
              height: hasTarget ? 5 : 4,
              backgroundColor: color,
              boxShadow: '0 0 6px rgba(0,0,0,0.9)',
            }}
          />
          <span
            className="absolute h-[1.5px] w-2.5 transition-all duration-100"
            style={{ backgroundColor: color, left: `${10 - gap}px`, boxShadow: '0 0 3px rgba(0,0,0,0.85)' }}
          />
          <span
            className="absolute h-[1.5px] w-2.5 transition-all duration-100"
            style={{ backgroundColor: color, right: `${10 - gap}px`, boxShadow: '0 0 3px rgba(0,0,0,0.85)' }}
          />
          <span
            className="absolute w-[1.5px] h-2.5 transition-all duration-100"
            style={{ backgroundColor: color, top: `${10 - gap}px`, boxShadow: '0 0 3px rgba(0,0,0,0.85)' }}
          />
          <span
            className="absolute w-[1.5px] h-2.5 transition-all duration-100"
            style={{ backgroundColor: color, bottom: `${10 - gap}px`, boxShadow: '0 0 3px rgba(0,0,0,0.85)' }}
          />
        </div>

        {hasTarget && (
          <div className="absolute top-11 left-1/2 -translate-x-1/2 whitespace-nowrap px-2 py-0.5 rounded-sm bg-[#160f0c]/85 border border-[#e07054]/65 text-[10px] tracking-[0.14em] uppercase text-[#ffd9ce]">
            {reticle.targetName} · {reticle.targetDist}m
          </div>
        )}
      </div>

      {!isTouchDevice && (
        <div className="hidden sm:flex fixed bottom-12 left-1/2 -translate-x-1/2 items-center gap-2 px-3 py-1 rounded-sm bg-[#0f0e0c]/72 border border-[#d6b16a]/40 text-[10px] tracking-[0.12em] uppercase text-[#efe0be]">
          {reticle.locked ? (
            <>
              <span>Click: {reticle.weapon === 'bow' ? 'Shoot' : 'Strike'}</span>
              <span className="opacity-45">·</span>
              <span>ESC: Unlock</span>
            </>
          ) : (
            <span>Click: {reticle.weapon === 'bow' ? 'Shoot' : 'Strike'} · RMB/V: Aim Lock</span>
          )}
        </div>
      )}
    </div>
  );
}
