import type { AnimalSpeciesId } from './animalDefinitions';

export type MaterialId =
  | 'raw_meat'
  | 'cooked_meat'
  | 'fresh_milk'
  | 'leather'
  | 'wolf_pelt'
  | 'wolf_fang'
  | 'lion_hide'
  | 'lion_claw'
  | 'tiger_pelt'
  | 'tiger_claw'
  | 'bear_hide'
  | 'bear_claw'
  | 'goat_hide'
  | 'cow_hide'
  | 'deer_hide'
  | 'deer_antlers'
  | 'rabbit_fur'
  | 'wool';

export interface MaterialMeta {
  id: MaterialId;
  name: string;
  description: string;
  category: 'food' | 'hide' | 'trophy' | 'material';
  hungerRestore?: number;
  healthRestore?: number;
}

export const MATERIAL_META: Record<MaterialId, MaterialMeta> = {
  raw_meat: { id: 'raw_meat', name: 'Raw Meat', description: 'Fresh game meat. Cook over a fire or in Crafting for much better nourishment.', category: 'food', hungerRestore: 12, healthRestore: 4 },
  cooked_meat: { id: 'cooked_meat', name: 'Cooked Meat', description: 'Seared trail meat restoring substantial hunger and vitality.', category: 'food', hungerRestore: 38, healthRestore: 24 },
  fresh_milk: { id: 'fresh_milk', name: 'Fresh Milk', description: 'Creamy milk drawn from a calm valley cow.', category: 'food', hungerRestore: 22, healthRestore: 14 },
  leather: { id: 'leather', name: 'Tanned Leather', description: 'Supple cured leather used for upgrades, armour, and packs.', category: 'material' },
  wolf_pelt: { id: 'wolf_pelt', name: 'Wolf Pelt', description: 'Thick northern wolf fur ideal for warm travel cloaks.', category: 'hide' },
  wolf_fang: { id: 'wolf_fang', name: 'Wolf Fang', description: 'Sharp canine tooth suited for hunting spear tips.', category: 'trophy' },
  lion_hide: { id: 'lion_hide', name: 'Lion Hide', description: 'Dense golden pelt from a mountain lion.', category: 'hide' },
  lion_claw: { id: 'lion_claw', name: 'Lion Claw', description: 'Heavy hooked claw usable for weapon crafting.', category: 'trophy' },
  tiger_pelt: { id: 'tiger_pelt', name: 'Tiger Pelt', description: 'Prized striped pelt prized by skilled hunters.', category: 'hide' },
  tiger_claw: { id: 'tiger_claw', name: 'Tiger Claw', description: 'Razor-sharp claw for reinforced spear heads.', category: 'trophy' },
  bear_hide: { id: 'bear_hide', name: 'Bear Hide', description: 'Extremely tough hide offering heavy protection.', category: 'hide' },
  bear_claw: { id: 'bear_claw', name: 'Bear Claw', description: 'Thick bone claw for heavy hunting gear.', category: 'trophy' },
  goat_hide: { id: 'goat_hide', name: 'Goat Hide', description: 'Durable mountain hide that tans cleanly into leather.', category: 'hide' },
  cow_hide: { id: 'cow_hide', name: 'Cow Hide', description: 'Broad sturdy hide yielding plenty of leather.', category: 'hide' },
  deer_hide: { id: 'deer_hide', name: 'Deer Hide', description: 'Soft supple hide prized for ranger garments.', category: 'hide' },
  deer_antlers: { id: 'deer_antlers', name: 'Deer Antlers', description: 'Branching rack used for bow limbs and charms.', category: 'trophy' },
  rabbit_fur: { id: 'rabbit_fur', name: 'Rabbit Fur', description: 'Lightweight soft lining for packs and cuffs.', category: 'hide' },
  wool: { id: 'wool', name: 'Sheep Wool', description: 'Warm spun fleece ideal for cloaks and blankets.', category: 'material' },
};

export interface LootEntry {
  material: MaterialId;
  min: number;
  max: number;
  chance: number; // 0..1
}

export const ANIMAL_LOOT_TABLES: Record<AnimalSpeciesId, LootEntry[]> = {
  wolf: [
    { material: 'raw_meat', min: 2, max: 4, chance: 1 },
    { material: 'wolf_pelt', min: 1, max: 1, chance: 0.9 },
    { material: 'wolf_fang', min: 1, max: 2, chance: 0.78 },
  ],
  lion: [
    { material: 'raw_meat', min: 4, max: 6, chance: 1 },
    { material: 'lion_hide', min: 1, max: 1, chance: 0.95 },
    { material: 'lion_claw', min: 1, max: 2, chance: 0.82 },
  ],
  tiger: [
    { material: 'raw_meat', min: 4, max: 6, chance: 1 },
    { material: 'tiger_pelt', min: 1, max: 1, chance: 0.95 },
    { material: 'tiger_claw', min: 1, max: 2, chance: 0.85 },
  ],
  bear: [
    { material: 'raw_meat', min: 5, max: 8, chance: 1 },
    { material: 'bear_hide', min: 1, max: 1, chance: 1 },
    { material: 'bear_claw', min: 2, max: 2, chance: 0.9 },
  ],
  fox: [
    { material: 'raw_meat', min: 1, max: 2, chance: 0.9 },
    { material: 'rabbit_fur', min: 1, max: 1, chance: 0.7 },
  ],
  goat: [
    { material: 'raw_meat', min: 2, max: 3, chance: 1 },
    { material: 'goat_hide', min: 1, max: 1, chance: 0.95 },
  ],
  cow: [
    { material: 'raw_meat', min: 5, max: 8, chance: 1 },
    { material: 'cow_hide', min: 1, max: 1, chance: 1 },
  ],
  deer: [
    { material: 'raw_meat', min: 3, max: 5, chance: 1 },
    { material: 'deer_hide', min: 1, max: 1, chance: 0.92 },
    { material: 'deer_antlers', min: 1, max: 1, chance: 0.48 },
  ],
  rabbit: [
    { material: 'raw_meat', min: 1, max: 2, chance: 1 },
    { material: 'rabbit_fur', min: 1, max: 1, chance: 0.85 },
  ],
  sheep: [
    { material: 'raw_meat', min: 2, max: 3, chance: 1 },
    { material: 'wool', min: 1, max: 3, chance: 1 },
  ],
};
