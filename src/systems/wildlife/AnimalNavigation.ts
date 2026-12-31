import { ANIMAL_DEFINITIONS } from '../../data/wildlife/animalDefinitions';
import { getNearbyColliders, type StaticCollider } from '../../utils/collisionWorld';
import type { AnimalRuntime } from './AnimalTypes';
import { wildlifeRegistry } from './AnimalRegistry';

interface NavigationState {
  lastX: number;
  lastZ: number;
  checkTimer: number;
  stuckTime: number;
  recoveryPause: number;
  attempts: number;
  avoidYaw: number | null;
  avoidTimer: number;
  blockedAhead: boolean;
}

const states = new Map<string, NavigationState>();
const OFFSETS = [0, 0.42, -0.42, 0.78, -0.78, 1.18, -1.18, 1.7, -1.7, 2.35, -2.35];

function stateFor(a: AnimalRuntime): NavigationState {
  let s = states.get(a.id);
  if (!s) {
    s = { lastX: a.x, lastZ: a.z, checkTimer: 0, stuckTime: 0, recoveryPause: 0, attempts: 0, avoidYaw: null, avoidTimer: 0, blockedAhead: false };
    states.set(a.id, s);
  }
  return s;
}

function wrapAngle(a: number) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function isBlocked(a: AnimalRuntime, yaw: number, distance: number, radius: number, height: number, obstacles: StaticCollider[]) {
  // Probe the full corridor at three depths so wide bodies clear the whole obstacle.
  for (const d of [distance * 0.38, distance * 0.7, distance]) {
    const x = a.x + Math.sin(yaw) * d;
    const z = a.z + Math.cos(yaw) * d;
    for (const c of obstacles) {
      if (a.y + height < c.minY || a.y > c.maxY) continue;
      if (c.kind === 'circle') {
        const minDist = c.radius + radius;
        if ((x - c.x) ** 2 + (z - c.z) ** 2 < minDist * minDist) return true;
      } else {
        const dx = x - c.x;
        const dz = z - c.z;
        const cos = Math.cos(-c.rotY);
        const sin = Math.sin(-c.rotY);
        const lx = dx * cos - dz * sin;
        const lz = dx * sin + dz * cos;
        const qx = Math.max(-c.halfW, Math.min(c.halfW, lx));
        const qz = Math.max(-c.halfD, Math.min(c.halfD, lz));
        if ((lx - qx) ** 2 + (lz - qz) ** 2 < radius * radius) return true;
      }
    }
  }
  for (const other of wildlifeRegistry.animals) {
    if (other.id === a.id || other.state === 'dead') continue;
    const dx = other.x - a.x;
    const dz = other.z - a.z;
    const along = dx * Math.sin(yaw) + dz * Math.cos(yaw);
    if (along < 0.15 || along > distance + 0.8) continue;
    const side = Math.abs(dx * Math.cos(yaw) - dz * Math.sin(yaw));
    const otherRadius = ANIMAL_DEFINITIONS[other.speciesId].colliderRadius;
    if (side < radius + otherRadius + 0.24) return true;
  }
  return false;
}

/** Pick a collision-free local heading while keeping the original AI goal authoritative. */
export function getAnimalNavigation(a: AnimalRuntime, dt: number) {
  const s = stateFor(a);
  s.checkTimer -= dt;
  s.avoidTimer = Math.max(0, s.avoidTimer - dt);
  s.recoveryPause = Math.max(0, s.recoveryPause - dt);

  const dx = a.goalX - a.x;
  const dz = a.goalZ - a.z;
  const directYaw = Math.atan2(dx, dz);
  const def = ANIMAL_DEFINITIONS[a.speciesId];
  const lookAhead = Math.max(1.35, Math.min(3.7, def.colliderRadius * 2.6 + a.speed * 0.32));

  if (s.checkTimer <= 0) {
    s.checkTimer = 0.22 + (a.id.charCodeAt(0) % 5) * 0.018;
    const moved = Math.hypot(a.x - s.lastX, a.z - s.lastZ);
    if (a.speed > 0.7 && moved < 0.10) s.stuckTime += 0.24;
    else s.stuckTime = Math.max(0, s.stuckTime - 0.36);
    s.lastX = a.x;
    s.lastZ = a.z;

    const obstacles = getNearbyColliders(a.x, a.z, lookAhead + def.colliderRadius + 0.35);
    const directBlocked = isBlocked(a, directYaw, lookAhead, def.colliderRadius, def.height, obstacles);
    s.blockedAhead = directBlocked;
    if (s.stuckTime > 0.85 || (directBlocked && s.avoidTimer <= 0)) {
      let bestYaw = directYaw;
      let bestScore = Infinity;
      for (const offset of OFFSETS) {
        const candidate = wrapAngle(directYaw + offset);
        if (isBlocked(a, candidate, lookAhead, def.colliderRadius, def.height, obstacles)) continue;
        const futureX = a.x + Math.sin(candidate) * lookAhead;
        const futureZ = a.z + Math.cos(candidate) * lookAhead;
        const goalDist = Math.hypot(a.goalX - futureX, a.goalZ - futureZ);
        const turnCost = Math.abs(wrapAngle(candidate - a.yaw)) * 0.34;
        const routeCost = Math.abs(offset) * 0.12;
        const score = goalDist + turnCost + routeCost;
        if (score < bestScore) { bestScore = score; bestYaw = candidate; }
      }
      if (bestScore < Infinity && Math.abs(wrapAngle(bestYaw - directYaw)) > 0.12) {
        s.avoidYaw = bestYaw;
        s.avoidTimer = 0.65;
        s.blockedAhead = isBlocked(a, bestYaw, Math.min(lookAhead, 1.6), def.colliderRadius, def.height, obstacles);
      } else if (s.stuckTime > 0.85) {
        if (s.attempts < 4) {
          s.attempts += 1;
          s.recoveryPause = Math.min(0.55, 0.16 + s.attempts * 0.08);
          s.avoidYaw = wrapAngle(directYaw + (s.attempts % 2 ? 1 : -1) * (0.9 + s.attempts * 0.18));
          s.avoidTimer = 0.9;
        } else {
          // Exhausted this recovery episode: settle briefly instead of spinning again.
          s.recoveryPause = 0.45;
          s.avoidYaw = directYaw;
          s.avoidTimer = 1.2;
        }
        s.stuckTime = 0;
      }
    } else if (!directBlocked && s.stuckTime === 0) {
      s.attempts = 0;
    }
  }

  const chosenYaw = s.avoidTimer > 0 && s.avoidYaw !== null ? s.avoidYaw : directYaw;
  return { yaw: chosenYaw, speedScale: s.recoveryPause > 0 ? 0 : s.blockedAhead ? 0.42 : s.avoidTimer > 0 ? 0.76 : 1 };
}

