import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useGameStore } from '../../store/useGameStore';
import { audioManager } from '../../systems/AudioManager';
import { performPlayerBowShot, performPlayerMeleeAttack } from '../../systems/wildlife/AnimalCombat';
import { harvestAnimalOnce } from '../../systems/wildlife/AnimalLoot';
import { wildlifeRegistry } from '../../systems/wildlife/AnimalRegistry';
import type { AnimalRuntime } from '../../systems/wildlife/AnimalTypes';
import { ensureWildlifeSpawned, tickWildlife } from '../../systems/wildlife/WildlifeManager';
import { interactableRegistry, playerRuntime } from '../../utils/playerState';
import { AnimalEntity } from './AnimalEntity';

// Callback bus so keyboard, WildlifeHUD & MobileControls invoke hunting actions cleanly
export const wildlifeActions = {
  meleeAttack: () => {},
  bowShot: () => {},
  attackActive: () => {},
  selectWeapon: (_w: 'spear' | 'bow') => {},
};

const MAX_ARROW_POOL = 8;

// Reusable flying arrow pool updated directly inside useFrame (zero allocations per shot!)
function ArrowProjectilesPool() {
  const groupRefs = useRef<Array<THREE.Group | null>>([]);
  const tmpDir = useMemo(() => new THREE.Vector3(), []);
  const tmpQuat = useMemo(() => new THREE.Quaternion(), []);
  const upAxis = useMemo(() => new THREE.Vector3(0, 0, 1), []);

  const geos = useMemo(() => {
    const shaft = new THREE.CylinderGeometry(0.012, 0.012, 0.78, 6);
    shaft.rotateX(Math.PI / 2);
    const tip = new THREE.ConeGeometry(0.024, 0.09, 6);
    tip.rotateX(Math.PI / 2);
    tip.translate(0, 0, 0.42);
    const fletch = new THREE.BoxGeometry(0.09, 0.012, 0.14);
    fletch.translate(0, 0, -0.32);
    return { shaft, tip, fletch };
  }, []);

  const mats = useMemo(() => {
    const wood = new THREE.MeshStandardMaterial({ color: '#6b4d30', roughness: 0.85 });
    const iron = new THREE.MeshStandardMaterial({ color: '#7a7e82', metalness: 0.82, roughness: 0.35 });
    const feather = new THREE.MeshStandardMaterial({ color: '#ebe3d5', roughness: 0.92 });
    return { wood, iron, feather };
  }, []);

  useEffect(() => {
    return () => {
      geos.shaft.dispose();
      geos.tip.dispose();
      geos.fletch.dispose();
      mats.wood.dispose();
      mats.iron.dispose();
      mats.feather.dispose();
    };
  }, [geos, mats]);

  useFrame(() => {
    const arrows = wildlifeRegistry.arrows;
    for (let i = 0; i < MAX_ARROW_POOL; i++) {
      const grp = groupRefs.current[i];
      if (!grp) continue;
      const p = arrows[i];
      if (!p) {
        grp.visible = false;
        continue;
      }
      grp.visible = true;
      grp.position.set(p.x, p.y, p.z);
      tmpDir.set(p.vx, p.vy, p.vz).normalize();
      tmpQuat.setFromUnitVectors(upAxis, tmpDir);
      grp.quaternion.copy(tmpQuat);
    }
  });

  return (
    <group>
      {Array.from({ length: MAX_ARROW_POOL }).map((_, i) => (
        <group
          key={i}
          ref={(el) => {
            groupRefs.current[i] = el;
          }}
          visible={false}
        >
          <mesh geometry={geos.shaft} material={mats.wood} />
          <mesh geometry={geos.tip} material={mats.iron} />
          <mesh geometry={geos.fletch} material={mats.feather} />
          <mesh geometry={geos.fletch} material={mats.feather} rotation={[0, 0, Math.PI / 2]} />
        </group>
      ))}
    </group>
  );
}

