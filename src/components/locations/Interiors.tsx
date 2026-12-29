import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useGameStore } from '../../store/useGameStore';
import { audioManager } from '../../systems/AudioManager';
import { GLTFProp } from '../../systems/ModelAssets';
import { createPaintingTexture, createSoftGlowTexture, getTiledTextureSet } from '../../systems/TextureLibrary';
import { registerBoxCollider, removeCollidersByPrefix, setColliderEnabled } from '../../utils/collisionWorld';
import { interactableRegistry, playerRuntime } from '../../utils/playerState';
import { HumanoidNPC } from '../character/HumanoidRig';

function CandleCluster({ position }: { position: [number, number, number] }) {
  const lightRef = useRef<THREE.PointLight>(null);
  const phase = useMemo(() => (position[0] * 1.9 + position[2]) % 6, [position]);

  useFrame((state) => {
    if (!lightRef.current) return;
    const t = state.clock.elapsedTime;
    lightRef.current.intensity = 6.2 + Math.sin(t * 9.5 + phase) * 0.9;
  });

  return (
    <group position={position}>
      {[
        [0, 0, 0.24],
        [-0.08, 0.06, 0.19],
        [0.08, -0.04, 0.16],
      ].map(([cx, cz, h], i) => (
        <group key={i} position={[cx, h / 2, cz]}>
          <mesh>
            <cylinderGeometry args={[0.032, 0.038, h, 7]} />
            <meshStandardMaterial color="#e8dec4" roughness={0.65} />
          </mesh>
          <mesh position={[0, h / 2 + 0.045, 0]}>
            <coneGeometry args={[0.024, 0.08, 5]} />
            <meshStandardMaterial
              color="#ffe599"
              emissive="#ff9c2e"
              emissiveIntensity={3.2}
              toneMapped={false}
            />
          </mesh>
        </group>
      ))}
      <pointLight ref={lightRef} position={[0, 0.45, 0]} color="#ffa64b" intensity={6.2} distance={10} decay={2} />
    </group>
  );
}

function RoaringFireplace({ position }: { position: [number, number, number] }) {
  const stoneTex = useMemo(() => getTiledTextureSet('old_stone', 2, 1.5), []);
  const lightRef = useRef<THREE.PointLight>(null);
  const flameRef = useRef<THREE.Group>(null);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    if (lightRef.current) {
      lightRef.current.intensity = 22 + Math.sin(t * 10.5) * 3.5 + Math.sin(t * 19) * 1.4;
    }
    if (flameRef.current) {
      flameRef.current.children.forEach((c, i) => {
        c.scale.y = 0.8 + Math.sin(t * (11 + i * 2) + i) * 0.25;
      });
    }
  });

  return (
    <group position={position}>
      {/* Stone surround & arched lintel */}
      <mesh position={[-1.4, 1.35, 0]} castShadow>
        <boxGeometry args={[0.9, 2.7, 1.35]} />
        <meshStandardMaterial map={stoneTex.map} roughness={0.94} color="#8b8378" />
      </mesh>
      <mesh position={[1.4, 1.35, 0]} castShadow>
        <boxGeometry args={[0.9, 2.7, 1.35]} />
        <meshStandardMaterial map={stoneTex.map} roughness={0.94} color="#8b8378" />
      </mesh>
      <mesh position={[0, 2.8, 0]} castShadow>
        <boxGeometry args={[4.1, 0.9, 1.5]} />
        <meshStandardMaterial map={stoneTex.map} roughness={0.94} color="#968d7f" />
      </mesh>
      <mesh position={[0, 4.4, -0.15]}>
        <boxGeometry args={[2.8, 3.0, 1.1]} />
        <meshStandardMaterial map={stoneTex.map} roughness={0.95} color="#7c7569" />
      </mesh>
      {/* Back soot wall */}
      <mesh position={[0, 1.2, -0.5]}>
        <boxGeometry args={[2.2, 2.4, 0.2]} />
        <meshStandardMaterial color="#1a1512" roughness={0.98} />
      </mesh>
      {/* Glowing ember logs & flames */}
      <mesh position={[0, 0.16, 0.05]} rotation={[0, 0.3, Math.PI / 2]}>
        <cylinderGeometry args={[0.14, 0.16, 1.5, 7]} />
        <meshStandardMaterial color="#2a1d14" emissive="#d64615" emissiveIntensity={0.9} />
      </mesh>
      <group ref={flameRef} position={[0, 0.45, 0.05]}>
        <mesh>
          <coneGeometry args={[0.42, 0.95, 6]} />
          <meshStandardMaterial color="#ff9d2e" emissive="#ff6b14" emissiveIntensity={3.0} toneMapped={false} />
        </mesh>
        <mesh position={[-0.36, -0.12, 0.05]}>
          <coneGeometry args={[0.28, 0.72, 5]} />
          <meshStandardMaterial color="#ffd96b" emissive="#ff9f24" emissiveIntensity={2.8} toneMapped={false} />
        </mesh>
        <mesh position={[0.35, -0.1, -0.05]}>
          <coneGeometry args={[0.26, 0.68, 5]} />
          <meshStandardMaterial color="#ffbc4d" emissive="#ff7f1f" emissiveIntensity={2.8} toneMapped={false} />
        </mesh>
      </group>
      <pointLight ref={lightRef} position={[0, 1.2, 1.2]} color="#ff9a42" intensity={22} distance={19} decay={2} />
    </group>
  );
}

