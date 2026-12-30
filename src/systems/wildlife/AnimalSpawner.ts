import { ANIMAL_DEFINITIONS } from '../../data/wildlife/animalDefinitions';
import { HABITAT_ZONES, MAX_TOTAL_ANIMALS } from '../../data/wildlife/habitatDefinitions';
import {
  LANDMARKS,
  WATER_LEVEL,
  getRiverCenterZ,
  getRoadFactor,
  getTerrainHeight,
  getTerrainSlope,
  getVillageCobbleFactor,
} from '../../data/worldLayout';
import { isPointInsideSolid } from '../../utils/collisionWorld';
import type { AnimalRuntime } from './AnimalTypes';

function seededRng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function isValidAnimalSpawn(x: number, z: number, existing: AnimalRuntime[]): boolean {
  if (Math.hypot(x, z) > 90) return false;
  if (getVillageCobbleFactor(x, z) > 0.08) return false;
  if (getRoadFactor(x, z) > 0.25) return false;
  if (Math.abs(z - getRiverCenterZ(x)) < 8.5) return false;
  if (Math.hypot(x - 0, z - 6) < 22) return false; // Ravenbrook square clearance
  if (Math.hypot(x - 42, z + 8) < 12) return false; // Family House yard clearance
  if (Math.hypot(x - 0, z + 90) < 16) return false; // Ruins sanctuary clearance
  if (Math.hypot(x - LANDMARKS.spawn.x, z - LANDMARKS.spawn.z) < 8.5) return false;
  if (getTerrainSlope(x, z) > 0.62) return false;
  const y = getTerrainHeight(x, z);
  if (y < WATER_LEVEL + 0.35) return false;
  if (isPointInsideSolid(x, y + 0.8, z, 1.0, null)) return false;
  for (const a of existing) {
    if (Math.hypot(a.x - x, a.z - z) < 3.6) return false;
  }
  return true;
}

export function spawnInitialWildlife(): AnimalRuntime[] {
  const rng = seededRng(20261230);
  const animals: AnimalRuntime[] = [];
  let seq = 1;

  for (const hab of HABITAT_ZONES) {
    const def = ANIMAL_DEFINITIONS[hab.species];
    let spawnedHere = 0;
    let tries = 0;
    while (spawnedHere < hab.count && animals.length < MAX_TOTAL_ANIMALS && tries < 60) {
      tries++;
      const angle = rng() * Math.PI * 2;
      const dist = Math.sqrt(rng()) * hab.radius;
      const x = hab.cx + Math.cos(angle) * dist;
      const z = hab.cz + Math.sin(angle) * dist;
      if (!isValidAnimalSpawn(x, z, animals)) continue;
      const y = getTerrainHeight(x, z);

      animals.push({
        id: `${hab.species}_${seq++}`,
        speciesId: hab.species,
        category: def.category,
        name: def.name,
        packId: hab.packId,
        habitatId: hab.id,
        homeX: x,
        homeZ: z,
        x,
        y,
        z,
        yaw: rng() * Math.PI * 2,
        speed: 0,
        gaitPhase: rng() * Math.PI * 2,
        health: def.maxHealth,
        maxHealth: def.maxHealth,
        stamina: 100,
        hunger: 20 + rng() * 30,
        state:
          def.category === 'carnivore'
            ? spawnedHere % 2 === 0
              ? 'patrolling'
              : 'idle'
            : spawnedHere % 2 === 0
              ? 'grazing'
              : 'idle',
        stateTimer: 2.5 + rng() * 5.0,
        decisionTimer: 0.4 + rng() * 0.8,
        targetAnimalId: null,
        targetPlayer: false,
        goalX: x,
        goalZ: z,
        attackCooldown: 0,
        attackWindup: 0,
        attackHitApplied: false,
        damageFlashTimer: 0,
        lastDamagedAt: -999,
        deadTimer: 0,
        harvested: false,
        rolledLoot: [],
        milkCooldown: 0,
        aiAccum: rng() * 0.1,
        alertedByPack: false,
      });
      spawnedHere++;
    }
  }

  return animals;
}
