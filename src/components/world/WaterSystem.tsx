import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { LANDMARKS, WATER_LEVEL, getRiverCenterZ } from '../../data/worldLayout';
import { createSoftGlowTexture, getTiledTextureSet } from '../../systems/TextureLibrary';

const WATER_VERT = /* glsl */ `
  uniform float uTime;
  varying vec2 vUv;
  varying vec3 vWorldPos;
  void main() {
    vUv = uv;
    vec3 p = position;
    float wave = sin(p.x * 0.45 + uTime * 2.1) * 0.045 + cos(p.z * 0.9 - uTime * 1.6) * 0.032;
    p.y += wave;
    vec4 wp = modelMatrix * vec4(p, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const WATER_FRAG = /* glsl */ `
  uniform float uTime;
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform vec3 uDeepColor;
  uniform vec3 uShallowColor;
  varying vec2 vUv;
  varying vec3 vWorldPos;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
  }
  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
      f.y
    );
  }

  void main() {
    vec2 flowA = vec2(vWorldPos.x * 0.38 - uTime * 0.95, vWorldPos.z * 0.55);
    vec2 flowB = vec2(vWorldPos.x * 0.62 - uTime * 1.45, vWorldPos.z * 0.95 + 3.1);
    float n1 = noise(flowA);
    float n2 = noise(flowB);
    float ripple = (n1 * 0.55 + n2 * 0.45);

    // Edge foam along riverbanks
    float edgeDist = abs(vUv.y - 0.5) * 2.0;
    float foam = smoothstep(0.66, 0.96, edgeDist + (ripple - 0.45) * 0.32);

    vec3 nrm = normalize(vec3((n1 - 0.5) * 0.62, 1.0, (n2 - 0.5) * 0.68));
    vec3 viewDir = normalize(cameraPosition - vWorldPos);
    float fresnel = pow(1.0 - max(dot(viewDir, nrm), 0.0), 2.8);

    vec3 baseCol = mix(uDeepColor, uShallowColor, clamp(edgeDist * 0.72 + ripple * 0.34, 0.0, 1.0));
    float streak = smoothstep(0.62, 0.88, ripple);
    baseCol += vec3(0.08, 0.14, 0.15) * streak;
    vec3 skyReflect = mix(vec3(0.24, 0.36, 0.44), uSunColor * 0.75, 0.35);
    vec3 col = mix(baseCol, skyReflect, fresnel * 0.45);

    // Sun glints across moving stream
    vec3 halfVec = normalize(normalize(uSunDir) + viewDir);
    float spec = pow(max(dot(nrm, halfVec), 0.0), 48.0) * 1.95;
    col += uSunColor * spec;

    // White foam streaks
    col = mix(col, vec3(0.84, 0.88, 0.88), foam * 0.62);

    float alpha = mix(0.88, 0.3, smoothstep(0.8, 1.0, edgeDist));
    gl_FragColor = vec4(col, alpha);
  }
`;

const FALL_FRAG = /* glsl */ `
  uniform float uTime;
  varying vec2 vUv;
  void main() {
    float streak1 = sin(vUv.x * 38.0) * 0.5 + 0.5;
    float flow = fract(vUv.y * 2.6 + uTime * 1.85 + streak1 * 0.15);
    float bright = smoothstep(0.18, 0.55, flow) * (1.0 - smoothstep(0.55, 0.96, flow));
    float edgeFade = smoothstep(0.0, 0.16, vUv.x) * (1.0 - smoothstep(0.84, 1.0, vUv.x));
    float alpha = (0.34 + bright * 0.44) * edgeFade;
    vec3 col = mix(vec3(0.52, 0.68, 0.76), vec3(0.92, 0.96, 0.98), bright * 0.8 + 0.15);
    gl_FragColor = vec4(col, alpha);
  }
