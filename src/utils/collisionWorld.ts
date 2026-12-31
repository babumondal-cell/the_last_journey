import { WATER_LEVEL, getRiverCenterZ, getTerrainHeight } from '../data/worldLayout';

export interface CircleCollider {
  kind: 'circle';
  id: string;
  x: number;
  z: number;
  radius: number;
  minY: number;
  maxY: number;
  enabled: boolean;
  interior?: null | 'tavern_interior' | 'house_interior';
  tag?: 'tree' | 'rock' | 'pillar' | 'prop' | 'well';
}

export interface BoxCollider {
  kind: 'box';
  id: string;
  x: number;
  z: number;
  halfW: number;
  halfD: number;
  rotY: number;
  minY: number;
  maxY: number;
  enabled: boolean;
  interior?: null | 'tavern_interior' | 'house_interior';
  tag?: 'building' | 'wall' | 'door' | 'fence' | 'stall' | 'cart' | 'bridge' | 'rock' | 'prop';
}

export type StaticCollider = CircleCollider | BoxCollider;

const colliders = new Map<string, StaticCollider>();

export function registerCircleCollider(
  id: string,
  x: number,
  z: number,
  radius: number,
  minY = -20,
  maxY = 40,
  interior: CircleCollider['interior'] = null,
  tag: CircleCollider['tag'] = 'prop'
) {
  colliders.set(id, { kind: 'circle', id, x, z, radius, minY, maxY, enabled: true, interior, tag });
}

export function registerBoxCollider(
  id: string,
  x: number,
  z: number,
  halfW: number,
  halfD: number,
  rotY = 0,
  minY = -20,
  maxY = 40,
  interior: BoxCollider['interior'] = null,
  tag: BoxCollider['tag'] = 'building'
) {
  colliders.set(id, { kind: 'box', id, x, z, halfW, halfD, rotY, minY, maxY, enabled: true, interior, tag });
}

export function removeCollider(id: string) {
  colliders.delete(id);
}

export function removeCollidersByPrefix(prefix: string) {
  for (const key of Array.from(colliders.keys())) {
    if (key.startsWith(prefix)) colliders.delete(key);
  }
}

export function setColliderEnabled(id: string, enabled: boolean) {
  const c = colliders.get(id);
  if (c) c.enabled = enabled;
}

export function getColliderCount(): number {
  return colliders.size;
}

/** Broad-phase local obstacle list for AI probes; avoids testing distant foliage per ray sample. */
export function getNearbyColliders(
  x: number,
  z: number,
  radius: number,
  interior: null | 'tavern_interior' | 'house_interior' = null
): StaticCollider[] {
  const result: StaticCollider[] = [];
  const radiusSq = radius * radius;
  for (const c of colliders.values()) {
    if (!c.enabled || (c.interior ?? null) !== (interior ?? null)) continue;
    const dx = x - c.x;
    const dz = z - c.z;
    const bound = c.kind === 'circle' ? c.radius : Math.hypot(c.halfW, c.halfD);
    if (dx * dx + dz * dz <= radiusSq + 2 * radius * bound + bound * bound) result.push(c);
  }
  return result;
}

