import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { playerRuntime } from '../../utils/playerState';

// Global registry of outdoor emissive light emitters (lanterns, torches, campfires, runes).
// Instead of evaluating 18+ expensive pointLights per pixel across the whole world,
// ProximityLightPool dynamically attaches ONLY the 4 nearest emitters to real Three.js pointLights!
export interface VirtualLightSource {
  id: string;
  x: number;
  y: number;
  z: number;
  color: string;
  intensity: number;
  distance: number;
  flicker?: boolean;
}

const lightSources = new Map<string, VirtualLightSource>();

export function registerVirtualLight(src: VirtualLightSource) {
  lightSources.set(src.id, src);
}

export function unregisterVirtualLight(id: string) {
  lightSources.delete(id);
}

const POOL_SIZE = 4;

export function ProximityLightPool() {
  const lightRefs = useRef<Array<THREE.PointLight | null>>([]);
  const activeMetaRef = useRef<Array<{ color: THREE.Color; baseIntensity: number; flicker: boolean; phase: number }>>(
    Array.from({ length: POOL_SIZE }, () => ({
      color: new THREE.Color('#ffa84d'),
      baseIntensity: 0,
      flicker: false,
      phase: 0,
    }))
  );
  const timerRef = useRef(0.2);

  useFrame((state, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const t = state.clock.elapsedTime;
    timerRef.current += dt;

    // Re-rank nearest 4 lights roughly 6-7 times per second (zero GC churn per frame!)
    if (timerRef.current >= 0.14) {
      timerRef.current = 0;
      if (playerRuntime.inInterior) {
        for (let i = 0; i < POOL_SIZE; i++) {
          const l = lightRefs.current[i];
          if (l) l.intensity = 0;
          activeMetaRef.current[i].baseIntensity = 0;
        }
        return;
      }

      const px = playerRuntime.x;
      const py = playerRuntime.y;
      const pz = playerRuntime.z;

      const ranked: Array<{ s: VirtualLightSource; d2: number }> = [];
      lightSources.forEach((s) => {
        const dx = s.x - px;
        const dy = s.y - py;
        const dz = s.z - pz;
        const d2 = dx * dx + dy * dy + dz * dz;
        if (d2 < 46 * 46) {
          ranked.push({ s, d2 });
        }
      });
      ranked.sort((a, b) => a.d2 - b.d2);

      for (let i = 0; i < POOL_SIZE; i++) {
        const light = lightRefs.current[i];
        const meta = activeMetaRef.current[i];
        const pick = ranked[i]?.s;
        if (light && pick) {
          light.position.set(pick.x, pick.y, pick.z);
          meta.color.set(pick.color);
          light.color.copy(meta.color);
          light.distance = pick.distance;
          meta.baseIntensity = pick.intensity;
          meta.flicker = Boolean(pick.flicker);
          meta.phase = pick.x * 1.3 + pick.z * 0.7;
          light.intensity = pick.intensity;
        } else if (light) {
          meta.baseIntensity = 0;
          light.intensity = 0;
        }
      }
    }

    // Subtle organic flame flicker for assigned lights
    for (let i = 0; i < POOL_SIZE; i++) {
      const meta = activeMetaRef.current[i];
      const light = lightRefs.current[i];
      if (!light || meta.baseIntensity <= 0) continue;
      if (meta.flicker) {
        light.intensity =
          meta.baseIntensity * (1 + Math.sin(t * 8.5 + meta.phase) * 0.1 + Math.sin(t * 14.3 + meta.phase) * 0.05);
      }
    }
  });

  return (
    <group name="proximity-light-pool">
      {Array.from({ length: POOL_SIZE }).map((_, i) => (
        <pointLight
          key={i}
          ref={(el) => {
            lightRefs.current[i] = el;
          }}
          intensity={0}
          distance={16}
          decay={2}
        />
      ))}
    </group>
  );
}

// Shared PBR materials for crisp ~220-tri wrought-iron medieval lamp post (140x lighter than 30,610-tri scan!)
let sharedIronMat: THREE.MeshStandardMaterial | null = null;
let sharedGlassMat: THREE.MeshStandardMaterial | null = null;

