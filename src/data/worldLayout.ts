// Single source of truth for THE LAST JOURNEY world coordinates, terrain height,
// road paths, river channel, bridge, buildings, interiors, and location zones.

export type ZoneId =
  | 'mountain_road'
  | 'ravenbrook'
  | 'family_house'
  | 'dark_forest'
  | 'ancient_ruins'
  | 'tavern_interior'
  | 'house_interior';

export type LightingPresetId =
  | 'MORNING'
  | 'AFTERNOON'
  | 'SUNSET'
  | 'NIGHT'
  | 'FOREST'
  | 'RUINS';

export type WeatherId = 'clear' | 'mist' | 'rain';
export type QualityId = 'LOW' | 'MEDIUM' | 'HIGH';

export interface Vec3Tuple {
  x: number;
  y: number;
  z: number;
}

// World bounds: playable valley sits inside [-115, 115] x [-120, 120]
export const WORLD_SIZE = 260;
export const RIVER_Z_CENTER = 40;
export const WATER_LEVEL = -0.75;

// Bridge spans the river connecting Mountain Road (south, z > 45) to Ravenbrook (north, z < 35)
export const BRIDGE_X = -6;
export const BRIDGE_Z = 40;
export const BRIDGE_LENGTH = 20;
export const BRIDGE_WIDTH = 5.4;
export const BRIDGE_DECK_Y = 2.05;

// Fast deterministic value noise for natural hills without repetitive seams
function hash2(x: number, z: number): number {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

export function noise2D(x: number, z: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz);
  const b = hash2(ix + 1, iz);
  const c = hash2(ix, iz + 1);
  const d = hash2(ix + 1, iz + 1);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}

export function fbm(x: number, z: number, octaves = 4): number {
  let val = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < octaves; i++) {
    val += amp * (noise2D(x * freq, z * freq) * 2 - 1);
    freq *= 2.03;
    amp *= 0.48;
  }
  return val;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

// River path z(x): gentle winding alpine river flowing west -> east south of Ravenbrook
export function getRiverCenterZ(x: number): number {
  return (
    RIVER_Z_CENTER +
    Math.sin(x * 0.042) * 8.5 +
    Math.sin(x * 0.017 + 1.1) * 6.0
  );
}

// Main dirt road polyline from Mountain Road spawn (-24, 88) over bridge (-6, 40)
// through Ravenbrook square (0, 6) branching east to Family House (40, -6)
// and north through Dark Forest (2, -52) to Ancient Ruins (0, -90).
const MAIN_ROAD_POINTS: Array<[number, number]> = [
  [-42, 98],
  [-30, 86],
  [-20, 74],
  [-12, 62],
  [-6, 51],
  [-6, 40],
  [-6, 29],
  [-3, 18],
  [0, 6],
  [1, -8],
  [2, -24],
  [-3, -38],
  [3, -52],
  [7, -66],
  [2, -78],
  [0, -90],
];

const HOUSE_ROAD_POINTS: Array<[number, number]> = [
  [0, 6],
  [11, 5],
  [22, 1],
  [32, -4],
  [40, -7],
];

const SIDE_TRAIL_POINTS: Array<[number, number]> = [
  [2, -24],
  [-14, -29],
  [-27, -38],
  [-32, -50],
];

function distToPolyline(x: number, z: number, pts: Array<[number, number]>): number {
  let best = Infinity;
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i];
    const [bx, bz] = pts[i + 1];
    const vx = bx - ax;
    const vz = bz - az;
    const wx = x - ax;
    const wz = z - az;
    const lenSq = vx * vx + vz * vz;
    const t = lenSq > 0 ? Math.max(0, Math.min(1, (wx * vx + wz * vz) / lenSq)) : 0;
    const dx = x - (ax + vx * t);
    const dz = z - (az + vz * t);
    const d = Math.hypot(dx, dz);
    if (d < best) best = d;
  }
  return best;
}

