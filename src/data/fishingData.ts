import { getRiverCenterZ, getTerrainHeight } from './worldLayout';

export type FishRarity = 'common' | 'uncommon' | 'rare';

export interface FishSpecies {
  id: string;
  name: string;
  rarity: FishRarity;
  weightMin: number;
  weightMax: number;
  color: string;
  description: string;
}

export const FISH_SPECIES: FishSpecies[] = [
  {
    id: 'river_minnow',
    name: 'River Minnow',
    rarity: 'common',
    weightMin: 0.15,
    weightMax: 0.38,
    color: '#9fb09e',
    description: 'Small silver darting fish schooling near mossy pebbles.',
  },
  {
    id: 'silver_dace',
    name: 'Silver Dace',
    rarity: 'common',
    weightMin: 0.25,
    weightMax: 0.68,
    color: '#c2cdd4',
    description: 'Bright cold-water swimmer favored by valley travelers.',
  },
  {
    id: 'ravenbrook_perch',
    name: 'Ravenbrook Perch',
    rarity: 'common',
    weightMin: 0.42,
    weightMax: 1.25,
    color: '#8f9658',
    description: 'Bronze-striped perch caught along quiet river bends.',
  },
  {
    id: 'gilded_trout',
    name: 'Gilded Trout',
    rarity: 'uncommon',
    weightMin: 0.95,
    weightMax: 2.75,
    color: '#cfa85c',
    description: 'Amber-speckled trout — namesake of The Gilded Trout Inn.',
  },
  {
    id: 'alpine_grayling',
    name: 'Alpine Grayling',
    rarity: 'uncommon',
    weightMin: 0.72,
    weightMax: 1.95,
    color: '#7fa1b8',
    description: 'Iridescent mountain fish rising in clear morning currents.',
  },
  {
    id: 'old_valley_pike',
    name: 'Old Valley Pike',
    rarity: 'rare',
    weightMin: 3.1,
    weightMax: 7.4,
    color: '#4e6248',
    description: 'Rare mottled river predator lurking beneath the falls.',
  },
];

export interface FishingSpotDef {
  id: string;
  name: string;
  x: number;
  z: number;
  y: number;
  waterX: number;
  waterZ: number;
  bonusRarity: boolean;
}

function makeSpot(id: string, name: string, x: number, bankOffset: number, bonusRarity = false): FishingSpotDef {
  const rz = getRiverCenterZ(x);
  const z = rz + bankOffset;
  const y = getTerrainHeight(x, z);
  const waterZ = rz + (bankOffset > 0 ? 1.4 : -1.4);
  return { id, name, x, z, y, waterX: x, waterZ, bonusRarity };
}

// Verified dry riverbank positions along Ravenbrook's alpine river
export const FISHING_SPOTS: FishingSpotDef[] = [
  makeSpot('bridge_pool_east', 'East Bridge Pool', 4, 7.6, false),
  makeSpot('ravenbrook_bend', 'Ravenbrook Bend', 4, -7.6, false),
  makeSpot('west_meadow_bank', 'West Meadow Bank', -14, 7.6, false),
  makeSpot('waterfall_plunge', 'Waterfall Plunge Pool', -24, 7.6, true),
];

export function rollCatch(method: 'rod' | 'net_trap' | 'net_scoop', bonusSpot = false): {
  species: FishSpecies;
  weightKg: number;
} {
  const r = Math.random();
  let pool: FishSpecies[];
  if (method === 'net_scoop') {
    pool =
      r < 0.85
        ? FISH_SPECIES.filter((f) => f.rarity === 'common')
        : FISH_SPECIES.filter((f) => f.id === 'gilded_trout' || f.id === 'alpine_grayling');
  } else if (method === 'net_trap') {
    pool =
      r < 0.56
        ? FISH_SPECIES.filter((f) => f.rarity === 'common')
        : r < (bonusSpot ? 0.88 : 0.94)
        ? FISH_SPECIES.filter((f) => f.rarity === 'uncommon')
        : FISH_SPECIES.filter((f) => f.rarity === 'rare');
  } else {
    // Rod fishing offers the best shot at rare & uncommon catches!
    pool =
      r < (bonusSpot ? 0.34 : 0.48)
        ? FISH_SPECIES.filter((f) => f.rarity === 'common')
        : r < (bonusSpot ? 0.78 : 0.88)
        ? FISH_SPECIES.filter((f) => f.rarity === 'uncommon')
        : FISH_SPECIES.filter((f) => f.rarity === 'rare');
  }
  const species = pool[Math.floor(Math.random() * pool.length)] ?? FISH_SPECIES[0];
  const weightKg = Number(
    (species.weightMin + Math.random() * (species.weightMax - species.weightMin)).toFixed(2)
  );
  return { species, weightKg };
}
