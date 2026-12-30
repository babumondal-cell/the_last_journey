import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { useAnimations } from '@react-three/drei';
import * as THREE from 'three';
import { SkeletonUtils } from 'three-stdlib';
import { useGameStore, type FacialExpressionId } from '../../store/useGameStore';
import { MODEL_PATHS, useCachedGLTF } from '../../systems/ModelAssets';
import { getOrStartTexture } from '../../systems/LoadingManager';
import { fishingRuntime, playerRuntime, type PlayerAnimState } from '../../utils/playerState';
import { wildlifeRegistry } from '../../systems/wildlife/AnimalRegistry';

// Builds a true FLAT beveled leather shoulder strap ribbon aligned along a torso CatmullRomCurve3
function createFlatStrapGeometry(
  curve: THREE.CatmullRomCurve3,
  width = 0.044,
  thickness = 0.008,
  segs = 22
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const p = new THREE.Vector3();
  const tan = new THREE.Vector3();
  const normalOut = new THREE.Vector3();
  const side = new THREE.Vector3();

  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    curve.getPointAt(t, p);
    curve.getTangentAt(t, tan).normalize();
    // Outward vector from torso center line so the flat face hugs chest/shoulder naturally
    normalOut.set(p.x, 0.25, p.z).normalize();
    side.crossVectors(tan, normalOut).normalize();
    normalOut.crossVectors(side, tan).normalize();

    const hw = width * 0.5;
    const ht = thickness * 0.5;
    const corners = [
      p.clone().addScaledVector(side, -hw).addScaledVector(normalOut, ht),
      p.clone().addScaledVector(side, hw).addScaledVector(normalOut, ht),
      p.clone().addScaledVector(side, hw).addScaledVector(normalOut, -ht),
      p.clone().addScaledVector(side, -hw).addScaledVector(normalOut, -ht),
    ];
    for (let c = 0; c < 4; c++) {
      positions.push(corners[c].x, corners[c].y, corners[c].z);
      uvs.push(t * 2.2, c === 0 || c === 3 ? 0 : 1);
    }
  }
  for (let i = 0; i < segs; i++) {
    const a = i * 4;
    const b = (i + 1) * 4;
    // Front, Right, Back, Left quads
    for (let f = 0; f < 4; f++) {
      const f2 = (f + 1) % 4;
      indices.push(a + f, b + f, b + f2);
      indices.push(a + f, b + f2, a + f2);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

// Smooth sculpted closed medieval leather boot upper (local +Y = heel->toe, +Z = UP, -Z = sole!)
// Left/right asymmetric forefoot curve, rounded closed toe box, high instep vamp, snug ankle counter.
function createClosedBootUpperGeo(isLeft: boolean): THREE.BufferGeometry {
  const lenSegs = 18;
  const radSegs = 16;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  // In LeftFoot local coords, +X points world -X (right), so outer left edge is -X!
  const sideFlip = isLeft ? -1 : 1;

  for (let i = 0; i <= lenSegs; i++) {
    const t = i / lenSegs; // 0 = back heel (-0.068), 1 = rounded closed toe (+0.188)
    const y = THREE.MathUtils.lerp(-0.068, 0.188, t);

    // Sleek anatomical men's medieval boot width profile (total max width ~9.6cm)
    let halfW = 0.04;
    if (t < 0.25) halfW = THREE.MathUtils.lerp(0.036, 0.041, t / 0.25);
    else if (t < 0.48) halfW = THREE.MathUtils.lerp(0.041, 0.038, (t - 0.25) / 0.23); // arch waist
    else if (t < 0.72) halfW = THREE.MathUtils.lerp(0.038, 0.048, (t - 0.48) / 0.24); // ball of foot
    else halfW = 0.048 * Math.pow(Math.max(0.02, Math.cos(((t - 0.72) / 0.28) * Math.PI * 0.495)), 0.72);

    // Subtle outward little-toe asymmetry matching a real human foot
    const xOffset = sideFlip * Math.sin(t * Math.PI) * 0.004;

    // Slight upward toe spring at very front so walking rolls cleanly
    const soleZ = -0.104 + Math.pow(Math.max(0, (t - 0.7) / 0.3), 2) * 0.015;

    // Upper vamp height: tall closed ankle collar at back -> sloped instep -> rounded closed toe dome
    let topZ = -0.02;
    if (t < 0.28) topZ = THREE.MathUtils.lerp(0.032, 0.022, t / 0.28);
    else if (t < 0.58) topZ = THREE.MathUtils.lerp(0.022, -0.034, (t - 0.28) / 0.30);
    else topZ = THREE.MathUtils.lerp(-0.034, -0.082, Math.pow(Math.max(0, (t - 0.58) / 0.42), 0.78));

    const midZ = (soleZ + topZ) * 0.5;
    const radZ = Math.max(0.006, (topZ - soleZ) * 0.5);

    for (let j = 0; j <= radSegs; j++) {
      const phi = (j / radSegs) * Math.PI * 2;
      const s = Math.sin(phi);
      const c = Math.cos(phi);
      // Flat sturdy sole bottom (-Z) & fuller sculpted leather dome on top (+Z)
      const zLocal = c >= 0 ? midZ + c * radZ * 1.06 : THREE.MathUtils.lerp(soleZ, midZ, (c + 1) * 0.65);
      const xLocal = xOffset + s * halfW * (c >= 0 ? 0.96 : 1.02);
      positions.push(xLocal, y, zLocal);
      uvs.push(j / radSegs, t);
    }
  }

  const stride = radSegs + 1;
  for (let i = 0; i < lenSegs; i++) {
    for (let j = 0; j < radSegs; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + j + 1;
      const d = i * stride + j + 1;
      indices.push(a, d, b);
      indices.push(b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

// Anatomical stitched Goodyear-welted boot outsole + distinct stacked heel block
function createBootSoleGeo(isLeft: boolean): THREE.BufferGeometry {
  const sideFlip = isLeft ? -1 : 1;
  const s = new THREE.Shape();
  s.moveTo(-0.036, -0.068);
  s.quadraticCurveTo(-0.044, 0.0, -0.039, 0.055);
  s.quadraticCurveTo(-0.048 + sideFlip * 0.004, 0.115, -0.038 + sideFlip * 0.005, 0.162);
  s.quadraticCurveTo(0.0 + sideFlip * 0.004, 0.194, 0.038 + sideFlip * 0.005, 0.162);
  s.quadraticCurveTo(0.05 + sideFlip * 0.004, 0.115, 0.04, 0.055);
  s.quadraticCurveTo(0.044, 0.0, 0.036, -0.068);
  s.quadraticCurveTo(0.0, -0.078, -0.036, -0.068);

  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.014,
    bevelEnabled: true,
    bevelSize: 0.003,
    bevelThickness: 0.003,
    bevelSegments: 2,
    curveSegments: 12,
  });
  // Slight upward toe spring on front of outsole
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const py = pos.getY(i);
    if (py > 0.105) {
      const u = (py - 0.105) / 0.09;
      pos.setZ(i, pos.getZ(i) + u * u * 0.014);
    }
  }
  geo.translate(0, 0, -0.118);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

// Strips bare-skin foot & lower-ankle triangles from Wolf3D_Body so zero toes/skin ever poke out of closed boots!
function stripFootTrianglesFromSkinnedMesh(mesh: THREE.SkinnedMesh) {
  const geo = mesh.geometry;
  const idx = geo.index;
  const jts = geo.attributes.skinIndex;
  const wts = geo.attributes.skinWeight;
  if (!idx || !jts || !wts || !mesh.skeleton) return;

  const footBoneIndices = new Set<number>();
  mesh.skeleton.bones.forEach((b, bi) => {
    const n = b.name.toLowerCase();
    if (n.includes('foot') || n.includes('toe')) footBoneIndices.add(bi);
  });
  if (footBoneIndices.size === 0) return;

  const src = idx.array;
  const kept: number[] = [];
  const isFootVert = (vi: number) => {
    // Dominant weight belongs to foot/toe
    let maxW = -1;
    let domJ = -1;
    for (let k = 0; k < 4; k++) {
      const w = wts.getComponent(vi, k);
      if (w > maxW) {
        maxW = w;
        domJ = jts.getComponent(vi, k);
      }
    }
    return footBoneIndices.has(domJ);
  };

  for (let i = 0; i < src.length; i += 3) {
    const a = src[i];
    const b = src[i + 1];
    const c = src[i + 2];
    if (isFootVert(a) || isFootVert(b) || isFootVert(c)) continue;
    kept.push(a, b, c);
  }
  const cloned = geo.clone();
  cloned.setIndex(kept);
  cloned.computeBoundingSphere();
  mesh.geometry = cloned;
}

// Subtle layered organic hair-clump vertex sculpting directly on Wolf3D_Hair (zero detached plastic cards!)
function sculptLayeredHairGeometry(rawGeo: THREE.BufferGeometry): THREE.BufferGeometry {
  const geo = rawGeo.clone();
  if (!geo.attributes.normal) geo.computeVertexNormals();
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const nrm = geo.attributes.normal as THREE.BufferAttribute;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    // Keep forehead & eyes cleanly open — only add tousled layered volume on crown, temples, sides & nape!
    const eyeGuard = z > 0.065 && y < 1.76 ? THREE.MathUtils.clamp((y - 1.70) / 0.06, 0, 1) : 1.0;
    const crownMask = THREE.MathUtils.clamp((y - 1.63) / 0.14, 0, 1) * eyeGuard;
    // Multi-frequency organic layered hair locks (tapered tufts + asymmetry)
    const tuft1 = Math.sin(x * 46.0 + z * 28.0) * Math.cos(y * 34.0 + x * 18.0);
    const tuft2 = Math.sin(z * 62.0 - y * 24.0) * 0.55;
    const crownLift = y > 1.79 ? (y - 1.79) * 0.22 : 0;
    const disp = (Math.max(-0.2, tuft1 * 0.0058 + tuft2 * 0.0038) + crownLift) * crownMask;
    pos.setXYZ(
      i,
      x + nrm.getX(i) * disp,
      y + nrm.getY(i) * disp * 0.72 + crownLift * 0.35,
      z + nrm.getZ(i) * disp
    );
  }
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

// Creates a smooth rounded/beveled leather-good or pouch geometry with zero harsh box corners
function createRoundedBoxGeo(w: number, h: number, d: number, r = 0.028, bevelSegs = 4): THREE.ExtrudeGeometry {
  const hw = w * 0.5 - r;
  const hh = h * 0.5 - r;
  const shape = new THREE.Shape();
  shape.moveTo(-hw, -hh - r);
  shape.lineTo(hw, -hh - r);
  shape.quadraticCurveTo(hw + r, -hh - r, hw + r, -hh);
  shape.lineTo(hw + r, hh);
  shape.quadraticCurveTo(hw + r, hh + r, hw, hh + r);
  shape.lineTo(-hw, hh + r);
  shape.quadraticCurveTo(-hw - r, hh + r, -hw - r, hh);
  shape.lineTo(-hw - r, -hh);
  shape.quadraticCurveTo(-hw - r, -hh - r, -hw, -hh - r);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.01, d - r * 2),
    bevelEnabled: true,
    bevelSegments: bevelSegs,
    steps: 1,
    bevelSize: r * 0.85,
    bevelThickness: r * 0.85,
  });
  geo.center();
  geo.computeVertexNormals();
  return geo;
}

// Target weights for ARKit/Oculus facial morph targets on Elias's Ready Player Me head mesh
const EXPRESSION_TARGETS: Record<Exclude<FacialExpressionId, 'auto'> | 'talking', Record<string, number>> = {
  neutral: {},
  smile: {
    mouthSmileLeft: 0.72,
    mouthSmileRight: 0.72,
    mouthSmile: 0.45,
    cheekSquintLeft: 0.36,
    cheekSquintRight: 0.36,
    eyeSquintLeft: 0.22,
    eyeSquintRight: 0.22,
    mouthDimpleLeft: 0.24,
    mouthDimpleRight: 0.24,
  },
  sad: {
    mouthFrownLeft: 0.68,
    mouthFrownRight: 0.68,
    browInnerUp: 0.86,
    mouthShrugLower: 0.25,
    mouthLowerDownLeft: 0.16,
    mouthLowerDownRight: 0.16,
    eyesLookDown: 0.32,
  },
  fear: {
    eyeWideLeft: 0.88,
    eyeWideRight: 0.88,
    browInnerUp: 0.92,
    browOuterUpLeft: 0.64,
    browOuterUpRight: 0.64,
    jawOpen: 0.36,
    mouthStretchLeft: 0.46,
    mouthStretchRight: 0.46,
  },
  determined: {
    browDownLeft: 0.62,
    browDownRight: 0.62,
    eyeSquintLeft: 0.26,
    eyeSquintRight: 0.26,
    mouthPressLeft: 0.28,
    mouthPressRight: 0.28,
  },
  talking: {
    mouthSmileLeft: 0.22,
    mouthSmileRight: 0.22,
    browOuterUpLeft: 0.18,
    browOuterUpRight: 0.18,
  },
};

const ALL_EXPR_KEYS = Array.from(
  new Set([
    ...Object.values(EXPRESSION_TARGETS).flatMap((d) => Object.keys(d)),
    'eyeBlinkLeft',
    'eyeBlinkRight',
    'eyesClosed',
    'eyesLookUp',
    'eyesLookDown',
    'jawOpen',
    'viseme_aa',
    'viseme_E',
    'viseme_O',
  ])
);

// Retargets Mixamo Soldier.glb clips safely onto Elias's RPM skeleton for torso/head breathing only.
// Excludes Shoulder/Arm/ForeArm AND UpLeg/Leg/Foot tracks whose rest-pose axes differ drastically
// between Soldier.glb and RPM (all limbs are solved below in exact character-local coordinates!).
function retargetMixamoClips(sourceClips: THREE.AnimationClip[]): THREE.AnimationClip[] {
  const skip = new Set([
    'Hips.position',
    'LeftShoulder.quaternion',
    'RightShoulder.quaternion',
    'LeftArm.quaternion',
    'RightArm.quaternion',
    'LeftForeArm.quaternion',
    'RightForeArm.quaternion',
    'LeftUpLeg.quaternion',
    'RightUpLeg.quaternion',
    'LeftLeg.quaternion',
    'RightLeg.quaternion',
    'LeftFoot.quaternion',
    'RightFoot.quaternion',
    'LeftToeBase.quaternion',
    'RightToeBase.quaternion',
  ]);
  return sourceClips
    .filter((c) => c.name === 'Idle' || c.name === 'Walk' || c.name === 'Run')
    .map((clip) => {
      const cloned = clip.clone();
      const tracks: THREE.KeyframeTrack[] = [];
      for (const tr of cloned.tracks) {
        const cleanName = tr.name.replace('mixamorig:', '');
        if (skip.has(cleanName)) continue;
        if (cleanName.endsWith('.quaternion')) {
          tr.name = cleanName;
          tracks.push(tr);
        }
      }
      return new THREE.AnimationClip(cloned.name, cloned.duration, tracks);
    });
}

// Reusable temp math objects for zero-GC world-space bone aiming
const _tmpParentQ = new THREE.Quaternion();
const _tmpRootQ = new THREE.Quaternion();
const _tmpLocalDir = new THREE.Vector3();
const _tmpUp = new THREE.Vector3(0, 1, 0);
const _tmpTargetQ = new THREE.Quaternion();
const _tmpBasisX = new THREE.Vector3();
const _tmpBasisY = new THREE.Vector3();
const _tmpBasisZ = new THREE.Vector3();
const _tmpMat4 = new THREE.Matrix4();
const _tmpFwdRef = new THREE.Vector3(0, 0, 1);
const _tmpUpRef = new THREE.Vector3(0, 1, 0);
const _tmpCurlQ = new THREE.Quaternion();
const _tmpCurlEul = new THREE.Euler();
const _lArmDir = new THREE.Vector3();
const _rArmDir = new THREE.Vector3();
const _lForeDir = new THREE.Vector3();
const _rForeDir = new THREE.Vector3();
const _lThighDir = new THREE.Vector3();
const _rThighDir = new THREE.Vector3();
const _lShinDir = new THREE.Vector3();
const _rShinDir = new THREE.Vector3();
const _lFootDir = new THREE.Vector3();
const _rFootDir = new THREE.Vector3();

function aimBoneLocal(
  bone: THREE.Bone | undefined,
  characterRoot: THREE.Object3D | null,
  desiredCharSpaceDir: THREE.Vector3,
  slerpAlpha: number
) {
  if (!bone || !bone.parent || !characterRoot) return;
  bone.parent.updateWorldMatrix(true, false);
  characterRoot.getWorldQuaternion(_tmpRootQ);
  bone.parent.getWorldQuaternion(_tmpParentQ);
  _tmpLocalDir
    .copy(desiredCharSpaceDir)
    .normalize()
    .applyQuaternion(_tmpRootQ)
    .applyQuaternion(_tmpParentQ.invert());
  _tmpTargetQ.setFromUnitVectors(_tmpUp, _tmpLocalDir);
  bone.quaternion.slerp(_tmpTargetQ, slerpAlpha);
  bone.updateMatrixWorld(false);
}

// Orthonormal roll-locked solver: pins BOTH local +Y (bone direction) AND local +Z (front/up reference)
// so legs never twist sideways and boot soles (-Z) always sit strictly flat facing DOWN onto the ground!
function aimBoneWithRef(
  bone: THREE.Bone | undefined,
  characterRoot: THREE.Object3D | null,
  desiredCharY: THREE.Vector3,
  desiredCharZRef: THREE.Vector3,
  slerpAlpha: number
) {
  if (!bone || !bone.parent || !characterRoot) return;
  bone.parent.updateWorldMatrix(true, false);
  characterRoot.getWorldQuaternion(_tmpRootQ);
  bone.parent.getWorldQuaternion(_tmpParentQ).invert();

  _tmpBasisY.copy(desiredCharY).normalize().applyQuaternion(_tmpRootQ).applyQuaternion(_tmpParentQ);
  _tmpBasisZ.copy(desiredCharZRef).normalize().applyQuaternion(_tmpRootQ).applyQuaternion(_tmpParentQ);
  // Orthonormalize: X = Y x Z (right-handed), then Z = X x Y
  _tmpBasisX.crossVectors(_tmpBasisY, _tmpBasisZ);
  if (_tmpBasisX.lengthSq() < 1e-6) {
    _tmpBasisX.set(-1, 0, 0);
  } else {
    _tmpBasisX.normalize();
  }
  _tmpBasisZ.crossVectors(_tmpBasisX, _tmpBasisY).normalize();

  _tmpMat4.makeBasis(_tmpBasisX, _tmpBasisY, _tmpBasisZ);
  _tmpTargetQ.setFromRotationMatrix(_tmpMat4);
  bone.quaternion.slerp(_tmpTargetQ, slerpAlpha);
  bone.updateMatrixWorld(false);
}

// Young male medieval traveler Elias matching the uploaded reference portrait:
// Natural 1.85m proportions, messy dark hair, fair warm skin with subtle scar,
// weathered olive-moss cloak with gold edge trim, crimson waist sash, and leather map satchel.
export function EliasTraveler({
  animState = 'idle',
  moveSpeed = 0,
  hasLantern = false,
}: {
  animState: PlayerAnimState;
  moveSpeed: number;
  hasLantern?: boolean;
}) {
  const rootRef = useRef<THREE.Group>(null);
  const bodyPivotRef = useRef<THREE.Group>(null);
  const cloakRef = useRef<THREE.Mesh>(null);
  const lanternLightRef = useRef<THREE.PointLight>(null);
  const spearMeshRef = useRef<THREE.Group | null>(null);
  const bowMeshRef = useRef<THREE.Group | null>(null);

  const { scene: eliasScene } = useCachedGLTF(MODEL_PATHS.elias);
  const { animations: mixamoAnims } = useCachedGLTF(MODEL_PATHS.mixamoLocomotion);

  const retargetedClips = useMemo(() => retargetMixamoClips(mixamoAnims), [mixamoAnims]);

  const { clonedScene, normScale, offsetY, bones, faceMeshes, createdMaterials, createdGeos, fingerRestQuats } = useMemo(() => {
    const clone = SkeletonUtils.clone(eliasScene);
    clone.updateMatrixWorld(true);

    // Cached high-resolution UV-matched PBR textures (flipY: false matches glTF top-left UV origin!)
    const loadGLB = (file: string, srgb: boolean) =>
      getOrStartTexture(`/assets/textures/elias/${file}`, { srgb, flipY: false, anisotropy: 8 });

    const faceAlbedo = loadGLB('face_albedo.jpg', true);
    const faceNormal = loadGLB('face_normal.jpg', false);
    const faceRough = loadGLB('face_roughness.jpg', false);
    const bodyAlbedo = loadGLB('body_albedo.jpg', true);
    const bodyRough = loadGLB('body_roughness.jpg', false);
    const eyeAlbedo = loadGLB('eye_albedo.jpg', true);
    const hairAlbedo = loadGLB('hair_albedo.jpg', true);
    const hairNormal = loadGLB('hair_normal.jpg', false);
    const topAlbedo = loadGLB('top_albedo.jpg', true);
    const topNormal = loadGLB('top_normal.jpg', false);
    const topRough = loadGLB('top_roughness.jpg', false);
    const botAlbedo = loadGLB('bottom_albedo.jpg', true);
    const botNormal = loadGLB('bottom_normal.jpg', false);

    const boneMap: Record<string, THREE.Bone> = {};
    const morphMeshes: Array<{ mesh: THREE.Mesh; dict: Record<string, number>; influences: number[] }> = [];
    const matList: THREE.Material[] = [];
    const geoList: THREE.BufferGeometry[] = [];
    const fingerRests: Record<string, THREE.Quaternion> = {};

    clone.traverse((child) => {
      if ((child as THREE.Bone).isBone) {
        const b = child as THREE.Bone;
        boneMap[b.name] = b;
        // Store rest quaternions for all finger joints so live natural curl never drifts!
        if (
          b.name.includes('HandIndex') ||
          b.name.includes('HandMiddle') ||
          b.name.includes('HandRing') ||
          b.name.includes('HandPinky') ||
          b.name.includes('HandThumb')
        ) {
          fingerRests[b.name] = b.quaternion.clone();
        }
      }
      const mesh = child as THREE.Mesh;
      if (mesh.isMesh) {
        mesh.castShadow = true;
        mesh.receiveShadow = true;

        // Hide oversized low-cut sandal-like GLB footwear completely (replaced by sculpted closed medieval boots!)
        if (mesh.name.toLowerCase().includes('footwear')) {
          mesh.visible = false;
          return;
        }

        // Remove bare-skin foot triangles so zero skin can ever poke out through the closed boots
        if (mesh.name === 'Wolf3D_Body' && (mesh as THREE.SkinnedMesh).isSkinnedMesh) {
          stripFootTrianglesFromSkinnedMesh(mesh as THREE.SkinnedMesh);
          geoList.push(mesh.geometry);
        }

        // Sculpt natural layered volume directly onto Wolf3D_Hair vertices (zero floating plastic planes!)
        if (mesh.name === 'Wolf3D_Hair' && mesh.geometry) {
          mesh.geometry = sculptLayeredHairGeometry(mesh.geometry);
          geoList.push(mesh.geometry);
        }

        if (mesh.morphTargetDictionary && mesh.morphTargetInfluences) {
          morphMeshes.push({
            mesh,
            dict: mesh.morphTargetDictionary,
            influences: mesh.morphTargetInfluences,
          });
        }

        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        const next = mats.map((raw) => {
          const orig = raw as THREE.MeshStandardMaterial;
          const n = (orig.name || mesh.name || '').toLowerCase();

          if (n.includes('eye')) {
            const m = new THREE.MeshPhysicalMaterial({
              name: orig.name,
              map: eyeAlbedo,
              roughness: 0.08,
              metalness: 0.0,
              clearcoat: 1.0,
              clearcoatRoughness: 0.04,
              ior: 1.45,
              envMapIntensity: 1.25,
            });
            matList.push(m);
            return m;
          }
          if (n.includes('skin')) {
            const m = new THREE.MeshPhysicalMaterial({
              name: orig.name,
              map: faceAlbedo,
              normalMap: faceNormal,
              normalScale: new THREE.Vector2(0.85, 0.85),
              roughnessMap: faceRough,
              roughness: 1.0,
              metalness: 0.0,
              sheen: 0.24,
              sheenRoughness: 0.68,
              sheenColor: new THREE.Color('#f09c80'),
              envMapIntensity: 0.72,
            });
            matList.push(m);
            return m;
          }
          if (n.includes('body')) {
            const m = new THREE.MeshPhysicalMaterial({
              name: orig.name,
              map: bodyAlbedo,
              normalMap: orig.normalMap,
              normalScale: new THREE.Vector2(1.1, 1.1), // crisp knuckle & tendon relief on hands!
              roughnessMap: bodyRough,
              roughness: 1.0,
              metalness: 0.0,
              sheen: 0.22,
              sheenRoughness: 0.68,
              sheenColor: new THREE.Color('#f09c80'),
              envMapIntensity: 0.7,
            });
            matList.push(m);
            return m;
          }
          if (n.includes('hair')) {
            // Natural matte-silky dark-brown hair (no harsh plastic sheen or glossy blowout!)
            const m = new THREE.MeshPhysicalMaterial({
              name: orig.name,
              map: hairAlbedo,
              color: new THREE.Color('#d2bca6'),
              normalMap: hairNormal,
              normalScale: new THREE.Vector2(0.85, 0.85),
              roughness: 0.82,
              metalness: 0.0,
              sheen: 0.16,
              sheenRoughness: 0.74,
              sheenColor: new THREE.Color('#8c6646'),
              envMapIntensity: 0.48,
            });
            matList.push(m);
            return m;
          }
          if (n.includes('top')) {
            const m = new THREE.MeshPhysicalMaterial({
              name: orig.name,
              map: topAlbedo,
              normalMap: topNormal,
              normalScale: new THREE.Vector2(1.15, 1.15),
              roughnessMap: topRough,
              roughness: 1.0,
              metalness: 0.0,
              sheen: 0.42,
              sheenRoughness: 0.82,
              sheenColor: new THREE.Color('#8ea874'),
              envMapIntensity: 0.62,
            });
            matList.push(m);
            return m;
          }
          if (n.includes('bottom')) {
            const m = new THREE.MeshPhysicalMaterial({
              name: orig.name,
              map: botAlbedo,
              normalMap: botNormal,
              normalScale: new THREE.Vector2(1.15, 1.15),
              roughness: 0.92,
              metalness: 0.0,
              sheen: 0.35,
              sheenRoughness: 0.85,
              sheenColor: new THREE.Color('#7a6c54'),
              envMapIntensity: 0.58,
            });
            matList.push(m);
            return m;
          }
          if (n.includes('teeth')) {
            const m = orig.clone();
            m.color.set('#e2dacb');
            m.roughness = 0.4;
            m.metalness = 0;
            m.envMapIntensity = 0.7;
            matList.push(m);
            return m;
          }

          const fallback = orig.clone();
          fallback.envMapIntensity = 0.75;
          matList.push(fallback);
          return fallback;
        });

        mesh.material = Array.isArray(mesh.material) ? next : next[0];
      }
    });

    // Refine hand & palm proportions slightly (removes oversized paddle look while keeping full 5-finger rigging!)
    if (boneMap.LeftHand) boneMap.LeftHand.scale.set(0.9, 0.93, 0.88);
    if (boneMap.RightHand) boneMap.RightHand.scale.set(0.9, 0.93, 0.88);

    const box = new THREE.Box3().setFromObject(clone);
    const size = new THREE.Vector3();
    box.getSize(size);
    const s = size.y > 0.01 ? 1.82 / size.y : 1;
    const oy = -box.min.y * s;

    return {
      clonedScene: clone,
      normScale: s,
      offsetY: oy,
      bones: boneMap,
      faceMeshes: morphMeshes,
      createdMaterials: matList,
      createdGeos: geoList,
      fingerRestQuats: fingerRests,
    };
  }, [eliasScene]);

  useEffect(() => {
    return () => {
      createdMaterials.forEach((m) => m.dispose());
      createdGeos.forEach((g) => g.dispose());
    };
  }, [createdMaterials, createdGeos]);

  const { actions } = useAnimations(retargetedClips, rootRef);
  const currentActionRef = useRef<THREE.AnimationAction | null>(null);
  const activeMixamoRef = useRef<string | null>(null);
  const stridePhaseRef = useRef(0);
  const blinkRef = useRef({ nextBlinkAt: 2.6, blinkStart: -10, doubleQueued: false });
  const saccadeRef = useRef({ nextAt: 1.8, lookDown: 0, lookUp: 0 });
  const prevBurnFlashRef = useRef(0);
  const fearUntilRef = useRef(0);

  // Attach Elias's upgraded PBR cloak, flat leather strap, brocade sash, satchel & CLOSED medieval leather boots!
  useEffect(() => {
    const spine2 = bones.Spine2;
    const hips = bones.Hips;
    const created: THREE.Object3D[] = [];
    const createdDisposables: Array<{ dispose: () => void }> = [];

    const cloakTex = getOrStartTexture('/assets/textures/elias/cloak_albedo.jpg', { srgb: true, flipY: true, anisotropy: 8 });
    const cloakNrm = getOrStartTexture('/assets/textures/elias/cloak_normal.jpg', { srgb: false, flipY: true, anisotropy: 8 });
    const leatherTex = getOrStartTexture('/assets/textures/elias/leather_albedo.jpg', { srgb: true, flipY: true, wrap: true, anisotropy: 8 });
    const leatherNrm = getOrStartTexture('/assets/textures/elias/leather_normal.jpg', { srgb: false, flipY: true, wrap: true, anisotropy: 8 });
    const leatherRgh = getOrStartTexture('/assets/textures/elias/leather_roughness.jpg', { srgb: false, flipY: true, wrap: true, anisotropy: 8 });
    const sashTex = getOrStartTexture('/assets/textures/elias/sash_albedo.jpg', { srgb: true, flipY: true, wrap: true, anisotropy: 8 });
    const sashNrm = getOrStartTexture('/assets/textures/elias/sash_normal.jpg', { srgb: false, flipY: true, wrap: true, anisotropy: 8 });
    const fwAlbedo = getOrStartTexture('/assets/textures/elias/footwear_albedo.jpg', { srgb: true, flipY: false, anisotropy: 8 });
    const fwNormal = getOrStartTexture('/assets/textures/elias/footwear_normal.jpg', { srgb: false, flipY: false, anisotropy: 8 });
    const mapTex = getOrStartTexture('/assets/textures/elias/map_scroll_albedo.jpg', { srgb: true, flipY: true, anisotropy: 8 });

    if (spine2) {
      const cloakMat = new THREE.MeshPhysicalMaterial({
        map: cloakTex,
        normalMap: cloakNrm,
        normalScale: new THREE.Vector2(1.05, 1.05),
        roughness: 0.94,
        metalness: 0.0,
        sheen: 0.48,
        sheenRoughness: 0.86,
        sheenColor: new THREE.Color('#667a54'),
        side: THREE.DoubleSide,
        envMapIntensity: 0.56,
      });
      const brassMat = new THREE.MeshStandardMaterial({
        color: '#c29a54',
        roughness: 0.34,
        metalness: 0.82,
      });
      const strapMat = new THREE.MeshStandardMaterial({
        map: leatherTex,
        normalMap: leatherNrm,
        normalScale: new THREE.Vector2(1.3, 1.3),
        roughnessMap: leatherRgh,
        roughness: 1.0,
        metalness: 0.04,
      });

      // Soft contoured shoulder scarf/collar drape (replaces stiff horizontal chest lampshade seam!)
      const collarRimGeo = new THREE.TorusGeometry(0.118, 0.032, 12, 32);
      const collarRim = new THREE.Mesh(collarRimGeo, cloakMat);
      collarRim.scale.set(1.12, 0.92, 0.92);
      collarRim.rotation.x = Math.PI / 2 - 0.14;
      collarRim.position.set(0, 0.185, -0.015);
      collarRim.castShadow = true;
      spine2.add(collarRim);
      created.push(collarRim);
      createdDisposables.push(collarRimGeo);

      // Soft draped back hood fold nestled behind neck
      const hoodGeo = new THREE.SphereGeometry(0.145, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.58);
      const hood = new THREE.Mesh(hoodGeo, cloakMat);
      hood.scale.set(1.16, 0.65, 0.88);
      hood.position.set(0, 0.145, -0.105);
      hood.rotation.x = -0.82;
      spine2.add(hood);
      created.push(hood);
      createdDisposables.push(hoodGeo);

      // Ornate antique-brass Celtic traveler brooch + dual leather cord ties
      const claspGeo = new THREE.TorusGeometry(0.024, 0.0065, 10, 24);
      const clasp = new THREE.Mesh(claspGeo, brassMat);
      clasp.position.set(0, 0.155, 0.112);
      spine2.add(clasp);
      created.push(clasp);
      const pinGeo = new THREE.CylinderGeometry(0.003, 0.003, 0.052, 8);
      const pin = new THREE.Mesh(pinGeo, brassMat);
      pin.rotation.z = Math.PI * 0.38;
      pin.position.set(0, 0.155, 0.116);
      spine2.add(pin);
      created.push(pin);
      createdDisposables.push(claspGeo, pinGeo);

      // High-segment smoothly sculpted olive-moss wool cloak wrapping naturally around shoulders & back
      const capeGeo = new THREE.PlaneGeometry(0.66, 1.04, 24, 18);
      capeGeo.translate(0, -0.52, 0);
      const cp = capeGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < cp.count; i++) {
        const ox = cp.getX(i);
        const oy = cp.getY(i);
        const u = THREE.MathUtils.clamp(ox / 0.33, -1, 1);
        const t = THREE.MathUtils.clamp(-oy / 1.04, 0, 1);
        const widthScale = 0.66 + Math.pow(t, 0.84) * 0.44 - u * u * 0.025 * (1 - t);
        const wrapZ = -(1 - u * u) * 0.088 - u * u * 0.015;
        const pleat = Math.sin(u * Math.PI * 3.0) * 0.042 * (0.28 + t * 0.72);
        const hemWave = Math.sin(u * Math.PI * 3.0) * 0.024 * t * t;
        cp.setX(i, ox * widthScale);
        cp.setY(i, oy + hemWave);
        cp.setZ(i, wrapZ - t * t * 0.12 + pleat);
      }
      capeGeo.computeVertexNormals();
      capeGeo.computeBoundingSphere();
      const cape = new THREE.Mesh(capeGeo, cloakMat);
      cape.position.set(0, 0.158, -0.095);
      cape.castShadow = true;
      spine2.add(cape);
      cloakRef.current = cape;
      created.push(cape);
      createdDisposables.push(capeGeo);

      // True FLAT stitched leather crossbody shoulder strap (replaces round garden-hose tube!)
      const strapCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.115, 0.185, 0.082),
        new THREE.Vector3(0.032, 0.055, 0.145),
        new THREE.Vector3(-0.088, -0.095, 0.128),
        new THREE.Vector3(-0.188, -0.225, 0.012),
      ]);
      const strapGeo = createFlatStrapGeometry(strapCurve, 0.044, 0.008, 22);
      const strap = new THREE.Mesh(strapGeo, strapMat);
      strap.castShadow = true;
      spine2.add(strap);
      created.push(strap);

      // Brass adjustment buckle + tongue pin mounted cleanly on the chest strap!
      const cBuckleGeo = createRoundedBoxGeo(0.056, 0.042, 0.016, 0.005, 2);
      const cBuckle = new THREE.Mesh(cBuckleGeo, brassMat);
      cBuckle.position.set(0.035, 0.06, 0.15);
      cBuckle.rotation.set(-0.16, 0.12, -0.58);
      spine2.add(cBuckle);
      created.push(cBuckle);
      createdDisposables.push(strapGeo, cBuckleGeo, strapMat, cloakMat, brassMat);
    }

    if (hips) {
      const leatherMat = new THREE.MeshStandardMaterial({
        map: leatherTex,
        normalMap: leatherNrm,
        normalScale: new THREE.Vector2(1.35, 1.35),
        roughnessMap: leatherRgh,
        roughness: 1.0,
        metalness: 0.04,
      });
      const brassMat = new THREE.MeshStandardMaterial({
        color: '#c29a54',
        roughness: 0.34,
        metalness: 0.82,
      });

      // Fitted full-grain stitched leather waist belt hugging natural waist
      const beltGeo = new THREE.TorusGeometry(0.152, 0.021, 10, 36);
      const belt = new THREE.Mesh(beltGeo, leatherMat);
      belt.scale.set(1.02, 0.84, 1);
      belt.rotation.x = Math.PI / 2;
      belt.position.set(0, 0.016, 0.002);
      belt.castShadow = true;
      hips.add(belt);
      created.push(belt);

      // Beveled front brass belt buckle frame + center prong
      const bFrameGeo = createRoundedBoxGeo(0.056, 0.046, 0.016, 0.006, 2);
      const buckle = new THREE.Mesh(bFrameGeo, brassMat);
      buckle.position.set(0, 0.016, 0.138);
      hips.add(buckle);
      created.push(buckle);
      const prongGeo = new THREE.CylinderGeometry(0.003, 0.003, 0.036, 6);
      const prong = new THREE.Mesh(prongGeo, brassMat);
      prong.position.set(0, 0.016, 0.147);
      hips.add(prong);
      created.push(prong);
      createdDisposables.push(beltGeo, bFrameGeo, prongGeo);

      // Crimson woven brocade waist sash resting naturally OUTSIDE the waist with LEFT-HIP knotted drape!
      // (Fixes the protruding red banana hanging out the front of Elias's trousers!)
      const sashMat = new THREE.MeshPhysicalMaterial({
        map: sashTex,
        normalMap: sashNrm,
        normalScale: new THREE.Vector2(1.15, 1.15),
        roughness: 0.9,
        metalness: 0.0,
        sheen: 0.5,
        sheenRoughness: 0.8,
        sheenColor: new THREE.Color('#c25d50'),
        side: THREE.DoubleSide,
      });
      const sashGeo = new THREE.TorusGeometry(0.156, 0.024, 12, 32);
      const sash = new THREE.Mesh(sashGeo, sashMat);
      sash.scale.set(1.04, 0.85, 1.0);
      sash.rotation.x = Math.PI / 2;
      sash.rotation.z = 0.08;
      sash.position.set(0, 0.044, 0.0);
      hips.add(sash);
      created.push(sash);

      // Natural wrapped hip knot tucked snugly at left hip side (NOT front center!)
      const knotGeo = new THREE.SphereGeometry(0.03, 14, 10);
      const knot = new THREE.Mesh(knotGeo, sashMat);
      knot.scale.set(0.85, 0.95, 1.15);
      knot.position.set(0.148, 0.035, 0.048);
      hips.add(knot);
      created.push(knot);

      // Twin gracefully draped brocade sash tails hugging down along left outer thigh!
      const tailGeo = new THREE.PlaneGeometry(0.068, 0.27, 6, 10);
      tailGeo.translate(0, -0.135, 0);
      const tp = tailGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < tp.count; i++) {
        const tx = tp.getX(i);
        const ty = tp.getY(i);
        const v = THREE.MathUtils.clamp(-ty / 0.27, 0, 1);
        const taper = 1 + v * 0.14; // slight flare at woven hem
        tp.setX(i, tx * taper + Math.sin(v * Math.PI) * 0.008);
        tp.setZ(i, Math.cos((tx / 0.034) * Math.PI * 0.5) * 0.009 + Math.sin(v * Math.PI) * 0.006);
      }
      tailGeo.computeVertexNormals();
      tailGeo.computeBoundingSphere();

      [
        { pos: [0.162, 0.025, 0.056] as [number, number, number], rot: [0.06, Math.PI * 0.42, -0.06] as [number, number, number], sc: [1.0, 1.0, 1.0] as [number, number, number] },
        { pos: [0.158, 0.02, 0.032] as [number, number, number], rot: [-0.08, Math.PI * 0.54, -0.04] as [number, number, number], sc: [0.85, 0.82, 1.0] as [number, number, number] },
      ].forEach((cfg) => {
        const tail = new THREE.Mesh(tailGeo, sashMat);
        tail.position.set(...cfg.pos);
        tail.rotation.set(...cfg.rot);
        tail.scale.set(...cfg.sc);
        tail.castShadow = true;
        hips.add(tail);
        created.push(tail);
      });
      createdDisposables.push(sashGeo, knotGeo, tailGeo, sashMat);

      // Detailed full-grain saddle-leather crossbody map satchel with twin straps, brass D-rings & inked scrolls!
      const bagGroup = new THREE.Group();
      bagGroup.position.set(-0.202, -0.045, -0.032);
      bagGroup.rotation.y = 0.26;
      const mapMat = new THREE.MeshStandardMaterial({ map: mapTex, roughness: 0.9 });
      const sealMat = new THREE.MeshStandardMaterial({ color: '#8a2a22', roughness: 0.82 });

      const pouchGeo = createRoundedBoxGeo(0.145, 0.235, 0.248, 0.032, 4);
      const pouch = new THREE.Mesh(pouchGeo, leatherMat);
      pouch.castShadow = true;
      bagGroup.add(pouch);

      const flapGeo = createRoundedBoxGeo(0.162, 0.115, 0.256, 0.026, 3);
      const flap = new THREE.Mesh(flapGeo, leatherMat);
      flap.position.set(-0.008, 0.072, 0);
      flap.rotation.z = 0.1;
      bagGroup.add(flap);

      // Twin vertical buckle straps + brass buckles
      const sStrapGeo = createRoundedBoxGeo(0.018, 0.14, 0.028, 0.004, 2);
      const bRingGeo = new THREE.TorusGeometry(0.018, 0.0048, 8, 16);
      [-0.068, 0.068].forEach((sz) => {
        const vs = new THREE.Mesh(sStrapGeo, leatherMat);
        vs.position.set(-0.086, 0.025, sz);
        bagGroup.add(vs);
        const br = new THREE.Mesh(bRingGeo, brassMat);
        br.rotation.y = Math.PI / 2;
        br.position.set(-0.092, -0.012, sz);
        bagGroup.add(br);
      });
      // Brass side D-rings linking shoulder strap
      const dRingGeo = new THREE.TorusGeometry(0.02, 0.005, 8, 16);
      [-0.128, 0.128].forEach((dz) => {
        const dr = new THREE.Mesh(dRingGeo, brassMat);
        dr.position.set(0, 0.112, dz);
        bagGroup.add(dr);
      });

      // Rolled parchment map scrolls with real inked map texture & crimson wax bands
      const scrollGeo = new THREE.CylinderGeometry(0.024, 0.024, 0.215, 16);
      const capGeo = new THREE.SphereGeometry(0.0235, 12, 8);
      const bandGeo = new THREE.TorusGeometry(0.025, 0.0045, 8, 16);
      [-0.052, 0.036].forEach((oz, i) => {
        const sGroup = new THREE.Group();
        sGroup.position.set(i * 0.014, 0.15, oz);
        sGroup.rotation.x = (i - 0.5) * 0.28;
        sGroup.add(new THREE.Mesh(scrollGeo, mapMat));
        const capTop = new THREE.Mesh(capGeo, mapMat);
        capTop.scale.set(1, 0.35, 1);
        capTop.position.y = 0.107;
        sGroup.add(capTop);
        const band = new THREE.Mesh(bandGeo, sealMat);
        band.rotation.x = Math.PI / 2;
        band.position.y = 0.018;
        sGroup.add(band);
        bagGroup.add(sGroup);
      });
      hips.add(bagGroup);
      created.push(bagGroup);
      createdDisposables.push(pouchGeo, flapGeo, sStrapGeo, bRingGeo, dRingGeo, scrollGeo, capGeo, bandGeo, leatherMat, brassMat, mapMat, sealMat);
    }

    // FULL CLOSED MEDIEVAL LEATHER BOOTS (replaces oversized sandal-like GLB footwear + zero bare toes!)
    const bootUpperMat = new THREE.MeshStandardMaterial({
      map: fwAlbedo,
      normalMap: fwNormal,
      normalScale: new THREE.Vector2(1.15, 1.15),
      roughnessMap: leatherRgh,
      roughness: 1.0,
      metalness: 0.04,
      side: THREE.DoubleSide,
    });
    const soleMat = new THREE.MeshStandardMaterial({
      color: '#251a12',
      roughness: 0.94,
      metalness: 0.0,
    });
    const bootBrassMat = new THREE.MeshStandardMaterial({ color: '#9c7a42', roughness: 0.42, metalness: 0.78 });

    const leftBootGeo = createClosedBootUpperGeo(true);
    const rightBootGeo = createClosedBootUpperGeo(false);
    const leftSoleGeo = createBootSoleGeo(true);
    const rightSoleGeo = createBootSoleGeo(false);
    const heelGeo = createRoundedBoxGeo(0.068, 0.068, 0.028, 0.008, 2);
    const instepStrapGeo = new THREE.TorusGeometry(0.044, 0.006, 8, 20, Math.PI);
    const ankleBuckleGeo = createRoundedBoxGeo(0.01, 0.016, 0.018, 0.003, 2);

    // Snug closed leather ankle-to-lower-calf shaft covering bare lower shin completely!
    const shaftGeo = new THREE.CylinderGeometry(0.056, 0.067, 0.215, 22, 1, false);
    const cuffRimGeo = new THREE.TorusGeometry(0.068, 0.011, 10, 22);
    const bootRingGeo = new THREE.TorusGeometry(0.061, 0.007, 8, 22);

    createdDisposables.push(
      bootUpperMat,
      soleMat,
      bootBrassMat,
      leftBootGeo,
      rightBootGeo,
      leftSoleGeo,
      rightSoleGeo,
      heelGeo,
      instepStrapGeo,
      ankleBuckleGeo,
      shaftGeo,
      cuffRimGeo,
      bootRingGeo
    );

    // Attach closed boot foot last (+Y fwd, +Z up, -Z floor!) to LeftFoot & RightFoot
    (
      [
        { bone: bones.LeftFoot, upper: leftBootGeo, sole: leftSoleGeo, side: 1 },
        { bone: bones.RightFoot, upper: rightBootGeo, sole: rightSoleGeo, side: -1 },
      ] as const
    ).forEach(({ bone, upper, sole, side }) => {
      if (!bone) return;
      const bootMesh = new THREE.Mesh(upper, bootUpperMat);
      bootMesh.castShadow = true;
      bootMesh.receiveShadow = true;
      bone.add(bootMesh);
      created.push(bootMesh);

      const soleMesh = new THREE.Mesh(sole, soleMat);
      soleMesh.castShadow = true;
      bone.add(soleMesh);
      created.push(soleMesh);

      // Distinct stacked leather heel block seated squarely under the heel cup
      const heel = new THREE.Mesh(heelGeo, soleMat);
      heel.position.set(0, -0.032, -0.11);
      heel.castShadow = true;
      bone.add(heel);
      created.push(heel);

      // Stitched leather instep buckle strap wrapping cleanly across (-X -> +Z -> +X) over the closed vamp arch
      const strap = new THREE.Mesh(instepStrapGeo, bootUpperMat);
      strap.rotation.set(Math.PI / 2, 0, 0);
      strap.position.set(0, 0.048, -0.056);
      bone.add(strap);
      created.push(strap);

      const sb = new THREE.Mesh(ankleBuckleGeo, bootBrassMat);
      sb.position.set(side * -0.044, 0.048, -0.048);
      bone.add(sb);
      created.push(sb);
    });

    // Snug closed leather ankle-to-calf shaft + rolled turn-down cuff on LeftLeg & RightLeg (seamlessly joins ankle!)
    [bones.LeftLeg, bones.RightLeg].forEach((leg, li) => {
      if (!leg) return;
      const sideSign = li === 0 ? -1 : 1;
      const shaft = new THREE.Mesh(shaftGeo, bootUpperMat);
      shaft.position.set(0, 0.36, 0);
      shaft.castShadow = true;
      shaft.receiveShadow = true;
      leg.add(shaft);
      created.push(shaft);

      const rim = new THREE.Mesh(cuffRimGeo, bootUpperMat);
      rim.rotation.x = Math.PI / 2;
      rim.position.set(0, 0.252, 0);
      leg.add(rim);
      created.push(rim);

      const strap = new THREE.Mesh(bootRingGeo, bootUpperMat);
      strap.rotation.x = Math.PI / 2;
      strap.position.set(0, 0.32, 0);
      leg.add(strap);
      created.push(strap);

      const ab = new THREE.Mesh(ankleBuckleGeo, bootBrassMat);
      ab.position.set(sideSign * 0.062, 0.32, 0.0);
      leg.add(ab);
      created.push(ab);
    });

    // Attach sleek held Hunting Spear (RightHand) & Curved Longbow (LeftHand) — shown only during combat swings/shots!
    const weapWoodMat = new THREE.MeshStandardMaterial({ color: '#6b4928', roughness: 0.85, metalness: 0.0 });
    const weapIronMat = new THREE.MeshStandardMaterial({ color: '#9ca4ab', roughness: 0.3, metalness: 0.86 });
    const weapStringMat = new THREE.MeshStandardMaterial({ color: '#e5dcc8', roughness: 0.9 });
    createdDisposables.push(weapWoodMat, weapIronMat, weapStringMat);

    if (bones.RightHand) {
      const spGrp = new THREE.Group();
      spGrp.visible = false;
      spGrp.position.set(0.02, 0.06, 0.02);
      spGrp.rotation.set(Math.PI * 0.45, 0, 0);
      const spShaftGeo = new THREE.CylinderGeometry(0.015, 0.019, 1.95, 8);
      const spShaft = new THREE.Mesh(spShaftGeo, weapWoodMat);
      spShaft.position.y = 0.35;
      spGrp.add(spShaft);
      const spTipGeo = new THREE.ConeGeometry(0.036, 0.24, 6);
      const spTip = new THREE.Mesh(spTipGeo, weapIronMat);
      spTip.position.y = 1.42;
      spGrp.add(spTip);
      bones.RightHand.add(spGrp);
      spearMeshRef.current = spGrp;
      created.push(spGrp);
      createdDisposables.push(spShaftGeo, spTipGeo);
    }

    if (bones.LeftHand) {
      const bwGrp = new THREE.Group();
      bwGrp.visible = false;
      bwGrp.position.set(0.0, 0.05, 0.04);
      bwGrp.rotation.set(0, Math.PI * 0.5, 0);
      const bowCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.08, -0.58, 0),
        new THREE.Vector3(0.08, -0.26, 0),
        new THREE.Vector3(0.14, 0, 0),
        new THREE.Vector3(0.08, 0.26, 0),
        new THREE.Vector3(-0.08, 0.58, 0),
      ]);
      const bowGeo = new THREE.TubeGeometry(bowCurve, 18, 0.016, 7, false);
      bwGrp.add(new THREE.Mesh(bowGeo, weapWoodMat));
      const strGeo = new THREE.CylinderGeometry(0.004, 0.004, 1.14, 5);
      const str = new THREE.Mesh(strGeo, weapStringMat);
      str.position.set(-0.075, 0, 0);
      bwGrp.add(str);
      bones.LeftHand.add(bwGrp);
      bowMeshRef.current = bwGrp;
      created.push(bwGrp);
      createdDisposables.push(bowGeo, strGeo);
    }

    return () => {
      spearMeshRef.current = null;
      bowMeshRef.current = null;
      created.forEach((obj) => obj.parent?.remove(obj));
      createdDisposables.forEach((d) => d.dispose());
    };
  }, [bones]);

  // Cross-fade Mixamo base clip cleanly based on animation state
  useEffect(() => {
    const desired =
      animState === 'run' || animState === 'swim'
        ? 'Run'
        : animState === 'walk' || animState === 'shallow_walk' || animState === 'climb_out' || animState === 'crouch_walk'
          ? 'Walk'
          : 'Idle';
    if (activeMixamoRef.current === desired) return;
    const nextAction = actions[desired] ?? actions.Idle;
    if (!nextAction) return;
    nextAction.reset();
    nextAction.setEffectiveWeight(1);
    nextAction.setLoop(THREE.LoopRepeat, Infinity);
    if (currentActionRef.current) {
      nextAction.crossFadeFrom(currentActionRef.current, 0.22, true);
    }
    nextAction.play();
    currentActionRef.current = nextAction;
    activeMixamoRef.current = desired;
  }, [animState, actions]);

  // Full speed-matched procedural gait solver for legs, knees, feet, arms, cloak & water/sit poses!
  useFrame((state, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const t = state.clock.elapsedTime;
    const realSpeed = playerRuntime.speed;
    const isCrouch = animState === 'crouch_idle' || animState === 'crouch_walk';
    const isMoving =
      (animState === 'walk' ||
        animState === 'run' ||
        animState === 'shallow_walk' ||
        animState === 'climb_out' ||
        animState === 'crouch_walk') &&
      realSpeed > 0.25;
    const isRun = animState === 'run' && realSpeed > 5.8;
    const isWading = animState === 'shallow_walk';

    // Natural athletic stride lengths matched to real speed (fixes frantic 7.4 steps/sec running!)
    if (isMoving) {
      const strideLen = isRun ? 3.75 : isCrouch ? 1.65 : isWading ? 2.0 : 2.18;
      stridePhaseRef.current += (realSpeed / strideLen) * Math.PI * 2 * dt;
    }
    const phase = stridePhaseRef.current;

    if (currentActionRef.current) {
      currentActionRef.current.timeScale = isRun ? 1.05 : isCrouch ? 0.65 : isMoving ? 0.94 : 0.85;
    }

    // Whole-body pitch, torso twist & physics-accurate hip compression/flight bob
    if (bodyPivotRef.current) {
      let targetRotX = 0;
      let targetRotY = 0;
      let targetY = 0;
      if (animState === 'swim') {
        targetRotX = 1.18;
        targetY = 0.92 + Math.sin(t * 3.8) * 0.05;
      } else if (animState === 'dive') {
        targetRotX = 1.52;
        targetY = 0.72;
      } else if (animState === 'tread_water') {
        targetRotX = 0.14;
        targetY = 0.25 + Math.sin(t * 2.5) * 0.06;
      } else if (animState === 'sit_rest') {
        targetRotX = -0.06;
        targetY = -0.48;
      } else if (animState === 'climb_out') {
        targetRotX = 0.34;
        targetY = 0.12;
      } else if (animState === 'jump' || animState === 'fall') {
        targetRotX = 0.12;
        targetY = 0.04;
      } else if (isCrouch) {
        // Exact knee-flex hip drop (-0.30m) matching crouch_idle & crouch_walk geometry -> soles stay flush on ground!
        const speedNorm = isMoving ? Math.min(1, realSpeed / 2.6) : 0;
        targetRotX = isMoving ? 0.34 : 0.28;
        targetRotY = isMoving ? Math.sin(phase) * 0.055 * speedNorm : 0;
        targetY = isMoving ? -0.29 + Math.abs(Math.sin(phase)) * 0.026 * speedNorm : -0.3;
      } else if (isMoving) {
        const speedNorm = Math.min(1, realSpeed / (isRun ? 8.4 : 5.1));
        if (isRun) {
          // Real runner dips lowest at mid-stance (cos=±1) and rises slightly at flight (sin=±1)!
          targetRotX = 0.21 * speedNorm;
          targetRotY = Math.sin(phase) * 0.08 * speedNorm;
          targetY = (Math.abs(Math.sin(phase)) * 0.075 - 0.042) * speedNorm;
        } else {
          targetRotX = 0.045 * speedNorm;
          targetRotY = Math.sin(phase) * 0.035 * speedNorm;
          targetY = (Math.abs(Math.sin(phase)) * 0.032 - 0.014) * speedNorm;
        }
      }
      bodyPivotRef.current.rotation.x = THREE.MathUtils.lerp(bodyPivotRef.current.rotation.x, targetRotX, 1 - Math.exp(-dt * 10));
      bodyPivotRef.current.rotation.y = THREE.MathUtils.lerp(bodyPivotRef.current.rotation.y, targetRotY, 1 - Math.exp(-dt * 12));
      bodyPivotRef.current.position.y = THREE.MathUtils.lerp(bodyPivotRef.current.position.y, targetY, 1 - Math.exp(-dt * 12));
      bodyPivotRef.current.updateMatrixWorld(true);
    }

    // Exact hierarchical character-space limb solver (Hips -> Thigh -> Shin/Knee -> Foot/Ankle, Shoulder -> Arm -> ForeArm)
    const k = 1 - Math.exp(-dt * 14);
    const root = bodyPivotRef.current;

    if (animState === 'swim' || animState === 'dive') {
      const stroke = t * 4.6;
      const kick = Math.sin(stroke * 2.0);
      _lArmDir.set(0.28, 0.22 + Math.sin(stroke) * 0.65, 0.82 + Math.cos(stroke) * 0.35);
      _rArmDir.set(-0.28, 0.22 + Math.sin(stroke + Math.PI) * 0.65, 0.82 + Math.cos(stroke + Math.PI) * 0.35);
      _lForeDir.copy(_lArmDir);
      _rForeDir.copy(_rArmDir);

      _lThighDir.set(0.05, -0.92, kick * 0.42);
      _rThighDir.set(-0.05, -0.92, -kick * 0.42);
      _lShinDir.set(0.04, -0.92, kick * 0.22 - 0.26);
      _rShinDir.set(-0.04, -0.92, -kick * 0.22 - 0.26);
      _lFootDir.set(0.0, -0.78, 0.62);
      _rFootDir.set(0.0, -0.78, 0.62);
    } else if (animState === 'tread_water') {
      const scull = t * 3.1;
      _lArmDir.set(0.74, -0.45 + Math.sin(scull) * 0.18, 0.35);
      _rArmDir.set(-0.74, -0.45 - Math.sin(scull) * 0.18, 0.35);
      _lForeDir.set(0.5, -0.25, 0.72);
      _rForeDir.set(-0.5, -0.25, 0.72);

      _lThighDir.set(0.06, -0.78, Math.sin(scull) * 0.38 + 0.18);
      _rThighDir.set(-0.06, -0.78, -Math.sin(scull) * 0.38 + 0.18);
      _lShinDir.set(0.04, -0.82, -0.45 + Math.cos(scull) * 0.22);
      _rShinDir.set(-0.04, -0.82, -0.45 - Math.cos(scull) * 0.22);
      _lFootDir.set(0.0, -0.3, 0.95);
      _rFootDir.set(0.0, -0.3, 0.95);
    } else if (animState === 'sit_rest') {
      _lArmDir.set(0.24, -0.86, 0.42);
      _rArmDir.set(-0.24, -0.86, 0.42);
      _lForeDir.set(0.08, -0.42, 0.88);
      _rForeDir.set(-0.08, -0.42, 0.88);

      _lThighDir.set(0.08, -0.18, 0.98);
      _rThighDir.set(-0.08, -0.18, 0.98);
      _lShinDir.set(0.04, -0.98, 0.08);
      _rShinDir.set(-0.04, -0.98, 0.08);
      _lFootDir.set(0.0, 0.0, 1.0);
      _rFootDir.set(0.0, 0.0, 1.0);
    } else if (animState === 'jump' || animState === 'fall') {
      _lArmDir.set(0.32, -0.68, 0.48);
      _rArmDir.set(-0.32, -0.68, -0.35);
      _lForeDir.set(0.22, -0.35, 0.82);
      _rForeDir.set(-0.22, -0.58, 0.55);

      _lThighDir.set(0.06, -0.76, 0.62);
      _rThighDir.set(-0.06, -0.88, -0.42);
      _lShinDir.set(0.04, -0.86, -0.35);
      _rShinDir.set(-0.04, -0.72, -0.68);
      _lFootDir.set(0.0, -0.12, 0.98);
      _rFootDir.set(0.0, -0.42, 0.9);
    } else if (animState === 'fishing') {
      // Holding curved ashwood rod forward with subtle reeling crank motion
      const reelCrank = fishingRuntime.mode === 'reeling' && fishingRuntime.reelHeld ? Math.sin(t * 14) * 0.14 : 0;
      _lArmDir.set(0.22, -0.78, 0.56);
      _rArmDir.set(-0.24, -0.58 + fishingRuntime.rodBend * 0.18, 0.72);
      _lForeDir.set(0.18, -0.25 + reelCrank, 0.92);
      _rForeDir.set(-0.14, -0.18 + fishingRuntime.rodBend * 0.25, 0.94);

      _lThighDir.set(0.05, -0.99, 0.04);
      _rThighDir.set(-0.05, -0.99, -0.04);
      _lShinDir.set(0.0, -0.99, -0.03);
      _rShinDir.set(0.0, -0.99, -0.03);
      _lFootDir.set(0.0, 0.0, 1.0);
      _rFootDir.set(0.0, 0.0, 1.0);
    } else if (animState === 'net_scoop') {
      // Sweeping two-handed river landing net dip
      const sw = Math.sin(fishingRuntime.scoopProgress * Math.PI);
      _lArmDir.set(0.22, -0.72 - sw * 0.25, 0.65);
      _rArmDir.set(-0.22, -0.68 - sw * 0.28, 0.68);
      _lForeDir.set(0.08, -0.35 - sw * 0.2, 0.88);
      _rForeDir.set(-0.08, -0.35 - sw * 0.2, 0.88);

      _lThighDir.set(0.05, -0.94, 0.12 * sw);
      _rThighDir.set(-0.05, -0.98, -0.08 * sw);
      _lShinDir.set(0.0, -0.96, -0.18 * sw);
      _rShinDir.set(0.0, -0.99, -0.04);
      _lFootDir.set(0.0, 0.0, 1.0);
      _rFootDir.set(0.0, 0.0, 1.0);
    } else if (animState === 'melee_attack') {
      // Athletic forward spear thrust stance!
      const p = 1 - Math.max(0, Math.min(1, wildlifeRegistry.playerAttackTimer / 0.34));
      const thrust = Math.sin(p * Math.PI);
      _lArmDir.set(0.32, -0.58, 0.58 - thrust * 0.25);
      _rArmDir.set(-0.22, -0.45 + thrust * 0.25, 0.65 + thrust * 0.32);
      _lForeDir.set(0.12, -0.25, 0.92);
      _rForeDir.set(-0.06, -0.05, 0.99);

      _lThighDir.set(0.06, -0.84, 0.52 * thrust + 0.14);
      _rThighDir.set(-0.06, -0.94, -0.32 * thrust - 0.12);
      _lShinDir.set(0.02, -0.95, -0.22);
      _rShinDir.set(-0.02, -0.98, -0.1);
      _lFootDir.set(0.0, 0.0, 1.0);
      _rFootDir.set(0.0, 0.0, 1.0);
    } else if (animState === 'bow_shot') {
      // Left arm extended aiming curved bow, right hand drawing string to cheek!
      _lArmDir.set(0.18, -0.12, 0.96);
      _rArmDir.set(-0.48, -0.08, 0.42);
      _lForeDir.set(0.06, 0.0, 0.99);
      _rForeDir.set(0.18, 0.12, 0.85);

      _lThighDir.set(0.06, -0.96, 0.18);
      _rThighDir.set(-0.06, -0.96, -0.18);
      _lShinDir.set(0.0, -0.99, -0.08);
      _rShinDir.set(0.0, -0.99, -0.05);
      _lFootDir.set(0.0, 0.0, 1.0);
      _rFootDir.set(0.0, 0.0, 1.0);
    } else if (animState === 'read') {
      _lArmDir.set(0.18, -0.82, 0.52);
      _rArmDir.set(-0.18, -0.82, 0.52);
      _lForeDir.set(-0.12, 0.28, 0.94);
      _rForeDir.set(0.12, 0.28, 0.94);

      _lThighDir.set(0.03, -1.0, 0.0);
      _rThighDir.set(-0.03, -1.0, 0.0);
      _lShinDir.set(0.0, -1.0, -0.02);
      _rShinDir.set(0.0, -1.0, -0.02);
      _lFootDir.set(0.0, 0.0, 1.0);
      _rFootDir.set(0.0, 0.0, 1.0);
      if (bones.Head) bones.Head.rotation.x = THREE.MathUtils.lerp(bones.Head.rotation.x, 0.34, k);
    } else if (animState === 'crouch_idle') {
      // Grounded low medieval crouch stance: knees deeply flexed, feet planted flat, arms poised low
      const breath = Math.sin(t * 1.8) * 0.018;
      _lArmDir.set(0.28, -0.78, 0.34 + breath);
      _rArmDir.set(-0.28, -0.78, 0.34 - breath);
      _lForeDir.set(0.14, -0.45, 0.86);
      _rForeDir.set(-0.14, -0.45, 0.86);

      _lThighDir.set(0.08, -0.56, 0.83);
      _rThighDir.set(-0.08, -0.60, 0.80);
      _lShinDir.set(0.02, -0.78, -0.62);
      _rShinDir.set(-0.02, -0.76, -0.64);
      _lFootDir.set(0.0, 0.0, 1.0);
      _rFootDir.set(0.0, 0.0, 1.0);
    } else if (animState === 'crouch_walk' && isMoving) {
      // Deliberate stealthy crouched creep: bent knees match -0.29m hip drop smoothly with zero sinking!
      const speedNorm = THREE.MathUtils.clamp(realSpeed / 2.6, 0.35, 1.05);
      const sL = Math.sin(phase);
      const sR = Math.sin(phase + Math.PI);
      const liftL = Math.max(0, Math.cos(phase));
      const liftR = Math.max(0, Math.cos(phase + Math.PI));

      const lThighFwd = 0.9 + sL * 0.3 * speedNorm;
      const rThighFwd = 0.9 + sR * 0.3 * speedNorm;
      _lThighDir.set(0.07, -Math.cos(lThighFwd), Math.sin(lThighFwd));
      _rThighDir.set(-0.07, -Math.cos(rThighFwd), Math.sin(rThighFwd));

      const lShinAng = lThighFwd - (1.64 + liftL * 0.24 * speedNorm);
      const rShinAng = rThighFwd - (1.64 + liftR * 0.24 * speedNorm);
      _lShinDir.set(0.02, -Math.cos(lShinAng), Math.sin(lShinAng));
      _rShinDir.set(-0.02, -Math.cos(rShinAng), Math.sin(rShinAng));

      const lFP = THREE.MathUtils.clamp(sL * 0.16, -0.22, 0.2);
      const rFP = THREE.MathUtils.clamp(sR * 0.16, -0.22, 0.2);
      _lFootDir.set(0.0, Math.sin(lFP), Math.cos(lFP));
      _rFootDir.set(0.0, Math.sin(rFP), Math.cos(rFP));

      _lArmDir.set(0.28, -0.78, 0.26 - sL * 0.22 * speedNorm);
      _rArmDir.set(-0.28, -0.78, 0.26 - sR * 0.22 * speedNorm);
      _lForeDir.set(0.14, -0.44, 0.86 - sL * 0.16 * speedNorm);
      _rForeDir.set(-0.14, -0.44, 0.86 - sR * 0.16 * speedNorm);
    } else if (isMoving) {
      // Natural athletic human walk & running gait!
      const speedNorm = THREE.MathUtils.clamp(realSpeed / (isRun ? 8.4 : 5.1), 0.35, 1.12);
      const thighAmp = (isRun ? 0.68 : isWading ? 0.5 : 0.42) * speedNorm;
      const kneeLiftAmp = (isRun ? 0.82 : isWading ? 0.72 : 0.46) * speedNorm;

      const sL = Math.sin(phase);
      const sR = Math.sin(phase + Math.PI);
      const liftL = Math.max(0, Math.cos(phase));
      const liftR = Math.max(0, Math.cos(phase + Math.PI));

      const backBendL = Math.max(0, -sL) * (isRun ? 0.58 : 0.22);
      const backBendR = Math.max(0, -sR) * (isRun ? 0.58 : 0.22);

      const bendL = 0.04 + liftL * kneeLiftAmp + backBendL;
      const bendR = 0.04 + liftR * kneeLiftAmp + backBendR;

      const lThighFwd = sL * thighAmp;
      const rThighFwd = sR * thighAmp;

      _lThighDir.set(0.025, -Math.cos(lThighFwd), Math.sin(lThighFwd));
      _rThighDir.set(-0.025, -Math.cos(rThighFwd), Math.sin(rThighFwd));

      const lShinAngle = lThighFwd - bendL;
      const rShinAngle = rThighFwd - bendR;
      _lShinDir.set(0.01, -Math.cos(lShinAngle), Math.sin(lShinAngle));
      _rShinDir.set(-0.01, -Math.cos(rShinAngle), Math.sin(rShinAngle));

      const lFootPitch = THREE.MathUtils.clamp(sL * (isRun ? 0.34 : 0.26) - liftL * 0.14, isRun ? -0.44 : -0.34, 0.3);
      const rFootPitch = THREE.MathUtils.clamp(sR * (isRun ? 0.34 : 0.26) - liftR * 0.14, isRun ? -0.44 : -0.34, 0.3);
      _lFootDir.set(0.0, Math.sin(lFootPitch), Math.cos(lFootPitch));
      _rFootDir.set(0.0, Math.sin(rFootPitch), Math.cos(rFootPitch));

      if (isRun) {
        // Athletic pumping bent elbows (~85-95 deg) opposing leg phase cleanly
        const armSwing = 0.72 * speedNorm;
        _lArmDir.set(0.24, -0.82, -sL * armSwing);
        _rArmDir.set(-0.24, -0.82, -sR * armSwing);
        _lForeDir.set(0.08, -0.18 + Math.max(0, -sL) * 0.28, 0.94);
        _rForeDir.set(-0.08, -0.18 + Math.max(0, -sR) * 0.28, 0.94);
      } else {
        const armAmp = 0.34 * speedNorm;
        _lArmDir.set(0.18, -0.96, -sL * armAmp);
        _rArmDir.set(-0.18, -0.96, -sR * armAmp);
        _lForeDir.set(0.12, -0.84, -sL * armAmp * 1.15 + 0.32);
        _rForeDir.set(-0.12, -0.84, -sR * armAmp * 1.15 + 0.32);
      }
    } else {
      // Relaxed grounded idle stance: feet planted flat shoulder-width apart, arms resting naturally at sides
      const breath = Math.sin(t * 1.45) * 0.025;
      _lArmDir.set(0.20, -0.96, breath);
      _rArmDir.set(-0.20, -0.96, -breath);
      _lForeDir.set(0.14, -0.88, 0.16 + breath);
      _rForeDir.set(-0.14, -0.88, 0.16 - breath);

      _lThighDir.set(0.035, -0.998, 0.0);
      _rThighDir.set(-0.035, -0.998, 0.0);
      _lShinDir.set(0.0, -0.999, -0.02);
      _rShinDir.set(0.0, -0.999, -0.02);
      _lFootDir.set(0.0, 0.0, 1.0);
      _rFootDir.set(0.0, 0.0, 1.0);
    }

    // Solve in strict parent -> child order so knees & ankles never lag behind thighs!
    aimBoneLocal(bones.LeftArm, root, _lArmDir, k);
    aimBoneLocal(bones.RightArm, root, _rArmDir, k);
    aimBoneLocal(bones.LeftForeArm, root, _lForeDir, k);
    aimBoneLocal(bones.RightForeArm, root, _rForeDir, k);

    // Roll-locked solve for legs (+Z forward) & feet (+Y forward, +Z up -> sole -Z strictly flat on ground!)
    aimBoneWithRef(bones.LeftUpLeg, root, _lThighDir, _tmpFwdRef, k);
    aimBoneWithRef(bones.RightUpLeg, root, _rThighDir, _tmpFwdRef, k);
    aimBoneWithRef(bones.LeftLeg, root, _lShinDir, _tmpFwdRef, k);
    aimBoneWithRef(bones.RightLeg, root, _rShinDir, _tmpFwdRef, k);
    aimBoneWithRef(bones.LeftFoot, root, _lFootDir, _tmpUpRef, k);
    aimBoneWithRef(bones.RightFoot, root, _rFootDir, _tmpUpRef, k);

    // Show hunting spear or curved longbow cleanly during active attack window
    const showWeap = wildlifeRegistry.playerAttackTimer > 0 || animState === 'melee_attack' || animState === 'bow_shot';
    if (spearMeshRef.current) spearMeshRef.current.visible = showWeap && wildlifeRegistry.activeWeapon === 'spear';
    if (bowMeshRef.current) bowMeshRef.current.visible = showWeap && wildlifeRegistry.activeWeapon === 'bow';

    // Natural anatomical finger flexion (eliminates stiff flat paddle hands!) — grip when fishing, fighting, or running
    const isGripping = animState === 'fishing' || animState === 'net_scoop' || animState === 'read' || animState === 'melee_attack' || animState === 'bow_shot';
    const fingerCurlScale = isGripping ? 1.85 : isRun ? 1.45 : animState === 'swim' || animState === 'dive' ? 0.38 : 1.0;
    const fingerSpec: Array<[string, number]> = [
      ['Index1', 0.16],
      ['Index2', 0.26],
      ['Index3', 0.18],
      ['Middle1', 0.22],
      ['Middle2', 0.32],
      ['Middle3', 0.22],
      ['Ring1', 0.28],
      ['Ring2', 0.38],
      ['Ring3', 0.25],
      ['Pinky1', 0.35],
      ['Pinky2', 0.42],
      ['Pinky3', 0.28],
      ['Thumb1', 0.12],
      ['Thumb2', 0.2],
      ['Thumb3', 0.12],
    ];
    (['LeftHand', 'RightHand'] as const).forEach((prefix) => {
      for (const [seg, baseCurl] of fingerSpec) {
        const bName = prefix + seg;
        const b = bones[bName];
        const rest = fingerRestQuats[bName];
        if (!b || !rest) continue;
        _tmpCurlEul.set(baseCurl * fingerCurlScale, 0, 0);
        _tmpCurlQ.setFromEuler(_tmpCurlEul);
        _tmpTargetQ.copy(rest).multiply(_tmpCurlQ);
        b.quaternion.slerp(_tmpTargetQ, k);
      }
    });

    // Natural cloak cloth flutter synced to live realSpeed & crouch sweep
    if (cloakRef.current) {
      const speedFactor = Math.min(1, realSpeed / 8.4);
      const crouchLift = isCrouch ? 0.24 : 0;
      cloakRef.current.rotation.x =
        0.08 +
        crouchLift +
        speedFactor * 0.42 +
        Math.sin(t * (2.6 + speedFactor * 5.2)) * (0.04 + speedFactor * 0.08);
    }

    // Live ARKit facial expressions (blink, smile, sad, fear, determined, talking + eye saccades!)
    if (faceMeshes.length > 0) {
      const gs = useGameStore.getState();
      if (gs.burnFlash !== prevBurnFlashRef.current) {
        prevBurnFlashRef.current = gs.burnFlash;
        fearUntilRef.current = t + 2.4;
      }

      let exprKey: Exclude<FacialExpressionId, 'auto'> | 'talking' = 'neutral';
      if (gs.expressionOverride !== 'auto') {
        exprKey = gs.expressionOverride;
      } else if (t < fearUntilRef.current || animState === 'dive' || playerRuntime.waterState === 'underwater') {
        exprKey = 'fear';
      } else if (gs.activeDialogueId) {
        exprKey = 'talking';
      } else if (gs.activeDocumentId) {
        exprKey = 'sad';
      } else if (animState === 'sit_rest' || gs.relicClaimed || performance.now() / 1000 < fishingRuntime.celebrateUntil) {
        exprKey = 'smile';
      } else if (fishingRuntime.mode === 'reeling' || fishingRuntime.mode === 'bite') {
        exprKey = 'determined';
      } else if (gs.currentZone === 'ancient_ruins' || gs.currentZone === 'dark_forest') {
        exprKey = animState === 'run' ? 'fear' : 'determined';
      } else if (animState === 'run') {
        exprKey = 'determined';
      }

      const targetWeights = EXPRESSION_TARGETS[exprKey];

      // Randomized organic eye blinking (with occasional realistic double-blink)
      const b = blinkRef.current;
      if (t >= b.nextBlinkAt) {
        b.blinkStart = t;
        if (!b.doubleQueued && Math.random() < 0.22) {
          b.doubleQueued = true;
          b.nextBlinkAt = t + 0.28;
        } else {
          b.doubleQueued = false;
          b.nextBlinkAt = t + 2.4 + Math.random() * 2.8;
        }
      }
      const bt = t - b.blinkStart;
      let blinkVal = 0;
      if (bt >= 0 && bt < 0.19) {
        blinkVal = bt < 0.08 ? bt / 0.08 : 1 - (bt - 0.08) / 0.11;
      }

      // Subtle organic eye glance saccades
      const sc = saccadeRef.current;
      if (t >= sc.nextAt) {
        sc.nextAt = t + 1.9 + Math.random() * 2.6;
        sc.lookDown = exprKey === 'sad' ? 0.34 : Math.random() < 0.35 ? 0.14 : 0;
        sc.lookUp = exprKey === 'fear' ? 0.18 : Math.random() < 0.2 ? 0.1 : 0;
      }

      // Subtle talking lip-sync oscillation during dialogue
      const talkJaw = exprKey === 'talking' ? Math.max(0, Math.sin(t * 9.5) * 0.24 + Math.sin(t * 15.2) * 0.12) : 0;
      const talkAa = exprKey === 'talking' ? Math.max(0, Math.sin(t * 7.8 + 0.8) * 0.38) : 0;
      const talkO = exprKey === 'talking' ? Math.max(0, Math.cos(t * 6.4) * 0.25) : 0;

      const exprLerp = 1 - Math.exp(-dt * 8.5);
      for (const fm of faceMeshes) {
        const { dict, influences } = fm;
        for (const name of ALL_EXPR_KEYS) {
          const idx = dict[name];
          if (idx === undefined) continue;
          let goal = targetWeights[name] ?? 0;
          if (name === 'eyeBlinkLeft' || name === 'eyeBlinkRight') {
            goal = Math.max(goal, blinkVal);
          } else if (name === 'eyesLookDown') {
            goal = Math.max(goal, sc.lookDown);
          } else if (name === 'eyesLookUp') {
            goal = Math.max(goal, sc.lookUp);
          } else if (name === 'jawOpen' && exprKey === 'talking') {
            goal = talkJaw;
          } else if (name === 'viseme_aa' && exprKey === 'talking') {
            goal = talkAa;
          } else if (name === 'viseme_O' && exprKey === 'talking') {
            goal = talkO;
          }
          const alpha = name === 'eyeBlinkLeft' || name === 'eyeBlinkRight' ? 0.65 : exprLerp;
          influences[idx] += (goal - influences[idx]) * alpha;
        }
      }
    }

    if (lanternLightRef.current) {
      lanternLightRef.current.intensity = 4.2 + Math.sin(t * 7.8) * 0.5;
    }
  });

  return (
    <group ref={rootRef}>
      <group ref={bodyPivotRef}>
        <primitive object={clonedScene} scale={normScale} position={[0, offsetY, 0]} />
      </group>

      {/* Subtle warm belt lantern tucked cleanly at Elias's right hip when in dark areas */}
      {hasLantern && (
        <group position={[0.28, 0.96, -0.06]}>
          <mesh>
            <cylinderGeometry args={[0.036, 0.03, 0.095, 6]} />
            <meshStandardMaterial color="#f2c478" emissive="#ff9230" emissiveIntensity={1.3} toneMapped={false} />
          </mesh>
          <pointLight ref={lanternLightRef} color="#ffaa52" intensity={4.2} distance={10.5} decay={2} />
        </group>
      )}
    </group>
  );
}

