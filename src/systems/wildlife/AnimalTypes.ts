import type { AnimalCategory, AnimalSpeciesId } from '../../data/wildlife/animalDefinitions';
import type { MaterialId } from '../../data/wildlife/animalLootTables';

export type AnimalAIState =
  | 'idle'
  | 'roaming'
  | 'walking'
  | 'running'
  | 'grazing'
  | 'drinking'
  | 'sleeping'
  | 'patrolling'
  | 'detecting'
  | 'investigating'
  | 'stalking'
  | 'chasing'
  | 'attacking'
  | 'fleeing'
  | 'taking_damage'
  | 'dead';

export interface LootDropItem {
  material: MaterialId;
  qty: number;
}

export interface AnimalRuntime {
  id: string;
  speciesId: AnimalSpeciesId;
  category: AnimalCategory;
  name: string;
  packId?: string;
  habitatId: string;

  homeX: number;
  homeZ: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  speed: number;
  gaitPhase: number;

  health: number;
  maxHealth: number;
  stamina: number;
  hunger: number; // 0 (full) .. 100 (starving)

  state: AnimalAIState;
  stateTimer: number;
  decisionTimer: number;
  targetAnimalId: string | null;
  targetPlayer: boolean;
  goalX: number;
  goalZ: number;

  attackCooldown: number;
  attackWindup: number;
  attackHitApplied: boolean;
  damageFlashTimer: number;
  lastDamagedAt: number;
  deadTimer: number;
  harvested: boolean;
  rolledLoot: LootDropItem[];
  milkCooldown: number; // For cows

  // Throttling helpers
  aiAccum: number;
  alertedByPack: boolean;
}

export interface ArrowProjectile {
  id: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  damage: number;
  life: number;
}

export interface WildlifeHUDTarget {
  id: string;
  name: string;
  speciesId: AnimalSpeciesId;
  category: AnimalCategory;
  health: number;
  maxHealth: number;
  state: AnimalAIState;
  distance: number;
  screenX: number;
  screenY: number;
  harvestable: boolean;
}

export interface WildlifeSnapshot {
  target: WildlifeHUDTarget | null;
  predatorAlert: string | null;
  aliveCount: number;
  deadCount: number;
}
