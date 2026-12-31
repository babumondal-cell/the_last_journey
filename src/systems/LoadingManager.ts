import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';
import type { ZoneId } from '../data/worldLayout';
import { ZONE_LOADING_BACKDROPS, useLoadingStore, type LoadingMode } from '../store/useLoadingStore';
import { audioManager } from './AudioManager';
import { MODEL_PATHS, type PropModelKey } from './ModelAssets';

// Enable global Three.js in-memory response caching so zero URLs are ever downloaded twice.
THREE.Cache.enabled = true;

// Centralized Three.js LoadingManager bound to every core loader in the project.
export const appLoadingManager = new THREE.LoadingManager();
appLoadingManager.onError = (url) => {
  console.warn('[LoadingManager] Resource failed:', url);
};

export const sharedTextureLoader = new THREE.TextureLoader(appLoadingManager);
export const sharedGLTFLoader = new GLTFLoader(appLoadingManager);
sharedGLTFLoader.setMeshoptDecoder(MeshoptDecoder);
export const sharedRGBELoader = new RGBELoader(appLoadingManager);

// Persistent caches shared across scene mounts & fast travel transitions
const textureCache = new Map<string, THREE.Texture>();
const texturePromises = new Map<string, Promise<THREE.Texture>>();

const gltfCache = new Map<string, GLTF>();
const gltfPromises = new Map<string, Promise<GLTF>>();

const hdriCache = new Map<string, THREE.DataTexture>();
const hdriPromises = new Map<string, Promise<THREE.DataTexture>>();

const imageCache = new Set<string>();
const imagePromises = new Map<string, Promise<void>>();

let fontsLoaded = false;
let fontsPromise: Promise<void> | null = null;

// Track asset sets needed for the world vs lazy interior-only props
export const OUTDOOR_TEXTURE_SETS = [
  'grass_ground',
  'brown_mud',
  'forest_floor',
  'mossy_cobble',
  'mossy_stone',
  'old_stone',
  'oak_planks',
  'grey_planks',
  'thatch_roof',
  'slate_roof',
  'bark',
  'plaster',
  'rock',
] as const;

export const FOLIAGE_TEXTURES: Array<{ url: string; srgb: boolean; repeatY?: number; anisotropy?: number }> = [
  { url: '/assets/textures/foliage/tree_bark.jpg', srgb: true, repeatY: 2.5 },
  { url: '/assets/textures/foliage/tree_bark_nrm.jpg', srgb: false, repeatY: 2.5 },
  { url: '/assets/textures/foliage/oak_branch_a.png', srgb: true, anisotropy: 4 },
  { url: '/assets/textures/foliage/oak_branch_a_nrm.jpg', srgb: false },
  { url: '/assets/textures/foliage/spruce_bough_a.png', srgb: true, anisotropy: 4 },
  { url: '/assets/textures/foliage/meadow_grass.png', srgb: true },
];

