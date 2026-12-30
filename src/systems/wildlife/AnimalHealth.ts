import { ANIMAL_DEFINITIONS } from '../../data/wildlife/animalDefinitions';
import { ANIMAL_RESPAWN_SECONDS } from '../../data/wildlife/habitatDefinitions';
import { rollAnimalLoot } from './AnimalLoot';
import type { AnimalRuntime } from './AnimalTypes';

export function applyDamageToAnimal(animal: AnimalRuntime, amount: number, nowSec: number, fromPlayer: boolean): boolean {
  if (animal.state === 'dead') return false;
  animal.health = Math.max(0, animal.health - amount);
  animal.damageFlashTimer = 0.28;
  animal.lastDamagedAt = nowSec;

  if (animal.health <= 0) {
    animal.health = 0;
    animal.state = 'dead';
    animal.speed = 0;
    animal.deadTimer = ANIMAL_RESPAWN_SECONDS;
    animal.rolledLoot = rollAnimalLoot(animal.speciesId, false);
    animal.targetAnimalId = null;
    animal.targetPlayer = false;
    return true; // Killed
  }

  animal.state = 'taking_damage';
  animal.stateTimer = 0.36;
  if (fromPlayer) {
    if (animal.category === 'carnivore' && ANIMAL_DEFINITIONS[animal.speciesId].aggression >= 0.45) {
      animal.targetPlayer = true;
      animal.targetAnimalId = null;
    } else {
      animal.targetPlayer = true; // Used to flee away from player
    }
  }
  return false;
}

export function respawnAnimal(animal: AnimalRuntime) {
  const def = ANIMAL_DEFINITIONS[animal.speciesId];
  animal.x = animal.homeX;
  animal.z = animal.homeZ;
  animal.health = def.maxHealth;
  animal.maxHealth = def.maxHealth;
  animal.stamina = 100;
  animal.hunger = 25 + Math.random() * 25;
  animal.state = 'idle';
  animal.stateTimer = 2 + Math.random() * 3;
  animal.targetAnimalId = null;
  animal.targetPlayer = false;
  animal.attackCooldown = 0;
  animal.attackWindup = 0;
  animal.attackHitApplied = false;
  animal.damageFlashTimer = 0;
  animal.deadTimer = 0;
  animal.harvested = false;
  animal.rolledLoot = [];
  animal.alertedByPack = false;
}