export function getRoadFactor(x: number, z: number): number {
  const dMain = distToPolyline(x, z, MAIN_ROAD_POINTS);
  const dHouse = distToPolyline(x, z, HOUSE_ROAD_POINTS);
  const dSide = distToPolyline(x, z, SIDE_TRAIL_POINTS);
  const fMain = 1 - smoothstep(1.9, 4.4, dMain);
  const fHouse = 1 - smoothstep(1.4, 3.3, dHouse);
  const fSide = (1 - smoothstep(1.0, 2.5, dSide)) * 0.72;
  // Village square cobbled clearing
  const dSquare = Math.hypot(x - 0, z - 6);
  const fSquare = 1 - smoothstep(8.5, 13.5, dSquare);
  return Math.max(fMain, fHouse, fSide, fSquare);
}

export function getVillageCobbleFactor(x: number, z: number): number {
  const dSquare = Math.hypot(x - 0, z - 6);
  return 1 - smoothstep(7.5, 12.2, dSquare);
}

export function getBridgeDeckInfluence(x: number, z: number): number {
  const dx = Math.abs(x - BRIDGE_X);
  const dz = Math.abs(z - BRIDGE_Z);
  if (dx <= BRIDGE_WIDTH * 0.56 && dz <= BRIDGE_LENGTH * 0.52) return 1;
  return 0;
}

// Compute terrain height at (x, z) — purely deterministic, shared by mesh, collider, trees, props, player & camera!
export function getTerrainHeight(x: number, z: number): number {
  // Base gently undulating valley floor
  let h = fbm(x * 0.018, z * 0.018, 4) * 2.2 + fbm(x * 0.06, z * 0.06, 2) * 0.45;

  // Mountain Road rise in the south (z > 48)
  const southRise = smoothstep(46, 102, z) * 9.5;
  h += southRise;

  // Slight elevation for Family House knoll (east, around 42, -8)
  const dHouse = Math.hypot(x - 42, z + 8);
  const houseKnoll = (1 - smoothstep(6, 24, dHouse)) * 3.1;
  h += houseKnoll;

  // Gentle rise toward the Ancient Ruins northern bluff (around 0, -90)
  const dRuins = Math.hypot(x - 0, z + 90);
  const ruinsPlateau = (1 - smoothstep(14, 34, dRuins)) * 5.2;
  h += ruinsPlateau;

  // Ravenbrook village gently flattened around (0, 6)
  const dVillage = Math.hypot(x - 0, z - 6);
  const villageFlat = 1 - smoothstep(16, 30, dVillage);
  h = h * (1 - villageFlat * 0.85) + 0.65 * (villageFlat * 0.85);

  // Dark Forest slight uneven moss floor around (0, -52)
  const dForest = Math.hypot(x - 0, z + 52);
  const forestBlend = 1 - smoothstep(12, 32, dForest);
  h += forestBlend * (fbm(x * 0.055 + 7.2, z * 0.055 - 3.1, 3) * 1.35 + 0.8);

  // Flatten Family House yard directly under the house footprint (42, -8)
  const houseYard = 1 - smoothstep(6.5, 12.0, dHouse);
  h = h * (1 - houseYard * 0.92) + 3.4 * (houseYard * 0.92);

  // Flatten Ancient Ruins sanctuary plaza (0, -90)
  const ruinsFlat = 1 - smoothstep(10.5, 16.5, dRuins);
  h = h * (1 - ruinsFlat * 0.94) + 5.6 * (ruinsFlat * 0.94);

  // Carve winding river channel
  const rz = getRiverCenterZ(x);
  const riverDist = Math.abs(z - rz);
  const riverMask = 1 - smoothstep(3.4, 9.2, riverDist);
  const targetBank = -2.35 + fbm(x * 0.12, z * 0.12, 2) * 0.25;
  h = h * (1 - riverMask) + Math.min(h, targetBank) * riverMask;

  // Bridge abutment ramps (smooth climb up to BRIDGE_DECK_Y on both sides of the bridge!)
  const bxDist = Math.abs(x - BRIDGE_X);
  const bzDist = Math.abs(z - BRIDGE_Z);
  if (bxDist < 4.5 && bzDist >= BRIDGE_LENGTH * 0.44 && bzDist < BRIDGE_LENGTH * 0.95) {
    const along = 1 - smoothstep(BRIDGE_LENGTH * 0.45, BRIDGE_LENGTH * 0.92, bzDist);
    const across = 1 - smoothstep(2.0, 4.4, bxDist);
    const rampWeight = along * across;
    h = h * (1 - rampWeight) + (BRIDGE_DECK_Y - 0.16) * rampWeight;
  }

  // Smooth the dirt road cross-slope slightly so walking feels crisp and natural
  const rf = getRoadFactor(x, z);
  if (rf > 0.05 && riverDist > 7.5) {
    const hAvg =
      (fbm((x + 1.5) * 0.018, z * 0.018, 2) * 0.6 +
        fbm((x - 1.5) * 0.018, z * 0.018, 2) * 0.6) *
      0.5;
    h -= Math.max(0, rf * 0.08 * (1 - Math.abs(hAvg) * 0.1));
  }

  // Dramatic enclosing alpine mountain ring outside radius ~94m
  const radial = Math.hypot(x * 0.95, z * 0.9);
  const ring = smoothstep(82, 132, radial);
  const ridgeNoise =
    Math.abs(fbm(x * 0.016 + 4.3, z * 0.016 - 2.1, 4)) * 28 +
    fbm(x * 0.032, z * 0.032, 3) * 8;
  h += ring * (24 + ridgeNoise);

  return h;
}

