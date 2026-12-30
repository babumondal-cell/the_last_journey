import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { LIGHTING_PRESETS } from '../../data/lightingPresets';
import { LANDMARKS, WATER_LEVEL, getRiverCenterZ } from '../../data/worldLayout';
import { useGameStore } from '../../store/useGameStore';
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

    // Crisp stylized edge foam along riverbanks
    float edgeDist = abs(vUv.y - 0.5) * 2.0;
    float foam = smoothstep(0.64, 0.94, edgeDist + (ripple - 0.45) * 0.42);

    // Stylized caustic light ribbons dancing across crystal turquoise water
    float c1 = noise(flowA * 1.9 + vec2(ripple * 0.6));
    float c2 = noise(flowB * 2.1 - vec2(ripple * 0.5));
    float caustic = smoothstep(0.66, 0.86, c1 * 0.52 + c2 * 0.48);

    vec3 rawNrm = normalize(vec3((n1 - 0.5) * 0.48, 1.0, (n2 - 0.5) * 0.54));
    vec3 viewDir = normalize(cameraPosition - vWorldPos);

    if (!gl_FrontFacing) {
      // Camera is BELOW water looking UP: render shimmering translucent underwater surface ceiling!
      vec3 uNrm = -rawNrm;
      float upDot = max(dot(viewDir, uNrm), 0.0);
      // Snell's window lets warm sunlight & sky glow through directly overhead; total internal reflection turns teal at shallow angles
      float snell = smoothstep(0.28, 0.72, upDot);
      vec3 deepUnder = mix(vec3(0.06, 0.34, 0.42), vec3(0.18, 0.62, 0.68), ripple);
      vec3 skyThrough = mix(vec3(0.42, 0.80, 0.90), uSunColor * 1.05, 0.25);
      vec3 colUnder = mix(deepUnder, skyThrough, snell * 0.68);
      colUnder += vec3(0.26, 0.48, 0.52) * caustic * 0.62;
      colUnder = mix(colUnder, vec3(0.86, 0.96, 1.0), foam * 0.35);
      float alphaUnder = mix(0.82, 0.42, snell);
      gl_FragColor = vec4(colUnder, alphaUnder);
      return;
    }

    vec3 nrm = rawNrm;
    float fresnel = pow(1.0 - max(dot(viewDir, nrm), 0.0), 2.5);

    vec3 baseCol = mix(uDeepColor, uShallowColor, clamp(edgeDist * 0.82 + ripple * 0.30, 0.0, 1.0));
    baseCol += vec3(0.24, 0.42, 0.46) * caustic * 0.55;
    vec3 skyReflect = mix(vec3(0.36, 0.72, 0.95), uSunColor * 0.92, 0.28);
    vec3 col = mix(baseCol, skyReflect, fresnel * 0.42);

    // Sparkling crisp sunlit highlights
    vec3 halfVec = normalize(normalize(uSunDir) + viewDir);
    float spec = smoothstep(0.65, 0.95, pow(max(dot(nrm, halfVec), 0.0), 42.0) * 2.1);
    col += uSunColor * spec * 1.15;

    // Bright clean stylized white shoreline foam
    col = mix(col, vec3(0.92, 0.98, 1.0), foam * 0.58);

    float alpha = mix(0.84, 0.28, smoothstep(0.82, 1.0, edgeDist));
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
    vec3 col = mix(vec3(0.36, 0.78, 0.92), vec3(0.95, 0.99, 1.0), bright * 0.85 + 0.15);
    gl_FragColor = vec4(col, alpha);
  }
`;

export function WaterSystem() {
  const riverGeo = useMemo(() => {
    const segX = 96;
    const segZ = 8;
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
        side: THREE.DoubleSide,
        uniforms: {
          uTime: { value: 0 },
          uSunDir: { value: new THREE.Vector3(0.7, 0.5, 0.4).normalize() },
          uSunColor: { value: new THREE.Color('#fff2cc') },
          uDeepColor: { value: new THREE.Color('#1276a1') },
          uShallowColor: { value: new THREE.Color('#3fd4d9') },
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
  const mistTex = useMemo(() => createSoftGlowTexture('rgba(235,249,255,1)', 'rgba(205,240,255,0)'), []);
  const mistRef = useRef<THREE.Group>(null);
  const lightingPreset = useGameStore((s) => s.lightingPreset);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    const p = LIGHTING_PRESETS[lightingPreset];
    waterMat.uniforms.uTime.value = t;
    waterMat.uniforms.uSunDir.value.set(...p.sunPosition).normalize();
    waterMat.uniforms.uSunColor.value.set(p.sunColor);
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
            color="#989e9e"
          />
        </mesh>
        <mesh position={[-5.5, 2.2, -1.6]} scale={[5.5, 6.2, 4.2]} castShadow receiveShadow>
          <dodecahedronGeometry args={[1, 1]} />
          <meshStandardMaterial map={rockTex.map} normalMap={rockTex.normalMap} roughness={0.94} color="#7d9486" />
        </mesh>
        <mesh position={[5.8, 2.6, -1.5]} scale={[5.2, 6.5, 4.5]} castShadow receiveShadow>
          <dodecahedronGeometry args={[1, 1]} />
          <meshStandardMaterial map={rockTex.map} normalMap={rockTex.normalMap} roughness={0.94} color="#7a9182" />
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
