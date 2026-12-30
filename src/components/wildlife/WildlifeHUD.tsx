import { useEffect, useState } from 'react';
import { AlertTriangle, Crosshair, RotateCcw, Shield, Skull, Sword } from 'lucide-react';
import { useGameStore } from '../../store/useGameStore';
import { wildlifeRegistry } from '../../systems/wildlife/AnimalRegistry';
import type { WildlifeSnapshot } from '../../systems/wildlife/AnimalTypes';
import { wildlifeActions } from './WildlifeWorld';

const STATE_LABEL: Record<string, string> = {
  idle: 'Calm',
  roaming: 'Roaming',
  walking: 'Wandering',
  running: 'Running',
  grazing: 'Grazing',
  drinking: 'Drinking',
  sleeping: 'Sleeping',
  patrolling: 'Patrolling',
  detecting: 'Alerted',
  investigating: 'Curious',
  stalking: 'Stalking!',
  chasing: 'Chasing!',
  attacking: 'Attacking!',
  fleeing: 'Fleeing',
  taking_damage: 'Wounded',
  dead: 'Defeated',
};

export function WildlifeHUD() {
  const phase = useGameStore((s) => s.phase);
  const currentZone = useGameStore((s) => s.currentZone);
  const playerDead = useGameStore((s) => s.playerDead);
  const respawnPlayer = useGameStore((s) => s.respawnPlayer);
  const upgrades = useGameStore((s) => s.upgrades);
  const activeDocumentId = useGameStore((s) => s.activeDocumentId);
  const activeDialogueId = useGameStore((s) => s.activeDialogueId);
  const showSettings = useGameStore((s) => s.showSettings);
  const showMap = useGameStore((s) => s.showMap);
  const showInventory = useGameStore((s) => s.showInventory);
  const showGallery = useGameStore((s) => s.showGallery);
  const nearFishSpotId = useGameStore((s) => s.nearFishSpotId);
  const fishingPhase = useGameStore((s) => s.fishingPhase);
  const isTouchDevice = useGameStore((s) => s.isTouchDevice);
  const touchControlsMode = useGameStore((s) => s.touchControlsMode);
  const showTouchUI = touchControlsMode === 'on' || (touchControlsMode === 'auto' && isTouchDevice);

  const [snap, setSnap] = useState<WildlifeSnapshot>({
    target: null,
    predatorAlert: null,
    aliveCount: 0,
    deadCount: 0,
  });

  // Poll mutable wildlifeRegistry at ~10Hz (zero per-frame React overhead!)
  useEffect(() => {
    const id = window.setInterval(() => {
      const s = wildlifeRegistry.snapshot;
      setSnap({
        target: s.target ? { ...s.target } : null,
        predatorAlert: s.predatorAlert,
        aliveCount: s.aliveCount,
        deadCount: s.deadCount,
      });
    }, 100);
    return () => window.clearInterval(id);
  }, []);

  if (phase !== 'playing') return null;

  // Player Death / Respawn Screen
  if (playerDead) {
    return (
      <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-6">
        <div className="glass-panel max-w-sm w-full rounded-sm p-7 text-center border-[#b84638]/65 animate-fade-up">
          <Skull className="w-10 h-10 text-[#de6c5a] mx-auto mb-3" />
          <h2 className="font-display text-2xl tracking-[0.22em] uppercase text-[#f4e4dc] mb-2">
            Elias Has Fallen
          </h2>
          <p className="text-xs text-[#d6c2b8]/90 leading-relaxed mb-5">
            The wilds of Ravenbrook Valley claimed your strength. Catch your breath and rise along the mountain road.
          </p>
          <button
            onClick={respawnPlayer}
            className="inline-flex items-center justify-center gap-2 px-6 py-2.5 min-h-[42px] rounded-sm border border-[#e6c57a]/75 bg-[#d6b16a]/22 hover:bg-[#d6b16a]/38 font-display text-xs tracking-[0.18em] uppercase text-[#fff1d4] transition"
          >
            <RotateCcw className="w-4 h-4" />
            Respawn at Road
          </button>
        </div>
      </div>
    );
  }

  const isInterior = currentZone === 'tavern_interior' || currentZone === 'house_interior';
  if (isInterior || activeDocumentId || activeDialogueId || showSettings || showMap || showInventory || showGallery) {
    return null;
  }

  const target = snap.target;
  const pct = target ? Math.max(0, Math.min(100, Math.round((target.health / target.maxHealth) * 100))) : 0;
  const hasFangSpear = upgrades.includes('fang_spear');
  const hasAntlerBow = upgrades.includes('antler_bow');
  const hasArmor = upgrades.includes('bear_armor') || upgrades.includes('wolf_cloak');
  const hideWeaponBar = showTouchUI || fishingPhase !== 'idle' || Boolean(nearFishSpotId);

  return (
    <div className="pointer-events-none fixed inset-0 z-25 flex flex-col items-center justify-between safe-hud-padding">
      {/* Top-Center: Active Animal Health Bar + Predator Warning Badge */}
      <div className="flex flex-col items-center gap-2 pt-1 sm:pt-2 w-full max-w-xs sm:max-w-sm">
        {snap.predatorAlert && (
          <div className="glass-panel flex items-center gap-2 px-3.5 py-1.5 rounded-sm border-[#d9534f]/80 bg-[#2b0f0c]/80 animate-pulse">
            <AlertTriangle className="w-3.5 h-3.5 text-[#ff8678] shrink-0" />
            <span className="font-display text-[10px] sm:text-[11px] tracking-[0.18em] uppercase text-[#ffd4ce]">
              {snap.predatorAlert}
            </span>
          </div>
        )}

        {target && (
          <div className="glass-panel w-full rounded-sm px-3.5 py-2 border-[#d6b16a]/55 bg-[#12100d]/85 animate-fade-up">
            <div className="flex items-center justify-between gap-2 text-[10px] sm:text-[11px]">
              <span className="font-display tracking-[0.16em] uppercase text-[#f6e8cb] truncate">
                {target.name}
              </span>
              <span
                className={`text-[9px] uppercase tracking-[0.14em] font-semibold shrink-0 ${
                  target.category === 'carnivore' ? 'text-[#f0927a]' : 'text-[#b8d4a2]'
                }`}
              >
                {target.harvestable ? 'Press E to Harvest' : STATE_LABEL[target.state] ?? target.state}
              </span>
            </div>

            <div className="mt-1.5 flex items-center gap-2">
              <div className="flex-1 h-2 bg-white/12 rounded-full overflow-hidden border border-white/10">
                <div
                  className="h-full rounded-full transition-[width] duration-150"
                  style={{
                    width: `${pct}%`,
                    background:
                      target.category === 'carnivore'
                        ? 'linear-gradient(90deg, #9c2b22 0%, #e06d53 100%)'
                        : 'linear-gradient(90deg, #628c4e 0%, #9fc47e 100%)',
                  }}
                />
              </div>
              <span className="text-[10px] text-[#e6d6b8] tabular-nums shrink-0">
                {target.health}/{target.maxHealth}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Bottom-Left subtle desktop Hunting Weapon strip */}
      {!hideWeaponBar && (
        <div className="self-start hidden sm:flex items-center gap-1.5 mb-8 pointer-events-auto">
          <button
            onClick={() => wildlifeActions.meleeAttack()}
            className={`glass-panel flex items-center gap-1.5 px-2.5 py-1.5 rounded-sm border text-[10px] uppercase tracking-[0.14em] transition ${
              wildlifeRegistry.activeWeapon === 'spear'
                ? 'border-[#e6c57a]/75 bg-[#d6b16a]/18 text-[#faf0da]'
                : 'border-white/15 text-[#cfc2aa] hover:border-[#d6b16a]/55'
            }`}
            title="Spear Thrust [Q]"
          >
            <Sword className="w-3.5 h-3.5 text-[#e6c57a]" />
            <span>{hasFangSpear ? 'Fang Spear' : 'Spear'} [Q]</span>
          </button>
          <button
            onClick={() => wildlifeActions.bowShot()}
            className={`glass-panel flex items-center gap-1.5 px-2.5 py-1.5 rounded-sm border text-[10px] uppercase tracking-[0.14em] transition ${
              wildlifeRegistry.activeWeapon === 'bow'
                ? 'border-[#e6c57a]/75 bg-[#d6b16a]/18 text-[#faf0da]'
                : 'border-white/15 text-[#cfc2aa] hover:border-[#d6b16a]/55'
            }`}
            title="Fire Arrow [R]"
          >
            <Crosshair className="w-3.5 h-3.5 text-[#e6c57a]" />
            <span>{hasAntlerBow ? 'Antler Bow' : 'Bow'} [R]</span>
          </button>
          {hasArmor && (
            <div className="glass-panel flex items-center gap-1 px-2 py-1.5 rounded-sm border border-[#9cc6a0]/45 text-[9px] uppercase tracking-[0.12em] text-[#c2e0c4]">
              <Shield className="w-3 h-3" />
              <span>Armored</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
