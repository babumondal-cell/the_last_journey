import { ANIMAL_DEFINITIONS } from '../../data/wildlife/animalDefinitions';
import { getTerrainHeight } from '../../data/worldLayout';
import { isPointInsideSolid } from '../../utils/collisionWorld';
import { playerRuntime } from '../../utils/playerState';
import { applyDamageToAnimal } from './AnimalHealth';
import { wildlifeRegistry } from './AnimalRegistry';

export interface AimRayHit {
  x: number;
  y: number;
  z: number;
  distance: number;
  animalId: string | null;
  animalName: string | null;
  hitSolid: boolean;
}

// Fast reusable zero-allocation crosshair raycast hitting animals, solids, and terrain.
export function raycastAimTarget(
  originX: number,
  originY: number,
  originZ: number,
  dirX: number,
  dirY: number,
  dirZ: number,
  maxDist = 52
): AimRayHit {
  const step = 0.75;
  for (let d = 2.0; d <= maxDist; d += step) {
    const sx = originX + dirX * d;
    const sy = originY + dirY * d;
    const sz = originZ + dirZ * d;

    // 1. Check living animals (tight species-matched bounding cylinder)
    for (const a of wildlifeRegistry.animals) {
      if (a.state === 'dead') continue;
      const def = ANIMAL_DEFINITIONS[a.speciesId];
      const hitR = def.colliderRadius + 0.48;
      const dx = sx - a.x;
      const dz = sz - a.z;
      if (dx * dx + dz * dz <= hitR * hitR && sy >= a.y - 0.15 && sy <= a.y + def.height + 0.35) {
        return {
          x: a.x,
          y: a.y + def.height * 0.52,
          z: a.z,
          distance: d,
          animalId: a.id,
          animalName: a.name,
          hitSolid: false,
        };
      }
    }

    // 2. Check solid world colliders (buildings, rocks, trees)
    if (isPointInsideSolid(sx, sy, sz, 0.18, null)) {
      return { x: sx, y: sy, z: sz, distance: d, animalId: null, animalName: null, hitSolid: true };
    }

    // 3. Check terrain surface
    const terrY = getTerrainHeight(sx, sz);
    if (sy <= terrY) {
      return { x: sx, y: terrY, z: sz, distance: d, animalId: null, animalName: null, hitSolid: true };
    }
  }

  return {
    x: originX + dirX * 38,
    y: originY + dirY * 38,
    z: originZ + dirZ * 38,
    distance: 38,
    animalId: null,
    animalName: null,
    hitSolid: false,
  };
}

// Controlled hunting spear melee strike with cooldown & single-hit-per-swing!
export function performPlayerMeleeAttack(
  hasFangSpear: boolean,
  onHitCallback: (name: string, dmg: number, killed: boolean) => void
): boolean {
  if (playerRuntime.inInterior || playerRuntime.isSitting || wildlifeRegistry.playerAttackCooldown > 0) return false;
  wildlifeRegistry.activeWeapon = 'spear';
  wildlifeRegistry.playerAttackCooldown = 0.56;
  wildlifeRegistry.playerAttackTimer = 0.34;
  playerRuntime.animState = 'melee_attack';
  playerRuntime.interactTimer = 0.34;
  playerRuntime.yaw = playerRuntime.camYaw;

  const dmg = hasFangSpear ? 48 : 28;
  const reach = 3.2;
  const fwdX = Math.sin(playerRuntime.camYaw);
  const fwdZ = Math.cos(playerRuntime.camYaw);
  const nowSec = performance.now() / 1000;

  let hitAny = false;
  for (const a of wildlifeRegistry.animals) {
    if (a.state === 'dead') continue;
    const dx = a.x - playerRuntime.x;
    const dz = a.z - playerRuntime.z;
    const d = Math.hypot(dx, dz);
    if (d > reach + 0.65) continue;
    const dot = (dx * fwdX + dz * fwdZ) / Math.max(0.001, d);
    if (dot < 0.2 && d > 1.4) continue;

    const killed = applyDamageToAnimal(a, dmg, nowSec, true);
    wildlifeRegistry.selectedTargetId = a.id;
    hitAny = true;
    onHitCallback(a.name, dmg, killed);
    break; // Clean single-target hunting thrust per swing
  }
  return hitAny;
}

