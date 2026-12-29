import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { useAnimations, useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { SkeletonUtils } from 'three-stdlib';
import { MODEL_PATHS } from '../../systems/ModelAssets';

export type AnimStateKey =
  | 'idle'
  | 'walk'
  | 'run'
  | 'jump'
  | 'land'
  | 'interact'
  | 'read'
  | 'dialogue';

interface RiggedCharacterProps {
  model: 'elias' | 'elderRowan' | 'mara' | 'garrick';
  animState?: AnimStateKey;
  targetHeight?: number;
  tintColor?: string;
  hasLantern?: boolean;
  hideWeapon?: boolean;
}

// Finds the best matching animation clip name across Quaternius CharacterArmature|... naming
function resolveClipName(available: string[], desired: AnimStateKey): string | null {
  const find = (patterns: string[]) => {
    for (const pat of patterns) {
      const exact = available.find((n) => n.toLowerCase() === pat.toLowerCase());
      if (exact) return exact;
      const suffix = available.find((n) => n.toLowerCase().endsWith(`|${pat.toLowerCase()}`));
      if (suffix) return suffix;
      const sub = available.find((n) => n.toLowerCase().includes(pat.toLowerCase()));
      if (sub) return sub;
    }
    return null;
  };

  switch (desired) {
    case 'run':
      return find(['Run', 'Run_Holding', 'Run_Weapon', 'Walk']);
    case 'walk':
      return find(['Walk', 'Run']);
    case 'interact':
      return find(['PickUp', 'Punch', 'Idle']);
    case 'jump':
      return find(['Roll', 'Run', 'Idle']);
    case 'read':
    case 'dialogue':
    case 'land':
    case 'idle':
    default:
      return find(['Idle', 'Idle_Weapon', 'Attack_Idle']);
  }
}

export function RiggedCharacter({
  model,
  animState = 'idle',
  targetHeight = 1.82,
  tintColor = '#d2c8b6',
  hasLantern = false,
  hideWeapon = true,
}: RiggedCharacterProps) {
  const groupRef = useRef<THREE.Group>(null);
  const lanternLightRef = useRef<THREE.PointLight>(null);

  const { scene, animations } = useGLTF(MODEL_PATHS[model]);

  // Properly clone skeletal hierarchies via SkeletonUtils so every instance animates independently
  const { clonedScene, normScale, offsetY } = useMemo(() => {
    const clone = SkeletonUtils.clone(scene);
    clone.updateMatrixWorld(true);

    clone.traverse((child) => {
      const mesh = child as THREE.Mesh;
      if (mesh.isMesh) {
        const lower = (mesh.name || '').toLowerCase();
        // Keep protagonist unarmed & grounded like a traveler rather than drawing a bow/sword
        if (hideWeapon && (lower.includes('bow') || lower.includes('arrow') || lower.includes('sword') || lower.includes('dagger') || lower.includes('shield'))) {
          mesh.visible = false;
          return;
        }
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        const nextMats = mats.map((raw) => {
          const m = (raw as THREE.MeshStandardMaterial).clone();
          // Ground painted texture hues into realistic medieval cinematography
          m.color.multiply(new THREE.Color(tintColor));
          m.roughness = Math.max(m.roughness, 0.78);
          m.metalness = Math.min(m.metalness, 0.25);
          m.envMapIntensity = 0.55;
          return m;
        });
        mesh.material = Array.isArray(mesh.material) ? nextMats : nextMats[0];
      }
    });

    // Normalize bounding box height & seat feet cleanly at y = 0
    const box = new THREE.Box3().setFromObject(clone);
    const size = new THREE.Vector3();
    box.getSize(size);
    const s = size.y > 0.01 ? targetHeight / size.y : 1;
    const oy = -box.min.y * s;

    return { clonedScene: clone, normScale: s, offsetY: oy };
  }, [scene, targetHeight, tintColor, hideWeapon]);

  const { actions, names } = useAnimations(animations, groupRef);
  const currentActionRef = useRef<THREE.AnimationAction | null>(null);
  const currentClipRef = useRef<string | null>(null);

  useEffect(() => {
    if (!names.length) return;
    const clipName = resolveClipName(names, animState);
    if (!clipName) return;
    const nextAction = actions[clipName];
    if (!nextAction) return;
    if (currentClipRef.current === clipName) return;

    const prev = currentActionRef.current;
    nextAction.reset();
    nextAction.setEffectiveWeight(1);

    if (animState === 'interact') {
      nextAction.setLoop(THREE.LoopOnce, 1);
      nextAction.clampWhenFinished = true;
      nextAction.timeScale = 1.2;
    } else if (animState === 'run') {
      nextAction.setLoop(THREE.LoopRepeat, Infinity);
      nextAction.timeScale = 1.08;
    } else if (animState === 'walk') {
      nextAction.setLoop(THREE.LoopRepeat, Infinity);
      nextAction.timeScale = 1.0;
    } else {
      nextAction.setLoop(THREE.LoopRepeat, Infinity);
      nextAction.timeScale = 0.92;
    }

    if (prev) {
      nextAction.crossFadeFrom(prev, 0.24, true);
    }
    nextAction.play();
    currentActionRef.current = nextAction;
    currentClipRef.current = clipName;
  }, [animState, actions, names]);

  useFrame((state) => {
    if (lanternLightRef.current) {
      const t = state.clock.elapsedTime;
      lanternLightRef.current.intensity = 4.6 + Math.sin(t * 7.8) * 0.6;
    }
  });

  // Soldier.glb (Mixamo adult human Elias) faces -Z natively, whereas Quaternius NPCs face +Z
  const facingOffset = model === 'elias' ? Math.PI : 0;

  return (
    <group ref={groupRef}>
      <group rotation={[0, facingOffset, 0]}>
        <primitive object={clonedScene} scale={normScale} position={[0, offsetY, 0]} />
      </group>

      {/* Subtle warm belt lantern tucked cleanly at Elias's right hip (zero shoulder flare) */}
      {hasLantern && (
        <group position={[0.30, 0.96, -0.08]}>
          <mesh>
            <cylinderGeometry args={[0.038, 0.032, 0.1, 6]} />
            <meshStandardMaterial
              color="#f2c478"
              emissive="#ff9230"
              emissiveIntensity={1.35}
              toneMapped={false}
            />
          </mesh>
          <pointLight
            ref={lanternLightRef}
            color="#ffaa52"
            intensity={4.2}
            distance={10.5}
            decay={2}
          />
        </group>
      )}
    </group>
  );
}

// Keep backward-compatible named export for NPC placement in Village / Tavern
export function HumanoidNPC({
  position,
  rotationY = 0,
  model = 'elderRowan',
  tintColor = '#cfc4b0',
  hideWeapon = false,
}: {
  position: [number, number, number];
  rotationY?: number;
  model?: 'elderRowan' | 'mara' | 'garrick';
  tintColor?: string;
  hideWeapon?: boolean;
  // legacy optional props ignored gracefully
  cloakColor?: string;
  tunicColor?: string;
  hairColor?: string;
  hasStaff?: boolean;
  label?: string;
}) {
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <RiggedCharacter
        model={model}
        animState="idle"
        targetHeight={model === 'mara' ? 1.72 : 1.84}
        tintColor={tintColor}
        hideWeapon={hideWeapon}
      />
    </group>
  );
}