`;

export function WaterSystem() {
  const riverGeo = useMemo(() => {
    const segX = 140;
    const segZ = 14;
    const halfWidth = 8.4;
    const geo = new THREE.PlaneGeometry(240, halfWidth * 2, segX, segZ);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const localZ = pos.getZ(i);
      pos.setZ(i, getRiverCenterZ(x) + localZ);
      pos.setY(i, WATER_LEVEL);
    }
    geo.computeVertexNormals();
    return geo;
  }, []);

  const waterMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: WATER_VERT,
        fragmentShader: WATER_FRAG,
        transparent: true,
        depthWrite: false,
        uniforms: {
          uTime: { value: 0 },
          uSunDir: { value: new THREE.Vector3(-0.7, 0.4, 0.3).normalize() },
          uSunColor: { value: new THREE.Color('#ffd39b') },
          uDeepColor: { value: new THREE.Color('#0c2126') },
          uShallowColor: { value: new THREE.Color('#22464b') },
        },
      }),
    []
  );

  const fallMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: /* glsl */ `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: FALL_FRAG,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        uniforms: { uTime: { value: 0 } },
      }),
    []
  );

  const rockTex = useMemo(() => getTiledTextureSet('rock', 2, 2), []);
  const mistTex = useMemo(() => createSoftGlowTexture('rgba(222,235,240,1)', 'rgba(200,220,230,0)'), []);
  const mistRef = useRef<THREE.Group>(null);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    waterMat.uniforms.uTime.value = t;
    fallMat.uniforms.uTime.value = t;
    if (mistRef.current) {
      mistRef.current.children.forEach((child, i) => {
        child.position.y = WATER_LEVEL + 0.6 + ((t * 0.7 + i * 0.8) % 2.4);
        child.scale.setScalar(2.6 + Math.sin(t * 0.9 + i) * 0.55);
      });
    }
  });

  useEffect(() => {
    return () => {
      riverGeo.dispose();
      waterMat.dispose();
      fallMat.dispose();
      mistTex.dispose();
    };
  }, [riverGeo, waterMat, fallMat, mistTex]);

  const wfX = LANDMARKS.waterfall.x;
  const wfZ = LANDMARKS.waterfall.z;

  return (
    <group name="water-system">
      {/* Main winding alpine river */}
      <mesh geometry={riverGeo} material={waterMat} receiveShadow />

      {/* Western gorge rock cliff + cascading waterfall */}
      <group position={[wfX, 0, wfZ - 3.6]}>
        <mesh position={[0, 4.2, -3.5]} scale={[12, 11, 7]} castShadow receiveShadow>
          <dodecahedronGeometry args={[1, 2]} />
          <meshStandardMaterial
            map={rockTex.map}
            normalMap={rockTex.normalMap}
            roughnessMap={rockTex.armMap}
            roughness={0.95}
            color="#6f6e68"
          />
        </mesh>
        <mesh position={[-5.5, 2.2, -1.6]} scale={[5.5, 6.2, 4.2]} castShadow receiveShadow>
          <dodecahedronGeometry args={[1, 1]} />
          <meshStandardMaterial map={rockTex.map} normalMap={rockTex.normalMap} roughness={0.94} color="#5e625a" />
        </mesh>
        <mesh position={[5.8, 2.6, -1.5]} scale={[5.2, 6.5, 4.5]} castShadow receiveShadow>
          <dodecahedronGeometry args={[1, 1]} />
          <meshStandardMaterial map={rockTex.map} normalMap={rockTex.normalMap} roughness={0.94} color="#5b5f57" />
        </mesh>

        {/* Animated waterfall sheet */}
        <mesh position={[0, 3.8, 1.8]} rotation={[-0.16, 0, 0]} material={fallMat}>
          <planeGeometry args={[5.4, 9.8, 1, 1]} />
        </mesh>

        {/* Waterfall base mist puffs */}
        <group ref={mistRef} position={[0, 0, 3.2]}>
          {[-1.5, 0, 1.5, 0.4].map((mx, i) => (
            <sprite key={i} position={[mx, WATER_LEVEL + 0.8, (i % 2) * 0.8]} scale={[3, 2.4, 1]}>
              <spriteMaterial map={mistTex} transparent opacity={0.34} depthWrite={false} />
            </sprite>
          ))}
        </group>
      </group>
    </group>
  );
}
