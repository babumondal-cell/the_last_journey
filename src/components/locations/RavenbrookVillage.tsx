import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { LANDMARKS, getTerrainHeight } from '../../data/worldLayout';
import { useGameStore } from '../../store/useGameStore';
import { audioManager } from '../../systems/AudioManager';
import { GLTFProp } from '../../systems/ModelAssets';
import { createSignTexture, getTiledTextureSet } from '../../systems/TextureLibrary';
import { registerBoxCollider, registerCircleCollider, removeCollidersByPrefix } from '../../utils/collisionWorld';
import { interactableRegistry, playerRuntime } from '../../utils/playerState';
import { MedievalLampPost } from '../rendering/ProximityLights';
import { SmokePlume, WoodenFenceRow } from './BuildingKit';
import { MedievalGLBBuilding } from './MedievalGLB';
import { HumanoidNPC } from '../character/HumanoidRig';

function InteractiveChest({
  id,
  position,
  rotationY = 0,
  reward,
}: {
  id: string;
  position: [number, number, number];
  rotationY?: number;
  reward: { id: string; name: string; kind: 'key' | 'supply' | 'keepsake'; description: string };
}) {
  const opened = useGameStore((s) => s.openedChests.includes(id));
  const openChest = useGameStore((s) => s.openChest);
  const lidRef = useRef<THREE.Mesh>(null);

  useEffect(() => {
    registerBoxCollider(`chest_${id}`, position[0], position[2], 0.58, 0.42, rotationY, position[1] - 1, position[1] + 1.1, null, 'stall');
    interactableRegistry.set(`chest_${id}`, {
      id: `chest_${id}`,
      label: opened ? 'Empty Chest' : 'Open Supply Chest',
      hint: 'E',
      x: position[0],
      y: position[1],
      z: position[2],
      radius: 2.8,
      outdoorOnly: true,
      onInteract: () => {
        if (!opened) {
          audioManager.playSfx('chime', 0.55);
          openChest(id, reward);
        }
      },
    });
    return () => {
      interactableRegistry.delete(`chest_${id}`);
    };
  }, [id, opened, openChest, position, rotationY, reward]);

  useFrame((_, rawDelta) => {
    if (lidRef.current) {
      lidRef.current.rotation.x = THREE.MathUtils.lerp(lidRef.current.rotation.x, opened ? -1.4 : 0, Math.min(rawDelta, 0.05) * 6);
    }
  });

  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <mesh position={[0, 0.28, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.05, 0.56, 0.68]} />
        <meshStandardMaterial color="#593f28" roughness={0.9} />
      </mesh>
      <mesh position={[0, 0.56, -0.34]} ref={lidRef}>
        <boxGeometry args={[1.08, 0.16, 0.7]} />
        <meshStandardMaterial color="#4a3320" roughness={0.9} />
      </mesh>
    </group>
  );
}