// NPC villagers (Quaternius CC0 rigged medieval characters with warm grounded tints)
export function HumanoidNPC({
  position,
  rotationY = 0,
  model = 'elderRowan',
  tintColor = '#b0a28d',
}: {
  position: [number, number, number];
  rotationY?: number;
  model?: 'elderRowan' | 'mara' | 'garrick';
  tintColor?: string;
}) {
  const ref = useRef<THREE.Group>(null);
  const { scene, animations } = useCachedGLTF(MODEL_PATHS[model]);
  const { clonedScene, normScale, offsetY } = useMemo(() => {
    const clone = SkeletonUtils.clone(scene);
    clone.traverse((child) => {
      const m = child as THREE.Mesh;
      if (m.isMesh) {
        m.castShadow = true;
        m.receiveShadow = true;
        const mats = Array.isArray(m.material) ? m.material : [m.material];
        const next = mats.map((raw) => {
          const mat = (raw as THREE.MeshStandardMaterial).clone();
          mat.color.multiply(new THREE.Color(tintColor));
          mat.roughness = Math.max(mat.roughness, 0.82);
          mat.envMapIntensity = 0.65;
          return mat;
        });
        m.material = Array.isArray(m.material) ? next : next[0];
      }
    });
    const box = new THREE.Box3().setFromObject(clone);
    const sz = new THREE.Vector3();
    box.getSize(sz);
    const th = model === 'mara' ? 1.72 : 1.82;
    const s = sz.y > 0.01 ? th / sz.y : 1;
    return { clonedScene: clone, normScale: s, offsetY: -box.min.y * s };
  }, [scene, tintColor, model]);

  const { actions, names } = useAnimations(animations, ref);
  useEffect(() => {
    const idleName = names.find((n) => n.toLowerCase().includes('idle')) ?? names[0];
    if (idleName && actions[idleName]) {
      actions[idleName]!.reset().play();
    }
  }, [actions, names]);

  return (
    <group ref={ref} position={position} rotation={[0, rotationY, 0]}>
      <primitive object={clonedScene} scale={normScale} position={[0, offsetY, 0]} />
    </group>
  );
}
