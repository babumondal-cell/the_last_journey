import assert from 'node:assert/strict';
import { ALL_SPECIES_IDS, ANIMAL_DEFINITIONS } from '../src/data/wildlife/animalDefinitions';
import { registerCircleCollider, removeCollider } from '../src/utils/collisionWorld';
import type { AnimalRuntime } from '../src/systems/wildlife/AnimalTypes';
import { wildlifeRegistry } from '../src/systems/wildlife/AnimalRegistry';
import { getAnimalNavigation } from '../src/systems/wildlife/AnimalNavigation';

registerCircleCollider('nav_test_tree', 0, 2, 0.9, -5, 5, null, 'tree');
try {
  for (const speciesId of ALL_SPECIES_IDS) {
    const animal: AnimalRuntime = {
      id: `navigation-${speciesId}`, speciesId, category: ANIMAL_DEFINITIONS[speciesId].category,
      name: speciesId, habitatId: 'test', homeX: 0, homeZ: 0, x: 0, y: 0, z: 0,
      yaw: 0, speed: 2, gaitPhase: 0, health: 10, maxHealth: 10, stamina: 10, hunger: 0,
      state: 'chasing', stateTimer: 10, decisionTimer: 0, targetAnimalId: null,
      targetPlayer: false, goalX: 0, goalZ: 10, attackCooldown: 0, attackWindup: 0,
      attackHitApplied: false, damageFlashTimer: 0, lastDamagedAt: 0, deadTimer: 0,
      harvested: false, rolledLoot: [], milkCooldown: 0, aiAccum: 0, alertedByPack: false,
    };
    wildlifeRegistry.animals = [animal];
    const originalGoal = { x: animal.goalX, z: animal.goalZ };
    const steering = getAnimalNavigation(animal, 1 / 60);
    assert.ok(Math.abs(steering.yaw) > 0.25, `${speciesId} did not steer around the tree`);
    assert.ok(steering.speedScale > 0 && steering.speedScale <= 1, `${speciesId} got invalid avoidance speed`);
    assert.deepEqual({ x: animal.goalX, z: animal.goalZ }, originalGoal, `${speciesId} abandoned its target`);
  }
} finally {
  wildlifeRegistry.animals = [];
  removeCollider('nav_test_tree');
}

console.log(`ANIMAL_NAVIGATION_PASSED | species=${ALL_SPECIES_IDS.length}/10 | obstacle=tree`);
