import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { FISHING_SPOTS, FISH_SPECIES, rollCatch, type FishingSpotDef } from '../../data/fishingData';
import { WATER_LEVEL, getRiverCenterZ, getTerrainHeight } from '../../data/worldLayout';
import { useGameStore } from '../../store/useGameStore';
import { audioManager } from '../../systems/AudioManager';
import { getTiledTextureSet } from '../../systems/TextureLibrary';
import { registerCircleCollider, removeCollidersByPrefix } from '../../utils/collisionWorld';
import {
  createDorsalFinGeometry,
  createFinTexture,
  createFishBodyGeometry,
  createFishTexture,
  createHempNetTexture,
  createPectoralFinGeometry,
  createSaggingNetBagGeometry,
  createTailFinGeometry,
  createWickerTexture,
} from '../../utils/fishingMeshes';
import { fishingRuntime, interactableRegistry, playerRuntime } from '../../utils/playerState';

// Lightweight callback bus so FishingHUD & MobileControls can invoke actions cleanly
export const fishingActions = {
  startRodCast: () => {},
  startNetAction: () => {},
  cancelFishing: () => {},
};

// Shared cached anatomical fish geometry & per-species textures (zero duplicate allocations!)
interface SharedFishAssets {
  bodyGeo: THREE.BufferGeometry;
  tailGeo: THREE.BufferGeometry;
  dorsalGeo: THREE.BufferGeometry;
  pectoralGeo: THREE.BufferGeometry;
  textures: Record<string, THREE.CanvasTexture>;
  finTex: THREE.CanvasTexture;
  finMat: THREE.MeshStandardMaterial;
}

function useSharedFishAssets(): SharedFishAssets {
  const assets = useMemo<SharedFishAssets>(() => {
    const bodyGeo = createFishBodyGeometry();
    const tailGeo = createTailFinGeometry();
    const dorsalGeo = createDorsalFinGeometry();
    const pectoralGeo = createPectoralFinGeometry();
    const textures: Record<string, THREE.CanvasTexture> = {};
    FISH_SPECIES.forEach((sp) => {
      textures[sp.id] = createFishTexture(sp.id);
    });
    const finTex = createFinTexture();
    const finMat = new THREE.MeshStandardMaterial({
      map: finTex,
      roughness: 0.44,
      metalness: 0.12,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
    });
    return { bodyGeo, tailGeo, dorsalGeo, pectoralGeo, textures, finTex, finMat };
  }, []);

  useEffect(() => {
    return () => {
      assets.bodyGeo.dispose();
      assets.tailGeo.dispose();
      assets.dorsalGeo.dispose();
      assets.pectoralGeo.dispose();
      Object.values(assets.textures).forEach((t) => t.dispose());
      assets.finTex.dispose();
      assets.finMat.dispose();
    };
  }, [assets]);

  return assets;
}