// Effective walkable surface height including the stone arch bridge deck!
export function getWalkSurfaceHeight(x: number, z: number): number {
  const th = getTerrainHeight(x, z);
  const dx = Math.abs(x - BRIDGE_X);
  const dz = Math.abs(z - BRIDGE_Z);
  if (dx <= BRIDGE_WIDTH * 0.56 && dz <= BRIDGE_LENGTH * 0.53) {
    // Gentle stone arch camber matching the physical bridge model
    const t = dz / (BRIDGE_LENGTH * 0.52);
    const archCamber = (1 - t * t) * 0.85;
    return Math.max(th, BRIDGE_DECK_Y + archCamber - 0.08);
  }
  return th;
}

export function getTerrainSlope(x: number, z: number): number {
  const e = 0.8;
  const hx = (getTerrainHeight(x + e, z) - getTerrainHeight(x - e, z)) / (2 * e);
  const hz = (getTerrainHeight(x, z + e) - getTerrainHeight(x, z - e)) / (2 * e);
  return Math.hypot(hx, hz);
}

export function getSurfaceKind(x: number, z: number): 'grass' | 'stone' | 'wood' {
  if (getBridgeDeckInfluence(x, z) > 0.5) return 'stone';
  if (getVillageCobbleFactor(x, z) > 0.45) return 'stone';
  if (Math.hypot(x - 0, z + 90) < 11) return 'stone';
  return 'grass';
}

export function detectOutdoorZone(x: number, z: number): Exclude<ZoneId, 'tavern_interior' | 'house_interior'> {
  if (Math.hypot(x - 42, z + 8) < 18) return 'family_house';
  if (z < -72) return 'ancient_ruins';
  if (z < -28) return 'dark_forest';
  if (z > 44) return 'mountain_road';
  return 'ravenbrook';
}

