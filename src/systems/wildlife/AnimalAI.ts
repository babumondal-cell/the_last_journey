import { ANIMAL_DEFINITIONS } from '../../data/wildlife/animalDefinitions';
import { WATER_LEVEL, getRiverCenterZ, getTerrainHeight, getTerrainSlope } from '../../data/worldLayout';
import { resolvePlayerCollisions } from '../../utils/collisionWorld';
import { playerRuntime } from '../../utils/playerState';
import { respawnAnimal } from './AnimalHealth';
import { alertWolfPack, getAnimalById, hasLineOfSight, wildlifeRegistry } from './AnimalRegistry';
import { getAnimalNavigation } from './AnimalNavigation';
import type { AnimalRuntime } from './AnimalTypes';

function turnToward(curYaw: number, targetYaw: number, rate: number, dt: number): number {
  let diff = targetYaw - curYaw;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return curYaw + diff * (1 - Math.exp(-dt * rate));
}

function canSeeTarget(
  animal: AnimalRuntime,
  tx: number,
  ty: number,
  tz: number,
  maxDist: number,
  fovDeg: number,
  ignoreFov = false
): boolean {
  const dx = tx - animal.x;
  const dz = tz - animal.z;
  const d = Math.hypot(dx, dz);
  if (d > maxDist) return false;
  if (!ignoreFov && d > 3.2) {
    const fwdX = Math.sin(animal.yaw);
    const fwdZ = Math.cos(animal.yaw);
    const dot = (dx * fwdX + dz * fwdZ) / Math.max(0.001, d);
    const cosHalf = Math.cos(((fovDeg * 0.5) * Math.PI) / 180);
    if (dot < cosHalf) return false;
  }
  return hasLineOfSight(animal.x, animal.y + 0.9, animal.z, tx, ty + 1.0, tz);
}

function pickRoamGoal(a: AnimalRuntime, radius: number, preferRiver = false) {
  if (preferRiver) {
    const rz = getRiverCenterZ(a.x);
    a.goalX = a.homeX + (Math.random() - 0.5) * 14;
    a.goalZ = rz + (a.homeZ > rz ? 8.8 : -8.8);
    return;
  }
  const ang = Math.random() * Math.PI * 2;
  const dist = 3 + Math.random() * (radius - 3);
  a.goalX = a.homeX + Math.cos(ang) * dist;
  a.goalZ = a.homeZ + Math.sin(ang) * dist;
}