// Reusable 3D curved ashwood fishing rod + bending line + cork bobber + leaping sculpted fish + knotted landing net
function ActiveGearVisuals({ fishAssets }: { fishAssets: SharedFishAssets }) {
  const rodRef = useRef<THREE.Group>(null);
  const rodCurveMeshRef = useRef<THREE.Mesh>(null);
  const bobberRef = useRef<THREE.Group>(null);
  const rippleRef = useRef<THREE.Mesh>(null);
  const fishGroupRef = useRef<THREE.Group>(null);
  const fishBodyRef = useRef<THREE.Mesh>(null);
  const fishTailRef = useRef<THREE.Mesh>(null);
  const netGroupRef = useRef<THREE.Group>(null);

  const lineGeo = useMemo(() => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(20 * 3), 3));
    return geo;
  }, []);
  const lineObj = useMemo(
    () => new THREE.Line(lineGeo, new THREE.LineBasicMaterial({ color: '#e6dfd0', transparent: true, opacity: 0.82 })),
    [lineGeo]
  );

  // Smooth tapered ashwood fishing rod spline
  const rodStaticGeo = useMemo(() => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, 0.22, 0.9),
      new THREE.Vector3(0, 0.42, 1.8),
      new THREE.Vector3(0, 0.34, 2.55),
    ]);
    return new THREE.TubeGeometry(curve, 18, 0.013, 8, false);
  }, []);

  // Realistic teardrop bent-ashwood landing net hoop + sagging hand-knotted hemp pouch
  const landingNetGeo = useMemo(() => {
    const hoopCurve = new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(0, 0, 1.24),
        new THREE.Vector3(0.24, 0, 1.44),
        new THREE.Vector3(0.28, 0, 1.72),
        new THREE.Vector3(0.14, 0, 1.94),
        new THREE.Vector3(0, 0, 1.98),
        new THREE.Vector3(-0.14, 0, 1.94),
        new THREE.Vector3(-0.28, 0, 1.72),
        new THREE.Vector3(-0.24, 0, 1.44),
      ],
      true
    );
    const hoop = new THREE.TubeGeometry(hoopCurve, 28, 0.016, 8, true);
    const bag = createSaggingNetBagGeometry(0.28, 0.56, 20);
    // Elongate pouch smoothly along Z to match the teardrop bent-wood hoop
    bag.scale(0.98, 1.0, 1.32);
    const netTex = createHempNetTexture(3.5, 2.0);
    const netMat = new THREE.MeshStandardMaterial({
      map: netTex,
      alphaTest: 0.26,
      side: THREE.DoubleSide,
      roughness: 0.95,
      metalness: 0,
    });
    return { hoop, bag, netTex, netMat };
  }, []);

  const catchFishMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        map: fishAssets.textures.gilded_trout,
        roughness: 0.22,
        metalness: 0.24,
      }),
    [fishAssets]
  );

  useEffect(() => {
    return () => {
      lineGeo.dispose();
      (lineObj.material as THREE.Material).dispose();
      rodStaticGeo.dispose();
      landingNetGeo.hoop.dispose();
      landingNetGeo.bag.dispose();
      landingNetGeo.netTex.dispose();
      landingNetGeo.netMat.dispose();
      catchFishMat.dispose();
    };
  }, [lineGeo, lineObj, rodStaticGeo, landingNetGeo, catchFishMat]);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    const mode = fishingRuntime.mode;
    const showRod =
      mode === 'casting' || mode === 'waiting' || mode === 'bite' || mode === 'reeling' || mode === 'caught' || mode === 'missed';
    const showNet = mode === 'scooping';

    if (rodRef.current) {
      rodRef.current.visible = showRod;
      if (showRod) {
        const sy = Math.sin(playerRuntime.yaw);
        const cy = Math.cos(playerRuntime.yaw);
        const rx = cy * 0.28 + sy * 0.22;
        const rz = -sy * 0.28 + cy * 0.22;
        rodRef.current.position.set(playerRuntime.x + rx, playerRuntime.y + 1.05, playerRuntime.z + rz);
        rodRef.current.rotation.set(
          -0.25 + fishingRuntime.rodBend * 0.38 + (mode === 'casting' ? -0.45 : 0),
          playerRuntime.yaw,
          0
        );
      }
    }

    if (rodCurveMeshRef.current && showRod) {
      rodCurveMeshRef.current.scale.set(1, 1 + fishingRuntime.rodBend * 0.45, 1);
    }

    const showLine = mode === 'casting' || mode === 'waiting' || mode === 'bite' || mode === 'reeling';
    lineObj.visible = showLine;
    if (showLine && rodRef.current) {
      const tipWorld = new THREE.Vector3(0, 0.34 - fishingRuntime.rodBend * 0.25, 2.55);
      rodRef.current.localToWorld(tipWorld);
      const pos = lineGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < 20; i++) {
        const u = i / 19;
        const lx = THREE.MathUtils.lerp(tipWorld.x, fishingRuntime.bobberX, u);
        const lz = THREE.MathUtils.lerp(tipWorld.z, fishingRuntime.bobberZ, u);
        const sag = mode === 'reeling' ? 0 : Math.sin(u * Math.PI) * 0.26;
        const ly = THREE.MathUtils.lerp(tipWorld.y, fishingRuntime.bobberY, u) - sag;
        pos.setXYZ(i, lx, ly, lz);
      }
      pos.needsUpdate = true;
    }

    if (bobberRef.current) {
      bobberRef.current.visible = showLine;
      if (showLine) {
        bobberRef.current.position.set(fishingRuntime.bobberX, fishingRuntime.bobberY, fishingRuntime.bobberZ);
      }
    }

    if (rippleRef.current) {
      rippleRef.current.visible = mode === 'waiting' || mode === 'bite' || mode === 'reeling';
      if (rippleRef.current.visible) {
        const pulse = (t * (mode === 'bite' || mode === 'reeling' ? 2.6 : 0.9)) % 1;
        rippleRef.current.position.set(fishingRuntime.bobberX, WATER_LEVEL + 0.04, fishingRuntime.bobberZ);
        rippleRef.current.scale.setScalar(0.35 + pulse * (mode === 'bite' ? 1.9 : 1.05));
        const mat = rippleRef.current.material as THREE.MeshBasicMaterial;
        mat.opacity = (1 - pulse) * (mode === 'bite' ? 0.85 : 0.45);
        mat.color.set(mode === 'bite' ? '#ffe082' : '#d8ecee');
      }
    }

    // Realistic leaping sculpted fish with species texture & flapping forked tail!
    if (fishGroupRef.current) {
      const showFish = fishingRuntime.jumpFishY > WATER_LEVEL - 0.1;
      fishGroupRef.current.visible = showFish;
      if (showFish) {
        const tex = fishAssets.textures[fishingRuntime.jumpFishSpeciesId] ?? fishAssets.textures.gilded_trout;
        if (catchFishMat.map !== tex) {
          catchFishMat.map = tex;
          catchFishMat.needsUpdate = true;
        }
        fishGroupRef.current.position.set(fishingRuntime.bobberX, fishingRuntime.jumpFishY, fishingRuntime.bobberZ);
        fishGroupRef.current.rotation.set(Math.sin(t * 9) * 0.45, playerRuntime.yaw + Math.PI * 0.42, Math.sin(t * 14) * 0.25);
        fishGroupRef.current.scale.setScalar(fishingRuntime.jumpFishScale);
      }
    }
    if (fishTailRef.current && fishGroupRef.current?.visible) {
      fishTailRef.current.rotation.y = Math.sin(t * 28) * 0.55;
    }

    if (netGroupRef.current) {
      netGroupRef.current.visible = showNet;
      if (showNet) {
        const p = fishingRuntime.scoopProgress;
        const sy = Math.sin(playerRuntime.yaw);
        const cy = Math.cos(playerRuntime.yaw);
        netGroupRef.current.position.set(
          playerRuntime.x + sy * 0.32 + cy * 0.26,
          playerRuntime.y + 0.94,
          playerRuntime.z + cy * 0.32 - sy * 0.26
        );
        netGroupRef.current.rotation.set(
          0.32 + Math.sin(p * Math.PI) * 0.78,
          playerRuntime.yaw + Math.sin(p * Math.PI) * 0.38,
          0
        );
      }
    }
  });

  return (
    <group name="fishing-active-gear">
      {/* Tapered curved ashwood fishing rod with brass reel & wrapped cork grip */}
      <group ref={rodRef} visible={false}>
        <mesh ref={rodCurveMeshRef} geometry={rodStaticGeo} castShadow>
          <meshStandardMaterial color="#6e4f2f" roughness={0.76} />
        </mesh>
        <mesh position={[0, 0.02, 0.14]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.024, 0.022, 0.28, 12]} />
          <meshStandardMaterial color="#9e7a4c" roughness={0.92} />
        </mesh>
        <mesh position={[0, 0.04, 0.32]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.046, 0.046, 0.048, 14]} />
          <meshStandardMaterial color="#b08f50" metalness={0.78} roughness={0.34} />
        </mesh>
      </group>

      <primitive object={lineObj} />

      {/* Detailed carved cork bobber */}
      <group ref={bobberRef} visible={false}>
        <mesh position={[0, 0.045, 0]}>
          <sphereGeometry args={[0.062, 12, 10]} />
          <meshStandardMaterial color="#bd392c" roughness={0.46} />
        </mesh>
        <mesh position={[0, -0.015, 0]}>
          <sphereGeometry args={[0.056, 12, 10]} />
          <meshStandardMaterial color="#eee3c8" roughness={0.5} />
        </mesh>
        <mesh position={[0, 0.095, 0]}>
          <cylinderGeometry args={[0.008, 0.008, 0.08, 8]} />
          <meshStandardMaterial color="#3c2d1f" roughness={0.8} />
        </mesh>
      </group>

      <mesh ref={rippleRef} rotation={[-Math.PI / 2, 0, 0]} visible={false}>
        <ringGeometry args={[0.25, 0.34, 24]} />
        <meshBasicMaterial color="#d8ecee" transparent opacity={0.5} depthWrite={false} />
      </mesh>

      {/* Anatomically sculpted leaping caught fish with dorsal, pectoral & wagging forked tail fin! */}
      <group ref={fishGroupRef} visible={false}>
        <mesh ref={fishBodyRef} geometry={fishAssets.bodyGeo} material={catchFishMat} castShadow />
        <mesh ref={fishTailRef} geometry={fishAssets.tailGeo} material={fishAssets.finMat} position={[0, 0.01, -0.47]} />
        <mesh geometry={fishAssets.dorsalGeo} material={fishAssets.finMat} position={[0, 0.20, 0.0]} />
        <mesh geometry={fishAssets.pectoralGeo} material={fishAssets.finMat} position={[0.088, -0.02, 0.14]} rotation={[0.15, 0.42, -0.32]} />
        <mesh geometry={fishAssets.pectoralGeo} material={fishAssets.finMat} position={[-0.088, -0.02, 0.14]} rotation={[0.15, -0.42, 0.32]} />
      </group>

      {/* Realistic medieval landing net: ashwood shaft, leather grip, brass yoke ferrule, teardrop wood hoop, hand-knotted hemp pouch */}
      <group ref={netGroupRef} visible={false}>
        {/* Tapered ashwood handle */}
        <mesh position={[0, 0, 0.62]} rotation={[Math.PI / 2, 0, 0]} castShadow>
          <cylinderGeometry args={[0.02, 0.027, 1.24, 12]} />
          <meshStandardMaterial color="#6e4f2f" roughness={0.8} />
        </mesh>
        {/* Wrapped dark leather hand grip */}
        <mesh position={[0, 0, 0.16]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.029, 0.029, 0.28, 12]} />
          <meshStandardMaterial color="#3c2618" roughness={0.9} />
        </mesh>
        {/* Brass butt cap & yoke ferrule */}
        <mesh position={[0, 0, 0.02]}>
          <sphereGeometry args={[0.03, 10, 8]} />
          <meshStandardMaterial color="#b08e4e" metalness={0.78} roughness={0.38} />
        </mesh>
        <mesh position={[0, 0, 1.23]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.032, 0.024, 0.09, 12]} />
          <meshStandardMaterial color="#a8874a" metalness={0.76} roughness={0.38} />
        </mesh>
        {/* Smooth teardrop bent-ashwood hoop */}
        <mesh geometry={landingNetGeo.hoop} castShadow>
          <meshStandardMaterial color="#593f26" roughness={0.82} />
        </mesh>
        {/* Curved sagging hand-knotted diamond hemp net pouch (NO wireframe!) */}
        <mesh position={[0, 0, 1.61]} geometry={landingNetGeo.bag} material={landingNetGeo.netMat} />
      </group>
    </group>
  );
}

