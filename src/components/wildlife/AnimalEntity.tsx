import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { ANIMAL_DEFINITIONS } from '../../data/wildlife/animalDefinitions';
import { useCachedGLTF } from '../../systems/ModelAssets';
import type { AnimalRuntime } from '../../systems/wildlife/AnimalTypes';
import { playerRuntime } from '../../utils/playerState';
import {
  ANIMAL_GLB_CONFIGS,
  createAnimalSkeletonInstance,
  getOrBuildAnimalRig,
} from './animalAutoRig';

interface AnimalEntityProps {
  animal: AnimalRuntime;
}

// Renders a REAL CC0 1.0 textured PBR animal GLB auto-rigged with a 7-bone GPU SkinnedMesh skeleton!
// Bones: root (spine/breathing/crouch/rear-up/topple), head (graze/drink/alert/roar), tail (wag), fl/fr/bl/br (quadruped gait).
export function AnimalEntity({ animal }: AnimalEntityProps) {
  const def = ANIMAL_DEFINITIONS[animal.speciesId];
  const cfg = ANIMAL_GLB_CONFIGS[animal.speciesId];
  const gltf = useCachedGLTF(cfg.url);

  const rig = useMemo(
    () => getOrBuildAnimalRig(animal.speciesId, gltf.scene),
    [animal.speciesId, gltf.scene]
  );

  // Per-instance 7-bone skeleton sharing the cached GPU geometry & PBR material across same species!
  const instance = useMemo(() => {
    const group = new THREE.Group();
    const { rootBone, bones, skeleton } = createAnimalSkeletonInstance(rig.pivots);
    const mesh = new THREE.SkinnedMesh(rig.geometry, rig.material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false; // Distance-culled cleanly in useFrame (prevents clipping when rearing/toppled)
    mesh.add(rootBone);
    mesh.updateMatrixWorld(true);
    mesh.bind(skeleton);
    group.add(mesh);

    // Separate emissive flash clone used ONLY while taking damage
    const flashMat = rig.material.clone();
    flashMat.emissive = new THREE.Color('#c83b2b');
    flashMat.emissiveIntensity = 0;

    return { group, mesh, bones, skeleton, flashMat };
  }, [rig]);

  useEffect(() => {
    return () => {
      instance.skeleton.dispose();
      instance.flashMat.dispose();
    };
  }, [instance]);

  const rootRef = useRef<THREE.Group>(null);
  const restRootY = rig.pivots.root.y;

  useFrame((state, rawDelta) => {
    const root = rootRef.current;
    if (!root) return;

    const dt = Math.min(rawDelta, 0.05);
    const t = state.clock.elapsedTime + animal.homeX * 0.17 + animal.homeZ * 0.09;
    const dist = Math.hypot(animal.x - playerRuntime.x, animal.z - playerRuntime.z);

    // Distance LOD culling
    root.visible = dist < 120;
    if (!root.visible) return;

    root.position.set(animal.x, animal.y, animal.z);
    root.rotation.y = animal.yaw;

    // Brief crimson hit flash on damage without mutating shared species material
    if (animal.damageFlashTimer > 0) {
      instance.flashMat.emissiveIntensity = Math.min(0.95, animal.damageFlashTimer * 4.2);
      if (instance.mesh.material !== instance.flashMat) instance.mesh.material = instance.flashMat;
    } else if (instance.mesh.material !== rig.material) {
      instance.mesh.material = rig.material;
    }

    const { bones, group } = instance;
    const lerpK = 1 - Math.exp(-dt * 11);
    const st = animal.state;
    const isFar = dist > 62;
    const moving = animal.speed > 0.2 && st !== 'dead' && st !== 'sleeping';
    const running =
      animal.speed > def.walkSpeed * 1.32 ||
      st === 'chasing' ||
      st === 'fleeing' ||
      st === 'running';

    // Default neutral pose
    let grpPosY = 0;
    let grpRotX = 0;
    let grpRotZ = 0;
    let rootOffY = restRootY;
    let headRotX = 0;
    let headRotY = 0;
    let tailRotY = Math.sin(t * 2.2) * 0.18;
    let tailRotX = 0;

    if (st === 'dead') {
      // Natural side topple seated cleanly onto ground plane (half-width above terrain!)
      grpPosY = rig.width * 0.44;
      grpRotZ = Math.PI * 0.49;
      headRotX = 0.18;
      tailRotY = 0;
    } else if (st === 'sleeping') {
      grpPosY = -rig.height * 0.16;
      grpRotX = 0.04;
      headRotX = 0.48;
      tailRotY = 0;
    } else if (st === 'grazing' || st === 'drinking') {
      // Gentle head & neck graze nod (+X rotates +Z nose smoothly downward without pinching withers!)
      headRotX = 0.36 + Math.sin(t * 4.2) * 0.06;
      headRotY = Math.sin(t * 1.3) * 0.1;
      tailRotY = Math.sin(t * 2.9) * 0.22;
    } else if (st === 'stalking' && cfg.hasStalkCrouch) {
      grpPosY = -rig.height * 0.11;
      headRotX = 0.24;
      tailRotX = 0.16;
      tailRotY = Math.sin(t * 4.8) * 0.14;
    } else if (st === 'attacking') {
      if (cfg.hasRearUp) {
        // Grizzly bear rears up menacingly on hind legs roaring & swiping!
        grpPosY = rig.height * 0.34;
        grpRotX = -0.64;
        headRotX = 0.24;
      } else {
        const lunge =
          animal.attackWindup > 0
            ? Math.sin((1 - Math.min(1, animal.attackWindup * 2.6)) * Math.PI)
            : 0;
        grpPosY = lunge * 0.12;
        grpRotX = -lunge * 0.14;
        headRotX = 0.26 - lunge * 0.16;
      }
      tailRotY = Math.sin(t * 9.0) * 0.3;
    } else if (st === 'taking_damage') {
      grpRotX = -0.14;
      headRotX = -0.22;
    } else if (st === 'detecting' || st === 'investigating') {
      headRotX = -0.16;
      headRotY = Math.sin(t * 1.9) * 0.2;
      tailRotX = -0.14;
    } else if (running) {
      const ph = animal.gaitPhase;
      grpPosY = Math.abs(Math.sin(ph)) * (cfg.isHopper ? 0.18 : 0.065);
      grpRotX = Math.sin(ph * 2) * (cfg.isHopper ? 0.18 : 0.055);
      headRotX = 0.14;
      tailRotY = Math.sin(ph) * 0.24;
    } else if (moving) {
      const ph = animal.gaitPhase;
      grpPosY = Math.abs(Math.sin(ph)) * 0.022;
      headRotX = Math.sin(ph) * 0.05;
    } else {
      // Gentle living breathing idle
      rootOffY = restRootY + Math.sin(t * 1.9) * (rig.height * 0.008);
      if (!isFar) headRotY = Math.sin(t * 0.65) * 0.13;
    }

    group.position.y = THREE.MathUtils.lerp(group.position.y, grpPosY, lerpK);
    group.rotation.x = THREE.MathUtils.lerp(group.rotation.x, grpRotX, lerpK);
    group.rotation.z = THREE.MathUtils.lerp(group.rotation.z, grpRotZ, lerpK);
    bones.root.position.y = THREE.MathUtils.lerp(bones.root.position.y, rootOffY, lerpK);

    bones.head.rotation.x = THREE.MathUtils.lerp(bones.head.rotation.x, headRotX, lerpK);
    bones.head.rotation.y = THREE.MathUtils.lerp(bones.head.rotation.y, headRotY, lerpK);
    if (!isFar) {
      bones.tail.rotation.y = THREE.MathUtils.lerp(bones.tail.rotation.y, tailRotY, lerpK);
      bones.tail.rotation.x = THREE.MathUtils.lerp(bones.tail.rotation.x, tailRotX, lerpK);
    }

    // Quadruped diagonal gait leg swing matched to detached lower-leg pivots (zero torso tearing!)
    const swing = moving
      ? running
        ? cfg.isHopper ? 0.16 : 0.28
        : cfg.isHopper ? 0.10 : 0.20
      : 0;
    const ph = animal.gaitPhase;

    let fl = 0, fr = 0, bl = 0, br = 0;
    if (st === 'dead') {
      fl = 0.14; fr = 0.10; bl = -0.14; br = -0.10;
    } else if (st === 'sleeping') {
      fl = -0.32; fr = -0.32; bl = 0.28; br = 0.28;
    } else if (st === 'attacking' && cfg.hasRearUp) {
      fl = -0.46 + Math.sin(t * 11) * 0.14;
      fr = -0.46 - Math.sin(t * 11) * 0.14;
      bl = 0.28;
      br = 0.28;
    } else if (moving) {
      if (cfg.isHopper) {
        const hop = Math.sin(ph);
        fl = -hop * swing;
        fr = -hop * swing;
        bl = hop * swing * 1.1;
        br = hop * swing * 1.1;
      } else {
        fl = Math.sin(ph) * swing;
        br = Math.sin(ph) * swing;
        fr = -Math.sin(ph) * swing;
        bl = -Math.sin(ph) * swing;
      }
    }

    bones.fl.rotation.x = THREE.MathUtils.lerp(bones.fl.rotation.x, fl, lerpK);
    bones.fr.rotation.x = THREE.MathUtils.lerp(bones.fr.rotation.x, fr, lerpK);
    bones.bl.rotation.x = THREE.MathUtils.lerp(bones.bl.rotation.x, bl, lerpK);
    bones.br.rotation.x = THREE.MathUtils.lerp(bones.br.rotation.x, br, lerpK);
  });

  return (
    <group ref={rootRef}>
      <primitive object={instance.group} />
    </group>
  );
}