export function stepAnimalAI(
  animal: AnimalRuntime,
  dt: number,
  nowSec: number,
  onPredatorHitPlayer: (animal: AnimalRuntime, dmg: number) => void
) {
  const def = ANIMAL_DEFINITIONS[animal.speciesId];

  if (animal.damageFlashTimer > 0) animal.damageFlashTimer -= dt;
  if (animal.attackCooldown > 0) animal.attackCooldown -= dt;
  if (animal.milkCooldown > 0) animal.milkCooldown -= dt;

  // Handle dead corpse countdown & respawn
  if (animal.state === 'dead') {
    animal.speed = 0;
    animal.deadTimer -= dt;
    if (animal.deadTimer <= 0) {
      respawnAnimal(animal);
      animal.y = getTerrainHeight(animal.x, animal.z);
    }
    return;
  }

  animal.hunger = Math.min(100, animal.hunger + dt * (animal.category === 'carnivore' ? 0.35 : 0.25));
  animal.stateTimer -= dt;

  // Recover from hit stagger immediately into chase (aggressive) or flee (herbivore/fox)!
  if (animal.state === 'taking_damage') {
    animal.speed = Math.max(0, animal.speed - dt * 10);
    if (animal.stateTimer <= 0) {
      if (animal.category === 'herbivore' || def.aggression < 0.45) {
        animal.state = 'fleeing';
        animal.stateTimer = 5.5;
      } else {
        animal.state = 'chasing';
        animal.stateTimer = 10;
        alertWolfPack(animal.packId, animal.targetPlayer, animal.targetAnimalId);
      }
    }
    return;
  }

  const pDist = playerRuntime.inInterior
    ? 999
    : Math.hypot(playerRuntime.x - animal.x, playerRuntime.z - animal.z);
  const playerStealthScale = playerRuntime.isCrouching ? 0.56 : 1.0;
  const detectDist = def.detectionRange * playerStealthScale;
  const seesPlayer =
    !playerRuntime.inInterior &&
    canSeeTarget(animal, playerRuntime.x, playerRuntime.y, playerRuntime.z, detectDist, def.fovDeg, pDist < 5.0);

  // Herbivore threat detection (predators + approaching player)
  if (animal.category === 'herbivore') {
    let threatX = 0;
    let threatZ = 0;
    let threatened = false;

    for (const other of wildlifeRegistry.animals) {
      if (other.state === 'dead' || other.category !== 'carnivore') continue;
      const od = Math.hypot(other.x - animal.x, other.z - animal.z);
      if (od < def.detectionRange * 0.92 && hasLineOfSight(animal.x, animal.y + 0.8, animal.z, other.x, other.y + 0.8, other.z)) {
        threatX = other.x;
        threatZ = other.z;
        threatened = true;
        break;
      }
    }
    if (!threatened && seesPlayer && pDist < (animal.speciesId === 'cow' ? 4.5 : detectDist * 0.85)) {
      threatX = playerRuntime.x;
      threatZ = playerRuntime.z;
      threatened = true;
    }

    if (threatened) {
      const ang = Math.atan2(animal.x - threatX, animal.z - threatZ);
      animal.goalX = animal.x + Math.sin(ang) * 18;
      animal.goalZ = animal.z + Math.cos(ang) * 18;
      animal.state = 'fleeing';
      animal.stateTimer = Math.max(animal.stateTimer, 3.2);
    } else if (animal.state === 'fleeing' && animal.stateTimer <= 0) {
      animal.state = 'idle';
      animal.stateTimer = 2.5 + Math.random() * 2;
    } else if (animal.stateTimer <= 0) {
      const roll = Math.random();
      if (roll < 0.4) {
        animal.state = 'grazing';
        animal.stateTimer = 4 + Math.random() * 5;
        animal.hunger = Math.max(0, animal.hunger - 22);
      } else if (roll < 0.56) {
        animal.state = 'sleeping';
        animal.stateTimer = 5 + Math.random() * 6;
      } else if (roll < 0.68 && Math.abs(animal.homeZ - getRiverCenterZ(animal.homeX)) < 32) {
        animal.state = 'drinking';
        pickRoamGoal(animal, def.territoryRadius, true);
        animal.stateTimer = 8;
      } else {
        animal.state = 'roaming';
        pickRoamGoal(animal, def.territoryRadius);
        animal.stateTimer = 5 + Math.random() * 4;
      }
    }
  } else {
    // Carnivore AI: patrol territory, hunt nearby prey, stalk (lion/tiger), coordinate wolf packs, attack player!
    const isShyFox = def.aggression < 0.35;
    if (isShyFox && seesPlayer && pDist < detectDist * 0.72) {
      const ang = Math.atan2(animal.x - playerRuntime.x, animal.z - playerRuntime.z);
      animal.goalX = animal.x + Math.sin(ang) * 16;
      animal.goalZ = animal.z + Math.cos(ang) * 16;
      animal.state = 'fleeing';
      animal.stateTimer = 3.5;
    } else if (animal.targetPlayer && (pDist > def.territoryRadius * 1.45 || playerRuntime.inInterior)) {
      animal.targetPlayer = false;
      animal.alertedByPack = false;
      animal.state = 'patrolling';
      pickRoamGoal(animal, def.territoryRadius);
      animal.stateTimer = 5;
    } else if (!isShyFox && !animal.targetPlayer && seesPlayer && (pDist < detectDist * 0.78 || animal.hunger > 45)) {
      animal.targetPlayer = true;
      animal.targetAnimalId = null;
      animal.state = def.ambushStalker && pDist > 7.5 ? 'stalking' : 'chasing';
      animal.stateTimer = 10;
      alertWolfPack(animal.packId, true, null);
    } else if (!animal.targetPlayer) {
      // Search for prey herbivores inside territory
      let prey = getAnimalById(animal.targetAnimalId);
      if (!prey || prey.state === 'dead') {
        animal.targetAnimalId = null;
        prey = undefined;
        if (animal.hunger > 30) {
          let bestD = def.detectionRange;
          for (const other of wildlifeRegistry.animals) {
            if (other.state === 'dead' || !def.preySpecies.includes(other.speciesId)) continue;
            const d = Math.hypot(other.x - animal.x, other.z - animal.z);
            if (d < bestD && hasLineOfSight(animal.x, animal.y + 0.8, animal.z, other.x, other.y + 0.8, other.z)) {
              bestD = d;
              prey = other;
            }
          }
          if (prey) {
            animal.targetAnimalId = prey.id;
            animal.state = def.ambushStalker && bestD > 8 ? 'stalking' : 'chasing';
            animal.stateTimer = 9;
            alertWolfPack(animal.packId, false, prey.id);
          }
        }
      }
      if (!prey && animal.stateTimer <= 0 && animal.state !== 'fleeing') {
        const roll = Math.random();
        if (roll < 0.28) {
          animal.state = 'sleeping';
          animal.stateTimer = 5 + Math.random() * 6;
        } else if (roll < 0.5) {
          animal.state = 'idle';
          animal.stateTimer = 2.5 + Math.random() * 3.5;
        } else {
          animal.state = 'patrolling';
          pickRoamGoal(animal, def.territoryRadius);
          animal.stateTimer = 6 + Math.random() * 5;
        }
      }
    }

    // Active chase/stalk/attack resolution against player or prey
    if (animal.targetPlayer && !isShyFox) {
      animal.goalX = playerRuntime.x;
      animal.goalZ = playerRuntime.z;
      if (pDist <= def.attackRange) {
        if (animal.state !== 'attacking' && animal.attackCooldown <= 0) {
          animal.state = 'attacking';
          animal.attackWindup = 0.42;
          animal.attackHitApplied = false;
          animal.stateTimer = 0.65;
        }
      } else if (animal.state === 'stalking' && pDist < 8.5) {
        animal.state = 'chasing';
      } else if (animal.state !== 'attacking') {
        animal.state = def.ambushStalker && pDist > 9.5 ? 'stalking' : 'chasing';
      }
    } else if (animal.targetAnimalId) {
      const prey = getAnimalById(animal.targetAnimalId);
      if (prey && prey.state !== 'dead') {
        const d = Math.hypot(prey.x - animal.x, prey.z - animal.z);
        animal.goalX = prey.x;
        animal.goalZ = prey.z;
        if (d <= def.attackRange) {
          if (animal.state !== 'attacking' && animal.attackCooldown <= 0) {
            animal.state = 'attacking';
            animal.attackWindup = 0.4;
            animal.attackHitApplied = false;
            animal.stateTimer = 0.6;
          }
        } else if (animal.state !== 'attacking') {
          animal.state = def.ambushStalker && d > 8.5 ? 'stalking' : 'chasing';
        }
      } else {
        animal.targetAnimalId = null;
        animal.state = 'patrolling';
        pickRoamGoal(animal, def.territoryRadius);
        animal.stateTimer = 4;
      }
    }
  }

  // Attack windup & single-hit delivery window
  if (animal.state === 'attacking') {
    animal.speed = 0;
    animal.yaw = turnToward(animal.yaw, Math.atan2(animal.goalX - animal.x, animal.goalZ - animal.z), 10, dt);
    animal.attackWindup -= dt;
    if (!animal.attackHitApplied && animal.attackWindup <= 0.14) {
      animal.attackHitApplied = true;
      animal.attackCooldown = def.attackCooldown;
      if (animal.targetPlayer) {
        const dp = Math.hypot(playerRuntime.x - animal.x, playerRuntime.z - animal.z);
        if (dp <= def.attackRange + 0.65 && !playerRuntime.inInterior) {
          onPredatorHitPlayer(animal, def.attackDamage);
        }
      } else if (animal.targetAnimalId) {
        const prey = getAnimalById(animal.targetAnimalId);
        if (prey && prey.state !== 'dead' && Math.hypot(prey.x - animal.x, prey.z - animal.z) <= def.attackRange + 0.6) {
          prey.health = Math.max(0, prey.health - def.attackDamage);
          prey.damageFlashTimer = 0.25;
          prey.lastDamagedAt = nowSec;
          if (prey.health <= 0) {
            prey.state = 'dead';
            prey.speed = 0;
            prey.deadTimer = 90;
            animal.hunger = Math.max(0, animal.hunger - 55);
            animal.targetAnimalId = null;
          } else {
            prey.state = 'fleeing';
            prey.stateTimer = 5;
          }
        }
      }
    }
    if (animal.stateTimer <= 0) {
      animal.state = animal.targetPlayer || animal.targetAnimalId ? 'chasing' : 'idle';
      animal.stateTimer = 1.5;
    }
    return;
  }

  // Locomotion speed & terrain-hugging steering
  let wantSpeed = 0;
  if (animal.state === 'fleeing' || animal.state === 'chasing' || animal.state === 'running') {
    wantSpeed = def.runSpeed;
  } else if (animal.state === 'stalking') {
    wantSpeed = def.walkSpeed * 0.72;
  } else if (animal.state === 'roaming' || animal.state === 'patrolling' || animal.state === 'walking' || animal.state === 'drinking') {
    wantSpeed = def.walkSpeed;
  }

  const dx = animal.goalX - animal.x;
  const dz = animal.goalZ - animal.z;
  const distGoal = Math.hypot(dx, dz);
  if (distGoal < 1.2 && (animal.state === 'roaming' || animal.state === 'patrolling' || animal.state === 'drinking')) {
    wantSpeed = 0;
    if (animal.state === 'drinking') animal.stateTimer = 3.5;
    else animal.state = 'idle';
  }

  animal.speed += (wantSpeed - animal.speed) * (1 - Math.exp(-dt * (wantSpeed < animal.speed ? 6.5 : 4.8)));
  if (animal.speed > 0.12) {
    const navigation = getAnimalNavigation(animal, dt);
    if (navigation.giveUpGoal && !animal.targetPlayer && !animal.targetAnimalId) {
      pickRoamGoal(animal, def.territoryRadius);
    }
    const targetSpeed = wantSpeed * navigation.speedScale;
    animal.speed = Math.min(animal.speed, Math.max(0.08, targetSpeed + 0.15));
    animal.yaw = turnToward(animal.yaw, navigation.yaw, navigation.turnRate, dt);

    let nx = animal.x + Math.sin(animal.yaw) * animal.speed * dt;
    let nz = animal.z + Math.cos(animal.yaw) * animal.speed * dt;

    // Gentle inter-animal separation so packs & herds glide smoothly around each other
    for (const other of wildlifeRegistry.animals) {
      if (other.id === animal.id || other.state === 'dead') continue;
      if (animal.targetAnimalId && other.id === animal.targetAnimalId) continue;
      const sx = nx - other.x;
      const sz = nz - other.z;
      const minSep = def.colliderRadius + ANIMAL_DEFINITIONS[other.speciesId].colliderRadius + 0.18;
      const sdSq = sx * sx + sz * sz;
      if (sdSq > 0.0001 && sdSq < minSep * minSep) {
        const sd = Math.sqrt(sdSq);
        const push = (minSep - sd) * 0.32;
        nx += (sx / sd) * push;
        nz += (sz / sd) * push;
      }
    }

    // Keep wildlife inside valley bounds, off deep riverbeds & sheer cliffs
    const rad = Math.hypot(nx, nz);
    if (rad > 94) {
      nx *= 94 / rad;
      nz *= 94 / rad;
    }
    const nextY = getTerrainHeight(nx, nz);
    if (nextY < WATER_LEVEL - 0.15 || getTerrainSlope(nx, nz) > 0.85) {
      animal.yaw += (animal.id.charCodeAt(0) % 2 ? 1 : -1) * 0.72;
      if (!animal.targetPlayer && !animal.targetAnimalId && (animal.state === 'roaming' || animal.state === 'patrolling')) {
        pickRoamGoal(animal, def.territoryRadius);
      }
      animal.speed *= 0.35;
    } else {
      const col = resolvePlayerCollisions(nx, nz, animal.y, def.colliderRadius, def.height, null);
      animal.x = col.x;
      animal.z = col.z;
      animal.y = getTerrainHeight(animal.x, animal.z);
    }
    animal.gaitPhase += animal.speed * dt * (animal.speed > def.walkSpeed * 1.3 ? 3.2 : 2.8);
  }
}
