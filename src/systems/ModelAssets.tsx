import { useEffect, useMemo, useRef } from 'react';
import { useGLTF } from '@react-three/drei';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as THREE from 'three';
import { getCachedGLTF, loadGLTFAsync } from './LoadingManager';

// Reads GLTF synchronously from LoadingManager cache (zero duplicate downloads or parses!).
// Throws loading promise under React Suspense if a component ever mounts uncached.
export function useCachedGLTF(url: string): GLTF {
  const cached = getCachedGLTF(url);
  if (!cached) {
    throw loadGLTFAsync(url);
  }
  return cached;
}

export const MODEL_PATHS = {
  // Props (Poly Haven CC0)
  barrel: '/assets/props/wine_barrel_01/wine_barrel_01_1k.gltf',
  crate: '/assets/props/wooden_crate_02/wooden_crate_02_1k.gltf',
  lantern: '/assets/props/wooden_lantern_01/wooden_lantern_01_1k.gltf',
  chandelier: '/assets/props/lantern_chandelier_01/lantern_chandelier_01_1k.gltf',
  diningTable: '/assets/props/dining_table/dining_table_1k.gltf',
  diningChair: '/assets/props/dining_chair_02/dining_chair_02_1k.gltf',
  bookshelf: '/assets/props/wooden_bookshelf_worn/wooden_bookshelf_worn_1k.gltf',
  books: '/assets/props/book_encyclopedia_set_01/book_encyclopedia_set_01_1k.gltf',
  streetLamp: '/assets/props/street_lamp_01/street_lamp_01_1k.gltf',
  firePit: '/assets/props/stone_fire_pit/stone_fire_pit_1k.gltf',
  bucket: '/assets/props/wooden_bucket_01/wooden_bucket_01_1k.gltf',
  jug: '/assets/props/jug_01/jug_01_1k.gltf',
  castleDoor: '/assets/props/large_castle_door/large_castle_door_1k.gltf',

  // Photogrammetry Nature & Rocks (Poly Haven CC0)
  fern: '/assets/vegetation/fern_02/fern_02_1k.gltf',
  bush: '/assets/vegetation/wild_rooibos_bush/wild_rooibos_bush_1k.gltf',
  grass1: '/assets/vegetation/grass_medium_01/grass_medium_01_1k.gltf',
  grass2: '/assets/vegetation/grass_medium_02/grass_medium_02_1k.gltf',
  shrub2: '/assets/vegetation/shrub_02/shrub_02_1k.gltf',
  shrub3: '/assets/vegetation/shrub_03/shrub_03_1k.gltf',
  sorrel: '/assets/vegetation/shrub_sorrel_01/shrub_sorrel_01_1k.gltf',
  nettle: '/assets/vegetation/nettle_plant/nettle_plant_1k.gltf',
  flower: '/assets/vegetation/flower_empodium/flower_empodium_1k.gltf',
  rockMoss1: '/assets/vegetation/rock_moss_set_01/rock_moss_set_01_1k.gltf',
  rockMoss2: '/assets/vegetation/rock_moss_set_02/rock_moss_set_02_1k.gltf',
  stump: '/assets/vegetation/tree_stump_01/tree_stump_01_1k.gltf',
  deadTrunk: '/assets/vegetation/dead_tree_trunk/dead_tree_trunk_1k.gltf',
  dryBranches: '/assets/vegetation/dry_branches_medium_01/dry_branches_medium_01_1k.gltf',

  // Characters (Realistic young male medieval traveler Elias + Mixamo locomotion clips + Quaternius NPCs)
  elias: '/assets/characters/elias_traveler.glb',
  mixamoLocomotion: '/assets/animations/mixamo_locomotion.glb',
  elderRowan: '/assets/characters/elder_rowan_cleric.glb',
  mara: '/assets/characters/npc_monk.glb',
  garrick: '/assets/characters/npc_warrior.glb',

  // Sculpted Medieval Architecture (Quaternius CC0 1.0 — up-textured with Poly Haven PBR!)
  house1: '/assets/buildings/house-1.glb',
  house2: '/assets/buildings/house-2.glb',
  house3: '/assets/buildings/house-3.glb',
  house4: '/assets/buildings/house-4.glb',
  inn: '/assets/buildings/inn.glb',
  blacksmith: '/assets/buildings/blacksmith.glb',
  bellTower: '/assets/buildings/bell-tower.glb',
  mill: '/assets/buildings/mill.glb',
  well: '/assets/buildings/well.glb',
  cart: '/assets/buildings/cart.glb',
  marketStand1: '/assets/buildings/market-stand-1.glb',
  marketStand2: '/assets/buildings/market-stand-2.glb',
  stable: '/assets/buildings/stable.glb',

  // Realistic CC0 1.0 PBR Wildlife Models (mintdotgg/free-3d-models — textured, auto-rigged via 7-bone SkinnedMesh)
  animalLion: '/assets/animals/lion.glb',
  animalTiger: '/assets/animals/tiger.glb',
  animalWolf: '/assets/animals/wolf.glb',
  animalBear: '/assets/animals/bear.glb',
  animalFox: '/assets/animals/fox.glb',
  animalGoat: '/assets/animals/goat.glb',
  animalCow: '/assets/animals/cow.glb',
  animalDeer: '/assets/animals/deer.glb',
  animalRabbit: '/assets/animals/rabbit.glb',
  animalSheep: '/assets/animals/sheep.glb',
} as const;

export type PropModelKey = keyof typeof MODEL_PATHS;

interface PropProps {
  model: PropModelKey;
  position?: [number, number, number];
  rotation?: [number, number, number];
  scale?: number | [number, number, number];
  castShadow?: boolean;
  receiveShadow?: boolean;
}