function getLampMaterials() {
  if (!sharedIronMat) {
    sharedIronMat = new THREE.MeshStandardMaterial({
      color: '#282624',
      roughness: 0.46,
      metalness: 0.82,
      envMapIntensity: 0.7,
    });
  }
  if (!sharedGlassMat) {
    sharedGlassMat = new THREE.MeshStandardMaterial({
      color: '#ffe0a3',
      emissive: '#ff9c38',
      emissiveIntensity: 2.3,
      roughness: 0.2,
      toneMapped: false,
    });
  }
  return { ironMat: sharedIronMat, glassMat: sharedGlassMat };
}

export function MedievalLampPost({
  id,
  position,
  rotationY = 0,
  scale = 1,
  intensity = 10,
  distance = 17,
  color = '#ffa84d',
}: {
  id: string;
  position: [number, number, number];
  rotationY?: number;
  scale?: number;
  intensity?: number;
  distance?: number;
  color?: string;
}) {
  const { ironMat, glassMat } = useMemo(() => getLampMaterials(), []);

  useEffect(() => {
    registerVirtualLight({
      id,
      x: position[0],
      y: position[1] + 2.75 * scale,
      z: position[2],
      color,
      intensity,
      distance,
      flicker: true,
    });
    return () => unregisterVirtualLight(id);
  }, [id, position[0], position[1], position[2], scale, color, intensity, distance]);

  return (
    <group position={position} rotation={[0, rotationY, 0]} scale={scale}>
      {/* Stone plinth collar */}
      <mesh position={[0, 0.14, 0]} receiveShadow>
        <cylinderGeometry args={[0.16, 0.22, 0.28, 6]} />
        <meshStandardMaterial color="#58544b" roughness={0.95} />
      </mesh>
      {/* Tapered wrought-iron pole */}
      <mesh position={[0, 1.38, 0]} material={ironMat} castShadow>
        <cylinderGeometry args={[0.045, 0.072, 2.35, 6]} />
      </mesh>
      {/* Crossbar flourish */}
      <mesh position={[0, 2.28, 0]} rotation={[0, 0, Math.PI / 2]} material={ironMat}>
        <cylinderGeometry args={[0.024, 0.024, 0.56, 5]} />
      </mesh>
      {/* Hex lantern cage + warm glowing amber glass */}
      <group position={[0, 2.68, 0]}>
        <mesh position={[0, -0.18, 0]} material={ironMat}>
          <cylinderGeometry args={[0.16, 0.1, 0.07, 6]} />
        </mesh>
        <mesh material={glassMat}>
          <cylinderGeometry args={[0.13, 0.1, 0.3, 6]} />
        </mesh>
        <mesh position={[0, 0.22, 0]} material={ironMat}>
          <coneGeometry args={[0.2, 0.18, 6]} />
        </mesh>
        <mesh position={[0, 0.34, 0]} material={ironMat}>
          <sphereGeometry args={[0.04, 6, 5]} />
        </mesh>
      </group>
    </group>
  );
}

// Sculpted lightweight (~160-tri) mossy tree stump using real scanned bark PBR texture!
export function LowPolyBarkStump({
  position,
  scale = 1,
  barkMap,
  barkNrm,
}: {
  position: [number, number, number];
  scale?: number;
  barkMap: THREE.Texture;
  barkNrm: THREE.Texture;
}) {
  return (
    <group position={position} scale={scale}>
      <mesh position={[0, 0.34, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.38, 0.62, 0.78, 9]} />
        <meshStandardMaterial
          map={barkMap}
          normalMap={barkNrm}
          roughness={0.95}
          color="#6b5c4d"
          envMapIntensity={0.42}
        />
      </mesh>
      <mesh position={[0, 0.73, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <circleGeometry args={[0.37, 9]} />
        <meshStandardMaterial color="#8f7859" roughness={0.94} />
      </mesh>
    </group>
  );
}
