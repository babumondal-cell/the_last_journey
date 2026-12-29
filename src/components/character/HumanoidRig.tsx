import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { useAnimations, useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { SkeletonUtils } from 'three-stdlib';
import { MODEL_PATHS } from '../../systems/ModelAssets';
import type { PlayerAnimState } from '../../utils/playerState';

// Retargets Mixamo Soldier.glb clips (`mixamorig:Hips`...) directly onto Elias's 67-bone RPM skeleton (`Hips`...).
// Strips horizontal Hips root motion so movement is driven strictly by physics with zero sliding/teleporting.
function retargetMixamoClips(sourceClips: THREE.AnimationClip[]): THREE.AnimationClip[] {
  return sourceClips
    .filter((c) => c.name === 'Idle' || c.name === 'Walk' || c.name === 'Run')
    .map((clip) => {
      const cloned = clip.clone();
      const tracks: THREE.KeyframeTrack[] = [];
      for (const tr of cloned.tracks) {
        const cleanName = tr.name.replace('mixamorig:', '');
        // Drop root position track entirely so Elias's feet remain grounded without RPM/Soldier rest-height drift
        if (cleanName === 'Hips.position') continue;
        // Scale down Mixamo slight hip bounce if any, keep pure clean bone rotations
        if (cleanName.endsWith('.quaternion')) {
          tr.name = cleanName;
          tracks.push(tr);
        }
      }
      return new THREE.AnimationClip(cloned.name, cloned.duration, tracks);
    });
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

  const { scene: eliasScene } = useGLTF(MODEL_PATHS.elias);
  const { animations: mixamoAnims } = useGLTF(MODEL_PATHS.mixamoLocomotion);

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

  // Attach Elias's signature cloak, crimson sash, and map satchel directly to real skeleton bones!
  useEffect(() => {
    const spine2 = bones.Spine2;
    const hips = bones.Hips;
    const created: THREE.Object3D[] = [];

    if (spine2) {
      // Hooded olive-moss traveler cloak draped cleanly behind shoulders
      const cloakMat = new THREE.MeshStandardMaterial({
        color: '#3f4a37',
        roughness: 0.94,
        metalness: 0.0,
        side: THREE.DoubleSide,
        envMapIntensity: 0.62,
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

    // Tall cuffed brown leather boots attached to real LeftLeg / RightLeg bones (matching Elias's reference portrait!)
    const bootMat = new THREE.MeshStandardMaterial({ color: '#452e1e', roughness: 0.86, metalness: 0.04 });
    [bones.LeftLeg, bones.RightLeg].forEach((leg) => {
      if (!leg) return;
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.056, 0.28, 10), bootMat);
      shaft.position.set(0, 0.28, 0);
      shaft.castShadow = true;
      leg.add(shaft);
      created.push(shaft);
      const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.072, 0.09, 10), bootMat);
      cuff.position.set(0, 0.14, 0);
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

  // Speed-matched playback + procedural layered bone overrides for Swim / Tread / Dive / Sit / Jump / Read / Cloak sway
  useFrame((state, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const t = state.clock.elapsedTime;

    // Match stride cadence strictly to real ground movement speed (no foot sliding!)
    if (currentActionRef.current) {
      if (animState === 'walk') {
        currentActionRef.current.timeScale = THREE.MathUtils.clamp(moveSpeed / 4.8, 0.65, 1.35);
      } else if (animState === 'shallow_walk') {
        currentActionRef.current.timeScale = THREE.MathUtils.clamp(moveSpeed / 5.2, 0.55, 1.0);
      } else if (animState === 'run') {
        currentActionRef.current.timeScale = THREE.MathUtils.clamp(moveSpeed / 9.2, 0.85, 1.35);
      } else if (animState === 'swim' || animState === 'tread_water') {
        currentActionRef.current.timeScale = 0.72;
      } else {
        currentActionRef.current.timeScale = 0.92;
      }
    }

    // Whole-body pitch/offset for swimming, diving, sitting by campfire, jumping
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
        targetY = -0.52;
      } else if (animState === 'climb_out') {
        targetRotX = 0.42;
        targetY = 0.15;
      } else if (animState === 'jump' || animState === 'fall') {
        targetRotX = 0.12;
        targetY = 0.05;
      }
      bodyPivotRef.current.rotation.x = THREE.MathUtils.lerp(bodyPivotRef.current.rotation.x, targetRotX, 1 - Math.exp(-dt * 8));
      bodyPivotRef.current.position.y = THREE.MathUtils.lerp(bodyPivotRef.current.position.y, targetY, 1 - Math.exp(-dt * 8));
    }

    // Procedural secondary bone animation for arms/legs on swimming, sitting & reading
    if (animState === 'sit_rest') {
      if (bones.LeftUpLeg) bones.LeftUpLeg.rotation.x = THREE.MathUtils.lerp(bones.LeftUpLeg.rotation.x, -1.35, dt * 8);
      if (bones.RightUpLeg) bones.RightUpLeg.rotation.x = THREE.MathUtils.lerp(bones.RightUpLeg.rotation.x, -1.35, dt * 8);
      if (bones.LeftLeg) bones.LeftLeg.rotation.x = THREE.MathUtils.lerp(bones.LeftLeg.rotation.x, 1.35, dt * 8);
      if (bones.RightLeg) bones.RightLeg.rotation.x = THREE.MathUtils.lerp(bones.RightLeg.rotation.x, 1.35, dt * 8);
    } else if (animState === 'swim' || animState === 'dive') {
      const stroke = t * 4.4;
      if (bones.LeftArm) bones.LeftArm.rotation.x = -1.6 + Math.sin(stroke) * 1.1;
      if (bones.RightArm) bones.RightArm.rotation.x = -1.6 + Math.sin(stroke + Math.PI) * 1.1;
      if (bones.LeftUpLeg) bones.LeftUpLeg.rotation.x = Math.sin(stroke * 2) * 0.42;
      if (bones.RightUpLeg) bones.RightUpLeg.rotation.x = -Math.sin(stroke * 2) * 0.42;
    } else if (animState === 'tread_water') {
      const scull = t * 3.1;
      if (bones.LeftArm) bones.LeftArm.rotation.z = -0.65 + Math.sin(scull) * 0.35;
      if (bones.RightArm) bones.RightArm.rotation.z = 0.65 - Math.sin(scull) * 0.35;
    } else if (animState === 'read') {
      if (bones.LeftArm) bones.LeftArm.rotation.x = THREE.MathUtils.lerp(bones.LeftArm.rotation.x, -0.85, dt * 8);
      if (bones.RightArm) bones.RightArm.rotation.x = THREE.MathUtils.lerp(bones.RightArm.rotation.x, -0.85, dt * 8);
      if (bones.Head) bones.Head.rotation.x = THREE.MathUtils.lerp(bones.Head.rotation.x, 0.35, dt * 8);
    } else if (animState === 'idle' || animState === 'walk' || animState === 'run') {
      // Relax shoulder angle slightly downward so Elias's arms rest naturally alongside his cloak (no A-pose flare!)
      if (bones.LeftArm) bones.LeftArm.rotation.x = THREE.MathUtils.lerp(bones.LeftArm.rotation.x, bones.LeftArm.rotation.x + 0.22, 0.25);
      if (bones.RightArm) bones.RightArm.rotation.x = THREE.MathUtils.lerp(bones.RightArm.rotation.x, bones.RightArm.rotation.x + 0.22, 0.25);
      if (bones.LeftArm) bones.LeftArm.rotation.z = THREE.MathUtils.lerp(bones.LeftArm.rotation.z, 0.12, 0.25);
      if (bones.RightArm) bones.RightArm.rotation.z = THREE.MathUtils.lerp(bones.RightArm.rotation.z, -0.12, 0.25);
    }

    // Natural cloak cloth flutter
    if (cloakRef.current) {
      const speedFactor = Math.min(1, moveSpeed / 9);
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
  const { scene, animations } = useGLTF(MODEL_PATHS[model]);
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
