import type { AnimalSpeciesId } from '../../data/wildlife/animalDefinitions';
import { ANIMAL_LOOT_TABLES } from '../../data/wildlife/animalLootTables';
import type { AnimalRuntime, LootDropItem } from './AnimalTypes';

export function rollAnimalLoot(speciesId: AnimalSpeciesId, hasForageBonus: boolean): LootDropItem[] {
  const table = ANIMAL_LOOT_TABLES[speciesId] ?? [];
  const drops: LootDropItem[] = [];
  for (const entry of table) {
    const chance = Math.min(1, entry.chance + (hasForageBonus ? 0.2 : 0));
    if (Math.random() <= chance) {
      const span = entry.max - entry.min;
      const qty = entry.min + Math.floor(Math.random() * (span + 1));
      if (qty > 0) drops.push({ material: entry.material, qty });
    }
  }
  return drops;
}

export function harvestAnimalOnce(animal: AnimalRuntime, hasForageBonus: boolean): LootDropItem[] | null {
  if (animal.state !== 'dead' || animal.harvested) return null;
  animal.harvested = true;
  if (animal.rolledLoot.length === 0) {
    animal.rolledLoot = rollAnimalLoot(animal.speciesId, hasForageBonus);
  }
  return animal.rolledLoot.map((d) => ({ ...d }));
}