// Controlled bow & arrow ranged shot along the exact camera crosshair raycast target!
export function performPlayerBowShot(hasAntlerBow: boolean): boolean {
  if (playerRuntime.inInterior || playerRuntime.isSitting || wildlifeRegistry.playerBowCooldown > 0) return false;
  wildlifeRegistry.activeWeapon = 'bow';
  wildlifeRegistry.playerBowCooldown = 0.72;
  wildlifeRegistry.playerAttackTimer = 0.3;
  playerRuntime.animState = 'bow_shot';
  playerRuntime.interactTimer = 0.3;

  playerRuntime.yaw = playerRuntime.camYaw;
  const originX = playerRuntime.x + Math.sin(playerRuntime.camYaw) * 0.6;
  const originY = playerRuntime.y + (playerRuntime.isCrouching ? 1.08 : 1.48);
  const originZ = playerRuntime.z + Math.cos(playerRuntime.camYaw) * 0.6;
  const dx = playerRuntime.aimPointX - originX;
  const dy = playerRuntime.aimPointY - originY;
  const dz = playerRuntime.aimPointZ - originZ;
  const dist3d = Math.hypot(dx, dy, dz);
  const flightTime = Math.max(0.12, Math.min(1.5, dist3d / 34));
  const vx = dx / flightTime;
  const vz = dz / flightTime;
  const vy = (dy + 4.9 * flightTime * flightTime) / flightTime;

  wildlifeRegistry.arrows.push({
    id: wildlifeRegistry.nextArrowId++,
    x: originX,
    y: originY,
    z: originZ,
    vx,
    vy,
    vz,
    damage: hasAntlerBow ? 50 : 32,
    life: 2.6,
  });
  return true;
}

// Swept segment distance helper so fast arrows never tunnel through small rabbits or running deer!
function segDistSqXZ(
  ax: number,
  az: number,
  bx: number,
  bz: number,
  px: number,
  pz: number
): { distSq: number; t: number } {
  const vx = bx - ax;
  const vz = bz - az;
  const lenSq = vx * vx + vz * vz;
  const t = lenSq > 1e-6 ? Math.max(0, Math.min(1, ((px - ax) * vx + (pz - az) * vz) / lenSq)) : 0;
  const cx = ax + vx * t;
  const cz = az + vz * t;
  return { distSq: (px - cx) ** 2 + (pz - cz) ** 2, t };
}

export function stepArrowProjectiles(
  dt: number,
  nowSec: number,
  onHitCallback: (name: string, dmg: number, killed: boolean) => void
) {
  const arr = wildlifeRegistry.arrows;
  for (let i = arr.length - 1; i >= 0; i--) {
    const p = arr[i];
    const prevX = p.x;
    const prevY = p.y;
    const prevZ = p.z;

    p.life -= dt;
    p.vy -= 9.8 * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.z += p.vz * dt;

    if (p.life <= 0 || p.y <= getTerrainHeight(p.x, p.z) || isPointInsideSolid(p.x, p.y, p.z, 0.12, null)) {
      arr.splice(i, 1);
      continue;
    }

    let hit = false;
    for (const a of wildlifeRegistry.animals) {
      if (a.state === 'dead') continue;
      const def = ANIMAL_DEFINITIONS[a.speciesId];
      const hitR = def.colliderRadius + 0.42;
      const seg = segDistSqXZ(prevX, prevZ, p.x, p.z, a.x, a.z);
      if (seg.distSq <= hitR * hitR) {
        const pyAt = prevY + (p.y - prevY) * seg.t;
        if (pyAt >= a.y - 0.15 && pyAt <= a.y + def.height + 0.35) {
          const killed = applyDamageToAnimal(a, p.damage, nowSec, true);
          wildlifeRegistry.selectedTargetId = a.id;
          onHitCallback(a.name, p.damage, killed);
          hit = true;
          break;
        }
      }
    }
    if (hit) arr.splice(i, 1);
  }
}
