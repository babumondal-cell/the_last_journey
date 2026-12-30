import type { MaterialId } from './animalLootTables';

export interface RecipeIngredient {
  material: MaterialId;
  qty: number;
}

export interface CraftingRecipe {
  id: string;
  name: string;
  description: string;
  ingredients: RecipeIngredient[];
  outputMaterial?: { material: MaterialId; qty: number };
  unlockUpgrade?: { id: string; label: string; effect: string };
}

export const CRAFTING_RECIPES: CraftingRecipe[] = [
  {
    id: 'cook_meat',
    name: 'Cook Game Meat',
    description: 'Sear raw meat into hearty trail rations (+38 Hunger, +24 Health when eaten).',
    ingredients: [{ material: 'raw_meat', qty: 1 }],
    outputMaterial: { material: 'cooked_meat', qty: 1 },
  },
  {
    id: 'tan_cow_hide',
    name: 'Tan Cow Hide',
    description: 'Cure broad cow hide into 2 pieces of durable leather.',
    ingredients: [{ material: 'cow_hide', qty: 1 }],
    outputMaterial: { material: 'leather', qty: 2 },
  },
  {
    id: 'tan_goat_hide',
    name: 'Tan Goat Hide',
    description: 'Tan mountain goat hide into 1 piece of supple leather.',
    ingredients: [{ material: 'goat_hide', qty: 1 }],
    outputMaterial: { material: 'leather', qty: 1 },
  },
  {
    id: 'tan_deer_hide',
    name: 'Tan Deer Hide',
    description: 'Cure soft deer hide into 1 piece of supple leather.',
    ingredients: [{ material: 'deer_hide', qty: 1 }],
    outputMaterial: { material: 'leather', qty: 1 },
  },
  {
    id: 'craft_wolf_cloak',
    name: 'Wolf-Pelt Travel Cloak',
    description: 'Upgrade Elias’s cloak lining for +15% predator damage reduction.',
    ingredients: [
      { material: 'wolf_pelt', qty: 1 },
      { material: 'wool', qty: 2 },
      { material: 'leather', qty: 1 },
    ],
    unlockUpgrade: {
      id: 'wolf_cloak',
      label: 'Wolf-Pelt Cloak',
      effect: '-15% Predator Damage',
    },
  },
  {
    id: 'craft_bear_armor',
    name: 'Bear-Hide Guard Jerkin',
    description: 'Heavy reinforced hide armor granting +30% predator damage reduction.',
    ingredients: [
      { material: 'bear_hide', qty: 1 },
      { material: 'leather', qty: 2 },
      { material: 'bear_claw', qty: 1 },
    ],
    unlockUpgrade: {
      id: 'bear_armor',
      label: 'Bear-Hide Armor',
      effect: '-30% Predator Damage',
    },
  },
  {
    id: 'craft_fang_spear',
    name: 'Fang-Tipped Hunting Spear',
    description: 'Lash sharpened wolf fangs to your spear (+20 melee hunting damage).',
    ingredients: [
      { material: 'wolf_fang', qty: 2 },
      { material: 'leather', qty: 1 },
    ],
    unlockUpgrade: {
      id: 'fang_spear',
      label: 'Fang-Tipped Spear',
      effect: '48 Melee Damage',
    },
  },
  {
    id: 'craft_antler_bow',
    name: 'Antler-Limb Longbow',
    description: 'Reinforce your hunting bow with carved deer antlers (+20 arrow damage).',
    ingredients: [
      { material: 'deer_antlers', qty: 1 },
      { material: 'leather', qty: 1 },
    ],
    unlockUpgrade: {
      id: 'antler_bow',
      label: 'Antler Longbow',
      effect: '50 Bow Damage',
    },
  },
  {
    id: 'craft_wool_blanket',
    name: 'Warm Wool Blanket',
    description: 'Heavy woven blanket restoring full Health & Hunger when resting by campfires.',
    ingredients: [{ material: 'wool', qty: 3 }],
    unlockUpgrade: {
      id: 'wool_blanket',
      label: 'Warm Wool Blanket',
      effect: 'Full Campfire Recovery',
    },
  },
  {
    id: 'craft_fur_pack',
    name: 'Rabbit-Fur Satchel Lining',
    description: 'Soft padded pack straps increasing foraging bonus chance by +20%.',
    ingredients: [
      { material: 'rabbit_fur', qty: 1 },
      { material: 'leather', qty: 1 },
    ],
    unlockUpgrade: {
      id: 'fur_pack',
      label: 'Fur-Lined Satchel',
      effect: '+20% Loot Bonus',
    },
  },
];