export function WildlifeWorld() {
  const [animals, setAnimals] = useState<AnimalRuntime[]>([]);
  const syncAccumRef = useRef(0);
  const hungerAccumRef = useRef(0);
  const registeredIdsRef = useRef<Set<string>>(new Set());

  // Spawn habitat-based wildlife once and expose refs to React tree
  useEffect(() => {
    ensureWildlifeSpawned();
    setAnimals([...wildlifeRegistry.animals]);

    const doMelee = () => {
      const st = useGameStore.getState();
      if (st.phase !== 'playing' || st.playerDead || st.activeDocumentId || st.activeDialogueId || st.showInventory || st.showMap || st.showSettings) return;
      const hit = performPlayerMeleeAttack(st.upgrades.includes('fang_spear'), (name, dmg, killed) => {
        audioManager.playSfx(killed ? 'chime' : 'sizzle', 0.56);
        if (killed) {
          st.pushToast(`${name} Hunted`, 'Approach and press E to Harvest.');
        } else {
          st.pushToast(`${name} Struck`, `-${dmg} HP (Spear)`);
        }
      });
      if (!hit) audioManager.playSfx('parchment', 0.28);
    };

    const doBow = () => {
      const st = useGameStore.getState();
      if (st.phase !== 'playing' || st.playerDead || st.activeDocumentId || st.activeDialogueId || st.showInventory || st.showMap || st.showSettings) return;
      if (performPlayerBowShot(st.upgrades.includes('antler_bow'))) {
        audioManager.playSfx('parchment', 0.48);
      }
    };

    wildlifeActions.meleeAttack = doMelee;
    wildlifeActions.bowShot = doBow;
    wildlifeActions.attackActive = () => {
      if (wildlifeRegistry.activeWeapon === 'bow') doBow();
      else doMelee();
    };
    wildlifeActions.selectWeapon = (w) => {
      wildlifeRegistry.activeWeapon = w;
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'KeyQ') doMelee();
      else if (e.code === 'KeyR') doBow();
    };
    window.addEventListener('keydown', onKeyDown);

    const regSet = registeredIdsRef.current;
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      wildlifeActions.meleeAttack = () => {};
      wildlifeActions.bowShot = () => {};
      wildlifeActions.attackActive = () => {};
      wildlifeActions.selectWeapon = () => {};
      for (const id of regSet) interactableRegistry.delete(id);
      regSet.clear();
    };
  }, []);

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const st = useGameStore.getState();
    if (st.phase !== 'playing' || st.playerDead) return;
    if (st.activeDocumentId || st.activeDialogueId || st.showSettings || st.showMap || st.showInventory) return;

    // 1. Tick distance-throttled wildlife AI, pack coordination & flying arrows
    tickWildlife(dt);

    // 2. Gentle outdoor survival hunger drain
    if (!playerRuntime.inInterior && !st.isSittingAtFire) {
      hungerAccumRef.current += dt;
      if (hungerAccumRef.current >= 1.5) {
        const elapsed = hungerAccumRef.current;
        hungerAccumRef.current = 0;
        const rate = playerRuntime.speed > 5.8 ? 0.19 : playerRuntime.speed > 0.35 ? 0.11 : 0.05;
        st.drainHunger(rate * elapsed);
        if (st.hunger <= 0 && st.health > 15) {
          st.damageHealth(2);
          st.pushToast('Growing Hungry', 'Open Satchel [I] -> Survival & Crafting to eat.');
        }
      }
    }

    // 3. Sync dynamic E-interactions every 0.25s: Harvest corpses + Milk calm cows!
    syncAccumRef.current += dt;
    if (syncAccumRef.current >= 0.25) {
      syncAccumRef.current = 0;
      const keep = new Set<string>();
      const px = playerRuntime.x;
      const pz = playerRuntime.z;

      for (const a of wildlifeRegistry.animals) {
        const d = Math.hypot(a.x - px, a.z - pz);
        if (a.state === 'dead' && !a.harvested && d < 6.5) {
          const rid = `wildlife_harvest_${a.id}`;
          keep.add(rid);
          interactableRegistry.set(rid, {
            id: rid,
            label: `Harvest ${a.name}`,
            hint: 'E',
            x: a.x,
            y: a.y,
            z: a.z,
            radius: 3.8,
            outdoorOnly: true,
            onInteract: () => {
              const cur = useGameStore.getState();
              const drops = harvestAnimalOnce(a, cur.upgrades.includes('fur_pack'));
              if (!drops) return;
              cur.openHarvestModal(a.id, a.name, drops);
            },
          });
        } else if (a.speciesId === 'cow' && a.state !== 'dead' && a.state !== 'fleeing' && a.milkCooldown <= 0 && d < 6.0) {
          const rid = `wildlife_milk_${a.id}`;
          keep.add(rid);
          interactableRegistry.set(rid, {
            id: rid,
            label: `Milk ${a.name}`,
            hint: 'E',
            x: a.x,
            y: a.y,
            z: a.z,
            radius: 3.5,
            outdoorOnly: true,
            onInteract: () => {
              if (a.milkCooldown > 0) return;
              a.milkCooldown = 45;
              const cur = useGameStore.getState();
              cur.addMaterials([{ material: 'fresh_milk', qty: 1 }]);
              audioManager.playSfx('chime', 0.52);
              cur.pushToast('Fresh Milk Collected', '+1 Fresh Milk added to your Provisions.');
            },
          });
        }
      }

      // Prune stale dynamic interactables immediately
      const prev = registeredIdsRef.current;
      for (const oldId of prev) {
        if (!keep.has(oldId)) interactableRegistry.delete(oldId);
      }
      registeredIdsRef.current = keep;
    }
  });

  return (
    <group name="wildlife_world">
      {animals.map((a) => (
        <AnimalEntity key={a.id} animal={a} />
      ))}
      <ArrowProjectilesPool />
    </group>
  );
}
