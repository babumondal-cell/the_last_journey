import type { AnimalSpeciesId } from './animalDefinitions';

export interface HabitatZone {
  id: string;
  label: string;
  cx: number;
  cz: number;
  radius: number;
  species: AnimalSpeciesId;
  count: number;
  packId?: string;
}

// Habitat-based spawn layout mapped across THE LAST JOURNEY's real world coordinates:
// - Mountain Road (south z ~ 58..88): goats, wolf pack, lion near highland ridge
// - Ravenbrook Meadows (east/west of square, avoiding village buildings): cows, sheep, deer, rabbits
// - Dark Forest (north z ~ -30..-72): deer, fox, rabbits, wolf pack, bear, forest tiger
export const HABITAT_ZONES: HabitatZone[] = [
  // Open Grasslands around Ravenbrook Valley
  { id: 'meadow_cows', label: 'Ravenbrook Pasture', cx: -28, cz: 14, radius: 10, species: 'cow', count: 2 },
  { id: 'meadow_sheep', label: 'East Sheep Meadow', cx: 24, cz: 20, radius: 9, species: 'sheep', count: 3 },
  { id: 'meadow_rabbits', label: 'Bridge Meadow Burrows', cx: 14, cz: 56, radius: 10, species: 'rabbit', count: 3 },
  { id: 'meadow_deer', label: 'Sunlit Glade', cx: 26, cz: -24, radius: 12, species: 'deer', count: 2 },

  // Mountain Hills & Rocky Ridges (south/southwest)
  { id: 'ridge_goats', label: 'Highland Goats', cx: -38, cz: 62, radius: 12, species: 'goat', count: 3 },
  { id: 'ridge_wolves', label: 'Graypine Wolf Pack', cx: 28, cz: 72, radius: 12, species: 'wolf', count: 3, packId: 'pack_south' },
  { id: 'ridge_lion', label: 'Highland Lion Territory', cx: -46, cz: 78, radius: 10, species: 'lion', count: 1 },

  // Dark Forest & Deep Woodland
  { id: 'forest_deer', label: 'Woodland Stags', cx: -22, cz: -44, radius: 13, species: 'deer', count: 2 },
  { id: 'forest_foxes', label: 'Red Fox Den', cx: 18, cz: -40, radius: 11, species: 'fox', count: 2 },
  { id: 'forest_rabbits', label: 'Fern Thicket', cx: -18, cz: -62, radius: 10, species: 'rabbit', count: 2 },
  { id: 'forest_wolves', label: 'Northern Wolf Pack', cx: 24, cz: -62, radius: 12, species: 'wolf', count: 2, packId: 'pack_north' },
  { id: 'forest_bear', label: 'Bear Clearing', cx: -36, cz: -52, radius: 10, species: 'bear', count: 1 },
  { id: 'forest_tiger', label: 'Deepwood Tiger', cx: 38, cz: -48, radius: 11, species: 'tiger', count: 1 },
];

export const MAX_TOTAL_ANIMALS = 28;
export const ANIMAL_RESPAWN_SECONDS = 90;
