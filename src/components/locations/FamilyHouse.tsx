import { useEffect } from 'react';
import { LANDMARKS, getTerrainHeight } from '../../data/worldLayout';
import { useGameStore } from '../../store/useGameStore';
import { audioManager } from '../../systems/AudioManager';
import { GLTFProp } from '../../systems/ModelAssets';
import { interactableRegistry, playerRuntime } from '../../utils/playerState';
import { WoodenFenceRow } from './BuildingKit';
import { MedievalGLBBuilding } from './MedievalGLB';

// Location C: Abandoned two-storey medieval Mercer Homestead on the eastern knoll (sculpted GLB + PBR!)
export function FamilyHouse() {
  const teleportTo = useGameStore((s) => s.teleportTo);

  useEffect(() => {
    const dy = getTerrainHeight(LANDMARKS.familyHouseDoor.x, LANDMARKS.familyHouseDoor.z);
    interactableRegistry.set('house_enter', {
      id: 'house_enter',
      label: 'Enter The Mercer Homestead',
      hint: 'E',
      x: LANDMARKS.familyHouseDoor.x,
      y: dy,
      z: LANDMARKS.familyHouseDoor.z,
      radius: 4.2,
      outdoorOnly: true,
      onInteract: () => {
        audioManager.playSfx('door');
        playerRuntime.outdoorReturn = {
          x: LANDMARKS.familyHouseDoor.x - 2.6,
          z: LANDMARKS.familyHouseDoor.z + 1.0,
          yaw: Math.PI * 0.5,
        };
        playerRuntime.inInterior = 'house_interior';
        teleportTo(0, 6.2, Math.PI, 'house_interior', 0);
      },
    });
    return () => {
      interactableRegistry.delete('house_enter');
    };
  }, [teleportTo]);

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

      {/* Overgrown garden clutter using real Poly Haven CC0 photogrammetry assets */}
      <GLTFProp model="barrel" position={[37.2, getTerrainHeight(37.2, -3.2), -3.2]} scale={0.92} />
      <GLTFProp model="crate" position={[38.2, getTerrainHeight(38.2, -11.4), -11.4]} rotation={[0, 0.4, 0]} scale={0.82} />
      <GLTFProp model="bucket" position={[36.4, getTerrainHeight(36.4, -7.8), -7.8]} scale={0.95} />
      <GLTFProp model="stump" position={[34.2, getTerrainHeight(34.2, -11.5), -11.5]} scale={1.1} />
      <GLTFProp model="fern" position={[35.8, getTerrainHeight(35.8, -3.0), -3.0]} scale={1.3} castShadow={false} />
      <GLTFProp model="shrub2" position={[37.5, getTerrainHeight(37.5, -12.6), -12.6]} scale={1.25} />

      {/* Poly Haven CC0 iron street lantern outside front door */}
      <group position={[35.0, getTerrainHeight(35.0, -4.4), -4.4]}>
        <GLTFProp model="streetLamp" scale={0.95} />
        <mesh position={[0, 2.68, 0]}>
          <sphereGeometry args={[0.14, 8, 8]} />
          <meshStandardMaterial color="#ffd48a" emissive="#ff9933" emissiveIntensity={2.6} toneMapped={false} />
        </mesh>
        <pointLight position={[0, 2.75, 0]} color="#ffa64a" intensity={8.2} distance={15} decay={2} />
      </group>

      {/* Broken weathered wooden garden fence (clear of stone foundations!) */}
      <WoodenFenceRow start={[34, 1.5]} end={[48, 1.5]} getHeight={getTerrainHeight} broken />
      <WoodenFenceRow start={[34, -18.5]} end={[48, -18.5]} getHeight={getTerrainHeight} broken />
    </group>
  );
}
