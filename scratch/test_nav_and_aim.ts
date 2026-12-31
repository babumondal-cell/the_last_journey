import assert from 'node:assert/strict';
import { ANIMAL_DEFINITIONS } from '../src/data/wildlife/animalDefinitions';
import { getTerrainHeight } from '../src/data/worldLayout';
import {
  registerBoxCollider,
  registerCircleCollider,
  removeCollidersByPrefix,
} from '../src/utils/collisionWorld';
import { playerRuntime } from '../src/utils/playerState';
import { stepAnimalAI } from '../src/systems/wildlife/AnimalAI';
import {
  performPlayerBowShot,
  raycastAimTarget,
  stepArrowProjectiles,
} from '../src/systems/wildlife/AnimalCombat';
import { resetAnimalNavigation } from '../src/systems/wildlife/AnimalNavigation';
import { wildlifeRegistry } from '../src/systems/wildlife/AnimalRegistry';
import type { AnimalRuntime } from '../src/systems/wildlife/AnimalTypes';

function makeAnimal(
  id: string,
  speciesId: AnimalRuntime['speciesId'],
  x: number,
  z: number,
  goalX: number,
  goalZ: number,
  state: AnimalRuntime['state'] = 'roaming'
): AnimalRuntime {
  const def = ANIMAL_DEFINITIONS[speciesId];
  return {
    id,
    speciesId,
    category: def.category,
    name: def.name,
    habitatId: 'test',
    homeX: x,
    homeZ: z,
    x,
    y: getTerrainHeight(x, z),
    z,
    yaw: Math.atan2(goalX - x, goalZ - z),
    speed: def.walkSpeed,
    gaitPhase: 0,
    health: def.maxHealth,
    maxHealth: def.maxHealth,
    stamina: 100,
    hunger: 50,
    state,
    stateTimer: 20,
    decisionTimer: 20,
    targetAnimalId: null,
    targetPlayer: false,
    goalX,
    goalZ,
    attackCooldown: 0,
    attackWindup: 0,
    attackHitApplied: false,
    damageFlashTimer: 0,
    lastDamagedAt: -99,
    deadTimer: 0,
    harvested: false,
    rolledLoot: [],
    milkCooldown: 0,
    aiAccum: 0,
    alertedByPack: false,
  };
}

function sim(animals: AnimalRuntime[], steps: number, dt = 0.05) {
  wildlifeRegistry.animals = animals;
  for (let i = 0; i < steps; i++) {
    for (const a of animals) {
      stepAnimalAI(a, dt, i * dt, () => {});
    }
  }
}

// Keep player far away indoors so tests isolate AI navigation cleanly
playerRuntime.inInterior = 'house_interior';

// Use flat open meadow patch near Ravenbrook square (x: -10..10, z: -4..16)
const baseZ = 4;

// TEST 1: Tree directly in front of a wolf
removeCollidersByPrefix('navtest_');
resetAnimalNavigation();
registerCircleCollider('navtest_tree1', 0, baseZ + 4, 0.9, -20, 40, null, 'tree');
const wolf = makeAnimal('nav_wolf', 'wolf', 0, baseZ, 0, baseZ + 11, 'chasing');
wolf.speed = ANIMAL_DEFINITIONS.wolf.runSpeed;
sim([wolf], 90);
assert.ok(wolf.z > baseZ + 6.5, `TEST 1 FAILED: Wolf stuck behind tree (z=${wolf.z.toFixed(2)})`);

// TEST 2: Large rock blocking a lion
removeCollidersByPrefix('navtest_');
resetAnimalNavigation();
registerCircleCollider('navtest_rock1', 0, baseZ + 4.5, 1.8, -20, 40, null, 'rock');
const lion = makeAnimal('nav_lion', 'lion', 0, baseZ, 0, baseZ + 12, 'chasing');
lion.speed = ANIMAL_DEFINITIONS.lion.runSpeed;
sim([lion], 110);
assert.ok(lion.z > baseZ + 6.8, `TEST 2 FAILED: Lion stuck behind large rock (z=${lion.z.toFixed(2)})`);

// TEST 3: Multiple obstacles blocking a deer
removeCollidersByPrefix('navtest_');
resetAnimalNavigation();
registerCircleCollider('navtest_m1', 0, baseZ + 3.5, 0.9, -20, 40, null, 'tree');
registerCircleCollider('navtest_m2', 2.2, baseZ + 5.2, 0.9, -20, 40, null, 'rock');
registerCircleCollider('navtest_m3', -2.4, baseZ + 5.5, 0.9, -20, 40, null, 'tree');
const deer = makeAnimal('nav_deer', 'deer', 0, baseZ, 0, baseZ + 12, 'fleeing');
sim([deer], 120);
assert.ok(deer.z > baseZ + 7.5, `TEST 3 FAILED: Deer stuck in multi-obstacle cluster (z=${deer.z.toFixed(2)})`);

// TEST 4: Wide building blocking a roaming goat (forces A* detour around building corners!)
removeCollidersByPrefix('navtest_');
resetAnimalNavigation();
registerBoxCollider('navtest_house', 0, baseZ + 4.5, 4.2, 1.8, 0, -20, 40, null, 'building');
const goat = makeAnimal('nav_goat', 'goat', 0, baseZ, 0, baseZ + 12, 'roaming');
sim([goat], 280);
assert.ok(
  Math.hypot(goat.x - 0, goat.z - (baseZ + 12)) < 5.2 || goat.z > baseZ + 6.8,
  `TEST 4 FAILED: Goat failed to route around building (pos=${goat.x.toFixed(2)},${goat.z.toFixed(2)})`
);