export const ELIAS_TEXTURES: Array<{ url: string; srgb: boolean; flipY: boolean; wrap?: boolean }> = [
  { url: '/assets/textures/elias/face_albedo.jpg', srgb: true, flipY: false },
  { url: '/assets/textures/elias/face_normal.jpg', srgb: false, flipY: false },
  { url: '/assets/textures/elias/face_roughness.jpg', srgb: false, flipY: false },
  { url: '/assets/textures/elias/body_albedo.jpg', srgb: true, flipY: false },
  { url: '/assets/textures/elias/body_roughness.jpg', srgb: false, flipY: false },
  { url: '/assets/textures/elias/eye_albedo.jpg', srgb: true, flipY: false },
  { url: '/assets/textures/elias/hair_albedo.jpg', srgb: true, flipY: false },
  { url: '/assets/textures/elias/hair_normal.jpg', srgb: false, flipY: false },
  { url: '/assets/textures/elias/hair_roughness.jpg', srgb: false, flipY: false },
  { url: '/assets/textures/elias/hair_wisp.png', srgb: true, flipY: true },
  { url: '/assets/textures/elias/top_albedo.jpg', srgb: true, flipY: false },
  { url: '/assets/textures/elias/top_normal.jpg', srgb: false, flipY: false },
  { url: '/assets/textures/elias/top_roughness.jpg', srgb: false, flipY: false },
  { url: '/assets/textures/elias/bottom_albedo.jpg', srgb: true, flipY: false },
  { url: '/assets/textures/elias/bottom_normal.jpg', srgb: false, flipY: false },
  { url: '/assets/textures/elias/footwear_albedo.jpg', srgb: true, flipY: false },
  { url: '/assets/textures/elias/footwear_normal.jpg', srgb: false, flipY: false },
  { url: '/assets/textures/elias/cloak_albedo.jpg', srgb: true, flipY: true },
  { url: '/assets/textures/elias/cloak_normal.jpg', srgb: false, flipY: true },
  { url: '/assets/textures/elias/leather_albedo.jpg', srgb: true, flipY: true, wrap: true },
  { url: '/assets/textures/elias/leather_normal.jpg', srgb: false, flipY: true, wrap: true },
  { url: '/assets/textures/elias/leather_roughness.jpg', srgb: false, flipY: true, wrap: true },
  { url: '/assets/textures/elias/sash_albedo.jpg', srgb: true, flipY: true, wrap: true },
  { url: '/assets/textures/elias/sash_normal.jpg', srgb: false, flipY: true, wrap: true },
  { url: '/assets/textures/elias/map_scroll_albedo.jpg', srgb: true, flipY: true },
];

export const HDRI_PATHS = [
  '/assets/hdris/alps_field_1k.hdr',
  '/assets/hdris/belfast_sunset_puresky_1k.hdr',
  '/assets/hdris/autumn_field_puresky_1k.hdr',
] as const;

export const HORIZON_VISTA_IMAGES = [
  '/assets/backgrounds/mountain-fortress.jpg',
  '/assets/backgrounds/ravenbrook-panorama.jpg',
  '/assets/backgrounds/mountain-road.jpg',
  '/assets/backgrounds/dark-forest-gate.jpg',
] as const;

export const OUTDOOR_MODEL_KEYS: PropModelKey[] = [
  'barrel',
  'crate',
  'firePit',
  'bucket',
  'jug',
  'fern',
  'bush',
  'grass1',
  'grass2',
  'shrub2',
  'shrub3',
  'nettle',
  'flower',
  'rockMoss1',
  'rockMoss2',
  'dryBranches',
  'house1',
  'house2',
  'house3',
  'house4',
  'inn',
  'blacksmith',
  'bellTower',
  'mill',
  'well',
  'cart',
  'marketStand1',
  'marketStand2',
  'stable',
];

export const OUTDOOR_CHARACTER_KEYS: PropModelKey[] = [
  'elias',
  'mixamoLocomotion',
  'elderRowan',
  'garrick',
  'animalLion',
  'animalTiger',
  'animalWolf',
  'animalBear',
  'animalFox',
  'animalGoat',
  'animalCow',
  'animalDeer',
  'animalRabbit',
  'animalSheep',
];

export const TAVERN_MODEL_KEYS: PropModelKey[] = [
  'chandelier',
  'diningTable',
  'diningChair',
  'mara',
  'barrel',
  'jug',
  'bucket',
];

export const HOUSE_INTERIOR_MODEL_KEYS: PropModelKey[] = [
  'chandelier',
  'diningTable',
  'diningChair',
  'bookshelf',
  'books',
];

// ---- Synchronous cache accessors (used by R3F components with ZERO duplicate downloads) ----

export function getCachedTexture(url: string): THREE.Texture | undefined {
  return textureCache.get(url);
}

export function getOrStartTexture(
  url: string,
  options?: { srgb?: boolean; wrap?: boolean; repeatX?: number; repeatY?: number; anisotropy?: number; flipY?: boolean }
): THREE.Texture {
  const existing = textureCache.get(url);
  if (existing) return existing;
  const tex = sharedTextureLoader.load(url);
  if (options?.flipY !== undefined) tex.flipY = options.flipY;
  if (options?.srgb) tex.colorSpace = THREE.SRGBColorSpace;
  if (options?.wrap) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
  }
  if (options?.repeatX !== undefined || options?.repeatY !== undefined) {
    tex.repeat.set(options.repeatX ?? 1, options.repeatY ?? 1);
  }
  if (options?.anisotropy) tex.anisotropy = options.anisotropy;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  textureCache.set(url, tex);
  return tex;
}

