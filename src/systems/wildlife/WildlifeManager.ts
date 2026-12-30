import { useGameStore } from '../../store/useGameStore';
import { audioManager } from '../AudioManager';
import { playerRuntime } from '../../utils/playerState';
import { stepAnimalAI } from './AnimalAI';
import { stepArrowProjectiles } from './AnimalCombat';
import { wildlifeRegistry } from './AnimalRegistry';
import { spawnInitialWildlife } from './AnimalSpawner';
import type { AnimalRuntime } from './AnimalTypes';

export function ensureWildlifeSpawned() {
  if (wildlifeRegistry.initialized && wildlifeRegistry.animals.length > 0) return;
  wildlifeRegistry.animals = spawnInitialWildlife();
  wildlifeRegistry.initialized = true;
}

// Central wildlife frame ticker: distance-throttled AI + arrow flight + target snapshot
export function tickWildlife(rawDelta: number) {
  ensureWildlifeSpawned();
  const dt = Math.min(rawDelta, 0.05);
  const nowSec = performance.now() / 1000;

  if (wildlifeRegistry.playerAttackTimer > 0) wildlifeRegistry.playerAttackTimer -= dt;
  if (wildlifeRegistry.playerAttackCooldown > 0) wildlifeRegistry.playerAttackCooldown -= dt;
  if (wildlifeRegistry.playerBowCooldown > 0) wildlifeRegistry.playerBowCooldown -= dt;

  // Arrow flight & hit checks
  if (wildlifeRegistry.arrows.length > 0) {
    stepArrowProjectiles(dt, nowSec, (name, dmg, killed) => {
      audioManager.playSfx(killed ? 'chime' : 'sizzle', 0.52);
      if (killed) {
        useGameStore.getState().pushToast(`${name} Hunted`, 'Approach and press E to Harvest.');
      } else {
        useGameStore.getState().pushToast(`${name} Hit`, `-${dmg} HP (Arrow)`);
      }
    });
  }

  let closestThreat: AnimalRuntime | null = null;
  let closestThreatDist = 20;
  let bestTarget: AnimalRuntime | null = null;
  let bestTargetScore = Infinity;
  let alive = 0;
  let dead = 0;

  const px = playerRuntime.x;
  const pz = playerRuntime.z;

  for (const a of wildlifeRegistry.animals) {
    if (a.state === 'dead') dead++;
    else alive++;

    const dist = Math.hypot(a.x - px, a.z - pz);

    // Distance-based AI throttling: full rate < 38m, 10Hz 38..78m, paused > 85m (huge FPS win!)
    if (dist < 38 || a.state === 'dead' || a.targetPlayer) {
      stepAnimalAI(a, dt, nowSec, (attacker, rawDmg) => {
        const st = useGameStore.getState();
        let red = 0;
        if (st.upgrades.includes('bear_armor')) red += 0.3;
        if (st.upgrades.includes('wolf_cloak')) red += 0.15;
        const dmg = Math.max(4, Math.round(rawDmg * (1 - Math.min(0.55, red))));
        st.damageHealthFromPredator(dmg, attacker.name);
        audioManager.playSfx('sizzle', 0.72);
      });
    } else if (dist < 85) {
      a.aiAccum += dt;
      if (a.aiAccum >= 0.1) {
        stepAnimalAI(a, a.aiAccum, nowSec, () => {});
        a.aiAccum = 0;
      }
    }

    // Track predator alert warning when carnivore is stalking/chasing/attacking player
    if (
      a.state !== 'dead' &&
      a.category === 'carnivore' &&
      a.targetPlayer &&
      (a.state === 'chasing' || a.state === 'attacking' || a.state === 'stalking') &&
      dist < closestThreatDist
    ) {
      closestThreat = a;
      closestThreatDist = dist;
    }

    // Select active HUD target bar (damaged recently, attacking player, or close in front!)
    const recentDmg = nowSec - a.lastDamagedAt < 5.0;
    const isAttackingPlayer = a.targetPlayer && a.state !== 'dead' && dist < 24;
    const isSelected = a.id === wildlifeRegistry.selectedTargetId && dist < 26 && a.state !== 'dead';
    const showCorpse = a.state === 'dead' && !a.harvested && dist < 5.5;
    if (showCorpse || recentDmg || isAttackingPlayer || isSelected) {
      const score = showCorpse ? dist - 20 : isAttackingPlayer ? dist - 10 : recentDmg ? dist - 5 : dist;
      if (score < bestTargetScore) {
        bestTargetScore = score;
        bestTarget = a;
      }
    }
  }

  wildlifeRegistry.snapshot.aliveCount = alive;
  wildlifeRegistry.snapshot.deadCount = dead;
  wildlifeRegistry.snapshot.predatorAlert = closestThreat
    ? `${closestThreat.name} ${closestThreat.state === 'attacking' ? 'Attacking!' : closestThreat.state === 'stalking' ? 'Stalking...' : 'Chasing!'}`
    : null;
  wildlifeRegistry.snapshot.target = bestTarget
    ? {
        id: bestTarget.id,
        name: bestTarget.name,
        speciesId: bestTarget.speciesId,
        category: bestTarget.category,
        health: Math.ceil(bestTarget.health),
        maxHealth: bestTarget.maxHealth,
        state: bestTarget.state,
        distance: Math.hypot(bestTarget.x - px, bestTarget.z - pz),
        screenX: 0,
        screenY: 0,
        harvestable: bestTarget.state === 'dead' && !bestTarget.harvested,
      }
    : null;
}
