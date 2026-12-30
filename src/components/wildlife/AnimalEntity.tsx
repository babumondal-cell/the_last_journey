import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { ANIMAL_DEFINITIONS } from '../../data/wildlife/animalDefinitions';
import { playerRuntime } from '../../utils/playerState';
import type { AnimalRuntime } from '../../systems/wildlife/AnimalTypes';
import { SPECIES_PROPORTIONS, getSpeciesAssets } from './animalGeometry';

interface AnimalEntityProps {
  animal: AnimalRuntime;
}

// Hierarchical articulated 3D quadruped animated directly from AnimalRuntime inside useFrame (zero React re-renders!)
export function AnimalEntity({ animal }: AnimalEntityProps) {
  const def = ANIMAL_DEFINITIONS[animal.speciesId];
  const p = SPECIES_PROPORTIONS[animal.speciesId];
  const assets = useMemo(() => getSpeciesAssets(animal.speciesId), [animal.speciesId]);

  // Unique per-animal coat material ONLY during hit flash so normal state shares GPU material cleanly!
  const hitFlashMat = useMemo(() => {
    const m = assets.coatMat.clone();
    m.emissive = new THREE.Color('#c83b2b');
    m.emissiveIntensity = 0.0;
    return m;
  }, [assets.coatMat]);

  useEffect(() => () => hitFlashMat.dispose(), [hitFlashMat]);

  const rootRef = useRef<THREE.Group>(null);
  const bodyRef = useRef<THREE.Group>(null);
  const neckRef = useRef<THREE.Group>(null);
  const headRef = useRef<THREE.Group>(null);
  const jawRef = useRef<THREE.Group>(null);
  const tailRef = useRef<THREE.Group>(null);
  const flRef = useRef<THREE.Group>(null);
  const frRef = useRef<THREE.Group>(null);
  const blRef = useRef<THREE.Group>(null);
  const brRef = useRef<THREE.Group>(null);
  const flLowRef = useRef<THREE.Group>(null);
  const frLowRef = useRef<THREE.Group>(null);
  const blLowRef = useRef<THREE.Group>(null);
  const brLowRef = useRef<THREE.Group>(null);
  const earLRef = useRef<THREE.Mesh>(null);
  const earRRef = useRef<THREE.Mesh>(null);
  const meshBodyRef = useRef<THREE.Mesh>(null);

  const isSheep = animal.speciesId === 'sheep';
  const isFox = animal.speciesId === 'fox';
  const isWolf = animal.speciesId === 'wolf';
  const isLion = animal.speciesId === 'lion';
  const isTiger = animal.speciesId === 'tiger';
  const isBear = animal.speciesId === 'bear';
  const isCow = animal.speciesId === 'cow';
  const isDeer = animal.speciesId === 'deer';
  const isGoat = animal.speciesId === 'goat';
  const isRabbit = animal.speciesId === 'rabbit';

  useFrame((state, rawDelta) => {
    const root = rootRef.current;
    const body = bodyRef.current;
    if (!root || !body) return;

    const dt = Math.min(rawDelta, 0.05);
    const t = state.clock.elapsedTime + animal.homeX * 0.13;
    const dist = Math.hypot(animal.x - playerRuntime.x, animal.z - playerRuntime.z);

    // Distance LOD culling beyond draw distance (keeps FPS high!)
    root.visible = dist < 118;
    if (!root.visible) return;

    root.position.set(animal.x, animal.y, animal.z);
    root.rotation.y = animal.yaw;

    // Damage flash material swap (brief crimson hit feedback without mutating shared bundle material)
    if (meshBodyRef.current) {
      if (animal.damageFlashTimer > 0) {
        hitFlashMat.emissiveIntensity = Math.min(1.0, animal.damageFlashTimer * 4.5);
        meshBodyRef.current.material = hitFlashMat;
      } else if (meshBodyRef.current.material !== assets.coatMat) {
        meshBodyRef.current.material = assets.coatMat;
      }
    }

    const lerpK = 1 - Math.exp(-dt * 10);
    const isFar = dist > 55;
    const st = animal.state;
    const moving = animal.speed > 0.25 && st !== 'dead' && st !== 'sleeping';
    const running = animal.speed > def.walkSpeed * 1.35 || st === 'chasing' || st === 'fleeing' || st === 'running';

    // Target body posture
    let bodyY = p.torsoY;
    let bodyRotX = 0;
    let bodyRotZ = 0;
    let neckRotX = p.neckPitch;
    let headRotX = -p.neckPitch * 0.72;
    let jawRotX = 0;
    let tailWag = Math.sin(t * 2.4) * 0.22;
    let tailPitch = p.tailPitch;

    if (st === 'dead') {
      bodyY = p.torsoH * 0.42;
      bodyRotZ = Math.PI * 0.48; // Natural side topple onto terrain
      neckRotX = 0.22;
      headRotX = 0.1;
      tailWag = 0;
      tailPitch = -0.3;
    } else if (st === 'sleeping') {
      bodyY = p.torsoH * 0.46;
      bodyRotX = 0.04;
      neckRotX = 1.62;
      headRotX = -1.32;
      tailWag = 0;
    } else if (st === 'grazing' || st === 'drinking') {
      // Head lowered smoothly forward-downward to reach grass or riverbank (+X tips +Y forward/down!)
      neckRotX = 2.08 + Math.sin(t * 2.2) * 0.08;
      headRotX = -0.68 + Math.sin(t * 4.8) * 0.1;
      tailWag = Math.sin(t * 3.1) * 0.26;
    } else if (st === 'stalking') {
      // Low crouched ambush stance for lion/tiger/fox
      bodyY = p.torsoY - p.torsoH * 0.26;
      bodyRotX = 0.06;
      neckRotX = 1.38;
      headRotX = -1.24;
      tailPitch = -0.18;
      tailWag = Math.sin(t * 4.5) * 0.16;
    } else if (st === 'attacking') {
      if (isBear) {
        // Grizzly rears up roaring dramatically like the reference visual!
        bodyY = p.torsoY + 0.38;
        bodyRotX = -0.68;
        neckRotX = 0.72;
        headRotX = -0.22;
        jawRotX = 0.58;
      } else {
        const lunge = animal.attackWindup > 0 ? Math.sin((1 - Math.min(1, animal.attackWindup * 2.5)) * Math.PI) : 0;
        bodyY = p.torsoY + lunge * 0.16;
        bodyRotX = -lunge * 0.18;
        neckRotX = 1.24;
        headRotX = -1.1;
        jawRotX = 0.45;
      }
      tailWag = Math.sin(t * 9) * 0.35;
    } else if (st === 'taking_damage') {
      bodyRotX = -0.14;
      neckRotX = Math.max(0.18, p.neckPitch - 0.32);
      jawRotX = 0.32;
    } else if (st === 'detecting' || st === 'investigating') {
      neckRotX = Math.max(0.16, p.neckPitch - 0.24);
      headRotX = -neckRotX * 0.78;
      tailPitch = p.tailPitch + 0.15;
    } else if (running) {
      // Subtle bounding gallop pitch & rabbit hops
      const phase = animal.gaitPhase;
      bodyY = p.torsoY + Math.abs(Math.sin(phase)) * (isRabbit ? 0.24 : 0.09);
      bodyRotX = Math.sin(phase * 2) * (isRabbit ? 0.24 : 0.08);
      neckRotX = 1.12;
      headRotX = -0.95;
      tailPitch = p.tailPitch + 0.22;
      tailWag = Math.sin(phase) * 0.28;
    } else if (moving) {
      bodyY = p.torsoY + Math.abs(Math.sin(animal.gaitPhase)) * 0.03;
      bodyRotX = Math.sin(animal.gaitPhase * 2) * 0.025;
      neckRotX = p.neckPitch + Math.sin(animal.gaitPhase) * 0.06;
    } else {
      // Calm breathing idle
      bodyY = p.torsoY + Math.sin(t * 1.9) * 0.014;
      headRotX = -p.neckPitch * 0.72 + Math.sin(t * 1.1) * 0.04;
    }

    body.position.y = THREE.MathUtils.lerp(body.position.y, bodyY, lerpK);
    body.rotation.x = THREE.MathUtils.lerp(body.rotation.x, bodyRotX, lerpK);
    body.rotation.z = THREE.MathUtils.lerp(body.rotation.z, bodyRotZ, lerpK);

    if (neckRef.current) neckRef.current.rotation.x = THREE.MathUtils.lerp(neckRef.current.rotation.x, neckRotX, lerpK);
    if (headRef.current) {
      headRef.current.rotation.x = THREE.MathUtils.lerp(headRef.current.rotation.x, headRotX, lerpK);
      if (!isFar && st === 'idle') {
        headRef.current.rotation.y = Math.sin(t * 0.65) * 0.14;
      } else {
        headRef.current.rotation.y = THREE.MathUtils.lerp(headRef.current.rotation.y, 0, lerpK);
      }
    }
    if (jawRef.current) jawRef.current.rotation.x = THREE.MathUtils.lerp(jawRef.current.rotation.x, jawRotX, lerpK);
    if (tailRef.current && !isFar) {
      tailRef.current.rotation.y = tailWag;
      tailRef.current.rotation.x = THREE.MathUtils.lerp(tailRef.current.rotation.x, tailPitch, lerpK);
    }

    // Subtle ear twitch on nearby live animals
    if (!isFar && st !== 'dead' && st !== 'sleeping' && earLRef.current && earRRef.current) {
      const twitch = Math.sin(t * 2.1) > 0.94 ? 0.18 : 0;
      earLRef.current.rotation.z = 0.24 + twitch;
      earRRef.current.rotation.z = -0.24 - twitch * 0.5;
    }

    // Diagonal quadruped trot / gallop leg solver (or tucked legs while sleeping / splayed dead!)
    const swingAmp = moving ? (running ? 0.62 : 0.36) : 0;
    const ph = animal.gaitPhase;

    const legs: Array<[React.RefObject<THREE.Group | null>, React.RefObject<THREE.Group | null>, number, boolean]> = [
      [flRef, flLowRef, isRabbit ? ph : ph, true],
      [frRef, frLowRef, isRabbit ? ph : ph + Math.PI, true],
      [blRef, blLowRef, isRabbit ? ph + Math.PI : ph + Math.PI, false],
      [brRef, brLowRef, isRabbit ? ph + Math.PI : ph, false],
    ];

    for (const [upRef, lowRef, lp, isFront] of legs) {
      const up = upRef.current;
      const low = lowRef.current;
      if (!up || !low) continue;
      let upAng = 0;
      let kneeAng = 0;
      if (st === 'dead') {
        upAng = isFront ? 0.32 : -0.25;
        kneeAng = isFront ? 0.42 : -0.35;
      } else if (st === 'sleeping') {
        upAng = isFront ? -1.15 : 1.05;
        kneeAng = isFront ? 1.45 : -1.35;
      } else if (st === 'attacking' && isBear && isFront) {
        upAng = -1.25 + Math.sin(t * 10) * 0.25;
        kneeAng = 0.65;
      } else if (moving) {
        const s = Math.sin(lp);
        const lift = Math.max(0, Math.cos(lp));
        upAng = s * swingAmp;
        kneeAng = isFront ? lift * (running ? 0.72 : 0.36) : -lift * (running ? 0.52 : 0.24);
      }
      up.rotation.x = THREE.MathUtils.lerp(up.rotation.x, upAng, lerpK);
      low.rotation.x = THREE.MathUtils.lerp(low.rotation.x, kneeAng, lerpK);
    }
  });

  // Leg assembly helper
  const renderLeg = (
    key: string,
    x: number,
    z: number,
    upRef: React.RefObject<THREE.Group | null>,
    lowRef: React.RefObject<THREE.Group | null>,
    isFront: boolean
  ) => {
    const legMat = isSheep || isFox || isDeer ? assets.darkMat : assets.coatMat;
    const lowerMat = isFox || isDeer || isSheep || isGoat ? assets.darkMat : assets.coatMat;
    return (
      <group key={key} ref={upRef} position={[x, -p.torsoH * 0.22, z]}>
        <mesh geometry={assets.upperLegGeo} material={legMat} castShadow receiveShadow />
        <group ref={lowRef} position={[0, -p.legLenUpper, isFront ? 0 : -0.01]}>
          <mesh geometry={assets.lowerLegGeo} material={lowerMat} castShadow receiveShadow />
          <mesh
            geometry={assets.pawGeo}
            material={assets.hoofMat}
            position={[0, -p.legLenLower, p.hasHooves ? 0 : 0.03]}
            castShadow
          />
        </group>
      </group>
    );
  };

  return (
    <group ref={rootRef} scale={def.bodyScale}>
      <group ref={bodyRef} position={[0, p.torsoY, 0]}>
        {/* Sculpted lofted anatomical torso */}
        <mesh ref={meshBodyRef} geometry={assets.torsoGeo} material={assets.coatMat} castShadow receiveShadow />

        {/* Subtle shaggy wool ruff or wolf chest hackles or cow udder */}
        {(isWolf || isFox) && (
          <mesh position={[0, p.torsoH * 0.06, p.torsoLen * 0.44]} scale={[0.92, 0.96, 0.65]} material={assets.accentMat}>
            <sphereGeometry args={[p.torsoW * 0.48, 10, 8]} />
          </mesh>
        )}
        {isCow && (
          <mesh position={[0, -p.torsoH * 0.46, -p.torsoLen * 0.26]} material={assets.noseMat}>
            <sphereGeometry args={[0.14, 8, 6]} />
          </mesh>
        )}

        {/* Articulated Neck + Head + Snout + Roaring Jaw + Eyes + Ears + Horns/Antlers */}
        <group ref={neckRef} position={[0, p.torsoH * 0.24, p.torsoLen * 0.39]} rotation={[p.neckPitch, 0, 0]}>
          <mesh geometry={assets.neckGeo} material={isSheep ? assets.coatMat : assets.coatMat} castShadow />

          {/* Lion's majestic multi-tufted shaggy mane collar */}
          {isLion && assets.maneMat && (
            <group position={[0, p.neckLen * 0.85, 0.02]}>
              <mesh material={assets.maneMat} scale={[1.05, 1.15, 0.92]} castShadow>
                <sphereGeometry args={[p.headW * 1.15, 12, 10]} />
              </mesh>
              <mesh position={[0, -0.14, 0.06]} material={assets.maneMat} scale={[0.88, 1.1, 0.72]}>
                <sphereGeometry args={[p.headW * 0.85, 10, 8]} />
              </mesh>
            </group>
          )}

          <group ref={headRef} position={[0, p.neckLen * 0.96, 0.04]} rotation={[-p.neckPitch * 0.72, 0, 0]}>
            <mesh geometry={assets.craniumGeo} material={isSheep ? assets.darkMat : assets.coatMat} castShadow />
            <mesh
              geometry={assets.snoutGeo}
              material={isSheep || isFox ? assets.darkMat : isWolf || isLion ? assets.accentMat : assets.coatMat}
              position={[0, -p.headH * 0.14, p.headLen * 0.32]}
              castShadow
            />

            {/* Hinged lower jaw for roaring bears, barking wolves & snarling big cats */}
            {def.category === 'carnivore' && (
              <group ref={jawRef} position={[0, -p.headH * 0.22, p.headLen * 0.28]}>
                <mesh geometry={assets.jawGeo} material={assets.accentMat} />
              </group>
            )}

            {/* Glossy nose pad */}
            <mesh
              geometry={assets.noseGeo}
              material={assets.noseMat}
              position={[0, -p.headH * 0.1, p.headLen * 0.32 + p.snoutLen * 0.94]}
            />

            {/* Twin expressive amber/brown eyes */}
            {[-1, 1].map((side) => (
              <mesh
                key={side}
                geometry={assets.eyeGeo}
                material={assets.eyeMat}
                position={[side * p.headW * 0.42, p.headH * 0.12, p.headLen * 0.28]}
              />
            ))}

            {/* Ears */}
            <mesh
              ref={earLRef}
              geometry={assets.earGeo}
              material={isSheep || isFox || isDeer ? assets.darkMat : assets.coatMat}
              position={[p.earSpread, p.headH * 0.4, -p.headLen * 0.12]}
              rotation={[isRabbit ? -0.25 : 0.1, 0, 0.24]}
            />
            <mesh
              ref={earRRef}
              geometry={assets.earGeo}
              material={isSheep || isFox || isDeer ? assets.darkMat : assets.coatMat}
              position={[-p.earSpread, p.headH * 0.4, -p.headLen * 0.12]}
              rotation={[isRabbit ? -0.25 : 0.1, 0, -0.24]}
            />

            {/* Goat chin beard */}
            {isGoat && (
              <mesh position={[0, -p.headH * 0.56, p.headLen * 0.32 + p.snoutLen * 0.55]} rotation={[Math.PI, 0, 0]} material={assets.darkMat}>
                <coneGeometry args={[0.04, 0.14, 6]} />
              </mesh>
            )}

            {/* Branching antlers (stag) / curved horns (goat, cow) */}
            {assets.hornMat &&
              assets.extraGeos.map((hg, hi) => (
                <mesh key={hi} geometry={hg} material={assets.hornMat!} position={[0, p.headH * 0.32, -0.01]} castShadow />
              ))}
          </group>
        </group>

        {/* Sculpted species tail (white tip on fox, tuft on lion/cow, cotton tail on rabbit!) */}
        <group ref={tailRef} position={[0, p.torsoH * 0.16, -p.torsoLen * 0.48]} rotation={[p.tailPitch, 0, 0]}>
          <mesh
            geometry={assets.tailGeo}
            material={isRabbit ? assets.accentMat : isTiger ? assets.coatMat : isLion || isCow ? assets.coatMat : assets.coatMat}
            castShadow
          />
          {isFox && (
            <mesh position={[0, 0, -p.tailLen * 0.92]} material={assets.accentMat}>
              <sphereGeometry args={[p.tailR * 0.52, 7, 6]} />
            </mesh>
          )}
          {(isLion || isCow) && (
            <mesh position={[0, 0, -p.tailLen]} scale={[0.9, 0.9, 1.65]} material={assets.darkMat}>
              <sphereGeometry args={[p.tailR * 1.85, 7, 6]} />
            </mesh>
          )}
        </group>

        {/* Articulated 4-limb rig */}
        {renderLeg('fl', p.legX, p.legZFront, flRef, flLowRef, true)}
        {renderLeg('fr', -p.legX, p.legZFront, frRef, frLowRef, true)}
        {renderLeg('bl', p.legX, p.legZBack, blRef, blLowRef, false)}
        {renderLeg('br', -p.legX, p.legZBack, brRef, brLowRef, false)}
      </group>
    </group>
  );
}
