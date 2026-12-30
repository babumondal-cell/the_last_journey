import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { useAnimations } from '@react-three/drei';
import * as THREE from 'three';
import { SkeletonUtils } from 'three-stdlib';
import { useGameStore, type FacialExpressionId } from '../../store/useGameStore';
import { MODEL_PATHS, useCachedGLTF } from '../../systems/ModelAssets';
import { fishingRuntime, playerRuntime, type PlayerAnimState } from '../../utils/playerState';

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
  // Ensure parent world matrix reflects this frame's thigh/upper-arm solve before solving knee/ankle/elbow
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

  const { scene: eliasScene } = useCachedGLTF(MODEL_PATHS.elias);
  const { animations: mixamoAnims } = useCachedGLTF(MODEL_PATHS.mixamoLocomotion);

  const retargetedClips = useMemo(() => retargetMixamoClips(mixamoAnims), [mixamoAnims]);

  const { clonedScene, normScale, offsetY, bones, faceMeshes } = useMemo(() => {
    const clone = SkeletonUtils.clone(eliasScene);
    clone.updateMatrixWorld(true);

    const boneMap: Record<string, THREE.Bone> = {};
    const morphMeshes: Array<{ mesh: THREE.Mesh; dict: Record<string, number>; influences: number[] }> = [];
    clone.traverse((child) => {
      if ((child as THREE.Bone).isBone) {
        boneMap[child.name] = child as THREE.Bone;
      }
      const mesh = child as THREE.Mesh;
      if (mesh.isMesh) {
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        if (mesh.morphTargetDictionary && mesh.morphTargetInfluences) {
          morphMeshes.push({
            mesh,
            dict: mesh.morphTargetDictionary,
            influences: mesh.morphTargetInfluences,
          });
        }
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        const next = mats.map((raw) => {
          const m = (raw as THREE.MeshStandardMaterial).clone();
          const n = (m.name || '').toLowerCase();
          if (n.includes('skin') || n.includes('body')) {
            m.roughness = 0.62;
            m.metalness = 0;
            m.envMapIntensity = 0.82;
          } else if (n.includes('hair')) {
            m.color.set('#3b2a1e');
            m.roughness = 0.86;
            m.metalness = 0;
            m.envMapIntensity = 0.72;
          } else if (n.includes('outfit')) {
            m.roughness = 0.88;
            m.metalness = 0.04;
            m.envMapIntensity = 0.78;
          }
          return m;
        });
        mesh.material = Array.isArray(mesh.material) ? next : next[0];
      }
    });

    const box = new THREE.Box3().setFromObject(clone);
    const size = new THREE.Vector3();
    box.getSize(size);
    const s = size.y > 0.01 ? 1.82 / size.y : 1;
    const oy = -box.min.y * s;

    return { clonedScene: clone, normScale: s, offsetY: oy, bones: boneMap, faceMeshes: morphMeshes };
  }, [eliasScene]);

  const { actions } = useAnimations(retargetedClips, rootRef);
  const currentActionRef = useRef<THREE.AnimationAction | null>(null);
  const activeMixamoRef = useRef<string | null>(null);
  const stridePhaseRef = useRef(0);
  const blinkRef = useRef({ nextBlinkAt: 2.6, blinkStart: -10, doubleQueued: false });
  const saccadeRef = useRef({ nextAt: 1.8, lookDown: 0, lookUp: 0 });
  const prevBurnFlashRef = useRef(0);
  const fearUntilRef = useRef(0);

  // Attach Elias's signature cloak, crimson sash, and map satchel directly to real skeleton bones!
  useEffect(() => {
    const spine2 = bones.Spine2;
    const hips = bones.Hips;
    const created: THREE.Object3D[] = [];
    const createdDisposables: Array<{ dispose: () => void }> = [];

    if (spine2) {
      // Procedural woven olive-moss wool cloak texture with subtle antique-gold embroidered lower border!
      const cw = 256;
      const ch = 256;
      const cCanvas = document.createElement('canvas');
      cCanvas.width = cw;
      cCanvas.height = ch;
      const cctx = cCanvas.getContext('2d')!;
      cctx.fillStyle = '#33402c';
      cctx.fillRect(0, 0, cw, ch);
      // Subtle linen/wool crosshatch & vertical fold shading
      for (let x = 0; x < cw; x++) {
        const fold = Math.sin((x / cw) * Math.PI * 10) * 16;
        cctx.fillStyle = fold > 0 ? `rgba(255,245,220,${(fold / 255).toFixed(3)})` : `rgba(0,0,0,${(-fold * 1.4 / 255).toFixed(3)})`;
        cctx.fillRect(x, 0, 1, ch);
      }
      // Subtle weathered bottom darkening
      const wg = cctx.createLinearGradient(0, 0, 0, ch);
      wg.addColorStop(0, 'rgba(0,0,0,0.22)');
      wg.addColorStop(0.5, 'rgba(0,0,0,0)');
      wg.addColorStop(1, 'rgba(18,14,10,0.42)');
      cctx.fillStyle = wg;
      cctx.fillRect(0, 0, cw, ch);
      // Antique-gold embroidered hem band baked directly onto the curved cloth mesh!
      cctx.fillStyle = '#9c7c44';
      cctx.fillRect(0, ch - 18, cw, 6);
      cctx.fillStyle = '#c2a062';
      for (let x = 0; x < cw; x += 16) {
        cctx.fillRect(x + 4, ch - 23, 8, 3);
      }
      const cloakTex = new THREE.CanvasTexture(cCanvas);
      cloakTex.colorSpace = THREE.SRGBColorSpace;
      cloakTex.needsUpdate = true;
      createdDisposables.push(cloakTex);

      const cloakMat = new THREE.MeshStandardMaterial({
        map: cloakTex,
        roughness: 0.96,
        metalness: 0.0,
        side: THREE.DoubleSide,
        envMapIntensity: 0.36,
      });
      const trimMat = new THREE.MeshStandardMaterial({
        color: '#9c7e47',
        roughness: 0.68,
        metalness: 0.42,
      });

      // Smooth oval shoulder mantle hugging human collarbone/shoulders cleanly (no stiff bell funnel!)
      const cowlGeo = new THREE.CylinderGeometry(0.105, 0.228, 0.14, 28, 2, true);
      const cowl = new THREE.Mesh(cowlGeo, cloakMat);
      cowl.scale.set(1.06, 1.0, 0.86);
      cowl.position.set(0, 0.145, -0.028);
      cowl.castShadow = true;
      spine2.add(cowl);
      created.push(cowl);
      createdDisposables.push(cowlGeo);

      const collarRimGeo = new THREE.TorusGeometry(0.108, 0.018, 10, 28);
      const collarRim = new THREE.Mesh(collarRimGeo, cloakMat);
      collarRim.scale.set(1.05, 0.88, 1.0);
      collarRim.rotation.x = Math.PI / 2;
      collarRim.position.set(0, 0.212, -0.024);
      spine2.add(collarRim);
      created.push(collarRim);
      createdDisposables.push(collarRimGeo);

      // Smooth brass cloak clasp brooch on chest
      const claspGeo = new THREE.TorusGeometry(0.022, 0.007, 10, 20);
      const clasp = new THREE.Mesh(claspGeo, trimMat);
      clasp.position.set(0, 0.14, 0.115);
      spine2.add(clasp);
      created.push(clasp);
      createdDisposables.push(claspGeo);

      // High-segment smoothly sculpted olive-moss wool cloak wrapping naturally around shoulders & back
      const capeGeo = new THREE.PlaneGeometry(0.64, 1.02, 22, 16);
      capeGeo.translate(0, -0.51, 0);
      const cp = capeGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < cp.count; i++) {
        const ox = cp.getX(i);
        const oy = cp.getY(i);
        const u = THREE.MathUtils.clamp(ox / 0.32, -1, 1); // -1 .. 1
        // Clamp t >= 0 so float32 rounding never produces Math.pow(-1e-8, 0.85) === NaN!
        const t = THREE.MathUtils.clamp(-oy / 1.02, 0, 1); // 0 top .. 1 hem
        const widthScale = 0.62 + Math.pow(t, 0.85) * 0.44 - u * u * 0.03 * (1 - t);
        const wrapZ = -(1 - u * u) * 0.095 - u * u * 0.022;
        const pleat = Math.sin(u * Math.PI * 2.5) * 0.044 * (0.28 + t * 0.72);
        const hemWave = Math.sin(u * Math.PI * 3.0) * 0.026 * t * t;
        cp.setX(i, ox * widthScale);
        cp.setY(i, oy + hemWave);
        cp.setZ(i, wrapZ - t * t * 0.13 + pleat);
      }
      capeGeo.computeVertexNormals();
      capeGeo.computeBoundingSphere();
      const cape = new THREE.Mesh(capeGeo, cloakMat);
      cape.position.set(0, 0.145, -0.095);
      cape.castShadow = true;
      spine2.add(cape);
      cloakRef.current = cape;
      created.push(cape);
      createdDisposables.push(capeGeo);

      // Smooth rounded leather crossbody satchel strap curving cleanly over shoulder
      const strapCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.11, 0.18, 0.11),
        new THREE.Vector3(0.01, 0.04, 0.148),
        new THREE.Vector3(-0.12, -0.12, 0.10),
        new THREE.Vector3(-0.19, -0.22, -0.02),
      ]);
      const strapGeo = new THREE.TubeGeometry(strapCurve, 18, 0.014, 10, false);
      const strapMat = new THREE.MeshStandardMaterial({ color: '#4d321e', roughness: 0.82, metalness: 0.06 });
      const strap = new THREE.Mesh(strapGeo, strapMat);
      spine2.add(strap);
      created.push(strap);
      createdDisposables.push(strapGeo, strapMat);
      createdDisposables.push(cloakMat, trimMat);
    }

    if (hips) {
      // Slimmer fitted brick-crimson woven waist sash hugging Elias's waist cleanly
      const sashMat = new THREE.MeshStandardMaterial({
        color: '#7a2e26',
        roughness: 0.92,
        metalness: 0,
        side: THREE.DoubleSide,
      });
      const sashGeo = new THREE.TorusGeometry(0.145, 0.024, 12, 28);
      const sash = new THREE.Mesh(sashGeo, sashMat);
      sash.scale.set(1.04, 0.84, 1.0);
      sash.rotation.x = Math.PI / 2;
      sash.position.set(0, 0.05, 0);
      hips.add(sash);
      created.push(sash);

      const knotGeo = new THREE.SphereGeometry(0.032, 14, 10);
      const knot = new THREE.Mesh(knotGeo, sashMat);
      knot.scale.set(1.15, 0.82, 0.72);
      knot.position.set(0.055, 0.045, 0.135);
      hips.add(knot);
      created.push(knot);

      // Soft curved flowing sash ribbon tail (zero sharp box edges, clamped v >= 0!)
      const tailGeo = new THREE.PlaneGeometry(0.072, 0.30, 6, 10);
      const tp = tailGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < tp.count; i++) {
        const tx = tp.getX(i);
        const ty = tp.getY(i);
        const v = THREE.MathUtils.clamp((0.15 - ty) / 0.30, 0, 1); // 0 top .. 1 tip
        const taper = 1 - Math.pow(v, 2.2) * 0.35;
        tp.setX(i, tx * taper + Math.sin(v * Math.PI) * 0.014);
        tp.setZ(i, Math.sin(v * Math.PI * 1.4) * 0.018 + Math.cos((tx / 0.036) * Math.PI * 0.5) * 0.008);
      }
      tailGeo.computeVertexNormals();
      tailGeo.computeBoundingSphere();
      const sashTail = new THREE.Mesh(tailGeo, sashMat);
      sashTail.position.set(0.065, -0.095, 0.145);
      sashTail.rotation.z = -0.1;
      hips.add(sashTail);
      created.push(sashTail);
      createdDisposables.push(sashGeo, knotGeo, tailGeo, sashMat);

      // Smooth rounded & beveled brown leather crossbody satchel clear of arm swing
      const bagGroup = new THREE.Group();
      bagGroup.position.set(-0.195, -0.05, -0.04);
      bagGroup.rotation.y = 0.32;
      const leatherMat = new THREE.MeshStandardMaterial({
        color: '#5a3b25',
        roughness: 0.84,
        metalness: 0.05,
      });
      const flapMat = new THREE.MeshStandardMaterial({
        color: '#4c311e',
        roughness: 0.86,
        metalness: 0.05,
      });
      const brassMat = new THREE.MeshStandardMaterial({
        color: '#b5924f',
        roughness: 0.42,
        metalness: 0.72,
      });
      const paperMat = new THREE.MeshStandardMaterial({
        color: '#dfd0ae',
        roughness: 0.9,
      });
      const sealMat = new THREE.MeshStandardMaterial({ color: '#7d2a22', roughness: 0.85 });

      const pouchGeo = createRoundedBoxGeo(0.145, 0.24, 0.245, 0.032, 4);
      const pouch = new THREE.Mesh(pouchGeo, leatherMat);
      pouch.castShadow = true;
      bagGroup.add(pouch);

      // Rounded overlapping leather top flap & brass buckle ring
      const flapGeo = createRoundedBoxGeo(0.16, 0.11, 0.252, 0.024, 3);
      const flap = new THREE.Mesh(flapGeo, flapMat);
      flap.position.set(-0.008, 0.075, 0);
      flap.rotation.z = 0.12;
      bagGroup.add(flap);

      const buckleGeo = new THREE.TorusGeometry(0.022, 0.0055, 8, 16);
      const buckle = new THREE.Mesh(buckleGeo, brassMat);
      buckle.rotation.y = Math.PI / 2;
      buckle.position.set(-0.088, 0.02, 0);
      bagGroup.add(buckle);

      // Smooth 16-segment rolled parchment scrolls with crimson twine/wax bands
      const scrollGeo = new THREE.CylinderGeometry(0.026, 0.026, 0.22, 16);
      const capGeo = new THREE.SphereGeometry(0.0255, 12, 8);
      const bandGeo = new THREE.TorusGeometry(0.027, 0.005, 8, 16);
      [-0.052, 0.034].forEach((oz, i) => {
        const sGroup = new THREE.Group();
        sGroup.position.set(i * 0.015, 0.155, oz);
        sGroup.rotation.x = (i - 0.5) * 0.28;
        sGroup.add(new THREE.Mesh(scrollGeo, paperMat));
        const capTop = new THREE.Mesh(capGeo, paperMat);
        capTop.scale.set(1, 0.35, 1);
        capTop.position.y = 0.11;
        sGroup.add(capTop);
        const band = new THREE.Mesh(bandGeo, sealMat);
        band.rotation.x = Math.PI / 2;
        band.position.y = 0.02;
        sGroup.add(band);
        bagGroup.add(sGroup);
      });
      hips.add(bagGroup);
      created.push(bagGroup);
      createdDisposables.push(pouchGeo, flapGeo, buckleGeo, scrollGeo, capGeo, bandGeo, leatherMat, flapMat, brassMat, paperMat, sealMat);
    }

    // Smooth 20-segment cuffed brown leather boots with rolled cuff rims & brass ankle rings
    const bootMat = new THREE.MeshStandardMaterial({ color: '#422c1c', roughness: 0.85, metalness: 0.04 });
    const bootBrassMat = new THREE.MeshStandardMaterial({ color: '#a8874a', roughness: 0.45, metalness: 0.68 });
    const shaftGeo = new THREE.CylinderGeometry(0.068, 0.056, 0.36, 20);
    const cuffGeo = new THREE.CylinderGeometry(0.084, 0.072, 0.095, 20);
    const cuffRimGeo = new THREE.TorusGeometry(0.078, 0.014, 10, 20);
    const bootStrapGeo = new THREE.TorusGeometry(0.061, 0.008, 8, 20);
    createdDisposables.push(bootMat, bootBrassMat, shaftGeo, cuffGeo, cuffRimGeo, bootStrapGeo);
    [bones.LeftLeg, bones.RightLeg].forEach((leg) => {
      if (!leg) return;
      const shaft = new THREE.Mesh(shaftGeo, bootMat);
      shaft.position.set(0, 0.31, 0);
      shaft.castShadow = true;
      leg.add(shaft);
      created.push(shaft);

      const cuff = new THREE.Mesh(cuffGeo, bootMat);
      cuff.position.set(0, 0.15, 0);
      leg.add(cuff);
      created.push(cuff);

      const rim = new THREE.Mesh(cuffRimGeo, bootMat);
      rim.rotation.x = Math.PI / 2;
      rim.position.set(0, 0.195, 0);
      leg.add(rim);
      created.push(rim);

      const ankleRing = new THREE.Mesh(bootStrapGeo, bootBrassMat);
      ankleRing.rotation.x = Math.PI / 2;
      ankleRing.position.set(0, 0.37, 0);
      leg.add(ankleRing);
      created.push(ankleRing);
    });

    return () => {
      created.forEach((obj) => obj.parent?.remove(obj));
      createdDisposables.forEach((d) => d.dispose());
    };
  }, [bones]);

  // Cross-fade Mixamo base clip cleanly based on animation state
  useEffect(() => {
    const desired =
      animState === 'run' || animState === 'swim'
        ? 'Run'
        : animState === 'walk' || animState === 'shallow_walk' || animState === 'climb_out'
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
    const isMoving =
      (animState === 'walk' || animState === 'run' || animState === 'shallow_walk' || animState === 'climb_out') &&
      realSpeed > 0.25;
    const isRun = animState === 'run' && realSpeed > 5.8;
    const isWading = animState === 'shallow_walk';

    // Advance stride phase strictly proportional to real world speed -> crisp ground contact, zero skating!
    if (isMoving) {
      const strideLen = isRun ? 2.55 : isWading ? 1.95 : 2.1; // meters per full L+R cycle
      stridePhaseRef.current += (realSpeed / strideLen) * Math.PI * 2 * dt;
    }
    const phase = stridePhaseRef.current;

    if (currentActionRef.current) {
      currentActionRef.current.timeScale = isRun ? 1.1 : isMoving ? 0.96 : 0.85;
    }

    // Whole-body pitch & weighty vertical hip bob synced directly to step contact phase
    if (bodyPivotRef.current) {
      let targetRotX = 0;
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
        targetRotX = 0.1;
        targetY = 0.04;
      } else if (isMoving) {
        const speedNorm = Math.min(1, realSpeed / (isRun ? 9.4 : 5.1));
        targetRotX = isRun ? 0.11 * speedNorm : 0.04 * speedNorm;
        targetY = (Math.abs(Math.cos(phase)) * (isRun ? 0.065 : 0.038) - (isRun ? 0.025 : 0.015)) * speedNorm;
      }
      bodyPivotRef.current.rotation.x = THREE.MathUtils.lerp(bodyPivotRef.current.rotation.x, targetRotX, 1 - Math.exp(-dt * 10));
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
    } else if (isMoving) {
      // Natural human heel-to-toe gait!
      const speedNorm = THREE.MathUtils.clamp(realSpeed / (isRun ? 9.4 : 5.1), 0.35, 1.15);
      const thighAmp = (isRun ? 0.62 : isWading ? 0.52 : 0.42) * speedNorm;
      const kneeLiftAmp = (isRun ? 0.85 : isWading ? 0.72 : 0.48) * speedNorm;

      const sL = Math.sin(phase);
      const sR = Math.sin(phase + Math.PI);
      // Swing knee flexes strictly as leg travels forward past mid-stance -> lifting foot cleanly off ground!
      const liftL = Math.max(0, Math.cos(phase));
      const liftR = Math.max(0, Math.cos(phase + Math.PI));

      // Back knee folds slightly during push-off as well
      const backBendL = Math.max(0, -sL) * (isRun ? 0.52 : 0.22);
      const backBendR = Math.max(0, -sR) * (isRun ? 0.52 : 0.22);

      const bendL = 0.04 + liftL * kneeLiftAmp + backBendL;
      const bendR = 0.04 + liftR * kneeLiftAmp + backBendR;

      const lThighFwd = sL * thighAmp;
      const rThighFwd = sR * thighAmp;

      _lThighDir.set(0.02, -Math.cos(lThighFwd), Math.sin(lThighFwd));
      _rThighDir.set(-0.02, -Math.cos(rThighFwd), Math.sin(rThighFwd));

      const lShinAngle = lThighFwd - bendL;
      const rShinAngle = rThighFwd - bendR;
      _lShinDir.set(0.01, -Math.cos(lShinAngle), Math.sin(lShinAngle));
      _rShinDir.set(-0.01, -Math.cos(rShinAngle), Math.sin(rShinAngle));

      // Heel-strike (toe slightly raised when foot forward) -> flat stance -> toe-off (toe tilted down pushing behind)
      const lFootPitch = THREE.MathUtils.clamp(sL * 0.28 - liftL * 0.14, -0.36, 0.28);
      const rFootPitch = THREE.MathUtils.clamp(sR * 0.28 - liftR * 0.14, -0.36, 0.28);
      _lFootDir.set(0.0, Math.sin(lFootPitch), Math.cos(lFootPitch));
      _rFootDir.set(0.0, Math.sin(rFootPitch), Math.cos(rFootPitch));

      // Opposite arm swing synced strictly to leg phase!
      const armAmp = (isRun ? 0.56 : 0.34) * speedNorm;
      const elbowFwd = isRun ? 0.72 : 0.32;
      _lArmDir.set(0.18, -0.96, -sL * armAmp);
      _rArmDir.set(-0.18, -0.96, -sR * armAmp);
      _lForeDir.set(0.12, -0.84, -sL * armAmp * 1.15 + elbowFwd);
      _rForeDir.set(-0.12, -0.84, -sR * armAmp * 1.15 + elbowFwd);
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

    aimBoneLocal(bones.LeftUpLeg, root, _lThighDir, k);
    aimBoneLocal(bones.RightUpLeg, root, _rThighDir, k);
    aimBoneLocal(bones.LeftLeg, root, _lShinDir, k);
    aimBoneLocal(bones.RightLeg, root, _rShinDir, k);
    aimBoneLocal(bones.LeftFoot, root, _lFootDir, k);
    aimBoneLocal(bones.RightFoot, root, _rFootDir, k);

    // Natural cloak cloth flutter synced to live realSpeed
    if (cloakRef.current) {
      const speedFactor = Math.min(1, realSpeed / 9);
      cloakRef.current.rotation.x =
        0.08 + speedFactor * 0.34 + Math.sin(t * (2.6 + speedFactor * 5.2)) * (0.04 + speedFactor * 0.08);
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