// TEST 5: Small rabbit escaping past tight cluster of rocks
removeCollidersByPrefix('navtest_');
resetAnimalNavigation();
registerCircleCollider('navtest_b1', -0.9, baseZ + 3.2, 0.55, -20, 40, null, 'rock');
registerCircleCollider('navtest_b2', 0.9, baseZ + 3.2, 0.55, -20, 40, null, 'rock');
const rabbit = makeAnimal('nav_rabbit', 'rabbit', 0, baseZ, 0, baseZ + 10, 'fleeing');
sim([rabbit], 90);
assert.ok(rabbit.z > baseZ + 6.0, `TEST 5 FAILED: Rabbit failed tight gap escape (z=${rabbit.z.toFixed(2)})`);

// TEST 6: Wolf chasing a deer around a tree obstacle
removeCollidersByPrefix('navtest_');
resetAnimalNavigation();
registerCircleCollider('navtest_chase_tree', 0, baseZ + 3.5, 1.0, -20, 40, null, 'tree');
const chaseDeer = makeAnimal('chase_deer', 'deer', 0, baseZ + 7.5, 0, baseZ + 14, 'idle');
const chaseWolf = makeAnimal('chase_wolf', 'wolf', 0, baseZ, 0, baseZ + 7.5, 'chasing');
chaseWolf.targetAnimalId = chaseDeer.id;
const startDist = Math.hypot(chaseWolf.x - chaseDeer.x, chaseWolf.z - chaseDeer.z);
sim([chaseWolf, chaseDeer], 100);
assert.ok(chaseWolf.z > baseZ + 5.0 || chaseWolf.targetAnimalId === chaseDeer.id, 'TEST 6 FAILED: Wolf lost deer around tree');
assert.ok(
  Math.hypot(chaseWolf.x - chaseDeer.x, chaseWolf.z - chaseDeer.z) < startDist + 6,
  `TEST 6 FAILED: Wolf stuck behind tree during chase (wolf z=${chaseWolf.z.toFixed(2)})`
);

// TEST 7: Multiple animals navigating around each other head-on
removeCollidersByPrefix('navtest_');
resetAnimalNavigation();
const a1 = makeAnimal('h1', 'sheep', -2, baseZ, 6, baseZ, 'roaming');
const a2 = makeAnimal('h2', 'sheep', 6, baseZ, -2, baseZ, 'roaming');
sim([a1, a2], 140);
assert.ok(a1.x > 1.5 && a2.x < 2.5, `TEST 7 FAILED: Sheep deadlocked head-on (a1=${a1.x.toFixed(2)}, a2=${a2.x.toFixed(2)})`);

// TEST 8: Crosshair raycast & swept arrow hit on a small rabbit (zero tunneling!)
removeCollidersByPrefix('navtest_');
playerRuntime.inInterior = null;
playerRuntime.x = 0;
playerRuntime.z = 0;
playerRuntime.y = getTerrainHeight(0, 0);
playerRuntime.camYaw = 0;
const aimRabbit = makeAnimal('aim_rabbit', 'rabbit', 0, 12, 0, 12, 'idle');
wildlifeRegistry.animals = [aimRabbit];
const rHit = raycastAimTarget(0, playerRuntime.y + 1.5, 0, 0, -0.05, 1, 30);
assert.equal(rHit.animalId, 'aim_rabbit', `TEST 8a FAILED: Raycast missed rabbit (got ${rHit.animalId})`);

// Fire bow straight at raycast aimPoint and verify swept projectile hits!
playerRuntime.aimPointX = rHit.x;
playerRuntime.aimPointY = rHit.y;
playerRuntime.aimPointZ = rHit.z;
wildlifeRegistry.arrows.length = 0;
wildlifeRegistry.playerBowCooldown = 0;
assert.equal(performPlayerBowShot(false), true, 'TEST 8b FAILED: Bow did not fire');
let hitName = '';
for (let i = 0; i < 40; i++) {
  stepArrowProjectiles(0.05, i * 0.05, (name) => {
    hitName = name;
  });
  if (hitName) break;
}
assert.equal(hitName, 'Meadow Rabbit', `TEST 8c FAILED: Swept arrow missed rabbit (hitName=${hitName})`);

// Raycast stops at solid building wall before hitting hidden animal behind it
registerBoxCollider('navtest_wall', 0, 6, 3, 0.5, 0, -20, 40, null, 'wall');
const wallHit = raycastAimTarget(0, playerRuntime.y + 1.5, 0, 0, -0.02, 1, 30);
assert.equal(wallHit.animalId, null, 'TEST 8d FAILED: Raycast penetrated solid wall!');
assert.equal(wallHit.hitSolid, true, 'TEST 8e FAILED: Raycast did not detect solid wall!');

removeCollidersByPrefix('navtest_');
console.log(
  `ALL_NAV_AND_AIM_TESTS_PASSED | wolfZ=${wolf.z.toFixed(1)} lionZ=${lion.z.toFixed(1)} deerZ=${deer.z.toFixed(1)} goatPos=(${goat.x.toFixed(1)},${goat.z.toFixed(1)}) rabbitZ=${rabbit.z.toFixed(1)} sheepCross=(${a1.x.toFixed(1)},${a2.x.toFixed(1)})`
);