// Warm candlelit medieval tavern interior inspired by tavern-interior.jpg
export function TavernInterior() {
  const teleportTo = useGameStore((s) => s.teleportTo);
  const openDialogue = useGameStore((s) => s.openDialogue);
  const plankTex = useMemo(() => getTiledTextureSet('oak_planks', 5, 5), []);
  const plasterTex = useMemo(() => getTiledTextureSet('plaster', 3, 2), []);

  useEffect(() => {
    removeCollidersByPrefix('tav_');
    registerBoxCollider('tav_table1', -2.8, -1.6, 1.05, 0.72, 0, -2, 3, 'tavern_interior', 'stall');
    registerBoxCollider('tav_table2', 2.8, 2.0, 0.72, 1.05, 0, -2, 3, 'tavern_interior', 'stall');
    registerBoxCollider('tav_bar', 3.6, -4.6, 2.65, 0.58, 0, -2, 3, 'tavern_interior', 'stall');
    registerBoxCollider('tav_hearth', -7.6, -0.5, 0.85, 2.0, 0, -2, 4, 'tavern_interior', 'wall');

    interactableRegistry.set('tavern_exit', {
      id: 'tavern_exit',
      label: 'Exit to Ravenbrook Village',
      hint: 'E',
      x: 0,
      y: 0,
      z: 7.4,
      radius: 3.4,
      interiorOnly: 'tavern_interior',
      onInteract: () => {
        audioManager.playSfx('door');
        const ret = playerRuntime.outdoorReturn;
        playerRuntime.inInterior = null;
        teleportTo(ret.x, ret.z, ret.yaw, 'ravenbrook');
      },
    });
    interactableRegistry.set('mara_npc', {
      id: 'mara_npc',
      label: 'Speak with Mara',
      hint: 'E',
      x: 3.6,
      y: 0,
      z: -3.2,
      radius: 3.6,
      interiorOnly: 'tavern_interior',
      onInteract: () => openDialogue('mara_tavern'),
    });
    return () => {
      removeCollidersByPrefix('tav_');
      interactableRegistry.delete('tavern_exit');
      interactableRegistry.delete('mara_npc');
    };
  }, [teleportTo, openDialogue]);

  return (
    <group name="interior-tavern">
      {/* Dark oak floor */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[18, 18]} />
        <meshStandardMaterial
          map={plankTex.map}
          normalMap={plankTex.normalMap}
          roughnessMap={plankTex.armMap}
          roughness={0.86}
          color="#6e5038"
        />
      </mesh>
      {/* Timber rafter ceiling */}
      <mesh position={[0, 5.4, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <planeGeometry args={[18, 18]} />
        <meshStandardMaterial map={plankTex.map} roughness={0.94} color="#3d2c1e" />
      </mesh>
      {[-5.5, -2.2, 1.1, 4.4].map((bz, i) => (
        <mesh key={i} position={[0, 5.05, bz]} castShadow>
          <boxGeometry args={[18, 0.45, 0.42]} />
          <meshStandardMaterial color="#342317" roughness={0.92} />
        </mesh>
      ))}
      {/* Enclosed plastered walls with timber framing */}
      {[
        { pos: [0, 2.7, -8.5] as [number, number, number], size: [18, 5.4, 0.5] as [number, number, number] },
        { pos: [0, 2.7, 8.5] as [number, number, number], size: [18, 5.4, 0.5] as [number, number, number] },
        { pos: [-8.5, 2.7, 0] as [number, number, number], size: [0.5, 5.4, 18] as [number, number, number] },
        { pos: [8.5, 2.7, 0] as [number, number, number], size: [0.5, 5.4, 18] as [number, number, number] },
      ].map((w, i) => (
        <mesh key={i} position={w.pos} receiveShadow>
          <boxGeometry args={w.size} />
          <meshStandardMaterial map={plasterTex.map} normalMap={plasterTex.normalMap} roughness={0.95} color="#78634e" />
        </mesh>
      ))}

      {/* Backlit diamond-leaded tavern windows on east wall */}
      {[-3.0, 2.2].map((wz, i) => (
        <group key={i} position={[8.2, 2.8, wz]} rotation={[0, -Math.PI / 2, 0]}>
          <mesh>
            <planeGeometry args={[2.6, 1.8]} />
            <meshStandardMaterial
              color="#a8bdd6"
              emissive="#6f87aa"
              emissiveIntensity={0.85}
              toneMapped={false}
            />
          </mesh>
          <mesh position={[0, 0, 0.05]}>
            <boxGeometry args={[2.7, 0.1, 0.08]} />
            <meshStandardMaterial color="#2b1e14" />
          </mesh>
          <mesh position={[0, 0, 0.05]}>
            <boxGeometry args={[0.1, 1.9, 0.08]} />
            <meshStandardMaterial color="#2b1e14" />
          </mesh>
        </group>
      ))}

      {/* Exit door */}
      <mesh position={[0, 1.35, 8.2]}>
        <boxGeometry args={[1.65, 2.7, 0.16]} />
        <meshStandardMaterial color="#422f1e" roughness={0.92} />
      </mesh>

      {/* Roaring stone hearth fireplace on west wall */}
      <group position={[-7.6, 0, -0.5]} rotation={[0, Math.PI / 2, 0]}>
        <RoaringFireplace position={[0, 0, 0]} />
      </group>

      {/* Real Poly Haven CC0 iron lantern chandeliers */}
      <GLTFProp model="chandelier" position={[-2.6, 4.9, -1.6]} scale={1.15} castShadow={false} />
      <pointLight position={[-2.6, 3.6, -1.6]} color="#ffaf52" intensity={11} distance={15} decay={2} />
      <GLTFProp model="chandelier" position={[3.2, 4.9, 1.6]} scale={1.15} castShadow={false} />
      <pointLight position={[3.2, 3.6, 1.6]} color="#ffaf52" intensity={11} distance={15} decay={2} />

      {/* Poly Haven CC0 oak dining tables & chairs */}
      <GLTFProp model="diningTable" position={[-2.8, 0, -1.6]} scale={0.95} />
      <GLTFProp model="diningChair" position={[-3.7, 0, -1.6]} rotation={[0, Math.PI / 2, 0]} scale={0.95} />
      <GLTFProp model="diningChair" position={[-1.9, 0, -1.6]} rotation={[0, -Math.PI / 2, 0]} scale={0.95} />
      <CandleCluster position={[-2.8, 0.78, -1.6]} />

      <GLTFProp model="diningTable" position={[2.8, 0, 2.0]} rotation={[0, Math.PI / 2, 0]} scale={0.92} />
      <GLTFProp model="diningChair" position={[2.8, 0, 0.9]} scale={0.95} />
      <CandleCluster position={[2.8, 0.78, 2.0]} />

      {/* Bar counter & barrels on north wall */}
      <mesh position={[3.6, 0.56, -4.6]} castShadow receiveShadow>
        <boxGeometry args={[5.2, 1.12, 1.0]} />
        <meshStandardMaterial map={plankTex.map} roughness={0.9} color="#4e3723" />
      </mesh>
      <GLTFProp model="barrel" position={[1.8, 0, -6.4]} scale={1.0} />
      <GLTFProp model="barrel" position={[3.1, 0, -6.4]} scale={0.96} />
      <GLTFProp model="barrel" position={[4.5, 0, -6.4]} scale={1.04} />
      <CandleCluster position={[4.8, 1.12, -4.6]} />

      {/* Mara the Innkeeper (rigged medieval GLB) */}
      <HumanoidNPC
        model="mara"
        position={[3.6, 0, -5.6]}
        rotationY={0}
        tintColor="#c8b4a0"
      />
      <GLTFProp model="jug" position={[-2.4, 0.78, -1.6]} scale={0.95} />
      <GLTFProp model="bucket" position={[0.9, 0, -6.2]} scale={0.88} />
    </group>
  );
}

// Abandoned Mercer House interior inspired by family-house-interior.jpg — with Hidden Secret Room!
export function HouseInterior() {
  const teleportTo = useGameStore((s) => s.teleportTo);
  const secretRoomOpen = useGameStore((s) => s.secretRoomOpen);
  const toggleSecretRoom = useGameStore((s) => s.toggleSecretRoom);
  const openDocument = useGameStore((s) => s.openDocument);

  const plankTex = useMemo(() => getTiledTextureSet('oak_planks', 5, 5), []);
  const stoneTex = useMemo(() => getTiledTextureSet('old_stone', 2, 1.5), []);
  const paintingA = useMemo(() => createPaintingTexture(0), []);
  const paintingB = useMemo(() => createPaintingTexture(1), []);
  const steamTex = useMemo(() => createSoftGlowTexture('rgba(220,224,230,1)', 'rgba(200,208,216,0)'), []);

  const shelfRef = useRef<THREE.Group>(null);
  const steamRef = useRef<THREE.Group>(null);

  useEffect(() => {
    removeCollidersByPrefix('hs_');
    registerBoxCollider('hs_table', -3.4, 1.2, 1.05, 0.72, 0, -2, 3, 'house_interior', 'stall');
    registerBoxCollider('hs_chair', -4.5, 1.2, 0.42, 0.42, 0, -2, 3, 'house_interior', 'stall');
    registerBoxCollider('hs_hearth', -7.4, -1.2, 0.85, 2.0, 0, -2, 4, 'house_interior', 'wall');
    registerBoxCollider('hs_study_desk', -2.0, -7.2, 0.85, 0.62, 0, -2, 3, 'house_interior', 'stall');
    registerBoxCollider('hs_bath', 5.2, -1.8, 1.65, 1.15, 0, -2, 3, 'house_interior', 'stall');
    registerBoxCollider('hs_bed', 4.5, 3.2, 1.35, 1.75, 0, -2, 3, 'house_interior', 'stall');
    registerBoxCollider('hs_part_l', -5.9, -5.0, 2.3, 0.35, 0, -2, 6, 'house_interior', 'wall');
    registerBoxCollider('hs_part_r', 3.6, -5.0, 4.5, 0.35, 0, -2, 6, 'house_interior', 'wall');
    registerBoxCollider('hs_shelf_door', -2.0, -4.65, 1.5, 0.45, 0, -2, 6, 'house_interior', 'door');
    registerBoxCollider('hs_shelf_open', -4.5, -4.65, 1.5, 0.45, 0, -2, 6, 'house_interior', 'stall');
    setColliderEnabled('hs_shelf_door', !secretRoomOpen);
    setColliderEnabled('hs_shelf_open', secretRoomOpen);

    interactableRegistry.set('house_exit', {
      id: 'house_exit',
      label: 'Exit Mercer Homestead',
      hint: 'E',
      x: 0,
      y: 0,
      z: 7.4,
      radius: 3.4,
      interiorOnly: 'house_interior',
      onInteract: () => {
        audioManager.playSfx('door');
        const ret = playerRuntime.outdoorReturn;
        playerRuntime.inInterior = null;
        teleportTo(ret.x, ret.z, ret.yaw, 'family_house');
      },
    });
    interactableRegistry.set('bookshelf_latch', {
      id: 'bookshelf_latch',
      label: secretRoomOpen ? 'Close Hidden Bookcase' : 'Pull Loose Book on Shelf',
      hint: 'E',
      x: -2.0,
      y: 0,
      z: -4.2,
      radius: 3.4,
      interiorOnly: 'house_interior',
      onInteract: () => {
        audioManager.playSfx('door', 0.85);
        toggleSecretRoom();
      },
    });
    interactableRegistry.set('fathers_journal', {
      id: 'fathers_journal',
      label: 'Read Hidden Ledger',
      hint: 'E',
      x: -2.0,
      y: 0,
      z: -7.1,
      radius: 3.0,
      interiorOnly: 'house_interior',
      onInteract: () => openDocument('fathers_journal'),
    });
    return () => {
      removeCollidersByPrefix('hs_');
      interactableRegistry.delete('house_exit');
      interactableRegistry.delete('bookshelf_latch');
      interactableRegistry.delete('fathers_journal');
      paintingA.dispose();
      paintingB.dispose();
      steamTex.dispose();
    };
  }, [teleportTo, toggleSecretRoom, openDocument, secretRoomOpen, paintingA, paintingB, steamTex]);

  useFrame((state, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    if (shelfRef.current) {
      const targetX = secretRoomOpen ? -4.5 : -2.0;
      shelfRef.current.position.x = THREE.MathUtils.lerp(shelfRef.current.position.x, targetX, dt * 3.5);
    }
    if (steamRef.current) {
      const t = state.clock.elapsedTime;
      steamRef.current.children.forEach((c, i) => {
        const cy = (t * 0.45 + i * 0.25) % 1;
        c.position.y = 1.0 + cy * 1.4;
        c.scale.setScalar(0.8 + cy * 1.1);
        ((c as THREE.Sprite).material as THREE.SpriteMaterial).opacity = Math.sin(cy * Math.PI) * 0.26;
      });
    }
  });

  return (
    <group name="interior-house">
      {/* Dark timber plank floor */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[18, 20]} />
        <meshStandardMaterial
          map={plankTex.map}
          normalMap={plankTex.normalMap}
          roughnessMap={plankTex.armMap}
          roughness={0.88}
          color="#5c4430"
        />
      </mesh>
      {/* Timber ceiling & exposed beams */}
      <mesh position={[0, 5.2, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <planeGeometry args={[18, 20]} />
        <meshStandardMaterial map={plankTex.map} roughness={0.94} color="#3a291b" />
      </mesh>
      {[-6, -2.5, 1.0, 4.5].map((bz, i) => (
        <mesh key={i} position={[0, 4.88, bz]}>
          <boxGeometry args={[18, 0.4, 0.36]} />
          <meshStandardMaterial color="#302115" roughness={0.94} />
        </mesh>
      ))}
      {/* Outer room walls */}
      {[
        { pos: [0, 2.6, -9.2] as [number, number, number], size: [18, 5.2, 0.5] as [number, number, number] },
        { pos: [0, 2.6, 8.5] as [number, number, number], size: [18, 5.2, 0.5] as [number, number, number] },
        { pos: [-8.2, 2.6, 0] as [number, number, number], size: [0.5, 5.2, 20] as [number, number, number] },
        { pos: [8.2, 2.6, 0] as [number, number, number], size: [0.5, 5.2, 20] as [number, number, number] },
      ].map((w, i) => (
        <mesh key={i} position={w.pos} receiveShadow>
          <boxGeometry args={w.size} />
          <meshStandardMaterial map={plankTex.map} normalMap={plankTex.normalMap} roughness={0.95} color="#5e4936" />
        </mesh>
      ))}

      {/* Partition wall creating the Hidden Study Room behind the bookshelf */}
      <mesh position={[-5.9, 2.6, -5.0]} receiveShadow>
        <boxGeometry args={[4.6, 5.2, 0.45]} />
        <meshStandardMaterial map={plankTex.map} roughness={0.95} color="#4e3b2a" />
      </mesh>
      <mesh position={[3.6, 2.6, -5.0]} receiveShadow>
        <boxGeometry args={[9.0, 5.2, 0.45]} />
        <meshStandardMaterial map={plankTex.map} roughness={0.95} color="#4e3b2a" />
      </mesh>

      {/* Sliding Bookshelf Door */}
      <group ref={shelfRef} position={[-2.0, 0, -4.65]}>
        <GLTFProp model="bookshelf" position={[0, 0, 0]} scale={1.15} />
        <GLTFProp model="books" position={[0, 1.15, 0.1]} scale={0.9} />
      </group>

      {/* Hidden Study Room desk + glowing readable Ledger */}
      <group position={[-2.0, 0, -7.2]}>
        <GLTFProp model="diningTable" position={[0, 0, 0]} scale={0.78} />
        <mesh position={[0, 0.72, 0]} castShadow>
          <boxGeometry args={[0.52, 0.08, 0.38]} />
          <meshStandardMaterial color="#e6d6b0" emissive="#c49442" emissiveIntensity={0.75} />
        </mesh>
        <CandleCluster position={[0.42, 0.68, -0.18]} />
      </group>

      {/* Antler-inspired iron chandelier matching family-house-interior.jpg */}
      <GLTFProp model="chandelier" position={[0, 4.7, 0.4]} scale={1.25} castShadow={false} />
      <pointLight position={[0, 3.4, 0.4]} color="#ffb25a" intensity={12} distance={15} decay={2} />

      {/* Steaming stone bath basin in corner matching family-house-interior.jpg */}
      <group position={[5.2, 0, -1.8]}>
        <mesh position={[0, 0.52, 0]} castShadow receiveShadow>
          <boxGeometry args={[3.2, 1.04, 2.2]} />
          <meshStandardMaterial map={stoneTex.map} roughness={0.9} color="#7c7568" />
        </mesh>
        <mesh position={[0, 0.94, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[2.7, 1.7]} />
          <meshStandardMaterial color="#2c4448" roughness={0.18} metalness={0.3} />
        </mesh>
        <group ref={steamRef}>
          {[0, 1, 2, 3].map((i) => (
            <sprite key={i} position={[(i - 1.5) * 0.55, 1.2, 0]} scale={[1.2, 1.0, 1]}>
              <spriteMaterial map={steamTex} transparent opacity={0.22} depthWrite={false} />
            </sprite>
          ))}
        </group>
      </group>

      {/* Cozy dining table, chairs, bed & oil paintings */}
      <GLTFProp model="diningTable" position={[-3.4, 0, 1.2]} scale={0.92} />
      <GLTFProp model="diningChair" position={[-4.5, 0, 1.2]} rotation={[0, Math.PI / 2, 0]} scale={0.92} />
      <CandleCluster position={[-3.4, 0.78, 1.2]} />

      {/* Bedroom corner bed with patterned woven blanket */}
      <group position={[4.5, 0, 3.2]}>
        <mesh position={[0, 0.35, 0]} castShadow receiveShadow>
          <boxGeometry args={[2.6, 0.7, 3.4]} />
          <meshStandardMaterial color="#423020" roughness={0.92} />
        </mesh>
        <mesh position={[0, 0.78, 0.15]}>
          <boxGeometry args={[2.35, 0.24, 2.8]} />
          <meshStandardMaterial color="#2f4d4b" roughness={0.96} />
        </mesh>
        <mesh position={[0, 0.92, -1.05]}>
          <boxGeometry args={[1.6, 0.22, 0.58]} />
          <meshStandardMaterial color="#cbbda2" roughness={0.96} />
        </mesh>
      </group>

      {/* Framed oil paintings on walls */}
      <mesh position={[4.8, 2.6, -4.72]}>
        <planeGeometry args={[2.1, 1.55]} />
        <meshStandardMaterial map={paintingA} roughness={0.78} />
      </mesh>
      <mesh position={[-7.92, 2.6, 2.6]} rotation={[0, Math.PI / 2, 0]}>
        <planeGeometry args={[2.0, 1.5]} />
        <meshStandardMaterial map={paintingB} roughness={0.78} />
      </mesh>

      {/* Fireplace on west wall */}
      <group position={[-7.4, 0, -1.2]} rotation={[0, Math.PI / 2, 0]}>
        <RoaringFireplace position={[0, 0, 0]} />
      </group>

      {/* Exit door */}
      <mesh position={[0, 1.35, 8.2]}>
        <boxGeometry args={[1.65, 2.7, 0.16]} />
        <meshStandardMaterial color="#3c2a1b" roughness={0.92} />
      </mesh>
    </group>
  );
}
