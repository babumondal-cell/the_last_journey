import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Environment } from '@react-three/drei';
import * as THREE from 'three';
import { LIGHTING_PRESETS, QUALITY_PROFILES } from '../../data/lightingPresets';
import { useGameStore } from '../../store/useGameStore';
import { getCachedHDRI } from '../../systems/LoadingManager';
import { playerRuntime } from '../../utils/playerState';

// Smooth atmospheric sky gradient dome with sun glow halo
const SKY_VERT = /* glsl */ `
  varying vec3 vWorldPos;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const SKY_FRAG = /* glsl */ `
  uniform vec3 uTop;
  uniform vec3 uHorizon;
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  varying vec3 vWorldPos;
  void main() {
    vec3 dir = normalize(vWorldPos);
    float h = clamp(dir.y * 0.85 + 0.08, 0.0, 1.0);
    vec3 col = mix(uHorizon, uTop, pow(h, 0.62));
    float sunAmt = max(dot(dir, normalize(uSunDir)), 0.0);
    col += uSunColor * pow(sunAmt, 14.0) * 0.34;
    col += uSunColor * pow(sunAmt, 220.0) * 0.95;
    gl_FragColor = vec4(col, 1.0);
  }
`;

export function LightingSystem() {
  const lightingPreset = useGameStore((s) => s.lightingPreset);
  const quality = useGameStore((s) => s.quality);
  const exposure = useGameStore((s) => s.exposure);
  const currentZone = useGameStore((s) => s.currentZone);
  const weather = useGameStore((s) => s.weather);

  const preset = LIGHTING_PRESETS[lightingPreset];
  const profile = QUALITY_PROFILES[quality];
  const isInterior = currentZone === 'tavern_interior' || currentZone === 'house_interior';

  const { gl, scene } = useThree();
  const sunRef = useRef<THREE.DirectionalLight>(null);
  const sunTargetRef = useRef<THREE.Object3D>(null);
  const hemiRef = useRef<THREE.HemisphereLight>(null);
  const fillRef = useRef<THREE.DirectionalLight>(null);
  const fogRef = useRef<THREE.Fog>(null);

  const targetSunPos = useMemo(() => new THREE.Vector3(), []);
  const targetSunCol = useMemo(() => new THREE.Color(), []);
  const targetSkyCol = useMemo(() => new THREE.Color(), []);
  const targetGroundCol = useMemo(() => new THREE.Color(), []);
  const targetFogCol = useMemo(() => new THREE.Color(), []);
  const targetTopCol = useMemo(() => new THREE.Color(), []);
  const targetHorizonCol = useMemo(() => new THREE.Color(), []);
  const targetFillCol = useMemo(() => new THREE.Color(), []);
  const tmpDir = useMemo(() => new THREE.Vector3(), []);
  const tmpLightPos = useMemo(() => new THREE.Vector3(), []);

  const skyMaterial = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: SKY_VERT,
        fragmentShader: SKY_FRAG,
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        uniforms: {
          uTop: { value: new THREE.Color(preset.skyTop) },
          uHorizon: { value: new THREE.Color(preset.skyHorizon) },
          uSunDir: { value: new THREE.Vector3(...preset.sunPosition).normalize() },
          uSunColor: { value: new THREE.Color(preset.sunColor) },
        },
      }),
    []
  );

  useEffect(() => {
    gl.toneMapping = THREE.ACESFilmicToneMapping;
    gl.outputColorSpace = THREE.SRGBColorSpace;
  }, [gl]);

  useEffect(() => {
    gl.toneMappingExposure = isInterior ? exposure * 0.96 : exposure * (preset.exposure / 1.02);
  }, [gl, exposure, preset.exposure, isInterior]);

  useEffect(() => {
    if (sunRef.current && sunTargetRef.current) {
      sunRef.current.target = sunTargetRef.current;
    }
  }, []);

  // Re-bake shadow map cleanly when shadow resolution changes
  useEffect(() => {
    if (sunRef.current) {
      sunRef.current.shadow.mapSize.set(profile.shadowMapSize, profile.shadowMapSize);
      if (sunRef.current.shadow.map) {
        sunRef.current.shadow.map.dispose();
        sunRef.current.shadow.map = null;
      }
      sunRef.current.shadow.needsUpdate = true;
    }
  }, [profile.shadowMapSize]);

  useEffect(() => {
    return () => {
      skyMaterial.dispose();
    };
  }, [skyMaterial]);

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const lerpK = 1 - Math.exp(-dt * 2.2);

    const weatherFogScale = weather === 'rain' ? 0.68 : weather === 'mist' ? 0.84 : 1.08;
    targetSunPos.set(...preset.sunPosition);
    targetSunCol.set(preset.sunColor);
    targetSkyCol.set(preset.hemiSky);
    targetGroundCol.set(preset.hemiGround);
    targetFogCol.set(isInterior ? '#18120e' : preset.fogColor);
    targetTopCol.set(preset.skyTop);
    targetHorizonCol.set(preset.skyHorizon);
    targetFillCol.set(preset.fillColor);

    if (sunRef.current && sunTargetRef.current) {
      const px = isInterior ? 0 : playerRuntime.x;
      const pz = isInterior ? 0 : playerRuntime.z;
      tmpDir.copy(targetSunPos).normalize();
      tmpLightPos.set(px + tmpDir.x * 58, isInterior ? 26 : tmpDir.y * 58 + 18, pz + tmpDir.z * 58);
      sunRef.current.position.lerp(tmpLightPos, 0.16);
      sunTargetRef.current.position.set(px, isInterior ? 2 : playerRuntime.y, pz);
      sunTargetRef.current.updateMatrixWorld();
      sunRef.current.color.lerp(targetSunCol, lerpK);
      const targetIntensity = isInterior ? 0.25 : preset.sunIntensity * (weather === 'rain' ? 0.58 : 1.0);
      sunRef.current.intensity = THREE.MathUtils.lerp(sunRef.current.intensity, targetIntensity, lerpK);
    }

    if (hemiRef.current) {
      hemiRef.current.color.lerp(targetSkyCol, lerpK);
      hemiRef.current.groundColor.lerp(targetGroundCol, lerpK);
      const targetHemi = isInterior ? 0.34 : preset.hemiIntensity;
      hemiRef.current.intensity = THREE.MathUtils.lerp(hemiRef.current.intensity, targetHemi, lerpK);
    }

    if (fillRef.current) {
      fillRef.current.color.lerp(targetFillCol, lerpK);
      fillRef.current.intensity = THREE.MathUtils.lerp(
        fillRef.current.intensity,
        isInterior ? 0.14 : preset.fillIntensity,
        lerpK
      );
    }

    if (fogRef.current) {
      fogRef.current.color.lerp(targetFogCol, lerpK);
      const fNear = isInterior ? 8 : preset.fogNear * weatherFogScale * profile.drawDistanceScale;
      const fFar = isInterior ? 42 : preset.fogFar * weatherFogScale * profile.drawDistanceScale;
      fogRef.current.near = THREE.MathUtils.lerp(fogRef.current.near, fNear, lerpK);
      fogRef.current.far = THREE.MathUtils.lerp(fogRef.current.far, fFar, lerpK);
      if (scene.background instanceof THREE.Color) {
        scene.background.lerp(targetFogCol, lerpK);
      } else {
        scene.background = targetFogCol.clone();
      }
    }

    skyMaterial.uniforms.uTop.value.lerp(targetTopCol, lerpK);
    skyMaterial.uniforms.uHorizon.value.lerp(targetHorizonCol, lerpK);
    skyMaterial.uniforms.uSunDir.value.lerp(tmpDir, lerpK);
    skyMaterial.uniforms.uSunColor.value.lerp(targetSunCol, lerpK);
  });

  return (
    <>
      <fog ref={fogRef} attach="fog" args={[preset.fogColor, preset.fogNear, preset.fogFar]} />

      {/* Local HDRI Environment Reflections (reuses LoadingManager cache — zero duplicate fetch!) */}
      {getCachedHDRI(preset.hdri) ? (
        <Environment
          map={getCachedHDRI(preset.hdri)!}
          environmentIntensity={isInterior ? 0.18 : preset.envIntensity}
        />
      ) : (
        <Environment
          files={preset.hdri}
          environmentIntensity={isInterior ? 0.18 : preset.envIntensity}
        />
      )}

      {/* Atmospheric gradient sky dome */}
      {!isInterior && (
        <mesh material={skyMaterial} scale={260} frustumCulled={false}>
          <sphereGeometry args={[1, 32, 20]} />
        </mesh>
      )}

      <object3D ref={sunTargetRef} />

      {/* Main Sunlight DirectionalLight with tuned shadow frustum */}
      <directionalLight
        ref={sunRef}
        castShadow
        position={[48, 42, 36]}
        intensity={preset.sunIntensity}
        color={preset.sunColor}
        shadow-mapSize={[profile.shadowMapSize, profile.shadowMapSize]}
        shadow-camera-near={8}
        shadow-camera-far={135}
        shadow-camera-left={-28}
        shadow-camera-right={28}
        shadow-camera-top={28}
        shadow-camera-bottom={-28}
        shadow-bias={-0.0005}
        shadow-normalBias={0.055}
        shadow-radius={2.2}
      />

      {/* Sky/Ground HemisphereLight */}
      <hemisphereLight
        ref={hemiRef}
        args={[preset.hemiSky, preset.hemiGround, preset.hemiIntensity]}
      />

      {/* Subtle cool counter-fill so shadow sides remain readable */}
      <directionalLight
        ref={fillRef}
        position={[-40, 22, -32]}
        intensity={preset.fillIntensity}
        color={preset.fillColor}
      />
    </>
  );
}
