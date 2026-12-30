import assert from 'node:assert/strict';
import { ALL_SPECIES_IDS, ANIMAL_DEFINITIONS } from '../src/data/wildlife/animalDefinitions';
import { ANIMAL_LOOT_TABLES, MATERIAL_META } from '../src/data/wildlife/animalLootTables';
import { CRAFTING_RECIPES } from '../src/data/wildlife/craftingRecipes';
import { getWaterDepthAt, isPointInsideSolid } from '../src/utils/collisionWorld';
import { getTerrainHeight } from '../src/data/worldLayout';
import { spawnInitialWildlife } from '../src/systems/wildlife/AnimalSpawner';
import { wildlifeRegistry, alertWolfPack } from '../src/systems/wildlife/AnimalRegistry';
import { applyDamageToAnimal } from '../src/systems/wildlife/AnimalHealth';
import { harvestAnimalOnce, rollAnimalLoot } from '../src/systems/wildlife/AnimalLoot';
import { useGameStore } from '../src/store/useGameStore';

// 1. Spawn all 10 species on dry valid terrain
const animals = spawnInitialWildlife();
wildlifeRegistry.animals = animals;
assert.ok(animals.length >= 16 && animals.length <= 28, `Expected 16..28 spawned animals, got ${animals.length}`);

const presentSpecies = new Set(animals.map((a) => a.speciesId));
const missing = ALL_SPECIES_IDS.filter((s) => !presentSpecies.has(s));
assert.equal(missing.length, 0, `Missing spawned species: ${missing.join(', ')}`);

for (const a of animals) {
  const depth = getWaterDepthAt(a.x, a.z);
  assert.ok(depth <= 0.15, `${a.id} spawned in water (depth=${depth.toFixed(2)})`);
  const inside = isPointInsideSolid(a.x, a.y + 0.5, a.z, 0.3, null);
  assert.equal(inside, false, `${a.id} spawned inside solid obstacle!`);
  assert.ok(Math.abs(a.y - getTerrainHeight(a.x, a.z)) < 0.05, `${a.id} floating/sunken!`);
  assert.equal(a.health, ANIMAL_DEFINITIONS[a.speciesId].maxHealth);
}

// 2. Minimum inter-animal spacing check (allowing pack cohesion slightly looser)
for (let i = 0; i < animals.length; i++) {
  for (let j = i + 1; j < animals.length; j++) {
    const d = Math.hypot(animals[i].x - animals[j].x, animals[i].z - animals[j].z);
    assert.ok(d >= 2.5, `Animals too close: ${animals[i].id} & ${animals[j].id} d=${d.toFixed(2)}`);
  }
}

// 3. Verify all loot tables reference valid material IDs & roll clean drops
for (const sp of ALL_SPECIES_IDS) {
  const tbl = ANIMAL_LOOT_TABLES[sp];
  assert.ok(tbl.length >= 2, `${sp} loot table too short`);
  for (const e of tbl) assert.ok(MATERIAL_META[e.material], `Invalid material ${e.material}`);
  const drops = rollAnimalLoot(sp, true);
  assert.ok(drops.length >= 1, `${sp} failed to drop guaranteed loot with forage bonus`);
}

// 4. Wolf pack alert coordination
const wolves = animals.filter((a) => a.speciesId === 'wolf');
assert.ok(wolves.length >= 2, 'Expected wolf pack of >=2');
alertWolfPack(wolves[0].packId, true, null);
const packmates = animals.filter((a) => a.packId && a.packId === wolves[0].packId);
for (const w of packmates) {
  assert.equal(w.targetPlayer, true, `${w.id} did not join wolf pack alert`);
  assert.equal(w.state, 'chasing', `${w.id} did not switch to chasing`);
}

// 5. Combat damage, death, single-harvest guard
const target = animals.find((a) => a.speciesId === 'deer')!;
const killed1 = applyDamageToAnimal(target, 30, 10, true);
assert.equal(killed1, false);
assert.equal(target.health, 50);
const killed2 = applyDamageToAnimal(target, 60, 11, true);
assert.equal(killed2, true);
assert.equal(target.state, 'dead');
assert.equal(target.health, 0);

const firstHarvest = harvestAnimalOnce(target, false);
assert.ok(firstHarvest && firstHarvest.length >= 1, 'Expected valid harvest loot');
const secondHarvest = harvestAnimalOnce(target, false);
assert.equal(secondHarvest, null, 'Double-harvest guard FAILED!');

// 6. Store crafting, food eating, armor damage, death & respawn
const st = useGameStore.getState();
st.resetGame();
st.addMaterials([
  { material: 'raw_meat', qty: 3 },
  { material: 'cow_hide', qty: 1 },
  { material: 'wolf_pelt', qty: 1 },
  { material: 'wool', qty: 3 },
  { material: 'bear_hide', qty: 1 },
  { material: 'bear_claw', qty: 1 },
  { material: 'wolf_fang', qty: 2 },
  { material: 'deer_antlers', qty: 1 },
]);
assert.equal(st.craftRecipe('cook_meat'), true);
assert.equal(st.craftRecipe('tan_cow_hide'), true);
assert.equal(st.craftRecipe('craft_wolf_cloak'), true);
assert.equal(st.craftRecipe('craft_bear_armor'), true);
assert.equal(useGameStore.getState().upgrades.includes('wolf_cloak'), true);
assert.equal(useGameStore.getState().upgrades.includes('bear_armor'), true);
// Cannot re-craft unique upgrade
assert.equal(st.craftRecipe('craft_wolf_cloak'), false);

// Eating cooked meat restores hunger & health
useGameStore.getState().drainHunger(50);
const hBefore = useGameStore.getState().hunger;
useGameStore.getState().consumeFood('cooked_meat');
assert.ok(useGameStore.getState().hunger > hBefore, 'Eating cooked meat did not restore hunger');

// Predator lethal damage -> playerDead -> respawnPlayer restores health/hunger
useGameStore.getState().damageHealthFromPredator(200, 'Grizzly Bear');
assert.equal(useGameStore.getState().playerDead, true);
assert.equal(useGameStore.getState().health, 0);
useGameStore.getState().respawnPlayer();
assert.equal(useGameStore.getState().playerDead, false);
assert.equal(useGameStore.getState().health, 100);

// 7. All 10 crafting recipes checked
assert.equal(CRAFTING_RECIPES.length, 10);

console.log(
  `ALL_WILDLIFE_TESTS_PASSED | spawned=${animals.length} | species=${presentSpecies.size}/10 | wolves=${wolves.length} | recipes=${CRAFTING_RECIPES.length}`
);
