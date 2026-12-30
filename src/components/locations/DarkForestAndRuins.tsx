import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { LANDMARKS, RUNE_PILLARS, getTerrainHeight } from '../../data/worldLayout';
import { useGameStore } from '../../store/useGameStore';
import { audioManager } from '../../systems/AudioManager';
import { GLTFProp } from '../../systems/ModelAssets';
import { getOrStartTexture } from '../../systems/LoadingManager';
import { createRuneCanvasTexture, createSoftGlowTexture, getTiledTextureSet } from '../../systems/TextureLibrary';
import { registerBoxCollider, registerCircleCollider, removeCollidersByPrefix, setColliderEnabled } from '../../utils/collisionWorld';
import { interactableRegistry, playerRuntime } from '../../utils/playerState';
import { LowPolyBarkStump, registerVirtualLight, unregisterVirtualLight } from '../rendering/ProximityLights';
import { Campfire, LanternPost } from './BuildingKit';

function RuinTorch({ id, position }: { id: string; position: [number, number, number] }) {
  useEffect(() => {
    registerVirtualLight({
      id,
      x: position[0],
      y: position[1] + 2.9,
      z: position[2],
      color: '#ff923b',
      intensity: 12,
      distance: 16,
      flicker: true,
    });
    return () => unregisterVirtualLight(id);
  }, [id, position[0], position[1], position[2]]);
  return (
    <group position={position}>
      <mesh position={[0, 1.25, 0]} castShadow>
        <cylinderGeometry args={[0.1, 0.16, 2.5, 6]} />
        <meshStandardMaterial color="#36322d" metalness={0.5} roughness={0.68} />
      </mesh>
      <mesh position={[0, 2.58, 0]}>
        <coneGeometry args={[0.2, 0.56, 6]} />
        <meshStandardMaterial
          color="#ffb84d"
          emissive="#ff7218"
          emissiveIntensity={2.9}
          toneMapped={false}
        />
      </mesh>
    </group>
  );
}