// Stationary floating woven hemp trap net deployed at a fishing spot with cork floats, lashings, tether rope & live trapped fish!
function DeployedTrapNet({
  x,
  z,
  postX,
  postY,
  postZ,
  ready,
  fishAssets,
}: {
  x: number;
  z: number;
  postX: number;
  postY: number;
  postZ: number;
  ready: boolean;
  fishAssets: SharedFishAssets;
}) {
  const ref = useRef<THREE.Group>(null);
  const ringRef = useRef<THREE.Mesh>(null);
  const trappedFishRef = useRef<THREE.Group>(null);

  const netAssets = useMemo(() => {
    const bag = createSaggingNetBagGeometry(0.76, 0.88, 24);
    const tex = createHempNetTexture(4.5, 2.2);
    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      alphaTest: 0.26,
      side: THREE.DoubleSide,
      roughness: 0.96,
      metalness: 0,
    });
    const dx = postX - x;
    const dz = postZ - z;
    const dist = Math.max(0.01, Math.hypot(dx, dz));
    const ux = dx / dist;
    const uz = dz / dist;
    const tetherCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(ux * 0.78, 0.04, uz * 0.78),
      new THREE.Vector3(dx * 0.48, -0.04, dz * 0.48),
      new THREE.Vector3(dx, Math.max(0.18, postY + 0.78 - WATER_LEVEL), dz),
    ]);
    const tether = new THREE.TubeGeometry(tetherCurve, 14, 0.024, 7, false);
    const fishMat = new THREE.MeshStandardMaterial({
      map: fishAssets.textures.gilded_trout,
      roughness: 0.25,
      metalness: 0.2,
    });
    return { bag, tex, mat, tether, fishMat, tieX: ux * 0.78, tieZ: uz * 0.78 };
  }, [x, z, postX, postY, postZ, fishAssets]);

  useEffect(() => {
    return () => {
      netAssets.bag.dispose();
      netAssets.tex.dispose();
      netAssets.mat.dispose();
      netAssets.tether.dispose();
      netAssets.fishMat.dispose();
    };
  }, [netAssets]);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    if (ref.current) {
      ref.current.position.y =
        Math.sin(t * (ready ? 4.8 : 1.7) + x) * (ready ? 0.075 : 0.028);
      ref.current.rotation.z = Math.sin(t * (ready ? 4.1 : 1.2) + z) * (ready ? 0.065 : 0.025);
    }
    if (ringRef.current) {
      ringRef.current.visible = ready;
      if (ready) {
        const p = (t * 1.4) % 1;
        ringRef.current.scale.setScalar(0.85 + p * 1.3);
        (ringRef.current.material as THREE.MeshBasicMaterial).opacity = (1 - p) * 0.72;
      }
    }
    if (trappedFishRef.current) {
      trappedFishRef.current.visible = ready;
      if (ready) {
        trappedFishRef.current.children.forEach((f, i) => {
          const a = t * (2.2 + i * 0.7) + i * 3.1;
          f.position.set(Math.cos(a) * 0.34, -0.22 + Math.sin(t * 5 + i) * 0.08, Math.sin(a) * 0.34);
          f.rotation.y = -a + Math.PI / 2;
        });
      }
    }
  });

  return (
    <group position={[x, WATER_LEVEL, z]}>
      {/* Braided hemp rope tether line tying the floating net to the oak shore post */}
      <mesh geometry={netAssets.tether}>
        <meshStandardMaterial color="#8d7850" roughness={0.96} />
      </mesh>

      <group ref={ref}>
        {/* Smooth lashed bent-wood mouth hoop + tether knot wrap */}
        <mesh rotation={[Math.PI / 2, 0, 0]} castShadow>
          <torusGeometry args={[0.78, 0.048, 12, 28]} />
          <meshStandardMaterial color="#684c2e" roughness={0.86} />
        </mesh>
        <mesh position={[netAssets.tieX, 0.02, netAssets.tieZ]}>
          <sphereGeometry args={[0.062, 10, 8]} />
          <meshStandardMaterial color="#a08a60" roughness={0.95} />
        </mesh>

        {/* Soft sagging hand-knotted diamond hemp net bag (NO wireframe!) */}
        <mesh geometry={netAssets.bag} material={netAssets.mat} />

        {/* Carved cylindrical cork & painted wooden bobber floats with rope lashings */}
        {[0, Math.PI / 3, (2 * Math.PI) / 3, Math.PI, (4 * Math.PI) / 3, (5 * Math.PI) / 3].map((a, i) => (
          <group key={i} position={[Math.cos(a) * 0.78, 0.045, Math.sin(a) * 0.78]} rotation={[0, -a, Math.PI / 2]}>
            <mesh>
              <cylinderGeometry args={[0.068, 0.068, 0.16, 12]} />
              <meshStandardMaterial
                color={ready ? (i % 2 === 0 ? '#d8b454' : '#9c6e44') : i % 2 === 0 ? '#a84434' : '#a68256'}
                roughness={0.78}
              />
            </mesh>
            <mesh position={[0, 0, 0]} rotation={[0, 0, 0]}>
              <torusGeometry args={[0.07, 0.012, 6, 12]} />
              <meshStandardMaterial color="#cbb68c" roughness={0.95} />
            </mesh>
          </group>
        ))}

        {/* Visible swimming fish shimmering inside when catch is ready! */}
        <group ref={trappedFishRef} visible={false}>
          {[0, 1].map((i) => (
            <group key={i} scale={0.56 + i * 0.14}>
              <mesh geometry={fishAssets.bodyGeo} material={netAssets.fishMat} />
              <mesh geometry={fishAssets.tailGeo} material={fishAssets.finMat} position={[0, 0.01, -0.47]} />
              <mesh geometry={fishAssets.dorsalGeo} material={fishAssets.finMat} position={[0, 0.20, 0.0]} />
            </group>
          ))}
        </group>
      </group>

      <mesh ref={ringRef} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.05, 0]} visible={false}>
        <ringGeometry args={[0.68, 0.82, 24]} />
        <meshBasicMaterial color="#ffe082" transparent opacity={0.6} depthWrite={false} />
      </mesh>
    </group>
  );
}

