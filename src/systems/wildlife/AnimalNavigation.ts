import { ANIMAL_DEFINITIONS } from '../../data/wildlife/animalDefinitions';
import { WATER_LEVEL, getTerrainHeight, getTerrainSlope } from '../../data/worldLayout';
import { getNearbyColliders, type StaticCollider } from '../../utils/collisionWorld';
import { wildlifeRegistry } from './AnimalRegistry';
import type { AnimalRuntime } from './AnimalTypes';

interface Waypoint {
  x: number;
  z: number;
}

interface NavigationState {
  lastX: number;
  lastZ: number;
  checkTimer: number;
  stuckTime: number;
  recoveryPause: number;
  attempts: number;
  avoidYaw: number | null;
  avoidTimer: number;
  preferredSide: number; // +1 left, -1 right hysteresis prevents ping-ponging
  blockedAhead: boolean;
  waypoints: Waypoint[];
  pathGoalX: number;
  pathGoalZ: number;
  pathTimer: number;
}

const states = new Map<string, NavigationState>();
const OFFSETS = [0, 0.36, -0.36, 0.72, -0.72, 1.08, -1.08, 1.48, -1.48, 1.92, -1.92, 2.45, -2.45];

// Reusable local A* buffers (15×15 grid × 2.0m cells = 30m × 30m window around blocked animal)
const GRID = 15;
const HALF = 7;
const CELL = 2.0;
const GRID_COUNT = GRID * GRID;
const gScore = new Float32Array(GRID_COUNT);
const fScore = new Float32Array(GRID_COUNT);
const cameFrom = new Int16Array(GRID_COUNT);
const closed = new Uint8Array(GRID_COUNT);
const blocked = new Uint8Array(GRID_COUNT);
const inOpen = new Uint8Array(GRID_COUNT);
const openList: number[] = [];

const DIRS: Array<[number, number, number]> = [
  [1, 0, 1],
  [-1, 0, 1],
  [0, 1, 1],
  [0, -1, 1],
  [1, 1, 1.414],
  [-1, 1, 1.414],
  [1, -1, 1.414],
  [-1, -1, 1.414],
];

export function resetAnimalNavigation() {
  states.clear();
}

export function getSpeciesTurnRate(speciesId: AnimalRuntime['speciesId'], urgent: boolean): number {
  const map: Record<AnimalRuntime['speciesId'], number> = {
    rabbit: 7.4,
    fox: 6.4,
    deer: 5.5,
    wolf: 5.6,
    goat: 5.0,
    sheep: 4.5,
    lion: 4.8,
    tiger: 5.0,
    bear: 3.1,
    cow: 2.9,
  };
  return map[speciesId] * (urgent ? 1.25 : 1.0);
}

function stateFor(a: AnimalRuntime): NavigationState {
  let s = states.get(a.id);
  if (!s) {
    s = {
      lastX: a.x,
      lastZ: a.z,
      checkTimer: 0,
      stuckTime: 0,
      recoveryPause: 0,
      attempts: 0,
      avoidYaw: null,
      avoidTimer: 0,
      preferredSide: a.id.charCodeAt(a.id.length - 1) % 2 === 0 ? 1 : -1,
      blockedAhead: false,
      waypoints: [],
      pathGoalX: a.goalX,
      pathGoalZ: a.goalZ,
      pathTimer: 0,
    };
    states.set(a.id, s);
  }
  return s;
}

