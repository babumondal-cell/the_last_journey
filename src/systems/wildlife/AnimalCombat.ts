import { getTerrainHeight } from '../../data/worldLayout';
import { isPointInsideSolid } from '../../utils/collisionWorld';
import { playerRuntime } from '../../utils/playerState';
import { applyDamageToAnimal } from './AnimalHealth';
import { wildlifeRegistry } from './AnimalRegistry';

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

  const dmg = hasFangSpear ? 48 : 28;
  const reach = 3.2;
  const fwdX = Math.sin(playerRuntime.yaw);
  const fwdZ = Math.cos(playerRuntime.yaw);
  const nowSec = performance.now() / 1000;

  let hitAny = false;
  for (const a of wildlifeRegistry.animals) {
    if (a.state === 'dead') continue;
    const dx = a.x - playerRuntime.x;
    const dz = a.z - playerRuntime.z;
    const d = Math.hypot(dx, dz);
    if (d > reach + 0.65) continue;
    const dot = (dx * fwdX + dz * fwdZ) / Math.max(0.001, d);
    if (dot < 0.25 && d > 1.4) continue;

    const killed = applyDamageToAnimal(a, dmg, nowSec, true);
    wildlifeRegistry.selectedTargetId = a.id;
    hitAny = true;
    onHitCallback(a.name, dmg, killed);
    break; // Clean single-target hunting thrust per swing
  }
  return hitAny;
}

// Controlled bow & arrow ranged shot along camera aim vector
export function performPlayerBowShot(hasAntlerBow: boolean): boolean {
  if (playerRuntime.inInterior || playerRuntime.isSitting || wildlifeRegistry.playerBowCooldown > 0) return false;
  wildlifeRegistry.activeWeapon = 'bow';
  wildlifeRegistry.playerBowCooldown = 0.72;
  wildlifeRegistry.playerAttackTimer = 0.3;
  playerRuntime.animState = 'bow_shot';
  playerRuntime.interactTimer = 0.3;

  // Aim toward camera yaw & pitch forward direction
  playerRuntime.yaw = playerRuntime.camYaw;
  const horiz = Math.cos(playerRuntime.camPitch * 0.6);
  const spd = 28;
  const vx = Math.sin(playerRuntime.camYaw) * horiz * spd;
  const vz = Math.cos(playerRuntime.camYaw) * horiz * spd;
  const vy = -Math.sin(playerRuntime.camPitch * 0.45) * spd * 0.4 + 2.1;

  wildlifeRegistry.arrows.push({
    id: wildlifeRegistry.nextArrowId++,
    x: playerRuntime.x + Math.sin(playerRuntime.camYaw) * 0.6,
    y: playerRuntime.y + (playerRuntime.isCrouching ? 1.05 : 1.45),
    z: playerRuntime.z + Math.cos(playerRuntime.camYaw) * 0.6,
    vx,
    vy,
    vz,
    damage: hasAntlerBow ? 50 : 32,
    life: 2.4,
  });
  return true;
}

export function stepArrowProjectiles(
  dt: number,
  nowSec: number,
  onHitCallback: (name: string, dmg: number, killed: boolean) => void
) {
  const arr = wildlifeRegistry.arrows;
  for (let i = arr.length - 1; i >= 0; i--) {
    const p = arr[i];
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
      const dHoriz = Math.hypot(a.x - p.x, a.z - p.z);
      const dy = p.y - (a.y + 0.6);
      if (dHoriz < 1.05 && Math.abs(dy) < 1.15) {
        const killed = applyDamageToAnimal(a, p.damage, nowSec, true);
        wildlifeRegistry.selectedTargetId = a.id;
        onHitCallback(a.name, p.damage, killed);
        hit = true;
        break;
      }
    }
    if (hit) arr.splice(i, 1);
  }
}