// Natural swimming school of sculpted 3D river fish gliding organically beneath the surface!
function SwimmingFishSchool({
  x,
  z,
  fishAssets,
  speciesId = 'silver_dace',
}: {
  x: number;
  z: number;
  fishAssets: SharedFishAssets;
  speciesId?: string;
}) {
  const grpRef = useRef<THREE.Group>(null);
  const tailRefs = useRef<Array<THREE.Mesh | null>>([]);
  const mat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        map: fishAssets.textures[speciesId] ?? fishAssets.textures.silver_dace,
        roughness: 0.28,
        metalness: 0.22,
        transparent: true,
        opacity: 0.84,
      }),
    [fishAssets, speciesId]
  );

  useEffect(() => () => mat.dispose(), [mat]);

  useFrame((state) => {
    if (!grpRef.current) return;
    const t = state.clock.elapsedTime;
    grpRef.current.children.forEach((child, i) => {
      // Natural figure-8 / curved river drift instead of stiff uniform circles!
      const speed = 0.38 + i * 0.09;
      const p = t * speed + i * 2.1;
      const fx = Math.sin(p) * (1.55 + i * 0.38);
      const fz = Math.sin(p * 2.0) * (0.68 + i * 0.16);
      const dx = Math.cos(p) * speed * (1.55 + i * 0.38);
      const dz = Math.cos(p * 2.0) * 2.0 * speed * (0.68 + i * 0.16);
      child.position.set(fx, -0.14 + Math.sin(t * 1.9 + i * 1.4) * 0.045, fz);
      child.rotation.y = Math.atan2(dx, dz);
      const tail = tailRefs.current[i];
      if (tail) tail.rotation.y = Math.sin(t * (7.5 + i * 1.5) + i) * 0.38;
    });
  });

  return (
    <group ref={grpRef} position={[x, WATER_LEVEL, z]}>
      {[0, 1, 2].map((i) => (
        <group key={i} scale={0.44 + (i % 2) * 0.16}>
          <mesh geometry={fishAssets.bodyGeo} material={mat} />
          <mesh
            ref={(el) => {
              tailRefs.current[i] = el;
            }}
            geometry={fishAssets.tailGeo}
            material={fishAssets.finMat}
            position={[0, 0.01, -0.47]}
          />
          <mesh geometry={fishAssets.dorsalGeo} material={fishAssets.finMat} position={[0, 0.20, 0.0]} />
          <mesh geometry={fishAssets.pectoralGeo} material={fishAssets.finMat} position={[0.088, -0.02, 0.14]} rotation={[0.15, 0.42, -0.32]} />
          <mesh geometry={fishAssets.pectoralGeo} material={fishAssets.finMat} position={[-0.088, -0.02, 0.14]} rotation={[0.15, -0.42, 0.32]} />
        </group>
      ))}
    </group>
  );
}