export function getCachedGLTF(url: string): GLTF | undefined {
  return gltfCache.get(url);
}

export function getCachedHDRI(url: string): THREE.DataTexture | undefined {
  return hdriCache.get(url);
}

// ---- Promise-based loaders with timeout protection & real completion tracking ----

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const id = window.setTimeout(() => {
      reject(new Error(`Timed out loading ${label} (${Math.round(ms / 1000)}s)`));
    }, ms);
    promise.then(
      (val) => {
        window.clearTimeout(id);
        resolve(val);
      },
      (err) => {
        window.clearTimeout(id);
        reject(err);
      }
    );
  });
}

export function loadTextureAsync(
  url: string,
  options?: { srgb?: boolean; wrap?: boolean; repeatX?: number; repeatY?: number; anisotropy?: number; flipY?: boolean }
): Promise<THREE.Texture> {
  const cached = textureCache.get(url);
  if (cached) return Promise.resolve(cached);
  const inflight = texturePromises.get(url);
  if (inflight) return inflight;

  const p = withTimeout(
    new Promise<THREE.Texture>((resolve, reject) => {
      sharedTextureLoader.load(
        url,
        (tex) => {
          if (options?.flipY !== undefined) tex.flipY = options.flipY;
          tex.wrapS = options?.wrap ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
          tex.wrapT = options?.wrap ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
          if (options?.repeatX !== undefined || options?.repeatY !== undefined) {
            tex.repeat.set(options.repeatX ?? 1, options.repeatY ?? 1);
          }
          tex.colorSpace = options?.srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
          tex.generateMipmaps = true;
          tex.minFilter = THREE.LinearMipmapLinearFilter;
          tex.magFilter = THREE.LinearFilter;
          if (options?.anisotropy) tex.anisotropy = options.anisotropy;
          tex.needsUpdate = true;
          textureCache.set(url, tex);
          texturePromises.delete(url);
          resolve(tex);
        },
        undefined,
        (err) => {
          texturePromises.delete(url);
          reject(err instanceof Error ? err : new Error(`Failed texture ${url}`));
        }
      );
    }),
    25000,
    url
  );
  texturePromises.set(url, p);
  return p;
}

export function loadGLTFAsync(url: string): Promise<GLTF> {
  const cached = gltfCache.get(url);
  if (cached) return Promise.resolve(cached);
  const inflight = gltfPromises.get(url);
  if (inflight) return inflight;

  const p = withTimeout(
    new Promise<GLTF>((resolve, reject) => {
      sharedGLTFLoader.load(
        url,
        (gltf) => {
          gltfCache.set(url, gltf);
          gltfPromises.delete(url);
          resolve(gltf);
        },
        undefined,
        (err) => {
          gltfPromises.delete(url);
          reject(err instanceof Error ? err : new Error(`Failed model ${url}`));
        }
      );
    }),
    35000,
    url
  );
  gltfPromises.set(url, p);
  return p;
}

export function loadHDRIAsync(url: string): Promise<THREE.DataTexture> {
  const cached = hdriCache.get(url);
  if (cached) return Promise.resolve(cached);
  const inflight = hdriPromises.get(url);
  if (inflight) return inflight;

  const p = withTimeout(
    new Promise<THREE.DataTexture>((resolve, reject) => {
      sharedRGBELoader.load(
        url,
        (tex) => {
          tex.mapping = THREE.EquirectangularReflectionMapping;
          tex.needsUpdate = true;
          hdriCache.set(url, tex);
          hdriPromises.delete(url);
          resolve(tex);
        },
        undefined,
        (err) => {
          hdriPromises.delete(url);
          reject(err instanceof Error ? err : new Error(`Failed HDRI ${url}`));
        }
      );
    }),
    25000,
    url
  );
  hdriPromises.set(url, p);
  return p;
}

