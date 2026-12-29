import { useEffect } from 'react';
import { LANDMARKS, getTerrainHeight } from '../../data/worldLayout';
import { useGameStore } from '../../store/useGameStore';
import { audioManager } from '../../systems/AudioManager';
import { GLTFProp } from '../../systems/ModelAssets';
import { interactableRegistry, playerRuntime } from '../../utils/playerState';
import { SmokePlume, WoodenFenceRow } from './BuildingKit';
import { MedievalGLBBuilding } from './MedievalGLB';
import { HumanoidNPC } from '../character/HumanoidRig';

function StreetLanternGLB({
  position,
  rotationY = 0,
  intensity = 7.5,
}: {
  position: [number, number, number];
  rotationY?: number;
  intensity?: number;
}) {
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <GLTFProp model="streetLamp" scale={0.95} castShadow receiveShadow />
      <pointLight position={[0, 2.75, 0]} color="#ffa84d" intensity={intensity} distance={15} decay={2} />
      <mesh position={[0, 2.68, 0]}>
        <sphereGeometry args={[0.14, 8, 8]} />
        <meshStandardMaterial color="#ffd48a" emissive="#ff9933" emissiveIntensity={2.8} toneMapped={false} />
      </mesh>
    </group>
  );
}

export function RavenbrookVillage() {
  const openDialogue = useGameStore((s) => s.openDialogue);
  const openDocument = useGameStore((s) => s.openDocument);
  const teleportTo = useGameStore((s) => s.teleportTo);

  useEffect(() => {
    const ry = getTerrainHeight(LANDMARKS.elderRowan.x, LANDMARKS.elderRowan.z);
    interactableRegistry.set('elder_rowan', {
      id: 'elder_rowan',
      label: 'Speak with Elder Rowan',
      hint: 'E',
      x: LANDMARKS.elderRowan.x,
      y: ry,
      z: LANDMARKS.elderRowan.z,
      radius: 3.9,
      outdoorOnly: true,
      onInteract: () => openDialogue('rowan_intro'),
    });

    const gy = getTerrainHeight(LANDMARKS.blacksmith.x, LANDMARKS.blacksmith.z);
    interactableRegistry.set('garrick_smith', {
      id: 'garrick_smith',
      label: 'Speak with Garrick',
      hint: 'E',
      x: LANDMARKS.blacksmith.x,
      y: gy,
      z: LANDMARKS.blacksmith.z,
      radius: 3.6,
      outdoorOnly: true,
      onInteract: () => openDialogue('garrick_smith'),
    });

    const ty = getTerrainHeight(LANDMARKS.tavernDoor.x, LANDMARKS.tavernDoor.z);
    interactableRegistry.set('tavern_enter', {
      id: 'tavern_enter',
      label: 'Enter The Gilded Trout Inn',
      hint: 'E',
      x: LANDMARKS.tavernDoor.x,
      y: ty,
      z: LANDMARKS.tavernDoor.z,
      radius: 4.0,
      outdoorOnly: true,
      onInteract: () => {
        audioManager.playSfx('door');
        playerRuntime.outdoorReturn = {
          x: LANDMARKS.tavernDoor.x + 1.8,
          z: LANDMARKS.tavernDoor.z + 2.4,
          yaw: Math.PI * 0.15,
        };
        playerRuntime.inInterior = 'tavern_interior';
        teleportTo(0, 6.2, Math.PI, 'tavern_interior', 0);
      },
    });

    const ny = getTerrainHeight(-5.5, 16.5);
    interactableRegistry.set('notice_board', {
      id: 'notice_board',
      label: 'Read Village Notice Board',
      hint: 'E',
      x: -5.5,
      y: ny,
      z: 16.5,
      radius: 3.4,
      outdoorOnly: true,
      onInteract: () => openDocument('inn_notice'),
    });

    return () => {
      interactableRegistry.delete('elder_rowan');
      interactableRegistry.delete('garrick_smith');
      interactableRegistry.delete('tavern_enter');
      interactableRegistry.delete('notice_board');
    };
  }, [openDialogue, openDocument, teleportTo]);

  const wellY = getTerrainHeight(LANDMARKS.villageWell.x, LANDMARKS.villageWell.z);
  const boardY = getTerrainHeight(-5.5, 16.5);

  return (
    <group name="location-ravenbrook-village">
      {/* Central sculpted stone water well (Quaternius CC0 up-textured with Poly Haven PBR!) */}
      <MedievalGLBBuilding
        model="well"
        position={[LANDMARKS.villageWell.x, wellY, LANDMARKS.villageWell.z]}
        targetHeight={3.6}
        sink={0.14}
        roofOverride="thatch"
        uvScale={0.55}
      />

      {/* The Gilded Trout Inn (west square — sculpted 7,756-tri inn, enterable!) */}
      <MedievalGLBBuilding
        model="inn"
        position={[-15.2, getTerrainHeight(-15.2, 11.2), 11.2]}
        rotationY={Math.PI * 0.48}
        targetHeight={10.2}
        sink={0.32}
        roofOverride="warm"
        uvScale={0.28}
      />
      <SmokePlume position={[-14.2, getTerrainHeight(-15.2, 11.2) + 10.2, 10.2]} scale={0.95} />

      {/* Blacksmith Forge & Cottage (east square — sculpted 7,659-tri blacksmith!) */}
      <MedievalGLBBuilding
        model="blacksmith"
        position={[15.0, getTerrainHeight(15.0, 11.0), 11.0]}
        rotationY={-Math.PI * 0.52}
        targetHeight={8.2}
        sink={0.28}
        roofOverride="slate"
        uvScale={0.32}
      />
      <SmokePlume position={[14.8, getTerrainHeight(15.0, 11.0) + 8.1, 10.0]} scale={0.8} />

      {/* Distinct half-timbered medieval cottages around Ravenbrook */}
      <MedievalGLBBuilding
        model="house1"
        position={[13.2, getTerrainHeight(13.2, -5.8), -5.8]}
        rotationY={-Math.PI * 0.68}
        targetHeight={8.0}
        sink={0.26}
        roofOverride="thatch"
        plasterTint="#d4cab4"
        uvScale={0.3}
      />
      <SmokePlume position={[13.2, getTerrainHeight(13.2, -5.8) + 8.0, -5.8]} scale={0.72} />

      <MedievalGLBBuilding
        model="house3"
        position={[-12.6, getTerrainHeight(-12.6, -2.5), -2.5]}
        rotationY={Math.PI * 0.42}
        targetHeight={7.6}
        sink={0.26}
        roofOverride="slate"
        plasterTint="#bab6ab"
        uvScale={0.32}
      />

      <MedievalGLBBuilding
        model="house4"
        position={[11.4, getTerrainHeight(11.4, -18.5), -18.5]}
        rotationY={-Math.PI * 0.55}
        targetHeight={6.9}
        sink={0.26}
        roofOverride="thatch"
        uvScale={0.34}
      />

      <MedievalGLBBuilding
        model="stable"
        position={[11.2, getTerrainHeight(11.2, 22.8), 22.8]}
        rotationY={-Math.PI * 0.36}
        targetHeight={6.2}
        sink={0.28}
        roofOverride="thatch"
        uvScale={0.32}
      />

      {/* Sculpted 11,799-tri Stone Bell Tower & Village Watch */}
      <MedievalGLBBuilding
        model="bellTower"
        position={[-19.8, getTerrainHeight(-19.8, -10.5), -10.5]}
        rotationY={0.75}
        targetHeight={17.5}
        sink={0.42}
        roofOverride="slate"
        uvScale={0.25}
      />

      {/* Sculpted 8,126-tri Windmill overlooking Ravenbrook */}
      <MedievalGLBBuilding
        model="mill"
        position={[LANDMARKS.windmill.x, getTerrainHeight(LANDMARKS.windmill.x, LANDMARKS.windmill.z), LANDMARKS.windmill.z]}
        rotationY={-0.48}
        targetHeight={14.5}
        sink={0.45}
        roofOverride="slate"
        uvScale={0.26}
      />

      {/* Market Stalls & Wooden Carts (sculpted CC0 up-textured!) */}
      <MedievalGLBBuilding
        model="marketStand1"
        position={[5.8, getTerrainHeight(5.8, 2.5), 2.5]}
        rotationY={-0.65}
        targetHeight={3.4}
        sink={0.08}
        uvScale={0.45}
      />
      <MedievalGLBBuilding
        model="marketStand2"
        position={[-7.2, getTerrainHeight(-7.2, 2.0), 2.0]}
        rotationY={0.78}
        targetHeight={3.3}
        sink={0.08}
        uvScale={0.45}
      />
      <MedievalGLBBuilding
        model="cart"
        position={[-8.8, getTerrainHeight(-8.8, 19.5), 19.5]}
        rotationY={0.55}
        targetHeight={2.35}
        sink={0.06}
        uvScale={0.6}
      />
      <MedievalGLBBuilding
        model="cart"
        position={[6.5, getTerrainHeight(6.5, 16.5), 16.5]}
        rotationY={-0.8}
        targetHeight={2.35}
        sink={0.06}
        uvScale={0.6}
      />

      {/* Poly Haven CC0 authentic medieval clutter: barrels, crates, bucket, jug, stone fire pit */}
      <GLTFProp model="barrel" position={[2.2, wellY, 7.6]} scale={0.95} />
      <GLTFProp model="barrel" position={[2.9, wellY, 7.1]} scale={0.86} />
      <GLTFProp model="bucket" position={[1.4, wellY, 6.2]} scale={0.9} />
      <GLTFProp model="jug" position={[5.6, getTerrainHeight(5.6, 2.5) + 0.92, 2.5]} scale={0.95} />
      <GLTFProp model="crate" position={[-9.5, getTerrainHeight(-9.5, 11.5), 11.5]} rotation={[0, 0.25, 0]} scale={0.8} />
      <GLTFProp model="barrel" position={[-9.8, getTerrainHeight(-9.8, 13.0), 13.0]} scale={0.9} />
      <GLTFProp model="firePit" position={[10.8, getTerrainHeight(10.8, 13.8), 13.8]} scale={0.95} />

      {/* Village notice board */}
      <group position={[-5.5, boardY, 16.5]} rotation={[0, 0.35, 0]}>
        <mesh position={[-0.75, 1.1, 0]} castShadow>
          <boxGeometry args={[0.14, 2.2, 0.14]} />
          <meshStandardMaterial color="#3d2c1e" roughness={0.94} />
        </mesh>
        <mesh position={[0.75, 1.1, 0]} castShadow>
          <boxGeometry args={[0.14, 2.2, 0.14]} />
          <meshStandardMaterial color="#3d2c1e" roughness={0.94} />
        </mesh>
        <mesh position={[0, 1.45, 0]} castShadow>
          <boxGeometry args={[1.65, 1.05, 0.1]} />
          <meshStandardMaterial color="#58422b" roughness={0.94} />
        </mesh>
        <mesh position={[-0.32, 1.48, 0.06]}>
          <planeGeometry args={[0.42, 0.56]} />
          <meshStandardMaterial color="#b9a37e" roughness={0.96} metalness={0} />
        </mesh>
        <mesh position={[0.3, 1.42, 0.06]}>
          <planeGeometry args={[0.38, 0.44]} />
          <meshStandardMaterial color="#a8936f" roughness={0.96} metalness={0} />
        </mesh>
      </group>

      {/* Real Poly Haven CC0 wrought-iron street lamps (clear of spawn sightline!) */}
      <StreetLanternGLB position={[-8.8, getTerrainHeight(-8.8, 22.8), 22.8]} intensity={7.2} />
      <StreetLanternGLB position={[-9.5, getTerrainHeight(-9.5, 13.8), 13.8]} intensity={8.0} />
      <StreetLanternGLB position={[7.5, getTerrainHeight(7.5, 12.2), 12.2]} intensity={7.5} />
      <StreetLanternGLB position={[2.2, getTerrainHeight(2.2, -16), -16]} intensity={6.5} />

      {/* Rustic wooden garden fences */}
      <WoodenFenceRow start={[11, 2]} end={[22, 0]} getHeight={getTerrainHeight} />
      <WoodenFenceRow start={[-17, 19]} end={[-9, 25]} getHeight={getTerrainHeight} />
      <WoodenFenceRow start={[15, -14]} end={[25, -19]} getHeight={getTerrainHeight} />

      {/* REAL Rigged Medieval NPCs with smooth Idle animations */}
      <HumanoidNPC
        model="elderRowan"
        position={[LANDMARKS.elderRowan.x, getTerrainHeight(LANDMARKS.elderRowan.x, LANDMARKS.elderRowan.z), LANDMARKS.elderRowan.z]}
        rotationY={0.55}
        tintColor="#9d8d78"
      />
      <HumanoidNPC
        model="garrick"
        position={[LANDMARKS.blacksmith.x, getTerrainHeight(LANDMARKS.blacksmith.x, LANDMARKS.blacksmith.z), LANDMARKS.blacksmith.z]}
        rotationY={-1.3}
        tintColor="#9e9485"
      />
    </group>
  );
}
