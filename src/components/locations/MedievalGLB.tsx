import { useMemo } from 'react';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { MODEL_PATHS, type PropModelKey } from '../../systems/ModelAssets';
import { createPBRMaterial } from '../../systems/TextureLibrary';

// Generates crisp physical-meter box-projected UVs for geometries lacking UVs
// so Poly Haven 1K PBR albedo/normal/ARM maps tile naturally with ZERO stretching!
function applyBoxUVs(geometry: THREE.BufferGeometry, scale = 0.28) {
  const geo = geometry.index ? geometry.toNonIndexed() : geometry;
  if (!geo.attributes.normal) geo.computeVertexNormals();
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const nrm = geo.attributes.normal as THREE.BufferAttribute;
  const uvs = new Float32Array(pos.count * 2);

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const nx = Math.abs(nrm.getX(i));
    const ny = Math.abs(nrm.getY(i));
    const nz = Math.abs(nrm.getZ(i));

    if (ny >= nx && ny >= nz) {
      uvs[i * 2] = x * scale;
      uvs[i * 2 + 1] = z * scale;
    } else if (nx >= ny && nx >= nz) {
      uvs[i * 2] = z * scale;
      uvs[i * 2 + 1] = y * scale;
    } else {
      uvs[i * 2] = x * scale;
      uvs[i * 2 + 1] = y * scale;
    }
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  return geo;
}

// Shared cached PBR material palette upgrading Quaternius flat-shaded medieval architecture to realistic PBR!
let cachedPalette: Record<string, THREE.MeshStandardMaterial> | null = null;

function getMedievalPalette(): Record<string, THREE.MeshStandardMaterial> {
  if (cachedPalette) return cachedPalette;

  cachedPalette = {
    oak: createPBRMaterial('oak_planks', { repeat: [1, 1], color: '#cbb9a2', roughness: 0.9, normalScale: 1.35, aoIntensity: 0 }),
    oakLight: createPBRMaterial('oak_planks', { repeat: [1, 1], color: '#dfd0bc', roughness: 0.88, normalScale: 1.25, aoIntensity: 0 }),
    oakDark: createPBRMaterial('grey_planks', { repeat: [1, 1], color: '#9c8b78', roughness: 0.92, normalScale: 1.4, aoIntensity: 0 }),
    plaster: createPBRMaterial('plaster', { repeat: [1, 1], color: '#ded4bf', roughness: 0.95, normalScale: 1.25, aoIntensity: 0 }),
    beige: createPBRMaterial('plaster', { repeat: [1, 1], color: '#d0c4ac', roughness: 0.95, normalScale: 1.2, aoIntensity: 0 }),
    stoneLight: createPBRMaterial('old_stone', { repeat: [1, 1], color: '#cec8be', roughness: 0.94, normalScale: 1.4, aoIntensity: 0 }),
    stoneDark: createPBRMaterial('mossy_stone', { repeat: [1, 1], color: '#b4b8aa', roughness: 0.95, normalScale: 1.45, aoIntensity: 0 }),
    roofThatch: createPBRMaterial('thatch_roof', { repeat: [1, 1], color: '#b8a07a', roughness: 0.97, normalScale: 1.45, aoIntensity: 0 }),
    roofSlate: createPBRMaterial('slate_roof', { repeat: [1, 1], color: '#929b9f', roughness: 0.9, normalScale: 1.35, aoIntensity: 0 }),
    roofWarm: createPBRMaterial('slate_roof', { repeat: [1, 1], color: '#a87d68', roughness: 0.92, normalScale: 1.35, aoIntensity: 0 }),
    fabric: createPBRMaterial('plaster', { repeat: [1, 1], color: '#8f5b46', roughness: 0.98, normalScale: 0.65, aoIntensity: 0 }),
    fabricAlt: createPBRMaterial('plaster', { repeat: [1, 1], color: '#5b6c52', roughness: 0.98, normalScale: 0.65, aoIntensity: 0 }),
    windowGlow: new THREE.MeshStandardMaterial({
      color: '#ffdb9e',
      emissive: '#ff9b3d',
      emissiveIntensity: 1.25,
      roughness: 0.25,
      metalness: 0.3,
      toneMapped: false,
    }),
    metal: new THREE.MeshStandardMaterial({
      color: '#464440',
      roughness: 0.48,
      metalness: 0.8,
    }),
  };
  // Clear aoMap when geometries only carry primary UV channel (prevents black corner quoins!)
  Object.values(cachedPalette).forEach((m) => {
    m.aoMap = null;
    m.envMapIntensity = 0.72;
  });
  return cachedPalette;
}