export function FishingSystem() {
  const activeNets = useGameStore((s) => s.activeNets);
  const fishingGear = useGameStore((s) => s.fishingGear);
  const [netReadyVersion, setNetReadyVersion] = useState(0);
  const oakTex = useMemo(() => getTiledTextureSet('oak_planks', 1, 1), []);
  const wickerTex = useMemo(() => createWickerTexture(), []);
  const fishAssets = useSharedFishAssets();

  useEffect(() => () => wickerTex.dispose(), [wickerTex]);

  const timerRef = useRef({
    phaseStart: 0,
    biteDelay: 3.0,
    biteWindow: 2.8,
    reelProgress: 0.28,
    jumpTimer: 0,
    lastNearCheck: 0,
    bonusSpot: false,
    netReadyMap: {} as Record<string, boolean>,
  });

  // Helper: cast rod into nearest river water ahead of Elias
  const beginRodCast = (spot?: FishingSpotDef) => {
    if (playerRuntime.inInterior || playerRuntime.waterState === 'deep' || playerRuntime.waterState === 'underwater') {
      useGameStore.getState().pushToast('Cannot Cast Here', 'Stand on a riverbank or wade in shallow water to cast.');
      return;
    }
    const rz = getRiverCenterZ(playerRuntime.x);
    if (!spot && Math.abs(playerRuntime.z - rz) > 12.5) {
      useGameStore.getState().pushToast('Too Far from River', 'Walk toward a riverbank fishing post or shallow water.');
      return;
    }
    const targetX = spot ? spot.waterX : playerRuntime.x + (Math.random() - 0.5) * 1.4;
    const targetZ = spot ? spot.waterZ : rz + (playerRuntime.z > rz ? 1.8 : -1.8);
    playerRuntime.yaw = Math.atan2(targetX - playerRuntime.x, targetZ - playerRuntime.z);
    playerRuntime.isSitting = false;
    useGameStore.getState().setSittingAtFire(false);
    useGameStore.getState().setFishingGear('rod');

    fishingRuntime.active = true;
    fishingRuntime.mode = 'casting';
    fishingRuntime.gear = 'rod';
    fishingRuntime.castTargetX = targetX;
    fishingRuntime.castTargetZ = targetZ;
    fishingRuntime.bobberX = playerRuntime.x;
    fishingRuntime.bobberY = playerRuntime.y + 1.2;
    fishingRuntime.bobberZ = playerRuntime.z;
    fishingRuntime.rodBend = 0;
    fishingRuntime.reelHeld = false;
    fishingRuntime.strikePressed = false;
    fishingRuntime.cancelPressed = false;
    timerRef.current.phaseStart = performance.now() / 1000;
    timerRef.current.biteDelay = 2.1 + Math.random() * 2.5;
    timerRef.current.bonusSpot = Boolean(spot?.bonusRarity);

    audioManager.playSfx('door', 0.45);
    useGameStore.getState().setFishingHUD({
      fishingPhase: 'casting',
      fishingProgress: 0,
      fishingMessage: 'Casting line...',
      lastCaughtFish: null,
    });
  };

  // Helper: either deploy/collect a trap net at a fishing post OR do a quick shallow-water hand scoop!
  const beginNetAction = (spot?: FishingSpotDef) => {
    if (playerRuntime.inInterior || playerRuntime.waterState === 'deep' || playerRuntime.waterState === 'underwater') {
      useGameStore.getState().pushToast('Cannot Use Net Here', 'Head to a riverbank fishing post or shallow river water.');
      return;
    }
    const st = useGameStore.getState();
    const targetSpot =
      spot ??
      FISHING_SPOTS.find((sp) => Math.hypot(playerRuntime.x - sp.x, playerRuntime.z - sp.z) < 4.5);

    if (targetSpot) {
      const existing = st.activeNets.find((n) => n.spotId === targetSpot.id);
      if (existing) {
        if (Date.now() >= existing.readyAt) {
          audioManager.playSfx('splash', 0.85);
          audioManager.playSfx('chime', 0.65);
          const count = Math.random() < 0.45 ? 2 : 1;
          for (let i = 0; i < count; i++) {
            const c = rollCatch('net_trap', targetSpot.bonusRarity);
            st.recordFishCatch(c.species.id, c.species.name, c.weightKg, c.species.rarity, c.species.description, 'net');
          }
          st.removeRiverNet(targetSpot.id);
          fishingRuntime.celebrateUntil = performance.now() / 1000 + 2.4;
        } else {
          const secs = Math.max(1, Math.ceil((existing.readyAt - Date.now()) / 1000));
          st.pushToast('Net Still Soaking', `Check back in ~${secs}s for the river net catch.`);
        }
        return;
      }
      audioManager.playSfx('splash', 0.72);
      st.setFishingGear('net');
      st.deployRiverNet({
        id: `net_${targetSpot.id}`,
        spotId: targetSpot.id,
        x: targetSpot.waterX,
        z: targetSpot.waterZ,
        deployedAt: Date.now(),
        readyAt: Date.now() + 6000,
      });
      return;
    }

    const rz = getRiverCenterZ(playerRuntime.x);
    if (Math.abs(playerRuntime.z - rz) > 10.5) {
      st.pushToast('Too Far from River', 'Walk into shallow river water or near a fishing post to scoop fish.');
      return;
    }
    st.setFishingGear('net');
    fishingRuntime.active = true;
    fishingRuntime.mode = 'scooping';
    fishingRuntime.gear = 'net';
    fishingRuntime.scoopProgress = 0;
    timerRef.current.phaseStart = performance.now() / 1000;
    audioManager.playSfx('splash', 0.7);
    st.setFishingHUD({
      fishingPhase: 'scooping',
      fishingProgress: 0,
      fishingMessage: 'Sweeping river net...',
    });
  };

  const cancelFishing = () => {
    fishingRuntime.active = false;
    fishingRuntime.mode = 'idle';
    fishingRuntime.reelHeld = false;
    fishingRuntime.rodBend = 0;
    fishingRuntime.jumpFishY = -10;
    useGameStore.getState().setFishingHUD({
      fishingPhase: 'idle',
      fishingProgress: 0,
      fishingMessage: '',
    });
  };

  useEffect(() => {
    fishingActions.startRodCast = () => {
      const sp = FISHING_SPOTS.find((s) => Math.hypot(playerRuntime.x - s.x, playerRuntime.z - s.z) < 4.5);
      beginRodCast(sp);
    };
    fishingActions.startNetAction = () => beginNetAction();
    fishingActions.cancelFishing = cancelFishing;

    removeCollidersByPrefix('fish_');
    FISHING_SPOTS.forEach((sp) => {
      const postX = sp.x + 1.1;
      const postZ = sp.z;
      const postY = getTerrainHeight(postX, postZ);
      registerCircleCollider(`fish_post_${sp.id}`, postX, postZ, 0.34, postY - 1, postY + 3, null, 'prop');
      const netHere = activeNets.find((n) => n.spotId === sp.id);
      const ready = Boolean(netHere && Date.now() >= netHere.readyAt);
      const label =
        fishingGear === 'net'
          ? ready
            ? `Haul In River Net (${sp.name})`
            : netHere
            ? `River Net Soaking (${sp.name})`
            : `Set Woven River Net (${sp.name})`
          : `Cast Fishing Rod (${sp.name})`;
      interactableRegistry.set(`fish_spot_${sp.id}`, {
        id: `fish_spot_${sp.id}`,
        label,
        hint: 'E',
        x: sp.x,
        y: sp.y,
        z: sp.z,
        radius: 4.2,
        outdoorOnly: true,
        onInteract: () => {
          if (fishingGear === 'net' || ready) beginNetAction(sp);
          else beginRodCast(sp);
        },
      });
    });

    return () => {
      removeCollidersByPrefix('fish_');
      FISHING_SPOTS.forEach((sp) => interactableRegistry.delete(`fish_spot_${sp.id}`));
    };
  }, [activeNets, fishingGear, netReadyVersion]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const s = useGameStore.getState();
      if (s.phase !== 'playing' || s.activeDocumentId || s.activeDialogueId || s.showSettings || s.showMap || s.showInventory) return;
      if (e.code === 'KeyF' && fishingRuntime.mode === 'idle') {
        fishingActions.startRodCast();
      } else if (e.code === 'KeyN' && fishingRuntime.mode === 'idle') {
        fishingActions.startNetAction();
      } else if (e.code === 'Space' && fishingRuntime.active) {
        e.preventDefault();
        if (fishingRuntime.mode === 'bite') fishingRuntime.strikePressed = true;
        fishingRuntime.reelHeld = true;
      } else if (e.code === 'Escape' && fishingRuntime.active) {
        cancelFishing();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') fishingRuntime.reelHeld = false;
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, []);

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const now = performance.now() / 1000;
    const tm = timerRef.current;

    if (now - tm.lastNearCheck > 0.25) {
      tm.lastNearCheck = now;
      if (!playerRuntime.inInterior) {
        const sp = FISHING_SPOTS.find((s) => Math.hypot(playerRuntime.x - s.x, playerRuntime.z - s.z) < 4.5);
        const rz = getRiverCenterZ(playerRuntime.x);
        const nearRiver = Math.abs(playerRuntime.z - rz) < 10.5;
        const st = useGameStore.getState();
        const nextNearId = sp ? sp.id : nearRiver ? 'river_bank' : null;
        if (st.nearFishSpotId !== nextNearId) st.setFishingHUD({ nearFishSpotId: nextNearId });

        let newlyReady = false;
        st.activeNets.forEach((n) => {
          const isReady = Date.now() >= n.readyAt;
          if (isReady && !tm.netReadyMap[n.spotId]) {
            tm.netReadyMap[n.spotId] = true;
            newlyReady = true;
            audioManager.playSfx('chime', 0.45);
            st.pushToast('River Net Ready!', 'Return to the bobbing net to haul in your catch.');
          } else if (!isReady) {
            tm.netReadyMap[n.spotId] = false;
          }
        });
        if (newlyReady) setNetReadyVersion((v) => v + 1);
      }
    }

    if (tm.jumpTimer > 0) {
      tm.jumpTimer -= dt;
      const p = 1 - Math.max(0, tm.jumpTimer) / 0.85;
      fishingRuntime.jumpFishY = WATER_LEVEL + Math.sin(p * Math.PI) * 1.45 - 0.1;
      if (tm.jumpTimer <= 0) fishingRuntime.jumpFishY = -10;
    }

    if (!fishingRuntime.active) return;

    const elapsed = now - tm.phaseStart;

    if (fishingRuntime.cancelPressed) {
      fishingRuntime.cancelPressed = false;
      cancelFishing();
      return;
    }

    if (fishingRuntime.mode === 'casting') {
      const p = Math.min(1, elapsed / 0.55);
      fishingRuntime.bobberX = THREE.MathUtils.lerp(playerRuntime.x, fishingRuntime.castTargetX, p);
      fishingRuntime.bobberZ = THREE.MathUtils.lerp(playerRuntime.z, fishingRuntime.castTargetZ, p);
      fishingRuntime.bobberY =
        THREE.MathUtils.lerp(playerRuntime.y + 1.15, WATER_LEVEL + 0.02, p) + Math.sin(p * Math.PI) * 1.35;
      if (p >= 1) {
        fishingRuntime.mode = 'waiting';
        tm.phaseStart = now;
        audioManager.playSfx('splash', 0.58);
        useGameStore.getState().setFishingHUD({
          fishingPhase: 'waiting',
          fishingMessage: 'Waiting for a bite...',
        });
      }
    } else if (fishingRuntime.mode === 'waiting') {
      fishingRuntime.bobberY = WATER_LEVEL + Math.sin(now * 2.8) * 0.028;
      fishingRuntime.rodBend = THREE.MathUtils.lerp(fishingRuntime.rodBend, 0.08, dt * 6);
      if (elapsed >= tm.biteDelay) {
        fishingRuntime.mode = 'bite';
        tm.phaseStart = now;
        audioManager.playSfx('splash', 0.82);
        audioManager.playSfx('chime', 0.55);
        useGameStore.getState().setFishingHUD({
          fishingPhase: 'bite',
          fishingMessage: 'STRIKE! Press Space / Reel!',
        });
      }
    } else if (fishingRuntime.mode === 'bite') {
      fishingRuntime.bobberY = WATER_LEVEL - 0.18 + Math.sin(now * 24) * 0.06;
      fishingRuntime.rodBend = THREE.MathUtils.lerp(fishingRuntime.rodBend, 0.45, dt * 10);
      if (fishingRuntime.strikePressed || fishingRuntime.reelHeld) {
        fishingRuntime.strikePressed = false;
        fishingRuntime.mode = 'reeling';
        tm.phaseStart = now;
        tm.reelProgress = 0.3;
        audioManager.playSfx('splash', 0.75);
        useGameStore.getState().setFishingHUD({
          fishingPhase: 'reeling',
          fishingProgress: tm.reelProgress,
          fishingMessage: 'Hold Space / Reel to land the fish!',
        });
      } else if (elapsed >= tm.biteWindow) {
        fishingRuntime.mode = 'missed';
        tm.phaseStart = now;
        useGameStore.getState().setFishingHUD({
          fishingPhase: 'missed',
          fishingMessage: 'The fish slipped away...',
        });
      }
    } else if (fishingRuntime.mode === 'reeling') {
      const pull = fishingRuntime.reelHeld;
      tm.reelProgress += (pull ? 0.54 : -0.22) * dt;
      tm.reelProgress = THREE.MathUtils.clamp(tm.reelProgress, 0, 1);
      fishingRuntime.rodBend = THREE.MathUtils.lerp(fishingRuntime.rodBend, pull ? 0.85 : 0.32, dt * 8);
      fishingRuntime.bobberY = WATER_LEVEL - 0.05 + Math.sin(now * 18) * 0.06;
      fishingRuntime.bobberX = THREE.MathUtils.lerp(fishingRuntime.bobberX, playerRuntime.x, dt * (pull ? 0.5 : 0.05));
      fishingRuntime.bobberZ = THREE.MathUtils.lerp(fishingRuntime.bobberZ, playerRuntime.z, dt * (pull ? 0.5 : 0.05));
      useGameStore.getState().setFishingHUD({ fishingProgress: tm.reelProgress });

      if (tm.reelProgress >= 1) {
        const c = rollCatch('rod', tm.bonusSpot);
        fishingRuntime.jumpFishColor = c.species.color;
        fishingRuntime.jumpFishSpeciesId = c.species.id;
        fishingRuntime.jumpFishScale = THREE.MathUtils.clamp(0.55 + c.weightKg * 0.14, 0.58, 1.35);
        tm.jumpTimer = 0.85;
        fishingRuntime.celebrateUntil = now + 2.6;
        fishingRuntime.mode = 'caught';
        tm.phaseStart = now;
        audioManager.playSfx('splash', 0.8);
        audioManager.playSfx('chime', 0.85);
        useGameStore.getState().recordFishCatch(c.species.id, c.species.name, c.weightKg, c.species.rarity, c.species.description, 'rod');
        useGameStore.getState().setFishingHUD({
          fishingPhase: 'caught',
          fishingProgress: 1,
          fishingMessage: `Caught ${c.species.name} (${c.weightKg.toFixed(2)} kg)!`,
        });
      } else if (tm.reelProgress <= 0) {
        fishingRuntime.mode = 'missed';
        tm.phaseStart = now;
        useGameStore.getState().setFishingHUD({
          fishingPhase: 'missed',
          fishingMessage: 'Line went slack — try again!',
        });
      }
    } else if (fishingRuntime.mode === 'scooping') {
      const p = Math.min(1, elapsed / 0.85);
      fishingRuntime.scoopProgress = p;
      if (p >= 1) {
        const c = rollCatch('net_scoop', false);
        fishingRuntime.jumpFishColor = c.species.color;
        fishingRuntime.jumpFishSpeciesId = c.species.id;
        fishingRuntime.jumpFishScale = THREE.MathUtils.clamp(0.48 + c.weightKg * 0.12, 0.48, 0.92);
        fishingRuntime.bobberX = playerRuntime.x + Math.sin(playerRuntime.yaw) * 1.4;
        fishingRuntime.bobberZ = playerRuntime.z + Math.cos(playerRuntime.yaw) * 1.4;
        tm.jumpTimer = 0.72;
        fishingRuntime.celebrateUntil = now + 2.2;
        audioManager.playSfx('chime', 0.65);
        useGameStore.getState().recordFishCatch(c.species.id, c.species.name, c.weightKg, c.species.rarity, c.species.description, 'net');
        fishingRuntime.mode = 'caught';
        tm.phaseStart = now;
        useGameStore.getState().setFishingHUD({
          fishingPhase: 'caught',
          fishingProgress: 1,
          fishingMessage: `Scooped ${c.species.name} (${c.weightKg.toFixed(2)} kg)!`,
        });
      }
    } else if (fishingRuntime.mode === 'caught' || fishingRuntime.mode === 'missed') {
      fishingRuntime.rodBend = THREE.MathUtils.lerp(fishingRuntime.rodBend, 0, dt * 6);
      if (elapsed >= 1.8) cancelFishing();
    }
  });

  const schoolSpeciesBySpot: Record<string, string> = {
    bridge_pool_east: 'gilded_trout',
    ravenbrook_bend: 'ravenbrook_perch',
    west_meadow_bank: 'silver_dace',
    waterfall_plunge: 'old_valley_pike',
  };

  return (
    <group name="river-fishing-system">
      {FISHING_SPOTS.map((sp) => {
        const net = activeNets.find((n) => n.spotId === sp.id);
        const ready = Boolean(net && Date.now() >= net.readyAt);
        const rz = getRiverCenterZ(sp.x);
        const inlandSign = sp.z > rz ? 1 : -1;
        const postX = sp.x + 1.1;
        const postZ = sp.z;
        const postY = getTerrainHeight(postX, postZ);
        const basketX = postX + 0.48;
        const basketZ = postZ + inlandSign * 0.38;
        const basketY = getTerrainHeight(basketX, basketZ) - 0.035;
        return (
          <group key={sp.id}>
            {/* Rounded weathered oak mooring post seated deeply into the dry bank */}
            <group position={[postX, postY, postZ]}>
              <mesh position={[0, 0.42, 0]} castShadow receiveShadow>
                <cylinderGeometry args={[0.1, 0.128, 1.55, 14]} />
                <meshStandardMaterial map={oakTex.map} roughness={0.94} color="#58432d" />
              </mesh>
              <mesh position={[0, 1.19, 0]} scale={[1, 0.5, 1]}>
                <sphereGeometry args={[0.1, 12, 8]} />
                <meshStandardMaterial map={oakTex.map} roughness={0.94} color="#58432d" />
              </mesh>
              {/* Multi-turn coiled hemp mooring rope */}
              {[0.74, 0.81, 0.88].map((ry, ri) => (
                <mesh key={ri} position={[0, ry, 0]} rotation={[Math.PI / 2, 0, 0]}>
                  <torusGeometry args={[0.128, 0.022, 8, 18]} />
                  <meshStandardMaterial color="#a8946c" roughness={0.95} />
                </mesh>
              ))}
            </group>

            {/* Hollow textured woven wicker catch basket seated on exact inland terrain height */}
            <group position={[basketX, basketY, basketZ]}>
              <mesh position={[0, 0.22, 0]} castShadow receiveShadow>
                <cylinderGeometry args={[0.25, 0.18, 0.44, 18, 1, true]} />
                <meshStandardMaterial map={wickerTex} roughness={0.94} side={THREE.DoubleSide} />
              </mesh>
              <mesh position={[0, 0.04, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                <circleGeometry args={[0.175, 16]} />
                <meshStandardMaterial color="#3c2d1b" roughness={0.98} />
              </mesh>
              <mesh position={[0, 0.44, 0]} rotation={[Math.PI / 2, 0, 0]}>
                <torusGeometry args={[0.245, 0.026, 8, 20]} />
                <meshStandardMaterial color="#7d6038" roughness={0.92} />
              </mesh>
            </group>

            <SwimmingFishSchool
              x={sp.waterX}
              z={sp.waterZ}
              fishAssets={fishAssets}
              speciesId={schoolSpeciesBySpot[sp.id] ?? 'silver_dace'}
            />
            {net && (
              <DeployedTrapNet
                x={net.x}
                z={net.z}
                postX={postX}
                postY={postY}
                postZ={postZ}
                ready={ready}
                fishAssets={fishAssets}
              />
            )}
          </group>
        );
      })}

      <ActiveGearVisuals fishAssets={fishAssets} />
    </group>
  );
}
