import * as THREE from 'three';
import type { AnimalSpeciesId } from '../../data/wildlife/animalDefinitions';

export interface AnimalGLBConfig {
  url: string;
  targetHeight: number; // Real world height in meters (Elias = 1.82m)
  flip180?: boolean; // Set true if model faces -Z instead of +Z
  legTopFrac: number; // Normalized Y (0..1) where upper legs meet belly
  legSplitZFrac: number; // Normalized Z (0..1) splitting front vs back legs
  headStartZFrac: number; // Normalized Z (0..1) where neck/head begins
  headMinYFrac: number; // Normalized Y (0..1) floor for neck/head vertices
  tailEndZFrac: number; // Normalized Z (0..1) where tail extends backward
  tailMinYFrac: number; // Normalized Y (0..1) floor for tail vertices
  hasRearUp?: boolean; // Grizzly bear rear-up roaring attack
  hasStalkCrouch?: boolean; // Big cats low ambush stalk
  isHopper?: boolean; // Rabbit hopping gallop
  roughnessFloor: number;
}

export const ANIMAL_GLB_CONFIGS: Record<AnimalSpeciesId, AnimalGLBConfig> = {
  lion: {
    url: '/assets/animals/lion.glb',
    targetHeight: 1.24,
    legTopFrac: 0.43,
    legSplitZFrac: 0.48,
    headStartZFrac: 0.62,
    headMinYFrac: 0.42,
    tailEndZFrac: 0.14,
    tailMinYFrac: 0.25,
    hasStalkCrouch: true,
    roughnessFloor: 0.86,
  },
  tiger: {
    url: '/assets/animals/tiger.glb',
    targetHeight: 1.18,
    legTopFrac: 0.44,
    legSplitZFrac: 0.46,
    headStartZFrac: 0.66,
    headMinYFrac: 0.42,
    tailEndZFrac: 0.13,
    tailMinYFrac: 0.30,
    hasStalkCrouch: true,
    roughnessFloor: 0.84,
  },
  wolf: {
    url: '/assets/animals/wolf.glb',
    targetHeight: 0.92,
    legTopFrac: 0.46,
    legSplitZFrac: 0.54,
    headStartZFrac: 0.72,
    headMinYFrac: 0.46,
    tailEndZFrac: 0.22,
    tailMinYFrac: 0.30,
    roughnessFloor: 0.88,
  },
  bear: {
    url: '/assets/animals/bear.glb',
    targetHeight: 1.38,
    legTopFrac: 0.36,
    legSplitZFrac: 0.45,
    headStartZFrac: 0.68,
    headMinYFrac: 0.38,
    tailEndZFrac: 0.10,
    tailMinYFrac: 0.35,
    hasRearUp: true,
    roughnessFloor: 0.94,
  },
  fox: {
    url: '/assets/animals/fox.glb',
    targetHeight: 0.64,
    legTopFrac: 0.44,
    legSplitZFrac: 0.50,
    headStartZFrac: 0.66,
    headMinYFrac: 0.44,
    tailEndZFrac: 0.22,
    tailMinYFrac: 0.18,
    hasStalkCrouch: true,
    roughnessFloor: 0.86,
  },
  goat: {
    url: '/assets/animals/goat.glb',
    targetHeight: 1.02, // Horn-tip height (~0.76m shoulder)
    legTopFrac: 0.38,
    legSplitZFrac: 0.40,
    headStartZFrac: 0.58,
    headMinYFrac: 0.40,
    tailEndZFrac: 0.10,
    tailMinYFrac: 0.38,
    roughnessFloor: 0.90,
  },
  cow: {
    url: '/assets/animals/cow.glb',
    targetHeight: 1.54,
    legTopFrac: 0.38,
    legSplitZFrac: 0.40,
    headStartZFrac: 0.66,
    headMinYFrac: 0.44,
    tailEndZFrac: 0.09,
    tailMinYFrac: 0.18,
    roughnessFloor: 0.86,
  },
  deer: {
    url: '/assets/animals/deer.glb',
    targetHeight: 1.88, // Tall antler rack (~1.16m shoulder, taller than Elias!)
    legTopFrac: 0.40,
    legSplitZFrac: 0.38,
    headStartZFrac: 0.58,
    headMinYFrac: 0.46,
    tailEndZFrac: 0.11,
    tailMinYFrac: 0.38,
    roughnessFloor: 0.84,
  },
  rabbit: {
    url: '/assets/animals/rabbit.glb',
    targetHeight: 0.48, // Tall ear-tips — genuinely small meadow hare!
    legTopFrac: 0.26,
    legSplitZFrac: 0.48,
    headStartZFrac: 0.56,
    headMinYFrac: 0.34,
    tailEndZFrac: 0.12,
    tailMinYFrac: 0.20,
    isHopper: true,
    roughnessFloor: 0.92,
  },
  sheep: {
    url: '/assets/animals/sheep.glb',
    targetHeight: 0.90,
    legTopFrac: 0.34,
    legSplitZFrac: 0.42,
    headStartZFrac: 0.64,
    headMinYFrac: 0.42,
    tailEndZFrac: 0.10,
    tailMinYFrac: 0.36,
    roughnessFloor: 0.96,
  },
};