function pickMaterial(rawName: string, roofOverride?: 'thatch' | 'slate' | 'warm'): THREE.MeshStandardMaterial {
  const pal = getMedievalPalette();
  const n = (rawName || '').toLowerCase();
  if (n.includes('window') || n.includes('glass')) return pal.windowGlow;
  if (n.includes('rooftiles_red')) return roofOverride === 'thatch' ? pal.roofThatch : pal.roofWarm;
  if (n.includes('roof')) {
    if (roofOverride === 'thatch') return pal.roofThatch;
    if (roofOverride === 'warm') return pal.roofWarm;
    return pal.roofSlate;
  }
  if (n.includes('stone_dark')) return pal.stoneDark;
  if (n.includes('stone')) return pal.stoneLight;
  if (n.includes('darkwood') || n.includes('wood_side')) return pal.oakDark;
  if (n.includes('wood_light')) return pal.oakLight;
  if (n.includes('wood')) return pal.oak;
  if (n.includes('plaster')) return pal.plaster;
  if (n.includes('beige') || n.includes('bag')) return pal.beige;
  if (n.includes('red')) return pal.fabric;
  if (n.includes('green')) return pal.fabricAlt;
  if (n.includes('metal') || n.includes('iron') || n.includes('black')) return pal.metal;
  return pal.oak;
}

export function MedievalGLBBuilding({
  model,
  position,
  rotationY = 0,
  targetHeight,
  sink = 0.22,
  roofOverride,
  uvScale = 0.3,
  plasterTint,
  castShadow = true,
  receiveShadow = true,
}: {
  model: PropModelKey;
  position: [number, number, number];
  rotationY?: number;
  targetHeight: number;
  sink?: number;
  roofOverride?: 'thatch' | 'slate' | 'warm';
  uvScale?: number;
  plasterTint?: string;
  castShadow?: boolean;
  receiveShadow?: boolean;
}) {
  const { scene } = useGLTF(MODEL_PATHS[model]);

  const { builtScene, normScale, offsetY } = useMemo(() => {
    const clone = scene.clone(true);
    clone.updateMatrixWorld(true);

    const box = new THREE.Box3().setFromObject(clone);
    const sz = new THREE.Vector3();
    box.getSize(sz);
    const s = sz.y > 0.01 ? targetHeight / sz.y : 1;
    const oy = -box.min.y * s - sink;

    clone.traverse((child) => {
      const m = child as THREE.Mesh;
      if (!m.isMesh || !m.geometry) return;
      const rawMat = (Array.isArray(m.material) ? m.material[0] : m.material) as THREE.Material;
      const chosen = pickMaterial(rawMat?.name || m.name, roofOverride);
      // Multiply by scale s so UVs tile strictly in physical world meters (sharp crisp planks & stone!)
      m.geometry = applyBoxUVs(m.geometry, uvScale * s);
      if (plasterTint && (rawMat?.name || '').toLowerCase().includes('plaster')) {
        const tinted = chosen.clone();
        tinted.color.multiply(new THREE.Color(plasterTint));
        m.material = tinted;
      } else {
        m.material = chosen;
      }
      m.castShadow = castShadow;
      m.receiveShadow = receiveShadow;
    });

    return { builtScene: clone, normScale: s, offsetY: oy };
  }, [scene, targetHeight, sink, roofOverride, uvScale, plasterTint, castShadow, receiveShadow]);

  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <primitive object={builtScene} scale={normScale} position={[0, offsetY, 0]} />
    </group>
  );
}