// Iterative upright capsule vs circle / oriented-box collision resolver.
// Guarantees Elias physically CANNOT walk through rocks, tree trunks, buildings, fences, carts, or closed doors.
export function resolvePlayerCollisions(
  inX: number,
  inZ: number,
  footY: number,
  radius = 0.44,
  height = 1.82,
  interior: null | 'tavern_interior' | 'house_interior' = null
): { x: number; z: number; hitId: string | null; hitTag: string | null } {
  let x = inX;
  let z = inZ;
  let hitId: string | null = null;
  let hitTag: string | null = null;
  const topY = footY + height;

  for (let pass = 0; pass < 3; pass++) {
    for (const c of colliders.values()) {
      if (!c.enabled) continue;
      if ((c.interior ?? null) !== (interior ?? null)) continue;
      if (topY < c.minY || footY > c.maxY) continue;

      if (c.kind === 'circle') {
        const dx = x - c.x;
        const dz = z - c.z;
        const minDist = c.radius + radius;
        const distSq = dx * dx + dz * dz;
        if (distSq < minDist * minDist) {
          const dist = Math.sqrt(distSq);
          if (dist > 0.0001) {
            const push = minDist - dist;
            x += (dx / dist) * push;
            z += (dz / dist) * push;
          } else {
            x += minDist;
          }
          hitId = c.id;
          hitTag = c.tag ?? 'prop';
        }
      } else {
        // Transform player center into box's local rotated frame
        const dx = x - c.x;
        const dz = z - c.z;
        const cos = Math.cos(-c.rotY);
        const sin = Math.sin(-c.rotY);
        const lx = dx * cos - dz * sin;
        const lz = dx * sin + dz * cos;

        const cx = Math.max(-c.halfW, Math.min(c.halfW, lx));
        const cz = Math.max(-c.halfD, Math.min(c.halfD, lz));
        const ddx = lx - cx;
        const ddz = lz - cz;
        const distSq = ddx * ddx + ddz * ddz;

        if (distSq < radius * radius) {
          let pushLX = 0;
          let pushLZ = 0;
          if (distSq > 0.00001) {
            const dist = Math.sqrt(distSq);
            const push = radius - dist;
            pushLX = (ddx / dist) * push;
            pushLZ = (ddz / dist) * push;
          } else {
            // Player center is inside box — push out along shallowest axis
            const ox = c.halfW - Math.abs(lx);
            const oz = c.halfD - Math.abs(lz);
            if (ox < oz) pushLX = (lx >= 0 ? 1 : -1) * (ox + radius);
            else pushLZ = (lz >= 0 ? 1 : -1) * (oz + radius);
          }
          const cosW = Math.cos(c.rotY);
          const sinW = Math.sin(c.rotY);
          x += pushLX * cosW - pushLZ * sinW;
          z += pushLX * sinW + pushLZ * cosW;
          hitId = c.id;
          hitTag = c.tag ?? 'building';
        }
      }
    }
  }

  return { x, z, hitId, hitTag };
}

// Fast ray-march camera pull-in so the third-person camera NEVER clips inside walls, buildings, rocks, or terrain
export function isPointInsideSolid(
  x: number,
  y: number,
  z: number,
  pad = 0.28,
  interior: null | 'tavern_interior' | 'house_interior' = null
): boolean {
  for (const c of colliders.values()) {
    if (!c.enabled) continue;
    if ((c.interior ?? null) !== (interior ?? null)) continue;
    if (c.tag === 'fence') continue; // Thin fence rails should not pull the camera through the shoulder
    if (y < c.minY || y > c.maxY) continue;

    if (c.kind === 'circle') {
      const r = c.radius + pad;
      const dx = x - c.x;
      const dz = z - c.z;
      if (dx * dx + dz * dz < r * r) return true;
    } else {
      const dx = x - c.x;
      const dz = z - c.z;
      const cos = Math.cos(-c.rotY);
      const sin = Math.sin(-c.rotY);
      const lx = dx * cos - dz * sin;
      const lz = dx * sin + dz * cos;
      if (Math.abs(lx) < c.halfW + pad && Math.abs(lz) < c.halfD + pad) return true;
    }
  }
  return false;
}

export function resolveCameraCollision(
  pivotX: number,
  pivotY: number,
  pivotZ: number,
  camX: number,
  camY: number,
  camZ: number,
  interior: null | 'tavern_interior' | 'house_interior' = null
): { x: number; y: number; z: number } {
  const steps = 8;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const sx = pivotX + (camX - pivotX) * t;
    const sy = pivotY + (camY - pivotY) * t;
    const sz = pivotZ + (camZ - pivotZ) * t;
    if (isPointInsideSolid(sx, sy, sz, 0.32, interior)) {
      const safeT = Math.max(0.18, (i - 1) / steps);
      return {
        x: pivotX + (camX - pivotX) * safeT,
        y: pivotY + (camY - pivotY) * safeT,
        z: pivotZ + (camZ - pivotZ) * safeT,
      };
    }
  }
  return { x: camX, y: camY, z: camZ };
}

// Continuous water volume depth helper for swimming & wading
export const RIVER_HALF_WIDTH = 7.4;

export function getWaterDepthAt(x: number, z: number, groundY?: number): number {
  const rz = getRiverCenterZ(x);
  if (Math.abs(z - rz) > RIVER_HALF_WIDTH + 1.4) return 0;
  const gY = groundY !== undefined ? groundY : getTerrainHeight(x, z);
  return Math.max(0, WATER_LEVEL - gY);
}

export function classifyWaterState(depth: number, playerHeadY: number, onBridge: boolean): 'dry' | 'shallow' | 'deep' | 'underwater' {
  if (onBridge || depth < 0.22) return 'dry';
  if (playerHeadY < WATER_LEVEL - 0.12) return 'underwater';
  if (depth >= 1.05) return 'deep';
  return 'shallow';
}