export interface BonePivots {
  root: THREE.Vector3;
  head: THREE.Vector3;
  tail: THREE.Vector3;
  fl: THREE.Vector3;
  fr: THREE.Vector3;
  bl: THREE.Vector3;
  br: THREE.Vector3;
}

export interface PreparedAnimalRig {
  geometry: THREE.BufferGeometry;
  material: THREE.MeshStandardMaterial;
  pivots: BonePivots;
  height: number;
  length: number;
  width: number;
  minZ: number;
  maxZ: number;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / Math.max(1e-5, edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

const rigCache = new Map<AnimalSpeciesId, PreparedAnimalRig>();

// Builds a normalized, ground-aligned (min.y === 0, facing +Z), 7-bone GPU-skinned BufferGeometry
// directly from a loaded CC0 PBR animal GLB — preserving 100% of its diffuse, ORM & normal maps!
export function getOrBuildAnimalRig(
  speciesId: AnimalSpeciesId,
  gltfScene: THREE.Object3D
): PreparedAnimalRig {
  const cached = rigCache.get(speciesId);
  if (cached) return cached;

  const cfg = ANIMAL_GLB_CONFIGS[speciesId];
  let srcMesh: THREE.Mesh | null = null;
  gltfScene.traverse((obj) => {
    if (!srcMesh && (obj as THREE.Mesh).isMesh) {
      srcMesh = obj as THREE.Mesh;
    }
  });
  if (!srcMesh) {
    throw new Error(`No mesh found in animal GLB for ${speciesId}`);
  }
  const mesh = srcMesh as THREE.Mesh;

  // Clone geometry and bake world transform + orientation + exact ground-zero scaling
  const geo = mesh.geometry.clone();
  mesh.updateWorldMatrix(true, false);
  geo.applyMatrix4(mesh.matrixWorld);
  if (cfg.flip180) {
    geo.rotateY(Math.PI);
  }

  geo.computeBoundingBox();
  const rawBox = geo.boundingBox!;
  const rawSize = new THREE.Vector3();
  const rawCenter = new THREE.Vector3();
  rawBox.getSize(rawSize);
  rawBox.getCenter(rawCenter);

  const scale = rawSize.y > 0.001 ? cfg.targetHeight / rawSize.y : 1;
  // Ground hooves/paws EXACTLY at local y = 0, center horizontally on (0, z_center)
  geo.translate(-rawCenter.x, -rawBox.min.y, -rawCenter.z);
  geo.scale(scale, scale, scale);
  geo.computeBoundingBox();
  geo.computeBoundingSphere();

  const box = geo.boundingBox!;
  const size = new THREE.Vector3();
  box.getSize(size);
  const H = size.y;
  const L = size.z;
  const W = size.x;
  const minZ = box.min.z;

  // Measure real front/back leg centers from lower 24% of mesh vertices for natural hip/shoulder pivots
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const count = pos.count;
  const flSum = new THREE.Vector3();
  const frSum = new THREE.Vector3();
  const blSum = new THREE.Vector3();
  const brSum = new THREE.Vector3();
  let flC = 0, frC = 0, blC = 0, brC = 0;

  const legPivotY = H * cfg.legTopFrac;
  const splitZ = minZ + L * cfg.legSplitZFrac;

  for (let i = 0; i < count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    if (y < H * 0.24) {
      if (z >= splitZ) {
        if (x >= 0) { flSum.x += x; flSum.z += z; flC++; }
        else { frSum.x += x; frSum.z += z; frC++; }
      } else {
        if (x >= 0) { blSum.x += x; blSum.z += z; blC++; }
        else { brSum.x += x; brSum.z += z; brC++; }
      }
    }
  }

  const pivots: BonePivots = {
    root: new THREE.Vector3(0, H * 0.45, 0),
    head: new THREE.Vector3(0, H * (cfg.headMinYFrac + 0.14), minZ + L * cfg.headStartZFrac),
    tail: new THREE.Vector3(0, H * Math.min(0.68, cfg.tailMinYFrac + 0.22), minZ + L * cfg.tailEndZFrac),
    fl: new THREE.Vector3(flC ? flSum.x / flC : W * 0.22, legPivotY, flC ? flSum.z / flC : L * 0.22),
    fr: new THREE.Vector3(frC ? frSum.x / frC : -W * 0.22, legPivotY, frC ? frSum.z / frC : L * 0.22),
    bl: new THREE.Vector3(blC ? blSum.x / blC : W * 0.22, legPivotY, blC ? blSum.z / blC : -L * 0.22),
    br: new THREE.Vector3(brC ? brSum.x / brC : -W * 0.22, legPivotY, brC ? brSum.z / brC : -L * 0.22),
  };

  // Compute smooth 7-bone anatomical skinIndex & skinWeight per vertex (zero seams!)
  // Bones: 0=root, 1=head, 2=tail, 3=FL, 4=FR, 5=BL, 6=BR
  const skinIndices = new Uint16Array(count * 4);
  const skinWeights = new Float32Array(count * 4);

  for (let i = 0; i < count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const ny = y / H;
    const nz = (z - minZ) / L;

    let wHead = 0;
    let wTail = 0;
    let wFL = 0;
    let wFR = 0;
    let wBL = 0;
    let wBR = 0;

    // 1. Legs: smooth ramp from belly/hip (0) down to hooves/paws (1)
    const legRamp = smoothstep(cfg.legTopFrac + 0.06, cfg.legTopFrac - 0.14, ny);
    if (legRamp > 0.001) {
      const frontBlend = smoothstep(cfg.legSplitZFrac - 0.06, cfg.legSplitZFrac + 0.06, nz);
      const backBlend = 1 - frontBlend;
      if (x >= 0) {
        wFL = legRamp * frontBlend;
        wBL = legRamp * backBlend;
      } else {
        wFR = legRamp * frontBlend;
        wBR = legRamp * backBlend;
      }
    }

    // 2. Neck & Head: smooth forward/upward bend (excluded from strong leg vertices)
    const headZ = smoothstep(cfg.headStartZFrac - 0.08, cfg.headStartZFrac + 0.14, nz);
    const headY = smoothstep(cfg.headMinYFrac - 0.08, cfg.headMinYFrac + 0.10, ny);
    wHead = headZ * headY * (1 - legRamp * 0.85);

    // 3. Tail: rear extension excluding strong hind legs
    const tailZ = smoothstep(cfg.tailEndZFrac + 0.08, cfg.tailEndZFrac - 0.06, nz);
    const tailY = smoothstep(cfg.tailMinYFrac - 0.06, cfg.tailMinYFrac + 0.08, ny);
    wTail = tailZ * tailY * (1 - legRamp * 0.78);

    const sumParts = wHead + wTail + wFL + wFR + wBL + wBR;
    let wRoot = Math.max(0, 1 - sumParts);
    let norm = wRoot + sumParts;
    if (norm < 1e-5) { wRoot = 1; norm = 1; }

    // Keep top 4 influencing bones sorted descending
    const pairs: Array<[number, number]> = [
      [0, wRoot / norm],
      [1, wHead / norm],
      [2, wTail / norm],
      [3, wFL / norm],
      [4, wFR / norm],
      [5, wBL / norm],
      [6, wBR / norm],
    ].filter((pair) => pair[1] > 0.002) as Array<[number, number]>;
    pairs.sort((a, b) => b[1] - a[1]);

    let keptSum = 0;
    const top4 = pairs.slice(0, 4);
    for (const [, wt] of top4) keptSum += wt;
    for (let k = 0; k < 4; k++) {
      if (k < top4.length && keptSum > 0) {
        skinIndices[i * 4 + k] = top4[k][0];
        skinWeights[i * 4 + k] = top4[k][1] / keptSum;
      } else {
        skinIndices[i * 4 + k] = 0;
        skinWeights[i * 4 + k] = 0;
      }
    }
  }

  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));

