import { getTerrainHeight } from '../../data/worldLayout';
import { isPointInsideSolid } from '../../utils/collisionWorld';
import type { AnimalRuntime, ArrowProjectile, WildlifeSnapshot } from './AnimalTypes';

// High-frequency mutable wildlife registry — ZERO React state updates per frame!
export const wildlifeRegistry = {
  animals: [] as AnimalRuntime[],
  arrows: [] as ArrowProjectile[],
  nextArrowId: 1,
  initialized: false,
  selectedTargetId: null as string | null,
  playerAttackTimer: 0,
  playerAttackCooldown: 0,
  playerBowCooldown: 0,
  activeWeapon: 'spear' as 'spear' | 'bow',
  pendingHarvestAnimalId: null as string | null,
  snapshot: {
    target: null,
    predatorAlert: null,
    aliveCount: 0,
    deadCount: 0,
  } as WildlifeSnapshot,
};

export function getAnimalById(id: string | null): AnimalRuntime | undefined {
  if (!id) return undefined;
  return wildlifeRegistry.animals.find((a) => a.id === id);
}

// Fast terrain ridge + solid building/rock line-of-sight check so animals don't see through walls or hills!
export function hasLineOfSight(
  x1: number,
  y1: number,
  z1: number,
  x2: number,
  y2: number,
  z2: number
): boolean {
  const steps = 6;
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const sx = x1 + (x2 - x1) * t;
    const sy = y1 + (y2 - y1) * t;
    const sz = z1 + (z2 - z1) * t;
    const terrY = getTerrainHeight(sx, sz);
    if (terrY > sy + 0.35) return false;
    if (isPointInsideSolid(sx, sy, sz, 0.15, null)) return false;
  }
  return true;
}

export function alertWolfPack(packId: string | undefined, targetPlayer: boolean, targetAnimalId: string | null) {
  if (!packId) return;
  for (const other of wildlifeRegistry.animals) {
    if (other.state === 'dead' || other.packId !== packId) continue;
    other.alertedByPack = true;
    if (targetPlayer) {
      other.targetPlayer = true;
      other.targetAnimalId = null;
    } else if (targetAnimalId && !other.targetPlayer) {
      other.targetAnimalId = targetAnimalId;
    }
    if (other.state !== 'attacking' && other.state !== 'taking_damage') {
      other.state = 'chasing';
      other.stateTimer = 8;
    }
  }
}
