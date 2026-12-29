import { useEffect, useMemo } from 'react';
import {
  BRIDGE_DECK_Y,
  BRIDGE_LENGTH,
  BRIDGE_WIDTH,
  BRIDGE_X,
  BRIDGE_Z,
  LANDMARKS,
  getTerrainHeight,
} from '../../data/worldLayout';
import { useGameStore } from '../../store/useGameStore';
import { GLTFProp } from '../../systems/ModelAssets';
import { createSignTexture, getTiledTextureSet } from '../../systems/TextureLibrary';
import { registerBoxCollider, registerCircleCollider, removeCollidersByPrefix } from '../../utils/collisionWorld';
import { interactableRegistry } from '../../utils/playerState';

export function MountainRoadAndBridge() {
  const openDocument = useGameStore((s) => s.openDocument);
  const stoneTex = useMemo(() => getTiledTextureSet('mossy_stone', 2.8, 1.6), []);
  const cobbleTex = useMemo(() => getTiledTextureSet('mossy_cobble', 1.8, 5.2), []);
  const signTex = useMemo(() => createSignTexture('RAVENBROOK', '↑ Bridge   ← Falls'), []);

  useEffect(() => {
    removeCollidersByPrefix('mb_');
    const sy = getTerrainHeight(LANDMARKS.signpost.x, LANDMARKS.signpost.z);
    // Solid colliders for signpost, roadside lamp, hero moss rock & bridge parapet walls!
    registerCircleCollider('mb_signpost', LANDMARKS.signpost.x, LANDMARKS.signpost.z, 0.42, -10, 8, null, 'prop');
    registerCircleCollider('mb_lamp', -18, 69, 0.38, -10, 8, null, 'prop');
    registerCircleCollider('mb_hero_rock', -20.5, 67, 1.45, -10, 12, null, 'rock');
    registerBoxCollider('mb_parapet_w', BRIDGE_X - BRIDGE_WIDTH / 2 + 0.1, BRIDGE_Z, 0.38, BRIDGE_LENGTH * 0.48, 0, 0, 8, null, 'bridge');
    registerBoxCollider('mb_parapet_e', BRIDGE_X + BRIDGE_WIDTH / 2 - 0.1, BRIDGE_Z, 0.38, BRIDGE_LENGTH * 0.48, 0, 0, 8, null, 'bridge');

    interactableRegistry.set('road_signpost', {
      id: 'road_signpost',
      label: 'Read Road Signpost & Letter',
      hint: 'E',
      x: LANDMARKS.signpost.x,
      y: sy,
      z: LANDMARKS.signpost.z,
      radius: 3.6,
      outdoorOnly: true,
      onInteract: () => openDocument('opening_letter'),
    });

    interactableRegistry.set('inspect_rock', {
      id: 'inspect_rock',
      label: 'Inspect Mossy Milestone Rock',
      hint: 'E',
      x: -20.5,
      y: getTerrainHeight(-20.5, 67),
      z: 67,
      radius: 3.4,
      outdoorOnly: true,
      onInteract: () =>
        useGameStore
          .getState()
          .pushToast('Old Boundary Stone', 'Faint chisel marks read: “Seven miles south to Graypine, one crossing north to Ravenbrook.”'),
    });

    return () => {
      removeCollidersByPrefix('mb_');
      interactableRegistry.delete('road_signpost');
      interactableRegistry.delete('inspect_rock');
      signTex.dispose();
    };
  }, [openDocument, signTex]);

  const spY = getTerrainHeight(LANDMARKS.signpost.x, LANDMARKS.signpost.z);
  const archSegments = 13;

  return (
    <group name="location-mountain-road-bridge">
      {/* Wooden signpost welcoming Elias down the Mountain Road */}
      <group position={[LANDMARKS.signpost.x, spY, LANDMARKS.signpost.z]} rotation={[0, 0.35, 0]}>
        <mesh position={[0, 1.45, 0]} castShadow>
          <boxGeometry args={[0.2, 2.9, 0.2]} />
          <meshStandardMaterial color="#4a3826" roughness={0.94} />
        </mesh>
        <mesh position={[0.45, 2.38, 0]} rotation={[0, 0.12, 0]} castShadow>
          <boxGeometry args={[1.65, 0.56, 0.08]} />
          <meshStandardMaterial map={signTex} roughness={0.86} />
        </mesh>
        <mesh position={[-0.4, 1.92, 0.04]} rotation={[0, -0.35, -0.05]} castShadow>
          <boxGeometry args={[1.25, 0.3, 0.07]} />
          <meshStandardMaterial color="#59422b" roughness={0.94} />
        </mesh>
      </group>

      {/* Opening roadside wrought-iron lantern guiding the eye down toward the glowing bridge */}
      <group position={[-18, getTerrainHeight(-18, 69), 69]}>
        <GLTFProp model="streetLamp" scale={0.95} />
        <mesh position={[0, 2.68, 0]}>
          <sphereGeometry args={[0.14, 8, 8]} />
          <meshStandardMaterial color="#ffd48a" emissive="#ff9933" emissiveIntensity={2.6} toneMapped={false} />
        </mesh>
        <pointLight position={[0, 2.75, 0]} color="#ffa64a" intensity={7.5} distance={15} decay={2} />
      </group>
      <GLTFProp model="rockMoss1" position={[-20.5, getTerrainHeight(-20.5, 67) - 0.12, 67]} scale={1.45} />
      <GLTFProp model="dryBranches" position={[-27.5, getTerrainHeight(-27.5, 73), 73]} scale={1.1} />

      {/* Grand mossy stone arch bridge matching stone-bridge-stream.jpg & lantern-bridge.jpg */}
      <group position={[BRIDGE_X, 0, BRIDGE_Z]}>
        {/* Cambered stone deck & arched stone underside ribs */}
        {Array.from({ length: archSegments }).map((_, i) => {
          const u = (i / (archSegments - 1)) * 2 - 1; // -1..1
          const z = u * (BRIDGE_LENGTH * 0.48);
          const camber = (1 - u * u) * 0.85;
          const yTop = BRIDGE_DECK_Y + camber;
          const segLen = BRIDGE_LENGTH / archSegments + 0.25;
          const slopeRot = -Math.atan2(-2 * u * 0.85, BRIDGE_LENGTH * 0.48);

          return (
            <group key={i} position={[0, yTop, z]}>
              {/* Cobblestone roadway slab */}
              <mesh position={[0, -0.26, 0]} rotation={[slopeRot, 0, 0]} receiveShadow castShadow>
                <boxGeometry args={[BRIDGE_WIDTH, 0.52, segLen]} />
                <meshStandardMaterial
                  map={cobbleTex.map}
                  normalMap={cobbleTex.normalMap}
                  roughnessMap={cobbleTex.armMap}
                  roughness={0.9}
                  color="#9d998b"
                />
              </mesh>
              {/* Left & right stone parapets with carved caps */}
              {[-1, 1].map((side) => (
                <group key={side} position={[side * (BRIDGE_WIDTH / 2 - 0.28), 0.52, 0]} rotation={[slopeRot, 0, 0]}>
                  <mesh castShadow receiveShadow>
                    <boxGeometry args={[0.48, 0.96, segLen]} />
                    <meshStandardMaterial
                      map={stoneTex.map}
                      normalMap={stoneTex.normalMap}
                      roughnessMap={stoneTex.armMap}
                      roughness={0.95}
                      color="#7f8072"
                    />
                  </mesh>
                  <mesh position={[0, 0.56, 0]} castShadow>
                    <boxGeometry args={[0.62, 0.16, segLen + 0.05]} />
                    <meshStandardMaterial color="#8f8d7e" roughness={0.9} />
                  </mesh>
                </group>
              ))}
              {/* Outer stone spandrel wall dropping toward arch underside */}
              {Math.abs(u) > 0.52 && (
                <mesh position={[0, -2.1, 0]} castShadow receiveShadow>
                  <boxGeometry args={[BRIDGE_WIDTH - 0.15, 3.6, segLen]} />
                  <meshStandardMaterial
                    map={stoneTex.map}
                    normalMap={stoneTex.normalMap}
                    roughnessMap={stoneTex.armMap}
                    roughness={0.95}
                    color="#727467"
                  />
                </mesh>
              )}
            </group>
          );
        })}

        {/* Main vault arch ring on both faces */}
        {[-BRIDGE_WIDTH / 2 + 0.22, BRIDGE_WIDTH / 2 - 0.22].map((ax, i) => (
          <mesh key={i} position={[ax, BRIDGE_DECK_Y - 3.65, 0]} rotation={[0, Math.PI / 2, 0]} castShadow>
            <torusGeometry args={[5.45, 0.44, 8, 22, Math.PI]} />
            <meshStandardMaterial
              map={stoneTex.map}
              normalMap={stoneTex.normalMap}
              roughness={0.95}
              color="#7a7c6e"
            />
          </mesh>
        ))}

        {/* Four massive riverbed piers anchoring the arch */}
        {[-1, 1].map((side) => (
          <group key={side}>
            <mesh position={[0, -0.8, side * 6.8]} castShadow receiveShadow>
              <boxGeometry args={[BRIDGE_WIDTH + 0.65, 5.2, 3.8]} />
              <meshStandardMaterial
                map={stoneTex.map}
                normalMap={stoneTex.normalMap}
                roughnessMap={stoneTex.armMap}
                roughness={0.95}
                color="#6a6e60"
              />
            </mesh>
            {/* Glowing wrought-iron lanterns flanking both bridge ends */}
            <group position={[-BRIDGE_WIDTH / 2 + 0.28, BRIDGE_DECK_Y + 0.05, side * (BRIDGE_LENGTH * 0.44)]}>
              <GLTFProp model="streetLamp" scale={0.82} />
              <mesh position={[0, 2.3, 0]}>
                <sphereGeometry args={[0.12, 8, 8]} />
                <meshStandardMaterial color="#ffd48a" emissive="#ff9933" emissiveIntensity={2.6} toneMapped={false} />
              </mesh>
              <pointLight position={[0, 2.38, 0]} color="#ffa84d" intensity={8.2} distance={16} decay={2} />
            </group>
            <group position={[BRIDGE_WIDTH / 2 - 0.28, BRIDGE_DECK_Y + 0.05, side * (BRIDGE_LENGTH * 0.44)]}>
              <GLTFProp model="streetLamp" scale={0.82} />
              <mesh position={[0, 2.3, 0]}>
                <sphereGeometry args={[0.12, 8, 8]} />
                <meshStandardMaterial color="#ffd48a" emissive="#ff9933" emissiveIntensity={2.6} toneMapped={false} />
              </mesh>
              <pointLight position={[0, 2.38, 0]} color="#ffa84d" intensity={8.2} distance={16} decay={2} />
            </group>
          </group>
        ))}
      </group>
    </group>
  );
}