function wrapAngle(a: number): number {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function pointHitsColliderList(
  x: number,
  z: number,
  footY: number,
  radius: number,
  height: number,
  obstacles: StaticCollider[]
): boolean {
  const topY = footY + height;
  for (const c of obstacles) {
    if (topY < c.minY || footY > c.maxY) continue;
    if (c.kind === 'circle') {
      const minDist = c.radius + radius;
      const dx = x - c.x;
      const dz = z - c.z;
      if (dx * dx + dz * dz < minDist * minDist) return true;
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
  return false;
}

function pointBlockedTerrainOrWorld(
  x: number,
  z: number,
  footY: number,
  radius: number,
  height: number,
  obstacles: StaticCollider[]
): boolean {
  if (Math.hypot(x, z) > 93.5) return true;
  const terrY = getTerrainHeight(x, z);
  if (terrY < WATER_LEVEL - 0.14 || getTerrainSlope(x, z) > 0.84) return true;
  return pointHitsColliderList(x, z, footY, radius, height, obstacles);
}

// Multi-sample forward whisker/corridor check covering static colliders, water, cliffs, and non-prey animals!
function isCorridorBlocked(
  a: AnimalRuntime,
  yaw: number,
  distance: number,
  radius: number,
  height: number,
  obstacles: StaticCollider[]
): boolean {
  const sinY = Math.sin(yaw);
  const cosY = Math.cos(yaw);

  for (const frac of [0.35, 0.68, 1.0]) {
    const d = distance * frac;
    const x = a.x + sinY * d;
    const z = a.z + cosY * d;
    if (pointBlockedTerrainOrWorld(x, z, a.y, radius, height, obstacles)) return true;
  }

  for (const other of wildlifeRegistry.animals) {
    if (other.id === a.id || other.state === 'dead') continue;
    // Do NOT dodge around the prey we are actively chasing to attack!
    if (a.targetAnimalId && other.id === a.targetAnimalId) continue;
    const dx = other.x - a.x;
    const dz = other.z - a.z;
    const along = dx * sinY + dz * cosY;
    if (along < 0.15 || along > distance + 0.6) continue;
    const side = Math.abs(dx * cosY - dz * sinY);
    const otherRadius = ANIMAL_DEFINITIONS[other.speciesId].colliderRadius;
    if (side < radius + otherRadius + 0.28) return true;
  }
  return false;
}

// Fast local 15×15 A* pathfinder for wide buildings, rock walls, and multi-tree thickets
function computeLocalAStarPath(
  a: AnimalRuntime,
  goalX: number,
  goalZ: number,
  radius: number,
  height: number,
  obstacles: StaticCollider[]
): Waypoint[] {
  const ox = a.x;
  const oz = a.z;
  const rawGX = Math.round((goalX - ox) / CELL) + HALF;
  const rawGZ = Math.round((goalZ - oz) / CELL) + HALF;
  const tgtX = Math.max(0, Math.min(GRID - 1, rawGX));
  const tgtZ = Math.max(0, Math.min(GRID - 1, rawGZ));
  const startIdx = HALF * GRID + HALF;
  let goalIdx = tgtZ * GRID + tgtX;
  if (goalIdx === startIdx) return [];

  for (let i = 0; i < GRID_COUNT; i++) {
    gScore[i] = Infinity;
    fScore[i] = Infinity;
    cameFrom[i] = -1;
    closed[i] = 0;
    inOpen[i] = 0;
    const gx = i % GRID;
    const gz = (i - gx) / GRID;
    if (i === startIdx) {
      blocked[i] = 0;
      continue;
    }
    const wx = ox + (gx - HALF) * CELL;
    const wz = oz + (gz - HALF) * CELL;
    blocked[i] = pointBlockedTerrainOrWorld(wx, wz, a.y, radius + 0.14, height, obstacles) ? 1 : 0;
  }

  // If the clamped target cell itself sits inside an obstacle, pick the nearest free neighbor cell
  if (blocked[goalIdx]) {
    let bestD = Infinity;
    let bestI = -1;
    for (let i = 0; i < GRID_COUNT; i++) {
      if (blocked[i] || i === startIdx) continue;
      const gx = i % GRID;
      const gz = (i - gx) / GRID;
      const d = (gx - tgtX) ** 2 + (gz - tgtZ) ** 2;
      if (d < bestD) {
        bestD = d;
        bestI = i;
      }
    }
    if (bestI < 0) return [];
    goalIdx = bestI;
  }

  openList.length = 0;
  gScore[startIdx] = 0;
  fScore[startIdx] = Math.hypot((goalIdx % GRID) - HALF, Math.floor(goalIdx / GRID) - HALF);
  openList.push(startIdx);
  inOpen[startIdx] = 1;

  let expanded = 0;
  let found = false;
  while (openList.length > 0 && expanded < 140) {
    expanded++;
    let bestPos = 0;
    let cur = openList[0];
    let bestF = fScore[cur];
    for (let k = 1; k < openList.length; k++) {
      const idx = openList[k];
      if (fScore[idx] < bestF) {
        bestF = fScore[idx];
        cur = idx;
        bestPos = k;
      }
    }
    if (cur === goalIdx) {
      found = true;
      break;
    }
    openList.splice(bestPos, 1);
    inOpen[cur] = 0;
    closed[cur] = 1;

    const cx = cur % GRID;
    const cz = (cur - cx) / GRID;
    const endGX = goalIdx % GRID;
    const endGZ = (goalIdx - endGX) / GRID;

    for (const [dx, dz, stepCost] of DIRS) {
      const nx = cx + dx;
      const nz = cz + dz;
      if (nx < 0 || nx >= GRID || nz < 0 || nz >= GRID) continue;
      const ni = nz * GRID + nx;
      if (closed[ni] || blocked[ni]) continue;
      // Avoid diagonal corner clipping past walls/trees
      if (dx !== 0 && dz !== 0 && (blocked[cz * GRID + nx] || blocked[nz * GRID + cx])) continue;

      const tentative = gScore[cur] + stepCost;
      if (tentative < gScore[ni]) {
        cameFrom[ni] = cur;
        gScore[ni] = tentative;
        fScore[ni] = tentative + Math.hypot(endGX - nx, endGZ - nz);
        if (!inOpen[ni]) {
          openList.push(ni);
          inOpen[ni] = 1;
        }
      }
    }
  }

  if (!found) return [];
  const reversed: Waypoint[] = [];
  let trace = goalIdx;
  while (trace !== -1 && trace !== startIdx) {
    const gx = trace % GRID;
    const gz = (trace - gx) / GRID;
    reversed.push({ x: ox + (gx - HALF) * CELL, z: oz + (gz - HALF) * CELL });
    trace = cameFrom[trace];
  }
  reversed.reverse();
  return reversed.slice(0, 8);
}

export interface NavigationResult {
  yaw: number;
  speedScale: number;
  turnRate: number;
  giveUpGoal: boolean;
  avoiding: boolean;
  waypointCount: number;
}

/** Intelligent obstacle-avoiding local steering + local A* waypoint routing + stuck recovery. */
export function getAnimalNavigation(a: AnimalRuntime, dt: number): NavigationResult {
  const s = stateFor(a);
  s.checkTimer -= dt;
  s.avoidTimer = Math.max(0, s.avoidTimer - dt);
  s.recoveryPause = Math.max(0, s.recoveryPause - dt);
  s.pathTimer = Math.max(0, s.pathTimer - dt);

  const def = ANIMAL_DEFINITIONS[a.speciesId];
  const urgent = a.state === 'chasing' || a.state === 'fleeing' || a.state === 'running';
  const turnRate = getSpeciesTurnRate(a.speciesId, urgent);

  // Drop expired path waypoints if target moved substantially
  if (s.waypoints.length > 0 && Math.hypot(a.goalX - s.pathGoalX, a.goalZ - s.pathGoalZ) > 3.8) {
    s.waypoints.length = 0;
  }
  while (s.waypoints.length > 0 && Math.hypot(s.waypoints[0].x - a.x, s.waypoints[0].z - a.z) < 1.55) {
    s.waypoints.shift();
  }

  const targetX = s.waypoints.length > 0 ? s.waypoints[0].x : a.goalX;
  const targetZ = s.waypoints.length > 0 ? s.waypoints[0].z : a.goalZ;
  const directYaw = Math.atan2(targetX - a.x, targetZ - a.z);
  const lookAhead = Math.max(1.4, Math.min(4.4, def.colliderRadius * 2.9 + a.speed * 0.34));
  let giveUpGoal = false;

  if (s.checkTimer <= 0) {
    s.checkTimer = 0.2 + (a.id.charCodeAt(a.id.length - 1) % 5) * 0.018;
    const moved = Math.hypot(a.x - s.lastX, a.z - s.lastZ);
    if (a.speed > 0.65 && moved < 0.14) s.stuckTime += 0.24;
    else s.stuckTime = Math.max(0, s.stuckTime - 0.34);
    s.lastX = a.x;
    s.lastZ = a.z;

    const obstacles = getNearbyColliders(a.x, a.z, Math.max(lookAhead + def.colliderRadius + 0.6, 15.0));
    const goalYaw = Math.atan2(a.goalX - a.x, a.goalZ - a.z);
    const goalBlocked = isCorridorBlocked(a, goalYaw, lookAhead, def.colliderRadius, def.height, obstacles);
    const curBlocked = isCorridorBlocked(a, directYaw, lookAhead, def.colliderRadius, def.height, obstacles);
    s.blockedAhead = curBlocked;

    // Clear detour once direct path to real goal opens cleanly
    if (!goalBlocked && s.stuckTime < 0.25 && s.waypoints.length > 0 && Math.hypot(a.goalX - a.x, a.goalZ - a.z) < 10) {
      s.waypoints.length = 0;
    }

    if (s.stuckTime > 0.72 || (curBlocked && s.avoidTimer <= 0)) {
      // 1. Score multi-angle whisker probes with side-persistence hysteresis (prevents left-right oscillation!)
      let bestYaw = directYaw;
      let bestScore = Infinity;
      for (const offset of OFFSETS) {
        const candidate = wrapAngle(directYaw + offset);
        if (isCorridorBlocked(a, candidate, lookAhead, def.colliderRadius, def.height, obstacles)) continue;
        const futureX = a.x + Math.sin(candidate) * lookAhead;
        const futureZ = a.z + Math.cos(candidate) * lookAhead;
        const goalDist = Math.hypot(a.goalX - futureX, a.goalZ - futureZ);
        const turnCost = Math.abs(wrapAngle(candidate - a.yaw)) * 0.42;
        const routeCost = Math.abs(offset) * 0.18;
        const sideSign = offset === 0 ? 0 : offset > 0 ? 1 : -1;
        const hysteresisBonus = sideSign === s.preferredSide ? -0.55 : 0;
        const score = goalDist + turnCost + routeCost + hysteresisBonus;
        if (score < bestScore) {
          bestScore = score;
          bestYaw = candidate;
        }
      }

      const wideBlock = bestScore === Infinity || Math.abs(wrapAngle(bestYaw - directYaw)) > 1.05;

      // 2. Escalate to local 15×15 A* pathfinder for wide buildings / rock walls / thickets
      if ((wideBlock || s.stuckTime > 0.72) && s.pathTimer <= 0) {
        s.pathTimer = 1.1;
        const path = computeLocalAStarPath(a, a.goalX, a.goalZ, def.colliderRadius, def.height, obstacles);
        if (path.length > 0) {
          s.waypoints = path;
          s.pathGoalX = a.goalX;
          s.pathGoalZ = a.goalZ;
          s.avoidYaw = Math.atan2(path[0].x - a.x, path[0].z - a.z);
          s.avoidTimer = 0.55;
          s.blockedAhead = false;
          s.stuckTime = 0;
          s.attempts = Math.max(0, s.attempts - 1);
          return {
            yaw: s.avoidYaw,
            speedScale: 0.85,
            turnRate,
            giveUpGoal: false,
            avoiding: true,
            waypointCount: s.waypoints.length,
          };
        }
      }

      if (bestScore < Infinity && Math.abs(wrapAngle(bestYaw - directYaw)) > 0.1) {
        s.avoidYaw = bestYaw;
        const dAng = wrapAngle(bestYaw - directYaw);
        if (Math.abs(dAng) > 0.15) s.preferredSide = dAng > 0 ? 1 : -1;
        s.avoidTimer = 0.68;
        s.blockedAhead = isCorridorBlocked(a, bestYaw, Math.min(lookAhead, 1.55), def.colliderRadius, def.height, obstacles);
      } else if (s.stuckTime > 0.72) {
        // 3. Capped stuck recovery (max 4 attempts before signaling AI to pick a fresh goal!)
        if (s.attempts < 4) {
          s.attempts += 1;
          s.preferredSide *= -1;
          s.recoveryPause = Math.min(0.45, 0.14 + s.attempts * 0.08);
          s.avoidYaw = wrapAngle(directYaw + s.preferredSide * (1.1 + s.attempts * 0.25));
          s.avoidTimer = 0.9;
        } else {
          s.attempts = 0;
          s.recoveryPause = 0.35;
          s.waypoints.length = 0;
          giveUpGoal = true;
        }
        s.stuckTime = 0;
      }
    } else if (!curBlocked && s.stuckTime < 0.05) {
      s.attempts = 0;
    }
  }

  const chosenYaw = s.avoidTimer > 0 && s.avoidYaw !== null ? s.avoidYaw : directYaw;
  const turnDiff = Math.abs(wrapAngle(chosenYaw - a.yaw));
  // Natural deceleration when pivoting sharply around an obstacle
  const turnSlow = turnDiff > 1.0 ? 0.58 : turnDiff > 0.55 ? 0.78 : 1.0;
  const baseScale = s.recoveryPause > 0 ? 0 : s.blockedAhead ? 0.42 : s.avoidTimer > 0 || s.waypoints.length > 0 ? 0.8 : 1.0;
  return {
    yaw: chosenYaw,
    speedScale: baseScale * turnSlow,
    turnRate,
    giveUpGoal,
    avoiding: s.avoidTimer > 0 || s.waypoints.length > 0,
    waypointCount: s.waypoints.length,
  };
}