  // Preserve original embedded PBR maps (diffuse + ORM + normal) while eliminating metallic plastic shine on fur!
  const rawMat = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material) as THREE.MeshStandardMaterial;
  const mat = rawMat.clone();
  mat.metalness = 0.0;
  mat.metalnessMap = null; // Disable metallic channel of AI ORM so fur/wool/hide never turns shiny!
  mat.roughness = Math.max(cfg.roughnessFloor, rawMat.roughnessMap ? 1.0 : rawMat.roughness);
  mat.envMapIntensity = 0.56;
  mat.side = THREE.FrontSide;
  mat.needsUpdate = true;

  const rig: PreparedAnimalRig = {
    geometry: geo,
    material: mat,
    pivots,
    height: H,
    length: L,
    width: W,
    minZ: box.min.z,
    maxZ: box.max.z,
  };
  rigCache.set(speciesId, rig);
  return rig;
}

export function createAnimalSkeletonInstance(pivots: BonePivots): {
  rootBone: THREE.Bone;
  bones: Record<'root' | 'head' | 'tail' | 'fl' | 'fr' | 'bl' | 'br', THREE.Bone>;
  skeleton: THREE.Skeleton;
} {
  const root = new THREE.Bone();
  root.position.copy(pivots.root);

  const mkChild = (target: THREE.Vector3) => {
    const b = new THREE.Bone();
    b.position.copy(target).sub(pivots.root);
    root.add(b);
    return b;
  };

  const head = mkChild(pivots.head);
  const tail = mkChild(pivots.tail);
  const fl = mkChild(pivots.fl);
  const fr = mkChild(pivots.fr);
  const bl = mkChild(pivots.bl);
  const br = mkChild(pivots.br);

  const boneList = [root, head, tail, fl, fr, bl, br];
  const skeleton = new THREE.Skeleton(boneList);
  return { rootBone: root, bones: { root, head, tail, fl, fr, bl, br }, skeleton };
}