export function preloadImageAsync(url: string): Promise<void> {
  if (imageCache.has(url)) return Promise.resolve();
  const inflight = imagePromises.get(url);
  if (inflight) return inflight;

  const p = withTimeout(
    new Promise<void>((resolve, reject) => {
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => {
        const done = () => {
          imageCache.add(url);
          imagePromises.delete(url);
          resolve();
        };
        if (typeof img.decode === 'function') {
          img.decode().then(done, done);
        } else {
          done();
        }
      };
      img.onerror = () => {
        imagePromises.delete(url);
        reject(new Error(`Failed image ${url}`));
      };
      img.src = url;
    }),
    15000,
    url
  );
  imagePromises.set(url, p);
  return p;
}

function preloadFontsAsync(): Promise<void> {
  if (fontsLoaded) return Promise.resolve();
  if (fontsPromise) return fontsPromise;
  if (typeof document === 'undefined' || !('fonts' in document)) {
    fontsLoaded = true;
    return Promise.resolve();
  }
  fontsPromise = Promise.race([
    document.fonts.ready.then(() => {
      fontsLoaded = true;
    }),
    new Promise<void>((resolve) => {
      // Safeguard offline/blocked Google Fonts so loading never hangs
      window.setTimeout(() => {
        fontsLoaded = true;
        resolve();
      }, 3200);
    }),
  ]);
  return fontsPromise;
}

// Helper to run a weighted batch with real completion counts and concurrency control
interface LoadTask {
  label: string;
  url: string;
  critical: boolean;
  run: () => Promise<unknown>;
}

async function runBatch(
  tasks: LoadTask[],
  rangeStart: number,
  rangeEnd: number,
  runId: number,
  countedSoFar: { loaded: number; total: number },
  concurrency = 6
): Promise<boolean> {
  if (tasks.length === 0) {
    useLoadingStore.getState().setProgress(rangeEnd);
    return true;
  }

  let idx = 0;
  let completed = 0;
  let anyCriticalFailure = false;

  const workers = Array.from({ length: Math.min(concurrency, tasks.length) }, async () => {
    while (idx < tasks.length) {
      if (useLoadingStore.getState().runId !== runId) return;
      const task = tasks[idx++];
      try {
        await task.run();
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        useLoadingStore.getState().recordFailure({
          label: task.label,
          url: task.url,
          critical: task.critical,
          reason: msg,
        });
        if (task.critical) anyCriticalFailure = true;
      } finally {
        completed++;
        countedSoFar.loaded++;
        const frac = completed / tasks.length;
        const pct = Math.round(rangeStart + (rangeEnd - rangeStart) * frac);
        if (useLoadingStore.getState().runId === runId) {
          useLoadingStore.getState().setResourceCounts(countedSoFar.loaded, countedSoFar.total);
          useLoadingStore.getState().setProgress(pct);
        }
      }
    }
  });

  await Promise.all(workers);
  return !anyCriticalFailure;
}

