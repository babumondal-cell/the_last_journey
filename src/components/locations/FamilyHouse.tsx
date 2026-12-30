import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { LANDMARKS, getTerrainHeight } from '../../data/worldLayout';
import { useGameStore } from '../../store/useGameStore';
import { audioManager } from '../../systems/AudioManager';
import { GLTFProp } from '../../systems/ModelAssets';
import { getTiledTextureSet } from '../../systems/TextureLibrary';
import { getOrStartTexture } from '../../systems/LoadingManager';
import { registerBoxCollider, registerCircleCollider, removeCollidersByPrefix } from '../../utils/collisionWorld';
import { interactableRegistry, playerRuntime } from '../../utils/playerState';
import { LowPolyBarkStump, MedievalLampPost } from '../rendering/ProximityLights';
import { WoodenFenceRow } from './BuildingKit';
import { MedievalGLBBuilding } from './MedievalGLB';

// Location C: Abandoned two-storey medieval Mercer Homestead on the eastern knoll (solid collisions + animated door!)
export function FamilyHouse() {
  const teleportTo = useGameStore((s) => s.teleportTo);
  const houseDoorOpen = useGameStore((s) => Boolean(s.doorsOpen.house_door));
  const toggleDoor = useGameStore((s) => s.toggleDoor);
  const openedPorchChest = useGameStore((s) => s.openedChests.includes('homestead_chest'));
  const openChest = useGameStore((s) => s.openChest);
  const lidRef = useRef<THREE.Mesh>(null);
  const doorPivotRef = useRef<THREE.Group>(null);
  const oakTex = useMemo(() => getTiledTextureSet('oak_planks', 1, 1.5), []);
  const barkMap = useMemo(() => getOrStartTexture('/assets/textures/foliage/tree_bark.jpg', { srgb: true, wrap: true }), []);
  const barkNrm = useMemo(() => getOrStartTexture('/assets/textures/foliage/tree_bark_nrm.jpg', { srgb: false, wrap: true }), []);

  useEffect(() => {
    removeCollidersByPrefix('fh_');
    // Solid exterior house walls so Elias can NEVER walk through walls!
    registerBoxCollider('fh_main_house', LANDMARKS.familyHouse.x, LANDMARKS.familyHouse.z, 4.4, 5.2, -Math.PI * 0.52, -10, 18, null, 'building');
    registerCircleCollider('fh_lamp', 35.0, -4.4, 0.36, -10, 6, null, 'prop');
    registerCircleCollider('fh_stump', 34.2, -11.5, 0.72, -10, 5, null, 'prop');
    registerBoxCollider('fh_chest', 36.2, -10.5, 0.58, 0.42, -Math.PI * 0.5, -10, 5, null, 'stall');
    registerBoxCollider('fh_fence_s', 41, 1.5, 7.2, 0.28, 0, -10, 5, null, 'fence');
    registerBoxCollider('fh_fence_n', 41, -18.5, 7.2, 0.28, 0, -10, 5, null, 'fence');

    const dy = getTerrainHeight(LANDMARKS.familyHouseDoor.x, LANDMARKS.familyHouseDoor.z);
    interactableRegistry.set('house_enter', {
      id: 'house_enter',
      label: houseDoorOpen ? 'Enter The Mercer Homestead' : 'Unbar & Open Front Door',
      hint: 'E',
      x: LANDMARKS.familyHouseDoor.x,
      y: dy,
      z: LANDMARKS.familyHouseDoor.z,
      radius: 4.5,
      outdoorOnly: true,
      onInteract: () => {
        audioManager.playSfx('door');
        if (!houseDoorOpen) {
          toggleDoor('house_door');
          useGameStore.getState().pushToast('Door Opened', 'Press E again to step inside the Mercer Homestead.');
          return;
        }
        playerRuntime.outdoorReturn = {
          x: LANDMARKS.familyHouseDoor.x - 3.0,
          z: LANDMARKS.familyHouseDoor.z + 1.0,
          yaw: Math.PI * 0.5,
        };
        playerRuntime.inInterior = 'house_interior';
        teleportTo(0, 6.2, Math.PI, 'house_interior', 0);
      },
    });

    interactableRegistry.set('homestead_chest', {
      id: 'homestead_chest',
      label: openedPorchChest ? 'Empty Chest' : 'Open Old Chest',
      hint: 'E',
      x: 36.2,
      y: getTerrainHeight(36.2, -10.5),
      z: -10.5,
      radius: 2.9,
      outdoorOnly: true,
      onInteract: () => {
        if (!openedPorchChest) {
          audioManager.playSfx('chime', 0.6);
          openChest('homestead_chest', {
            id: 'old_valley_key',
            name: 'Iron Homestead Key',
            kind: 'key',
            description: 'Tarnished iron key hidden beneath the eaves by Thomas Mercer.',
          });
        }
      },
    });

    return () => {
      removeCollidersByPrefix('fh_');
      interactableRegistry.delete('house_enter');
      interactableRegistry.delete('homestead_chest');
    };
  }, [teleportTo, houseDoorOpen, toggleDoor, openedPorchChest, openChest]);

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    if (lidRef.current) {
      lidRef.current.rotation.x = THREE.MathUtils.lerp(lidRef.current.rotation.x, openedPorchChest ? -1.4 : 0, dt * 6);
    }
    if (doorPivotRef.current) {
      doorPivotRef.current.rotation.y = THREE.MathUtils.lerp(doorPivotRef.current.rotation.y, houseDoorOpen ? -1.48 : 0, dt * 5.2);
    }
  });

  const baseY = getTerrainHeight(LANDMARKS.familyHouse.x, LANDMARKS.familyHouse.z);

  return (
    <group name="location-family-house">
      {/* Dramatic weathered 2-storey sculpted medieval house */}
      <MedievalGLBBuilding
        model="house2"
        position={[LANDMARKS.familyHouse.x, baseY, LANDMARKS.familyHouse.z]}
        rotationY={-Math.PI * 0.52}
        targetHeight={10.4}
        sink={0.35}
        roofOverride="thatch"
        plasterTint="#999280"
        uvScale={0.28}
      />

      {/* Visible hinged timber front door aligned to Mercer Homestead doorway */}
      <group position={[36.7, baseY + 0.05, -6.2]} rotation={[0, -Math.PI * 0.52, 0]}>
        <mesh position={[-0.74, 1.18, 0]} castShadow>
          <boxGeometry args={[0.16, 2.38, 0.22]} />
          <meshStandardMaterial color="#3b291a" roughness={0.94} />
        </mesh>
        <mesh position={[0.74, 1.18, 0]} castShadow>
          <boxGeometry args={[0.16, 2.38, 0.22]} />
          <meshStandardMaterial color="#3b291a" roughness={0.94} />
        </mesh>
        <mesh position={[0, 2.34, 0]} castShadow>
          <boxGeometry args={[1.64, 0.18, 0.24]} />
          <meshStandardMaterial color="#3b291a" roughness={0.94} />
        </mesh>
        <group ref={doorPivotRef} position={[-0.64, 1.14, 0.02]}>
          <mesh position={[0.64, 0, 0]} castShadow receiveShadow>
            <boxGeometry args={[1.28, 2.24, 0.1]} />
            <meshStandardMaterial
              map={oakTex.map}
              normalMap={oakTex.normalMap}
              roughness={0.9}
              color="#5f432b"
            />
          </mesh>
          <mesh position={[1.08, 0, 0.08]}>
            <sphereGeometry args={[0.055, 8, 8]} />
            <meshStandardMaterial color="#a98a4f" metalness={0.75} roughness={0.35} />
          </mesh>
        </group>
      </group>

      {/* Overgrown garden clutter using real Poly Haven CC0 photogrammetry assets */}
      <GLTFProp model="barrel" position={[37.2, getTerrainHeight(37.2, -3.2), -3.2]} scale={0.92} />
      <GLTFProp model="crate" position={[38.2, getTerrainHeight(38.2, -11.4), -11.4]} rotation={[0, 0.4, 0]} scale={0.82} />
      <GLTFProp model="bucket" position={[36.4, getTerrainHeight(36.4, -7.8), -7.8]} scale={0.95} />
      <LowPolyBarkStump position={[34.2, getTerrainHeight(34.2, -11.5), -11.5]} scale={1.1} barkMap={barkMap} barkNrm={barkNrm} />
      <GLTFProp model="fern" position={[35.8, getTerrainHeight(35.8, -3.0), -3.0]} scale={1.3} castShadow={false} />
      <GLTFProp model="shrub2" position={[37.5, getTerrainHeight(37.5, -12.6), -12.6]} scale={1.25} castShadow={false} />

      {/* Lightweight iron street lantern outside front door */}
      <MedievalLampPost id="fh_lamp_v" position={[35.0, getTerrainHeight(35.0, -4.4), -4.4]} intensity={10} />

      {/* Abandoned porch chest */}
      <group position={[36.2, getTerrainHeight(36.2, -10.5), -10.5]} rotation={[0, -Math.PI * 0.5, 0]}>
        <mesh position={[0, 0.28, 0]} castShadow receiveShadow>
          <boxGeometry args={[1.05, 0.56, 0.68]} />
          <meshStandardMaterial color="#593f28" roughness={0.9} />
        </mesh>
        <mesh position={[0, 0.56, -0.34]} ref={lidRef}>
          <boxGeometry args={[1.08, 0.16, 0.7]} />
          <meshStandardMaterial color="#4a3320" roughness={0.9} />
        </mesh>
      </group>

      {/* Broken weathered wooden garden fence (clear of stone foundations!) */}
      <WoodenFenceRow start={[34, 1.5]} end={[48, 1.5]} getHeight={getTerrainHeight} broken />
      <WoodenFenceRow start={[34, -18.5]} end={[48, -18.5]} getHeight={getTerrainHeight} broken />
    </group>
  );
}
