import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Environment } from '@react-three/drei';
import * as THREE from 'three';
import { LIGHTING_PRESETS, QUALITY_PROFILES } from '../../data/lightingPresets';
import { WATER_LEVEL, getRiverCenterZ } from '../../data/worldLayout';
import { useGameStore } from '../../store/useGameStore';
import { getCachedHDRI } from '../../systems/LoadingManager';
import { playerRuntime } from '../../utils/playerState';

// Painterly open-air sky dome with drifting stylized cumulus clouds, sunlit halo & night stars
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
  uniform float uTime;
  uniform float uNightMix;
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
  float fbmCloud(vec2 p) {
    float v = 0.0;
    float a = 0.55;
    for (int i = 0; i < 4; i++) {
      v += a * noise(p);
      p = p * 2.04 + vec2(1.7, 9.2);
      a *= 0.48;
    }
    return v;
  }

  void main() {
    vec3 dir = normalize(vWorldPos);
    float h = clamp(dir.y * 0.92 + 0.05, 0.0, 1.0);
    vec3 midSky = mix(uHorizon, uTop, 0.42) * 1.06;
    vec3 col = mix(uHorizon, midSky, smoothstep(0.0, 0.34, h));
    col = mix(col, uTop, smoothstep(0.28, 0.95, h));

    // Sunlit disc + soft golden atmospheric scatter halo
    vec3 sDir = normalize(uSunDir);
    float sunAmt = max(dot(dir, sDir), 0.0);
    col += uSunColor * pow(sunAmt, 9.0) * mix(0.26, 0.14, uNightMix);
    col += uSunColor * smoothstep(0.9965, 0.9992, sunAmt) * mix(1.35, 0.85, uNightMix);

    // Painterly drifting stylized cumulus clouds (crisp white tops, soft azure undersides!)
    if (dir.y > 0.02) {
      vec2 cUv = dir.xz / (dir.y + 0.24) * 1.12 + vec2(uTime * 0.014, uTime * 0.005);
      float cBase = fbmCloud(cUv);
      float cDetail = fbmCloud(cUv * 2.1 - vec2(uTime * 0.008, 0.0));
      float cloud = smoothstep(0.46, 0.66, cBase * 0.78 + cDetail * 0.22);
      // Soft horizon fade so clouds float airily above mountains
      float fade = smoothstep(0.03, 0.16, dir.y) * (1.0 - smoothstep(0.84, 1.0, dir.y) * 0.35);
      // Warm sunlit crest vs cool cerulean cloud underside
      float rimLight = smoothstep(0.38, 0.78, cDetail + sunAmt * 0.35);
      vec3 cloudShadow = mix(uHorizon, uTop, 0.32) * 0.88;
      vec3 cloudLit = mix(vec3(0.98, 0.99, 1.0), uSunColor * 1.08, 0.28);
      vec3 cloudCol = mix(cloudShadow, cloudLit, rimLight);
      col = mix(col, cloudCol, cloud * fade * mix(0.88, 0.26, uNightMix));
    }

    // Twinkling stylized stars on Night / Ruins skies
    if (uNightMix > 0.05 && dir.y > 0.08) {
      vec2 sUv = floor((dir.xz / (dir.y + 0.35)) * 180.0);
      float star = step(0.994, hash(sUv));
      float twinkle = 0.65 + 0.35 * sin(uTime * 2.4 + hash(sUv + 3.1) * 40.0);
      col += vec3(0.86, 0.94, 1.0) * star * twinkle * uNightMix * smoothstep(0.08, 0.38, dir.y);
    }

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

  const { gl, scene, camera } = useThree();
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
          uTime: { value: 0 },
          uNightMix: { value: 0 },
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

    const weatherFogScale = weather === 'rain' ? 0.74 : weather === 'mist' ? 0.98 : 1.16;
    targetSunPos.set(...preset.sunPosition);
    targetSunCol.set(preset.sunColor);
    targetSkyCol.set(preset.hemiSky);
    targetGroundCol.set(preset.hemiGround);
    const camInRiver =
      !isInterior &&
      Math.abs(camera.position.z - getRiverCenterZ(camera.position.x)) < 9.0 &&
      camera.position.y < WATER_LEVEL - 0.04;
    targetFogCol.set(camInRiver ? '#1a6d7d' : isInterior ? '#18120e' : preset.fogColor);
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
      const fogRate = camInRiver ? 1 - Math.exp(-dt * 12) : lerpK;
      fogRef.current.color.lerp(targetFogCol, fogRate);
      const fNear = camInRiver ? 2.2 : isInterior ? 8 : preset.fogNear * weatherFogScale * profile.drawDistanceScale;
      const fFar = camInRiver ? 26 : isInterior ? 42 : preset.fogFar * weatherFogScale * profile.drawDistanceScale;
      fogRef.current.near = THREE.MathUtils.lerp(fogRef.current.near, fNear, fogRate);
      fogRef.current.far = THREE.MathUtils.lerp(fogRef.current.far, fFar, fogRate);
      if (scene.background instanceof THREE.Color) {
        scene.background.lerp(targetFogCol, fogRate);
      } else {
        scene.background = targetFogCol.clone();
      }
    }

    skyMaterial.uniforms.uTop.value.lerp(targetTopCol, lerpK);
    skyMaterial.uniforms.uHorizon.value.lerp(targetHorizonCol, lerpK);
    skyMaterial.uniforms.uSunDir.value.lerp(tmpDir, lerpK);
    skyMaterial.uniforms.uSunColor.value.lerp(targetSunCol, lerpK);
    skyMaterial.uniforms.uTime.value += dt;
    const nightTarget = lightingPreset === 'NIGHT' ? 0.95 : lightingPreset === 'RUINS' ? 0.55 : 0.0;
    skyMaterial.uniforms.uNightMix.value = THREE.MathUtils.lerp(
      skyMaterial.uniforms.uNightMix.value,
      nightTarget,
      lerpK
    );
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