// Main entry point for initial boot, entering gameplay, and zone/interior transitions.
export async function runSceneLoad(
  mode: LoadingMode,
  targetZone: ZoneId,
  onAssetsReady?: () => void
): Promise<void> {
  const store = useLoadingStore.getState();
  const runId = store.beginRun(mode, targetZone, onAssetsReady);

  const isInterior = targetZone === 'tavern_interior' || targetZone === 'house_interior';
  const backdrops = ZONE_LOADING_BACKDROPS[targetZone] ?? ZONE_LOADING_BACKDROPS.mountain_road;

  // Build real, uncached task lists grouped by presentation stage
  const essentialTasks: LoadTask[] = [
    ...backdrops.map((url) => ({
      label: 'Destination Backdrop',
      url,
      critical: false,
      run: () => preloadImageAsync(url),
    })),
    {
      label: 'Elias Portrait',
      url: '/assets/characters/elias-portrait.jpg',
      critical: false,
      run: () => preloadImageAsync('/assets/characters/elias-portrait.jpg'),
    },
    {
      label: 'Typography',
      url: 'document.fonts',
      critical: false,
      run: () => preloadFontsAsync(),
    },
    {
      label: 'Ambient Audio',
      url: 'audio:essential',
      critical: false,
      run: () =>
        audioManager.preloadEssential(
          ['wind', 'river', 'birds', 'fireplace', 'music'],
          ['step_grass', 'step_stone', 'door', 'parchment', 'chime']
        ),
    },
  ];

  if (!isInterior) {
    HORIZON_VISTA_IMAGES.forEach((url) => {
      essentialTasks.push({
        label: 'Horizon Vista',
        url,
        critical: false,
        run: () => preloadImageAsync(url),
      });
    });
  }

  const envTasks: LoadTask[] = [];
  const charTasks: LoadTask[] = [];

  if (!isInterior) {
    // Textures (13 PBR sets x 3 maps = 39 maps)
    OUTDOOR_TEXTURE_SETS.forEach((id) => {
      const base = `/assets/textures/${id}`;
      envTasks.push(
        {
          label: `${id} albedo`,
          url: `${base}/albedo.jpg`,
          critical: id === 'grass_ground' || id === 'brown_mud' || id === 'old_stone',
          run: () => loadTextureAsync(`${base}/albedo.jpg`, { srgb: true, wrap: true }),
        },
        {
          label: `${id} normal`,
          url: `${base}/normal.jpg`,
          critical: false,
          run: () => loadTextureAsync(`${base}/normal.jpg`, { srgb: false, wrap: true }),
        },
        {
          label: `${id} ARM`,
          url: `${base}/arm.jpg`,
          critical: false,
          run: () => loadTextureAsync(`${base}/arm.jpg`, { srgb: false, wrap: true }),
        }
      );
    });

    // Foliage alpha cards & bark
    FOLIAGE_TEXTURES.forEach((ft) => {
      envTasks.push({
        label: 'Foliage Texture',
        url: ft.url,
        critical: false,
        run: () =>
          loadTextureAsync(ft.url, {
            srgb: ft.srgb,
            wrap: Boolean(ft.repeatY),
            repeatX: ft.repeatY ? 1 : undefined,
            repeatY: ft.repeatY,
            anisotropy: ft.anisotropy,
          }),
      });
    });

    // High-resolution Elias character PBR textures (must finish before reveal!)
    ELIAS_TEXTURES.forEach((et) => {
      envTasks.push({
        label: 'Character Texture',
        url: et.url,
        critical: false,
        run: () =>
          loadTextureAsync(et.url, {
            srgb: et.srgb,
            flipY: et.flipY,
            wrap: Boolean(et.wrap),
            anisotropy: 8,
          }),
      });
    });

    // HDRIs (environment lighting)
    HDRI_PATHS.forEach((url) => {
      envTasks.push({
        label: 'Environment HDRI',
        url,
        critical: false,
        run: () => loadHDRIAsync(url),
      });
    });

    // Horizon vistas also uploaded as Three textures for HorizonBackdropRing
    HORIZON_VISTA_IMAGES.forEach((url) => {
      envTasks.push({
        label: 'Backdrop Texture',
        url: `tex:${url}`,
        critical: false,
        run: () => loadTextureAsync(url, { srgb: true, wrap: false }),
      });
    });

    // Outdoor props, photogrammetry vegetation & medieval buildings
    OUTDOOR_MODEL_KEYS.forEach((key) => {
      const url = MODEL_PATHS[key];
      envTasks.push({
        label: `Model: ${key}`,
        url,
        critical: key === 'inn' || key === 'house2' || key === 'well',
        run: () => loadGLTFAsync(url),
      });
    });

    // Outdoor characters & locomotion animations
    OUTDOOR_CHARACTER_KEYS.forEach((key) => {
      const url = MODEL_PATHS[key];
      charTasks.push({
        label: `Character: ${key}`,
        url,
        critical: key === 'elias' || key === 'mixamoLocomotion',
        run: () => loadGLTFAsync(url),
      });
    });
  } else {
    // Lazy-load interior-specific assets cleanly on entry
    ['oak_planks', 'plaster', 'old_stone'].forEach((id) => {
      const base = `/assets/textures/${id}`;
      envTasks.push(
        {
          label: `${id} albedo`,
          url: `${base}/albedo.jpg`,
          critical: true,
          run: () => loadTextureAsync(`${base}/albedo.jpg`, { srgb: true, wrap: true }),
        },
        {
          label: `${id} normal`,
          url: `${base}/normal.jpg`,
          critical: false,
          run: () => loadTextureAsync(`${base}/normal.jpg`, { srgb: false, wrap: true }),
        },
        {
          label: `${id} ARM`,
          url: `${base}/arm.jpg`,
          critical: false,
          run: () => loadTextureAsync(`${base}/arm.jpg`, { srgb: false, wrap: true }),
        }
      );
    });

    const modelKeys = targetZone === 'tavern_interior' ? TAVERN_MODEL_KEYS : HOUSE_INTERIOR_MODEL_KEYS;
    modelKeys.forEach((key) => {
      const url = MODEL_PATHS[key];
      const target = key === 'mara' ? charTasks : envTasks;
      target.push({
        label: `Interior: ${key}`,
        url,
        critical: true,
        run: () => loadGLTFAsync(url),
      });
    });

    charTasks.push(
      {
        label: 'Character: elias',
        url: MODEL_PATHS.elias,
        critical: true,
        run: () => loadGLTFAsync(MODEL_PATHS.elias),
      },
      {
        label: 'Animation: mixamoLocomotion',
        url: MODEL_PATHS.mixamoLocomotion,
        critical: true,
        run: () => loadGLTFAsync(MODEL_PATHS.mixamoLocomotion),
      }
    );
  }

  const counted = {
    loaded: 0,
    total: essentialTasks.length + envTasks.length + charTasks.length,
  };
  useLoadingStore.getState().setResourceCounts(0, counted.total);

  // Stage 1: 0–15% Essential resources
  useLoadingStore.getState().setProgress(0, 'essentials', 'LOADING WORLD', 'The mountains remember...');
  await runBatch(essentialTasks, 0, 15, runId, counted, 5);
  if (useLoadingStore.getState().runId !== runId) return;

  // Stage 2: 15–55% Environment assets & textures
  useLoadingStore
    .getState()
    .setProgress(
      15,
      'environment',
      'LOADING WORLD',
      isInterior ? 'Lighting the forgotten halls...' : 'Preparing the road to Ravenbrook...'
    );
  const envOk = await runBatch(envTasks, 15, 55, runId, counted, 6);
  if (useLoadingStore.getState().runId !== runId) return;

  // Stage 3: 55–75% Character & animation assets
  useLoadingStore
    .getState()
    .setProgress(55, 'characters', 'AWAKENING CHARACTERS', 'Awakening the ancient forest...');
  const charOk = await runBatch(charTasks, 55, 75, runId, counted, 4);
  if (useLoadingStore.getState().runId !== runId) return;

  if (!envOk || !charOk) {
    const failed = useLoadingStore.getState().failedAssets.filter((f) => f.critical);
    const names = failed.map((f) => f.label).slice(0, 3).join(', ');
    useLoadingStore
      .getState()
      .setFatalError(`Critical world resources could not be loaded (${names || 'unknown asset'}).`);
    return;
  }

  // Stage 4: 75–90% Preparing scene & materials (hands off to SceneWarmup inside R3F <Canvas>!)
  useLoadingStore
    .getState()
    .setProgress(76, 'materials', 'PREPARING SCENE', 'Preparing scene and materials...');
  useLoadingStore.getState().markAssetsReady(runId);
}

let interiorPrefetched = false;
// Silent background prefetch so entering Tavern or Mercer House during gameplay requires no loading screen.
export async function prefetchInteriorModels(): Promise<void> {
  if (interiorPrefetched) return;
  interiorPrefetched = true;
  const keys = Array.from(new Set([...TAVERN_MODEL_KEYS, ...HOUSE_INTERIOR_MODEL_KEYS]));
  await Promise.allSettled(keys.map((k) => loadGLTFAsync(MODEL_PATHS[k])));
}
