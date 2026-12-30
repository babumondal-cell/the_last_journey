import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { QUALITY_PROFILES } from '../../data/lightingPresets';
import { useGameStore } from '../../store/useGameStore';
import { getOrStartTexture } from '../../systems/LoadingManager';
import { createSoftGlowTexture } from '../../systems/TextureLibrary';
import { playerRuntime } from '../../utils/playerState';

// Floating dust motes / falling autumn leaves / optional rain / distant painted horizon vistas
export function AtmosphericEffects() {
  const quality = useGameStore((s) => s.quality);
  const weather = useGameStore((s) => s.weather);
  const currentZone = useGameStore((s) => s.currentZone);
  const showBackdropVistas = useGameStore((s) => s.showBackdropVistas);
  const profile = QUALITY_PROFILES[quality];
  const isInterior = currentZone === 'tavern_interior' || currentZone === 'house_interior';

  // Floating golden dust / pollen / leaves
  const dustCount = isInterior ? 90 : quality === 'HIGH' ? 280 : 170;
  const dustRef = useRef<THREE.Points>(null);
  const dustData = useMemo(() => {
    const pos = new Float32Array(dustCount * 3);
    const seed = new Float32Array(dustCount * 3);
    for (let i = 0; i < dustCount; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 44;
      pos[i * 3 + 1] = Math.random() * 14;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 44;
      seed[i * 3] = Math.random() * Math.PI * 2;
      seed[i * 3 + 1] = 0.25 + Math.random() * 0.6;
      seed[i * 3 + 2] = 0.4 + Math.random() * 0.9;
    }
    return { pos, seed };
  }, [dustCount]);

  const glowTex = useMemo(
    () => createSoftGlowTexture('rgba(255,232,182,1)', 'rgba(255,205,130,0)'),
    []
  );

  // Rain line streaks
  const rainCount = 700;
  const rainRef = useRef<THREE.LineSegments>(null);
  const rainPositions = useMemo(() => {
    const arr = new Float32Array(rainCount * 6);
    for (let i = 0; i < rainCount; i++) {
      const x = (Math.random() - 0.5) * 52;
      const y = Math.random() * 24;
      const z = (Math.random() - 0.5) * 52;
      arr[i * 6] = x;
      arr[i * 6 + 1] = y;
      arr[i * 6 + 2] = z;
      arr[i * 6 + 3] = x + 0.14;
      arr[i * 6 + 4] = y - 1.05;
      arr[i * 6 + 5] = z + 0.08;
    }
    return arr;
  }, []);

  // Subtle falling leaves around forest & valley
  const leafCount = isInterior ? 0 : 48;
  const leafRef = useRef<THREE.InstancedMesh>(null);
  const leafSeeds = useMemo(() => {
    return Array.from({ length: leafCount }, () => ({
      x: (Math.random() - 0.5) * 42,
      y: 2 + Math.random() * 14,
      z: (Math.random() - 0.5) * 42,
      spd: 0.4 + Math.random() * 0.65,
      ph: Math.random() * Math.PI * 2,
      col: Math.random() > 0.55 ? '#ffe68c' : Math.random() > 0.45 ? '#96e67a' : '#ffd8e8',
    }));
  }, [leafCount]);
  const dummy = useMemo(() => new THREE.Object3D(), []);

  useEffect(() => {
    if (!leafRef.current) return;
    const c = new THREE.Color();
    leafSeeds.forEach((l, i) => {
      c.set(l.col);
      leafRef.current!.setColorAt(i, c);
    });
    if (leafRef.current.instanceColor) leafRef.current.instanceColor.needsUpdate = true;
  }, [leafSeeds]);

  useFrame((state, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const t = state.clock.elapsedTime;
    const px = isInterior ? 0 : playerRuntime.x;
    const py = isInterior ? 1.5 : playerRuntime.y;
    const pz = isInterior ? 0 : playerRuntime.z;

    if (dustRef.current) {
      const attr = dustRef.current.geometry.attributes.position as THREE.BufferAttribute;
      const arr = attr.array as Float32Array;
      for (let i = 0; i < dustCount; i++) {
        const s0 = dustData.seed[i * 3];
        const s1 = dustData.seed[i * 3 + 1];
        arr[i * 3] += Math.sin(t * 0.45 + s0) * dt * 0.25;
        arr[i * 3 + 1] += Math.sin(t * 0.35 + s0 * 1.7) * dt * 0.14;
        arr[i * 3 + 2] += Math.cos(t * 0.38 + s0) * dt * 0.22 * s1;
        // Wrap around player
        if (arr[i * 3] < px - 22) arr[i * 3] += 44;
        if (arr[i * 3] > px + 22) arr[i * 3] -= 44;
        if (arr[i * 3 + 1] < py - 1) arr[i * 3 + 1] += 13;
        if (arr[i * 3 + 1] > py + 12) arr[i * 3 + 1] -= 13;
        if (arr[i * 3 + 2] < pz - 22) arr[i * 3 + 2] += 44;
        if (arr[i * 3 + 2] > pz + 22) arr[i * 3 + 2] -= 44;
      }
      attr.needsUpdate = true;
    }

    if (rainRef.current && weather === 'rain' && !isInterior) {
      const attr = rainRef.current.geometry.attributes.position as THREE.BufferAttribute;
      const arr = attr.array as Float32Array;
      for (let i = 0; i < rainCount; i++) {
        arr[i * 6 + 1] -= dt * 22;
        arr[i * 6 + 4] -= dt * 22;
        if (arr[i * 6 + 1] < py - 2) {
          const rx = px + (Math.random() - 0.5) * 48;
          const ry = py + 16 + Math.random() * 10;
          const rz = pz + (Math.random() - 0.5) * 48;
          arr[i * 6] = rx;
          arr[i * 6 + 1] = ry;
          arr[i * 6 + 2] = rz;
          arr[i * 6 + 3] = rx + 0.14;
          arr[i * 6 + 4] = ry - 1.05;
          arr[i * 6 + 5] = rz + 0.08;
        }
      }
      attr.needsUpdate = true;
    }

    if (leafRef.current && leafCount > 0) {
      for (let i = 0; i < leafCount; i++) {
        const l = leafSeeds[i];
        l.y -= dt * l.spd;
        l.x += Math.sin(t * 0.9 + l.ph) * dt * 0.65;
        l.z += Math.cos(t * 0.7 + l.ph) * dt * 0.45;
        if (l.y < py - 0.5) {
          l.x = px + (Math.random() - 0.5) * 34;
          l.z = pz + (Math.random() - 0.5) * 34;
          l.y = py + 10 + Math.random() * 5;
        }
        dummy.position.set(l.x, l.y, l.z);
        dummy.rotation.set(t * 1.4 + l.ph, t * 1.1, Math.sin(t * 2 + l.ph));
        dummy.scale.set(0.16, 0.025, 0.1);
        dummy.updateMatrix();
        leafRef.current.setMatrixAt(i, dummy.matrix);
      }
      leafRef.current.instanceMatrix.needsUpdate = true;
    }
  });

  useEffect(() => {
    return () => {
      glowTex.dispose();
    };
  }, [glowTex]);

  return (
    <>
      {profile.enableAtmosphereParticles && (
        <points ref={dustRef} frustumCulled={false}>
          <bufferGeometry>
            <bufferAttribute attach="attributes-position" args={[dustData.pos, 3]} />
          </bufferGeometry>
          <pointsMaterial
            map={glowTex}
            size={isInterior ? 0.14 : 0.22}
            transparent
            opacity={isInterior ? 0.52 : currentZone === 'ancient_ruins' ? 0.72 : 0.62}
            depthWrite={false}
            blending={THREE.AdditiveBlending}
            color={
              currentZone === 'ancient_ruins'
                ? '#b0e6ff'
                : currentZone === 'dark_forest'
                ? '#c8ffa6'
                : '#fff2a8'
            }
          />
        </points>
      )}

      {profile.enableAtmosphereParticles && weather === 'rain' && !isInterior && (
        <lineSegments ref={rainRef} frustumCulled={false}>
          <bufferGeometry>
            <bufferAttribute attach="attributes-position" args={[rainPositions, 3]} />
          </bufferGeometry>
          <lineBasicMaterial color="#bfd4e8" transparent opacity={0.38} depthWrite={false} />
        </lineSegments>
      )}

      {profile.enableAtmosphereParticles && leafCount > 0 && (
        <instancedMesh ref={leafRef} args={[undefined, undefined, leafCount]} frustumCulled={false}>
          <boxGeometry args={[1, 1, 1]} />
          <meshStandardMaterial roughness={0.85} />
        </instancedMesh>
      )}

      {/* Distant matte-painted panoramic horizon vistas blending the user's artwork behind the alpine peaks */}
      {!isInterior && showBackdropVistas && <HorizonBackdropRing />}
    </>
  );
}