export function GLTFProp({
  model,
  position = [0, 0, 0],
  rotation = [0, 0, 0],
  scale = 1,
  castShadow = true,
  receiveShadow = true,
}: PropProps) {
  const { scene } = useCachedGLTF(MODEL_PATHS[model]);
  const cloned = useMemo(() => {
    const c = scene.clone(true);
    c.traverse((child) => {
      const m = child as THREE.Mesh;
      if (m.isMesh) {
        m.castShadow = castShadow;
        m.receiveShadow = receiveShadow;
        const mat = m.material as THREE.MeshStandardMaterial;
        if (mat && 'envMapIntensity' in mat) {
          mat.envMapIntensity = 0.65;
        }
      }
    });
    return c;
  }, [scene, castShadow, receiveShadow]);

  return <primitive object={cloned} position={position} rotation={rotation} scale={scale} />;
}

export interface InstanceTransform {
  x: number;
  y: number;
  z: number;
  sx?: number;
  sy?: number;
  sz?: number;
  rx?: number;
  ry?: number;
  rz?: number;
  color?: string;
}

// High-performance instanced scattering of REAL Poly Haven photogrammetry GLTF meshes!
// Extracts sub-meshes (with local transform baked) from a GLTF pack and renders hundreds in minimal draw calls.
export function InstancedGLTFScatter({
  model,
  transforms,
  pickMeshIndex,
  castShadow = false,
  receiveShadow = true,
  alphaTest,
  tintColor,
}: {
  model: PropModelKey;
  transforms: InstanceTransform[];
  pickMeshIndex?: number;
  castShadow?: boolean;
  receiveShadow?: boolean;
  alphaTest?: number;
  tintColor?: string;
}) {
  const { scene } = useCachedGLTF(MODEL_PATHS[model]);

  const parts = useMemo(() => {
    const extracted: Array<{ geometry: THREE.BufferGeometry; material: THREE.Material }> = [];
    scene.updateMatrixWorld(true);
    const meshes: THREE.Mesh[] = [];
    scene.traverse((child) => {
      const m = child as THREE.Mesh;
      if (m.isMesh && m.geometry) meshes.push(m);
    });
    const list =
      pickMeshIndex !== undefined && meshes[pickMeshIndex]
        ? [meshes[pickMeshIndex]]
        : meshes;

    // Normalize pivot so each scatter piece sits cleanly around x=0, z=0, min.y=0
    list.forEach((m) => {
      const geo = m.geometry.clone();
      geo.applyMatrix4(m.matrixWorld);
      geo.computeBoundingBox();
      if (geo.boundingBox && list.length === 1) {
        const cx = (geo.boundingBox.min.x + geo.boundingBox.max.x) * 0.5;
        const cz = (geo.boundingBox.min.z + geo.boundingBox.max.z) * 0.5;
        geo.translate(-cx, -geo.boundingBox.min.y, -cz);
      }
      const rawMat = (Array.isArray(m.material) ? m.material[0] : m.material) as THREE.MeshStandardMaterial;
      const mat = rawMat.clone();
      mat.envMapIntensity = 0.58;
      if (tintColor) {
        mat.color.multiply(new THREE.Color(tintColor));
      }
      if (alphaTest !== undefined) {
        mat.alphaTest = alphaTest;
        mat.transparent = false;
        mat.side = THREE.DoubleSide;
        mat.depthWrite = true;
      }
      extracted.push({ geometry: geo, material: mat });
    });
    return extracted;
  }, [scene, pickMeshIndex, alphaTest, tintColor]);

  const refs = useRef<Array<THREE.InstancedMesh | null>>([]);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const col = useMemo(() => new THREE.Color(), []);

  useEffect(() => {
    parts.forEach((_, pIdx) => {
      const im = refs.current[pIdx];
      if (!im) return;
      transforms.forEach((tr, i) => {
        dummy.position.set(tr.x, tr.y, tr.z);
        dummy.rotation.set(tr.rx ?? 0, tr.ry ?? 0, tr.rz ?? 0);
        dummy.scale.set(tr.sx ?? 1, tr.sy ?? tr.sx ?? 1, tr.sz ?? tr.sx ?? 1);
        dummy.updateMatrix();
        im.setMatrixAt(i, dummy.matrix);
        if (tr.color) {
          col.set(tr.color);
          im.setColorAt(i, col);
        }
      });
      im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
      im.computeBoundingSphere();
    });
  }, [parts, transforms, dummy, col]);

  useEffect(() => {
    return () => {
      parts.forEach((p) => {
        p.geometry.dispose();
        p.material.dispose();
      });
    };
  }, [parts]);

  if (transforms.length === 0) return null;

  return (
    <>
      {parts.map((part, idx) => (
        <instancedMesh
          key={`${model}-${idx}`}
          ref={(el) => {
            refs.current[idx] = el;
          }}
          args={[part.geometry, part.material, transforms.length]}
          castShadow={castShadow}
          receiveShadow={receiveShadow}
          frustumCulled
        />
      ))}
    </>
  );
}

export function preloadCoreModels() {
  useGLTF.preload(MODEL_PATHS.elias);
  useGLTF.preload(MODEL_PATHS.mixamoLocomotion);
  useGLTF.preload(MODEL_PATHS.elderRowan);
  useGLTF.preload(MODEL_PATHS.rockMoss1);
  useGLTF.preload(MODEL_PATHS.rockMoss2);
  useGLTF.preload(MODEL_PATHS.grass1);
  useGLTF.preload(MODEL_PATHS.fern);
  useGLTF.preload(MODEL_PATHS.barrel);
  useGLTF.preload(MODEL_PATHS.crate);
  useGLTF.preload(MODEL_PATHS.streetLamp);
}
