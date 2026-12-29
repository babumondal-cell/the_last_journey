import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { useAnimations, useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { SkeletonUtils } from 'three-stdlib';
import { MODEL_PATHS, useCachedGLTF } from '../../systems/ModelAssets';
import { playerRuntime, type PlayerAnimState } from '../../utils/playerState';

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

  const { clonedScene, normScale, offsetY, bones } = useMemo(() => {
    const clone = SkeletonUtils.clone(eliasScene);
    clone.updateMatrixWorld(true);

    const boneMap: Record<string, THREE.Bone> = {};
    clone.traverse((child) => {
      if ((child as THREE.Bone).isBone) {
        boneMap[child.name] = child as THREE.Bone;
      }
      const mesh = child as THREE.Mesh;
      if (mesh.isMesh) {
        mesh.castShadow = true;
        mesh.receiveShadow = true;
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

    return { clonedScene: clone, normScale: s, offsetY: oy, bones: boneMap };
  }, [eliasScene]);

  const { actions } = useAnimations(retargetedClips, rootRef);
  const currentActionRef = useRef<THREE.AnimationAction | null>(null);
  const activeMixamoRef = useRef<string | null>(null);
  const stridePhaseRef = useRef(0);

  // Attach Elias's signature cloak, crimson sash, and map satchel directly to real skeleton bones!
  useEffect(() => {
    const spine2 = bones.Spine2;
    const hips = bones.Hips;
    const created: THREE.Object3D[] = [];

    if (spine2) {
      // Hooded olive-moss traveler cloak draped cleanly behind shoulders (matte weathered wool!)
      const cloakMat = new THREE.MeshStandardMaterial({
        color: '#2e3827',
        roughness: 0.97,
        metalness: 0.0,
        side: THREE.DoubleSide,
        envMapIntensity: 0.42,
      });
      const trimMat = new THREE.MeshStandardMaterial({
        color: '#9c7e47',
        roughness: 0.72,
        metalness: 0.35,
      });

      // Shoulder cowl mantle
      const cowl = new THREE.Mesh(
        new THREE.CylinderGeometry(0.16, 0.27, 0.19, 14, 1, true),
        cloakMat
      );
      cowl.position.set(0, 0.21, -0.02);
      cowl.castShadow = true;
      spine2.add(cowl);
      created.push(cowl);

      // Brass cloak clasp brooch on chest
      const clasp = new THREE.Mesh(new THREE.TorusGeometry(0.026, 0.008, 6, 12), trimMat);
      clasp.position.set(0, 0.17, 0.14);
      spine2.add(clasp);
      created.push(clasp);

      // Flowing olive cloak cape panel (slightly tattered medieval taper)
      const capeGeo = new THREE.PlaneGeometry(0.62, 1.04, 4, 6);
      capeGeo.translate(0, -0.52, 0);
      const cp = capeGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < cp.count; i++) {
        const x = cp.getX(i);
        const y = cp.getY(i);
        const t = -y / 1.04; // 0 top .. 1 hem
        cp.setX(i, x * (0.72 + t * 0.42));
        cp.setZ(i, -0.06 - t * t * 0.18 + Math.cos(x * 7) * 0.025 * t);
      }
      capeGeo.computeVertexNormals();
      const cape = new THREE.Mesh(capeGeo, cloakMat);
      cape.position.set(0, 0.18, -0.11);
      cape.castShadow = true;
      spine2.add(cape);
      // Antique gold embroidered hem trim echoing the reference portrait
      const hemTrim = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.028, 0.014), trimMat);
      hemTrim.position.set(0, -1.02, -0.24);
      cape.add(hemTrim);
      cloakRef.current = cape;
      created.push(cape);
    }

    if (hips) {
      // Brick-crimson woven waist sash matching Elias's reference portrait
      const sashMat = new THREE.MeshStandardMaterial({
        color: '#7a2e26',
        roughness: 0.92,
        metalness: 0,
      });
      const sash = new THREE.Mesh(new THREE.TorusGeometry(0.158, 0.036, 8, 18), sashMat);
      sash.rotation.x = Math.PI / 2;
      sash.position.set(0, 0.05, 0);
      hips.add(sash);
      created.push(sash);

      // Sash hanging tail
      const sashTail = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.34, 0.024), sashMat);
      sashTail.position.set(0.07, -0.12, 0.16);
      sashTail.rotation.z = -0.14;
      hips.add(sashTail);
      created.push(sashTail);

      // Worn brown leather crossbody satchel holding rolled parchment maps!
      const bagGroup = new THREE.Group();
      bagGroup.position.set(-0.22, -0.04, 0.02);
      bagGroup.rotation.y = 0.25;
      const leatherMat = new THREE.MeshStandardMaterial({
        color: '#5a3b25',
        roughness: 0.85,
        metalness: 0.05,
      });
      const paperMat = new THREE.MeshStandardMaterial({
        color: '#d9c8a4',
        roughness: 0.92,
      });
      const pouch = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.24, 0.24), leatherMat);
      pouch.castShadow = true;
      bagGroup.add(pouch);
      // Rolled parchment scrolls peeking out top
      [-0.05, 0.03].forEach((oz, i) => {
        const scroll = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.22, 8), paperMat);
        scroll.position.set(i * 0.015, 0.15, oz);
        scroll.rotation.x = (i - 0.5) * 0.28;
        bagGroup.add(scroll);
      });
      hips.add(bagGroup);
      created.push(bagGroup);
    }

    // Tall cuffed brown leather boots attached cleanly from mid-calf down into the shoe (y = 0.12 .. 0.48)
    const bootMat = new THREE.MeshStandardMaterial({ color: '#422c1c', roughness: 0.86, metalness: 0.04 });
    [bones.LeftLeg, bones.RightLeg].forEach((leg) => {
      if (!leg) return;
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.056, 0.36, 10), bootMat);
      shaft.position.set(0, 0.31, 0);
      shaft.castShadow = true;
      leg.add(shaft);
      created.push(shaft);
      const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.084, 0.072, 0.095, 10), bootMat);
      cuff.position.set(0, 0.15, 0);
      leg.add(cuff);
      created.push(cuff);
    });

    return () => {
      created.forEach((obj) => obj.parent?.remove(obj));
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