// Curved matte-painted sky/mountain backdrop panels positioned behind the 3D terrain ridge
// so every compass quadrant echoes the user-provided concept paintings seamlessly.
const VISTA_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const VISTA_FRAG = /* glsl */ `
  uniform sampler2D uMap;
  uniform float uOpacity;
  varying vec2 vUv;
  void main() {
    vec4 tex = texture2D(uMap, vUv);
    float edgeX = smoothstep(0.0, 0.2, vUv.x) * (1.0 - smoothstep(0.8, 1.0, vUv.x));
    float edgeY = smoothstep(0.0, 0.28, vUv.y) * (1.0 - smoothstep(0.7, 1.0, vUv.y));
    float alpha = edgeX * edgeY * uOpacity;
    // Softly blend distant mountain paintings into cerulean open-air aerial perspective (linear)
    vec3 airCol = mix(tex.rgb, vec3(0.38, 0.70, 0.92), 0.62);
    gl_FragColor = vec4(airCol, alpha);
  }
`;

function HorizonBackdropRing() {
  const vistas = useMemo(
    () => [
      {
        file: '/assets/backgrounds/mountain-fortress.jpg',
        angle: Math.PI, // North (behind Ancient Ruins)
        radius: 174,
        y: 34,
        arc: Math.PI * 0.56,
        height: 82,
      },
      {
        file: '/assets/backgrounds/ravenbrook-panorama.jpg',
        angle: 0, // South (behind Mountain Road ridge)
        radius: 178,
        y: 36,
        arc: Math.PI * 0.58,
        height: 84,
      },
      {
        file: '/assets/backgrounds/mountain-road.jpg',
        angle: Math.PI * 0.5, // East (behind Family House knoll)
        radius: 176,
        y: 35,
        arc: Math.PI * 0.56,
        height: 80,
      },
      {
        file: '/assets/backgrounds/dark-forest-gate.jpg',
        angle: -Math.PI * 0.5, // West (behind Forest / Waterfall)
        radius: 176,
        y: 33,
        arc: Math.PI * 0.56,
        height: 78,
      },
    ],
    []
  );

  const materials = useMemo(() => {
    return vistas.map((v) => {
      const tex = getOrStartTexture(v.file, { srgb: true, wrap: false });
      return new THREE.ShaderMaterial({
        vertexShader: VISTA_VERT,
        fragmentShader: VISTA_FRAG,
        transparent: true,
        depthWrite: false,
        side: THREE.BackSide,
        fog: false,
        uniforms: {
          uMap: { value: tex },
          uOpacity: { value: 0.16 },
        },
      });
    });
  }, [vistas]);

  useEffect(() => {
    return () => {
      materials.forEach((m) => {
        // Keep shared cached vista textures alive across interior/outdoor transitions
        m.dispose();
      });
    };
  }, [materials]);

  return (
    <group>
      {vistas.map((v, i) => (
        <mesh
          key={v.file}
          rotation={[0, v.angle + Math.PI - v.arc * 0.5, 0]}
          position={[0, v.y, 0]}
          material={materials[i]}
          renderOrder={-2}
        >
          <cylinderGeometry args={[v.radius, v.radius, v.height, 32, 1, true, 0, v.arc]} />
        </mesh>
      ))}
    </group>
  );
}