export function RavenbrookVillage() {
  const openDialogue = useGameStore((s) => s.openDialogue);
  const openDocument = useGameStore((s) => s.openDocument);
  const teleportTo = useGameStore((s) => s.teleportTo);
  const tavernDoorOpen = useGameStore((s) => Boolean(s.doorsOpen.tavern_door));
  const toggleDoor = useGameStore((s) => s.toggleDoor);
  const oakTex = useMemo(() => getTiledTextureSet('oak_planks', 1.2, 1.2), []);
  const noticeA = useMemo(() => createSignTexture('WARNING', 'Mist past the mill'), []);
  const noticeB = useMemo(() => createSignTexture('TAVERN', 'Hearth & Warm Ale'), []);

  useEffect(() => {
    return () => {
      noticeA.dispose();
      noticeB.dispose();
    };
  }, [noticeA, noticeB]);

  useEffect(() => {
    // Register SOLID colliders for every Ravenbrook building, stall, cart, well, tower & mill!
    removeCollidersByPrefix('rv_');
    registerCircleCollider('rv_well', LANDMARKS.villageWell.x, LANDMARKS.villageWell.z, 1.85, -10, 12, null, 'well');
    registerBoxCollider('rv_inn', -15.2, 11.2, 4.4, 5.1, Math.PI * 0.48, -10, 16, null, 'building');
    registerBoxCollider('rv_blacksmith', 15.0, 11.0, 3.8, 4.4, -Math.PI * 0.52, -10, 14, null, 'building');
    registerBoxCollider('rv_house1', 13.2, -5.8, 3.6, 4.0, -Math.PI * 0.68, -10, 14, null, 'building');
    registerBoxCollider('rv_house3', -12.6, -2.5, 3.4, 3.8, Math.PI * 0.42, -10, 14, null, 'building');
    registerBoxCollider('rv_house4', 11.4, -18.5, 3.2, 3.4, -Math.PI * 0.55, -10, 14, null, 'building');
    registerBoxCollider('rv_stable', 11.2, 22.8, 3.2, 3.6, -Math.PI * 0.36, -10, 12, null, 'building');
    registerBoxCollider('rv_belltower', -19.8, -10.5, 2.8, 2.8, 0.75, -10, 24, null, 'building');
    registerCircleCollider('rv_mill', LANDMARKS.windmill.x, LANDMARKS.windmill.z, 3.4, -10, 22, null, 'pillar');
    registerBoxCollider('rv_stall1', 5.8, 2.5, 1.9, 1.1, -0.65, -10, 6, null, 'stall');
    registerBoxCollider('rv_stall2', -7.2, 2.0, 1.9, 1.1, 0.78, -10, 6, null, 'stall');
    registerBoxCollider('rv_cart1', -8.8, 19.5, 1.25, 1.9, 0.55, -10, 6, null, 'cart');
    registerBoxCollider('rv_cart2', 6.5, 16.5, 1.25, 1.9, -0.8, -10, 6, null, 'cart');
    registerBoxCollider('rv_notice', -5.5, 16.5, 1.0, 0.35, 0.35, -10, 5, null, 'prop');
    registerCircleCollider('rv_lamp1', -8.8, 22.8, 0.38, -10, 6, null, 'prop');
    registerCircleCollider('rv_lamp2', -7.6, 15.2, 0.38, -10, 6, null, 'prop');
    registerCircleCollider('rv_lamp3', 7.5, 12.2, 0.38, -10, 6, null, 'prop');
    registerCircleCollider('rv_lamp4', 2.2, -16, 0.38, -10, 6, null, 'prop');
    // Solid colliders for village barrels, crate & stone fire pit
    registerCircleCollider('rv_barrel1', 2.2, 7.6, 0.48, -10, 4, null, 'prop');
    registerCircleCollider('rv_barrel2', 2.9, 7.1, 0.44, -10, 4, null, 'prop');
    registerCircleCollider('rv_crate1', -9.5, 11.5, 0.56, -10, 4, null, 'prop');
    registerCircleCollider('rv_barrel3', -9.8, 13.0, 0.46, -10, 4, null, 'prop');
    registerCircleCollider('rv_firepit', 10.8, 13.8, 0.85, -10, 4, null, 'prop');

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
      label: tavernDoorOpen ? 'Enter The Gilded Trout Inn' : 'Open Inn Door',
      hint: 'E',
      x: LANDMARKS.tavernDoor.x,
      y: ty,
      z: LANDMARKS.tavernDoor.z,
      radius: 4.1,
      outdoorOnly: true,
      onInteract: () => {
        audioManager.playSfx('door');
        if (!tavernDoorOpen) {
          toggleDoor('tavern_door');
          return;
        }
        playerRuntime.outdoorReturn = {
          x: LANDMARKS.tavernDoor.x + 2.2,
          z: LANDMARKS.tavernDoor.z + 2.2,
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
      removeCollidersByPrefix('rv_');
      interactableRegistry.delete('elder_rowan');
      interactableRegistry.delete('garrick_smith');
      interactableRegistry.delete('tavern_enter');
      interactableRegistry.delete('notice_board');
    };
  }, [openDialogue, openDocument, teleportTo, tavernDoorOpen, toggleDoor]);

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

      {/* Weathered oak village notice board with rain hood & painted notices */}
      <group position={[-5.5, boardY, 16.5]} rotation={[0, 0.35, 0]}>
        <mesh position={[-0.75, 1.15, 0]} castShadow>
          <boxGeometry args={[0.15, 2.3, 0.15]} />
          <meshStandardMaterial map={oakTex.map} roughness={0.94} color="#4d3a27" />
        </mesh>
        <mesh position={[0.75, 1.15, 0]} castShadow>
          <boxGeometry args={[0.15, 2.3, 0.15]} />
          <meshStandardMaterial map={oakTex.map} roughness={0.94} color="#4d3a27" />
        </mesh>
        <mesh position={[0, 1.45, 0]} castShadow>
          <boxGeometry args={[1.65, 1.05, 0.12]} />
          <meshStandardMaterial map={oakTex.map} normalMap={oakTex.normalMap} roughness={0.94} color="#5e4730" />
        </mesh>
        {/* Pitched shingle rain hood */}
        <mesh position={[0, 2.15, 0.08]} rotation={[0.42, 0, 0]} castShadow>
          <boxGeometry args={[2.0, 0.1, 0.65]} />
          <meshStandardMaterial color="#3c3024" roughness={0.95} />
        </mesh>
        <mesh position={[-0.35, 1.48, 0.07]}>
          <planeGeometry args={[0.62, 0.42]} />
          <meshStandardMaterial map={noticeA} roughness={0.92} metalness={0} />
        </mesh>
        <mesh position={[0.36, 1.42, 0.07]} rotation={[0, 0, -0.05]}>
          <planeGeometry args={[0.58, 0.38]} />
          <meshStandardMaterial map={noticeB} roughness={0.92} metalness={0} />
        </mesh>
      </group>

      {/* Lightweight ~220-tri wrought-iron street lamps pooled via ProximityLightPool */}
      <MedievalLampPost id="rv_l1" position={[-8.8, getTerrainHeight(-8.8, 22.8), 22.8]} intensity={10} />
      <MedievalLampPost id="rv_l2" position={[-7.6, getTerrainHeight(-7.6, 15.2), 15.2]} intensity={11} />
      <MedievalLampPost id="rv_l3" position={[7.5, getTerrainHeight(7.5, 12.2), 12.2]} intensity={10} />
      <MedievalLampPost id="rv_l4" position={[2.2, getTerrainHeight(2.2, -16), -16]} intensity={9} />

      {/* Rustic wooden garden fences */}
      <WoodenFenceRow start={[11, 2]} end={[22, 0]} getHeight={getTerrainHeight} />
      <WoodenFenceRow start={[-17, 19]} end={[-9, 25]} getHeight={getTerrainHeight} />
      <WoodenFenceRow start={[15, -14]} end={[25, -19]} getHeight={getTerrainHeight} />

      {/* Lootable supply chest near market stall */}
      <InteractiveChest
        id="village_market_chest"
        position={[3.8, getTerrainHeight(3.8, 3.2), 3.2]}
        rotationY={-0.6}
        reward={{
          id: 'herbal_poultice',
          name: 'Herbal Poultice',
          kind: 'supply',
          description: 'Wild yarrow & linen wrap gathered from Ravenbrook’s herbalist.',
        }}
      />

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