// Landmark coordinates shared across components, quests, minimap & fast travel
export const LANDMARKS = {
  spawn: { x: -24, z: 76, yaw: Math.PI * 0.82 },
  signpost: { x: -16, z: 64 },
  bridge: { x: BRIDGE_X, z: BRIDGE_Z },
  waterfall: { x: -38, z: getRiverCenterZ(-38) - 2 },
  villageWell: { x: 0, z: 6 },
  elderRowan: { x: -3.2, z: 8.8 },
  tavernDoor: { x: -11.5, z: 12.2 },
  blacksmith: { x: 11.2, z: 12.0 },
  churchDoor: { x: -15.5, z: -8.5 },
  windmill: { x: 24, z: -26 },
  familyHouse: { x: 42, z: -8 },
  familyHouseDoor: { x: 36.2, z: -6.2 },
  campsite: { x: -26, z: -44 },
  forestArch: { x: 4, z: -68 },
  ruinsPlaza: { x: 0, z: -90 },
  runeStone: { x: -4.2, z: -81.5 },
  ruinsAltar: { x: 0, z: -97.5 },
} as const;

export const RUNE_PILLARS: Array<{ id: string; symbol: string; x: number; z: number; hint: string }> = [
  { id: 'dawn', symbol: 'ᛟ', x: -7.5, z: -88, hint: 'Pillar of Dawn' },
  { id: 'ash', symbol: 'ᚦ', x: 7.5, z: -88, hint: 'Pillar of Ash' },
  { id: 'hearth', symbol: 'ᚱ', x: 0, z: -83.5, hint: 'Pillar of Hearth' },
];

export const ZONE_METADATA: Record<
  ZoneId,
  {
    title: string;
    subtitle: string;
    defaultPreset: LightingPresetId;
    defaultWeather: WeatherId;
    backdrop: string;
    fastTravel?: { x: number; z: number; yaw: number };
  }
> = {
  mountain_road: {
    title: 'Mountain Road',
    subtitle: 'Highland Pass of Graypine',
    defaultPreset: 'MORNING',
    defaultWeather: 'mist',
    backdrop: '/assets/backgrounds/mountain-road.jpg',
    fastTravel: { x: -24, z: 76, yaw: Math.PI * 0.85 },
  },
  ravenbrook: {
    title: 'Ravenbrook Village',
    subtitle: 'Valley of the Old Mill',
    defaultPreset: 'SUNSET',
    defaultWeather: 'clear',
    backdrop: '/assets/backgrounds/ravenbrook-panorama.jpg',
    fastTravel: { x: -2.2, z: 23.2, yaw: Math.PI * 0.98 },
  },
  family_house: {
    title: 'The Mercer Homestead',
    subtitle: 'Abandoned House on the Knoll',
    defaultPreset: 'SUNSET',
    defaultWeather: 'mist',
    backdrop: '/assets/backgrounds/family-house-interior.jpg',
    fastTravel: { x: 26.8, z: -7.5, yaw: Math.PI * 0.5 },
  },
  dark_forest: {
    title: 'The Dark Forest',
    subtitle: 'Hollow Pines & Forgotten Trails',
    defaultPreset: 'FOREST',
    defaultWeather: 'mist',
    backdrop: '/assets/backgrounds/dark-forest-gate.jpg',
    fastTravel: { x: -2, z: -36, yaw: Math.PI * 0.95 },
  },
  ancient_ruins: {
    title: 'The Ancient Ruins',
    subtitle: 'Sanctuary of the Three Runes',
    defaultPreset: 'RUINS',
    defaultWeather: 'mist',
    backdrop: '/assets/backgrounds/ancient-ruins-runes.jpg',
    fastTravel: { x: 2, z: -74, yaw: Math.PI },
  },
  tavern_interior: {
    title: 'The Gilded Trout Inn',
    subtitle: 'Ravenbrook Hearth',
    defaultPreset: 'NIGHT',
    defaultWeather: 'clear',
    backdrop: '/assets/backgrounds/tavern-interior.jpg',
  },
  house_interior: {
    title: 'Mercer House Interior',
    subtitle: 'Dust, Embers & Old Letters',
    defaultPreset: 'NIGHT',
    defaultWeather: 'clear',
    backdrop: '/assets/backgrounds/family-house-interior.jpg',
  },
};