export function DarkForestAndRuins() {
  const activatedRunes = useGameStore((s) => s.activatedRunes);
  const ruinsChamberOpen = useGameStore((s) => s.ruinsChamberOpen);
  const relicClaimed = useGameStore((s) => s.relicClaimed);
  const triggerRunePillar = useGameStore((s) => s.triggerRunePillar);
  const claimRelic = useGameStore((s) => s.claimRelic);
  const campChestOpened = useGameStore((s) => s.openedChests.includes('forest_campsite_chest'));
  const openChest = useGameStore((s) => s.openChest);

  const stoneTex = useMemo(() => getTiledTextureSet('mossy_stone', 2.6, 2.2), []);
  const oldStoneTex = useMemo(() => getTiledTextureSet('old_stone', 2.2, 2.2), []);
  const barkMap = useMemo(() => getOrStartTexture('/assets/textures/foliage/tree_bark.jpg', { srgb: true, wrap: true }), []);
  const barkNrm = useMemo(() => getOrStartTexture('/assets/textures/foliage/tree_bark_nrm.jpg', { srgb: false, wrap: true }), []);
  const runeStoneTex = useMemo(
    () => createRuneCanvasTexture(['ᛟ', 'ᚦ', 'ᚱ'], '#ff8c38'),
    []
  );
  const mistTex = useMemo(() => createSoftGlowTexture('rgba(116,158,176,1)', 'rgba(84,120,145,0)'), []);

  const gateDoorRef = useRef<THREE.Mesh>(null);
  const relicRef = useRef<THREE.Group>(null);
  const mistGroupRef = useRef<THREE.Group>(null);
  const campLidRef = useRef<THREE.Mesh>(null);

  const setSittingAtFire = useGameStore((s) => s.setSittingAtFire);
  const isSittingAtFire = useGameStore((s) => s.isSittingAtFire);

  useEffect(() => {
    removeCollidersByPrefix('df_');
    // Solid colliders for campsite tent, barrel, crate, forest arch, ruins columns, pillars, standing stone, vault walls & sliding gate
    registerCircleCollider('df_tent', LANDMARKS.campsite.x - 3.2, LANDMARKS.campsite.z - 1.6, 1.85, -10, 6, null, 'prop');
    registerCircleCollider('df_camp_barrel', LANDMARKS.campsite.x + 2.2, LANDMARKS.campsite.z - 1.1, 0.46, -10, 4, null, 'prop');
    registerCircleCollider('df_camp_crate', LANDMARKS.campsite.x + 2.6, LANDMARKS.campsite.z + 0.4, 0.52, -10, 4, null, 'prop');
    registerBoxCollider('df_camp_chest', LANDMARKS.campsite.x + 1.1, LANDMARKS.campsite.z + 2.2, 0.58, 0.42, -0.45, -10, 4, null, 'stall');
    registerBoxCollider('df_arch_l', LANDMARKS.forestArch.x - 4.2, LANDMARKS.forestArch.z, 1.35, 1.25, 0.14, -10, 14, null, 'wall');
    registerBoxCollider('df_arch_r', LANDMARKS.forestArch.x + 4.2, LANDMARKS.forestArch.z, 1.35, 1.25, 0.14, -10, 14, null, 'wall');
    registerBoxCollider('df_runestone', LANDMARKS.runeStone.x, LANDMARKS.runeStone.z, 0.9, 0.42, 0.35, -10, 12, null, 'rock');
    RUNE_PILLARS.forEach((p) => registerCircleCollider(`df_pillar_${p.id}`, p.x, p.z, 0.95, -10, 12, null, 'pillar'));
    [
      [-10.5, -86],
      [-11.2, -93],
      [10.2, -85],
      [11.4, -93.5],
      [-7.6, -98.5],
      [7.6, -98.5],
    ].forEach(([cx, cz], i) => registerCircleCollider(`df_col_${i}`, cx, cz, 0.85, -10, 14, null, 'pillar'));
    registerBoxCollider('df_vault_l', -5.2, -102, 2.4, 2.6, 0, -10, 18, null, 'wall');
    registerBoxCollider('df_vault_r', 5.2, -102, 2.4, 2.6, 0, -10, 18, null, 'wall');
    registerBoxCollider('df_vault_back', 0, -105.7, 4.4, 0.6, 0, -10, 18, null, 'wall');
    registerBoxCollider('df_vault_gate', 0, -99.9, 2.8, 0.45, 0, -10, 12, null, 'door');
    setColliderEnabled('df_vault_gate', !ruinsChamberOpen);

    // Campfire Sit & Rest interaction!
    const campYLocal = getTerrainHeight(LANDMARKS.campsite.x, LANDMARKS.campsite.z);
    interactableRegistry.set('campfire_rest', {
      id: 'campfire_rest',
      label: isSittingAtFire ? 'Stand Up from Campfire' : 'Sit & Rest by the Campfire',
      hint: 'E',
      x: LANDMARKS.campsite.x,
      y: campYLocal,
      z: LANDMARKS.campsite.z,
      radius: 3.8,
      outdoorOnly: true,
      onInteract: () => {
        const next = !useGameStore.getState().isSittingAtFire;
        playerRuntime.isSitting = next;
        setSittingAtFire(next);
        if (next) {
          audioManager.playSfx('chime', 0.4);
          // Seat Elias facing gently toward the warm glowing flames
          playerRuntime.yaw = Math.atan2(
            LANDMARKS.campsite.x - playerRuntime.x,
            LANDMARKS.campsite.z - playerRuntime.z
          );
        }
      },
    });

    // Lootable supply chest at the abandoned campsite
    interactableRegistry.set('forest_campsite_chest', {
      id: 'forest_campsite_chest',
      label: campChestOpened ? 'Empty Supply Chest' : 'Search Campsite Chest',
      hint: 'E',
      x: LANDMARKS.campsite.x + 1.1,
      y: campYLocal,
      z: LANDMARKS.campsite.z + 2.2,
      radius: 2.9,
      outdoorOnly: true,
      onInteract: () => {
        if (!campChestOpened) {
          audioManager.playSfx('chime', 0.6);
          openChest('forest_campsite_chest', {
            id: 'forest_tinder_pack',
            name: 'Dry Tinder & Trail Rations',
            kind: 'supply',
            description: 'Oilcloth bundle left beneath the pines for travellers bound north.',
          });
        }
      },
    });

    // Register the three interactive rune pillars
    RUNE_PILLARS.forEach((p) => {
      const lit = activatedRunes.includes(p.id) || ruinsChamberOpen;
      const py = getTerrainHeight(p.x, p.z);
      if (lit) {
        registerVirtualLight({
          id: `rune_light_${p.id}`,
          x: p.x,
          y: py + 3.4,
          z: p.z,
          color: '#ff9642',
          intensity: 14,
          distance: 15,
          flicker: true,
        });
      } else {
        unregisterVirtualLight(`rune_light_${p.id}`);
      }
      interactableRegistry.set(`rune_${p.id}`, {
        id: `rune_${p.id}`,
        label: `Ignite ${p.hint} (${p.symbol})`,
        hint: 'E',
        x: p.x,
        y: py,
        z: p.z,
        radius: 3.4,
        outdoorOnly: true,
        onInteract: () => {
          const res = triggerRunePillar(p.id);
          audioManager.playSfx(res === 'solved' ? 'chime' : 'rune', 0.85);
        },
      });
    });

    const ay = getTerrainHeight(LANDMARKS.ruinsAltar.x, LANDMARKS.ruinsAltar.z);
    interactableRegistry.set('ruins_altar', {
      id: 'ruins_altar',
      label: relicClaimed ? 'Lantern of Dawn (Claimed)' : 'Claim the Lantern of Dawn',
      hint: 'E',
      x: LANDMARKS.ruinsAltar.x,
      y: ay,
      z: LANDMARKS.ruinsAltar.z,
      radius: 3.8,
      outdoorOnly: true,
      onInteract: () => {
        if (!ruinsChamberOpen) return;
        audioManager.playSfx('chime', 0.95);
        claimRelic();
      },
    });

    registerVirtualLight({
      id: 'ruins_stand_stone',
      x: LANDMARKS.runeStone.x,
      y: getTerrainHeight(LANDMARKS.runeStone.x, LANDMARKS.runeStone.z) + 2.0,
      z: LANDMARKS.runeStone.z + 1.1,
      color: '#ff8e3e',
      intensity: 9,
      distance: 11,
      flicker: true,
    });
    registerVirtualLight({
      id: 'ruins_altar_glow',
      x: LANDMARKS.ruinsAltar.x,
      y: ay + 1.7,
      z: LANDMARKS.ruinsAltar.z,
      color: '#ffb44c',
      intensity: ruinsChamberOpen ? 16 : 4,
      distance: 14,
      flicker: true,
    });

    return () => {
      unregisterVirtualLight('ruins_stand_stone');
      unregisterVirtualLight('ruins_altar_glow');
      RUNE_PILLARS.forEach((p) => unregisterVirtualLight(`rune_light_${p.id}`));
      removeCollidersByPrefix('df_');
      interactableRegistry.delete('campfire_rest');
      interactableRegistry.delete('forest_campsite_chest');
      RUNE_PILLARS.forEach((p) => interactableRegistry.delete(`rune_${p.id}`));
      interactableRegistry.delete('ruins_altar');
      runeStoneTex.dispose();
      mistTex.dispose();
    };
  }, [triggerRunePillar, claimRelic, ruinsChamberOpen, relicClaimed, isSittingAtFire, setSittingAtFire, campChestOpened, openChest, runeStoneTex, mistTex]);

  useFrame((state, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const t = state.clock.elapsedTime;
    if (gateDoorRef.current) {
      const targetY = ruinsChamberOpen ? 4.8 : 1.9;
      gateDoorRef.current.position.y = THREE.MathUtils.lerp(gateDoorRef.current.position.y, targetY, dt * 1.6);
    }
    if (relicRef.current) {
      relicRef.current.position.y = 1.65 + Math.sin(t * 2.1) * 0.14;
      relicRef.current.rotation.y = t * 0.85;
    }
    if (mistGroupRef.current) {
      mistGroupRef.current.children.forEach((c, i) => {
        c.position.x += Math.sin(t * 0.25 + i * 1.7) * dt * 0.35;
      });
    }
    if (campLidRef.current) {
      campLidRef.current.rotation.x = THREE.MathUtils.lerp(campLidRef.current.rotation.x, campChestOpened ? -1.4 : 0, dt * 6);
    }
  });

  const campY = getTerrainHeight(LANDMARKS.campsite.x, LANDMARKS.campsite.z);
  const archY = getTerrainHeight(LANDMARKS.forestArch.x, LANDMARKS.forestArch.z);
  const plazaY = getTerrainHeight(LANDMARKS.ruinsPlaza.x, LANDMARKS.ruinsPlaza.z);
  const stoneY = getTerrainHeight(LANDMARKS.runeStone.x, LANDMARKS.runeStone.z);

  return (
    <group name="locations-dark-forest-and-ruins">
      {/* LOCATION D: DARK FOREST ABANDONED CAMPSITE */}
      <group position={[LANDMARKS.campsite.x, campY, LANDMARKS.campsite.z]}>
        <Campfire position={[0, 0, 0]} />
        {/* Weathered canvas tent + real Poly Haven campsite clutter */}
        <mesh position={[-3.2, 1.0, -1.6]} rotation={[0, 0.65, 0]} castShadow>
          <coneGeometry args={[2.1, 2.3, 4]} />
          <meshStandardMaterial color="#594d3b" roughness={0.96} />
        </mesh>
        <GLTFProp model="barrel" position={[2.2, 0, -1.1]} scale={0.95} />
        <GLTFProp model="crate" position={[2.6, 0, 0.4]} rotation={[0, 0.5, 0]} scale={0.78} />
        <GLTFProp model="dryBranches" position={[-1.8, 0, 2.2]} scale={1.0} castShadow={false} />
        <LowPolyBarkStump position={[3.2, 0, 1.8]} scale={1.15} barkMap={barkMap} barkNrm={barkNrm} />
        <GLTFProp model="bucket" position={[-1.2, 0, -1.8]} scale={0.9} />
        <group position={[1.1, 0, 2.2]} rotation={[0, -0.45, 0]}>
          <mesh position={[0, 0.28, 0]} castShadow receiveShadow>
            <boxGeometry args={[1.05, 0.56, 0.68]} />
            <meshStandardMaterial color="#593f28" roughness={0.9} />
          </mesh>
          <mesh position={[0, 0.56, -0.34]} ref={campLidRef}>
            <boxGeometry args={[1.08, 0.16, 0.7]} />
            <meshStandardMaterial color="#4a3320" roughness={0.9} />
          </mesh>
        </group>
      </group>

      {/* Subtle forest guide lanterns along the hidden north path */}
      <LanternPost position={[-4.5, getTerrainHeight(-4.5, -42), -42]} height={2.5} lightIntensity={5.5} distance={12} color="#ffc272" />
      <LanternPost position={[6.5, getTerrainHeight(6.5, -56), -56]} rotationY={Math.PI} height={2.5} lightIntensity={5.5} distance={12} color="#ffc272" />

      {/* Overgrown mossy Forest Ruin Archway matching forest-ruins-arch.jpg & dark-forest-gate.jpg */}
      <group position={[LANDMARKS.forestArch.x, archY, LANDMARKS.forestArch.z]} rotation={[0, 0.14, 0]}>
        {[-4.2, 4.2].map((px, i) => (
          <group key={i} position={[px, 0, 0]}>
            <mesh position={[0, 3.4, 0]} castShadow receiveShadow>
              <boxGeometry args={[2.6, 7.2, 2.4]} />
              <meshStandardMaterial
                map={stoneTex.map}
                normalMap={stoneTex.normalMap}
                roughnessMap={stoneTex.armMap}
                roughness={0.96}
                color="#6a756f"
              />
            </mesh>
            {/* Broken crenellation silhouette */}
            <mesh position={[i === 0 ? -0.4 : 0.3, 7.5, 0]} castShadow>
              <boxGeometry args={[1.6, 1.8 + i * 0.6, 1.8]} />
              <meshStandardMaterial map={stoneTex.map} roughness={0.96} color="#636e69" />
            </mesh>
          </group>
        ))}
        {/* Vaulted arch crown */}
        <mesh position={[0, 4.8, 0]} castShadow>
          <torusGeometry args={[3.9, 0.92, 8, 22, Math.PI]} />
          <meshStandardMaterial
            map={stoneTex.map}
            normalMap={stoneTex.normalMap}
            roughness={0.96}
            color="#66726c"
          />
        </mesh>
        {/* Creeping teal-blue forest mist wisps around the gate */}
        <group ref={mistGroupRef}>
          {[-4, -1.5, 1.5, 4].map((mx, i) => (
            <sprite key={i} position={[mx, 1.6 + (i % 2) * 1.1, 1.6]} scale={[6.5, 4.2, 1]}>
              <spriteMaterial map={mistTex} transparent opacity={0.28} depthWrite={false} />
            </sprite>
          ))}
        </group>
      </group>

      {/* LOCATION E: ANCIENT RUINS SANCTUARY */}
      <group name="ancient-ruins-sanctuary">
        {/* Mossy flagstone plaza floor sunk gently + ringed with weathered boulders to soften edge */}
        <mesh position={[0, plazaY + 0.02, -90]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <circleGeometry args={[12.8, 36]} />
          <meshStandardMaterial
            map={oldStoneTex.map}
            normalMap={oldStoneTex.normalMap}
            roughnessMap={oldStoneTex.armMap}
            roughness={0.94}
            color="#8e949c"
          />
        </mesh>
        {Array.from({ length: 14 }).map((_, i) => {
          const a = (i / 14) * Math.PI * 2;
          // Leave southern entrance path wide open
          if (Math.sin(a) > 0.65) return null;
          const rx = Math.cos(a) * 12.6;
          const rz = -90 + Math.sin(a) * 12.6;
          return (
            <GLTFProp
              key={`curb-${i}`}
              model={i % 2 === 0 ? 'rockMoss1' : 'rockMoss2'}
              position={[rx, getTerrainHeight(rx, rz) - 0.16, rz]}
              rotation={[0, a * 1.7, 0]}
              scale={0.72 + (i % 3) * 0.18}
            />
          );
        })}

        {/* Glowing orange runic standing stone matching ancient-ruins-runes.jpg */}
        <group position={[LANDMARKS.runeStone.x, stoneY, LANDMARKS.runeStone.z]} rotation={[0, 0.35, 0]}>
          <mesh position={[0, 1.85, 0]} castShadow receiveShadow>
            <boxGeometry args={[1.65, 3.8, 0.65]} />
            <meshStandardMaterial
              map={oldStoneTex.map}
              normalMap={oldStoneTex.normalMap}
              roughness={0.94}
              color="#5d636e"
            />
          </mesh>
          <mesh position={[0, 1.9, 0.34]}>
            <planeGeometry args={[1.15, 2.8]} />
            <meshStandardMaterial
              map={runeStoneTex}
              emissiveMap={runeStoneTex}
              emissive="#ff8b3d"
              emissiveIntensity={2.8}
              transparent
              toneMapped={false}
            />
          </mesh>
        </group>

        {/* Three interactive Rune Pillars */}
        {RUNE_PILLARS.map((p) => {
          const py = getTerrainHeight(p.x, p.z);
          const lit = activatedRunes.includes(p.id) || ruinsChamberOpen;
          return (
            <group key={p.id} position={[p.x, py, p.z]}>
              <mesh position={[0, 0.35, 0]} castShadow receiveShadow>
                <cylinderGeometry args={[0.92, 1.12, 0.7, 8]} />
                <meshStandardMaterial map={oldStoneTex.map} roughness={0.95} color="#686e78" />
              </mesh>
              <mesh position={[0, 2.1, 0]} castShadow receiveShadow>
                <cylinderGeometry args={[0.58, 0.66, 3.1, 8]} />
                <meshStandardMaterial map={stoneTex.map} roughness={0.94} color="#707882" />
              </mesh>
              {/* Glowing rune ring */}
              <mesh position={[0, 2.4, 0]} rotation={[Math.PI / 2, 0, 0]}>
                <torusGeometry args={[0.64, 0.08, 8, 20]} />
                <meshStandardMaterial
                  color={lit ? '#ffbd66' : '#4a5568'}
                  emissive={lit ? '#ff7f24' : '#1b2230'}
                  emissiveIntensity={lit ? 3.2 : 0.4}
                  toneMapped={false}
                />
              </mesh>
              {/* Weathered carved stone brazier bowl */}
              <mesh position={[0, 3.72, 0]} castShadow>
                <cylinderGeometry args={[0.68, 0.42, 0.34, 10]} />
                <meshStandardMaterial map={oldStoneTex.map} roughness={0.94} color="#5e6570" />
              </mesh>
              <mesh position={[0, 3.98, 0]}>
                <coneGeometry args={[0.32, 0.62, 7]} />
                <meshStandardMaterial
                  color={lit ? '#ffca70' : '#4a5568'}
                  emissive={lit ? '#ff7d1c' : '#182230'}
                  emissiveIntensity={lit ? 2.8 : 0.25}
                  toneMapped={false}
                />
              </mesh>
            </group>
          );
        })}

        {/* Broken fluted ruin columns framing the sanctuary */}
        {[
          [-10.5, -86, 6.2],
          [-11.2, -93, 4.4],
          [10.2, -85, 5.8],
          [11.4, -93.5, 3.8],
          [-7.6, -98.5, 7.2],
          [7.6, -98.5, 6.8],
        ].map(([cx, cz, ch], i) => {
          const cy = getTerrainHeight(cx, cz);
          return (
            <mesh key={i} position={[cx, cy + ch / 2 - 0.3, cz]} castShadow receiveShadow>
              <cylinderGeometry args={[0.68, 0.78, ch, 10]} />
              <meshStandardMaterial
                map={oldStoneTex.map}
                normalMap={oldStoneTex.normalMap}
                roughness={0.95}
                color="#717780"
              />
            </mesh>
          );
        })}

        {/* Ancient Vault Chamber & Watchtower silhouette matching mountain-fortress.jpg */}
        <group position={[0, plazaY, -99.5]}>
          <mesh position={[-5.2, 4.5, -2.5]} castShadow receiveShadow>
            <boxGeometry args={[4.8, 9.2, 5.2]} />
            <meshStandardMaterial map={stoneTex.map} roughness={0.96} color="#5e656c" />
          </mesh>
          <mesh position={[5.2, 3.8, -2.5]} castShadow receiveShadow>
            <boxGeometry args={[4.8, 7.8, 5.2]} />
            <meshStandardMaterial map={stoneTex.map} roughness={0.96} color="#5e656c" />
          </mesh>
          <mesh position={[0, 5.6, -2.5]} castShadow>
            <boxGeometry args={[8.4, 2.2, 5.0]} />
            <meshStandardMaterial map={oldStoneTex.map} roughness={0.95} color="#636a73" />
          </mesh>
          {/* Rear chamber alcove */}
          <mesh position={[0, 2.4, -6.2]}>
            <boxGeometry args={[8.2, 5.4, 0.8]} />
            <meshStandardMaterial color="#1f232b" roughness={0.98} />
          </mesh>
          {/* Sliding sealed stone vault gate */}
          <mesh ref={gateDoorRef} position={[0, 1.9, -0.4]} castShadow receiveShadow>
            <boxGeometry args={[5.4, 4.4, 0.65]} />
            <meshStandardMaterial map={oldStoneTex.map} roughness={0.95} color="#4e545e" />
          </mesh>
          <RuinTorch id="ruin_torch_l" position={[-3.3, 0, 1.2]} />
          <RuinTorch id="ruin_torch_r" position={[3.3, 0, 1.2]} />
        </group>

        {/* Ancient Altar & Lantern of Dawn Relic */}
        <group position={[LANDMARKS.ruinsAltar.x, getTerrainHeight(LANDMARKS.ruinsAltar.x, LANDMARKS.ruinsAltar.z), LANDMARKS.ruinsAltar.z]}>
          <mesh position={[0, 0.55, 0]} castShadow receiveShadow>
            <boxGeometry args={[1.8, 1.1, 1.2]} />
            <meshStandardMaterial map={oldStoneTex.map} roughness={0.92} color="#767c85" />
          </mesh>
          {!relicClaimed && (
            <group ref={relicRef} position={[0, 1.65, 0]}>
              <mesh>
                <octahedronGeometry args={[0.38, 0]} />
                <meshStandardMaterial
                  color="#ffe49e"
                  emissive="#ffaa38"
                  emissiveIntensity={ruinsChamberOpen ? 4.2 : 1.1}
                  toneMapped={false}
                />
              </mesh>
            </group>
          )}
        </group>
      </group>
    </group>
  );
}
