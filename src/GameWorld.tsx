import { Suspense, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { Physics } from '@react-three/rapier';
import * as THREE from 'three';
import { useGameStore } from './store/useGameStore';
import { useLoadingStore } from './store/useLoadingStore';
import { AtmosphericEffects } from './components/rendering/AtmosphericEffects';
import { LightingSystem } from './components/rendering/LightingSystem';
import { PostProcessing } from './components/rendering/PostProcessing';
import { ProximityLightPool } from './components/rendering/ProximityLights';
import { SceneWarmup } from './components/rendering/SceneWarmup';
import { Terrain } from './components/world/Terrain';
import { FishingSystem } from './components/world/FishingSystem';
import { WildlifeWorld } from './components/wildlife/WildlifeWorld';
import { VegetationSystem } from './components/world/VegetationSystem';
import { WaterSystem } from './components/world/WaterSystem';
import { DarkForestAndRuins } from './components/locations/DarkForestAndRuins';
import { FamilyHouse } from './components/locations/FamilyHouse';
import { HouseInterior, TavernInterior } from './components/locations/Interiors';
import { MountainRoadAndBridge } from './components/locations/MountainRoadAndBridge';
import { RavenbrookVillage } from './components/locations/RavenbrookVillage';
import { PlayerController } from './components/character/PlayerController';

function SceneContent() {
  const currentZone = useGameStore((s) => s.currentZone);
  const worldBooted = useLoadingStore((s) => s.worldBooted);
  const assetsReady = useLoadingStore((s) => s.assetsReady);
  const isTavern = currentZone === 'tavern_interior';
  const isHouse = currentZone === 'house_interior';
  const isInterior = isTavern || isHouse;

  // Do not mount 3D meshes until LoadingManager has cached all required resources!
  if (!worldBooted && !assetsReady) {
    return null;
  }

  return (
    <>
      <LightingSystem />

      <Physics gravity={[0, -9.81, 0]}>
        {!isInterior && (
          <Suspense fallback={null}>
            <Terrain />
            <WaterSystem />
            <FishingSystem />
            <WildlifeWorld />
            <VegetationSystem />
            <MountainRoadAndBridge />
            <RavenbrookVillage />
            <FamilyHouse />
            <DarkForestAndRuins />
          </Suspense>
        )}

        {isTavern && (
          <Suspense fallback={null}>
            <TavernInterior />
          </Suspense>
        )}

        {isHouse && (
          <Suspense fallback={null}>
            <HouseInterior />
          </Suspense>
        )}

        <PlayerController />
      </Physics>

      <AtmosphericEffects />
      <ProximityLightPool />
      <PostProcessing />
      <SceneWarmup />
    </>
  );
}

export function GameWorld() {
  const renderScale = useGameStore((s) => s.renderScale);
  const [contextLost, setContextLost] = useState(false);

  return (
    <div className="absolute inset-0 w-full h-full touch-none-strict">
      <Canvas
        shadows="percentage"
        dpr={renderScale}
        camera={{ fov: 50, near: 0.25, far: 420, position: [-14, 14, 48] }}
        gl={{
          antialias: true,
          powerPreference: 'high-performance',
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.02,
          outputColorSpace: THREE.SRGBColorSpace,
        }}
        onCreated={({ gl }) => {
          gl.shadowMap.enabled = true;
          gl.shadowMap.type = THREE.PCFSoftShadowMap;
          const dom = gl.domElement;
          dom.addEventListener('webglcontextlost', (e) => {
            e.preventDefault();
            setContextLost(true);
          });
          dom.addEventListener('webglcontextrestored', () => {
            setContextLost(false);
          });
        }}
      >
        <color attach="background" args={['#a9dcf5']} />
        <SceneContent />
      </Canvas>

      {contextLost && (
        <div className="absolute inset-0 z-50 flex items-center justify-center bg-[#0b0d0f]/92 p-6 text-center">
          <div className="glass-panel max-w-sm rounded-sm p-6">
            <h2 className="font-display text-lg tracking-[0.2em] uppercase text-[#e6c57a] mb-2">
              Graphics Context Paused
            </h2>
            <p className="text-xs text-[#d8cbb2]/90 mb-4 leading-relaxed">
              Your device temporarily reclaimed WebGL memory. Lowering quality to LOW helps prevent pauses on mobile GPUs.
            </p>
            <button
              onClick={() => window.location.reload()}
              className="px-5 py-2.5 rounded-sm border border-[#d6b16a]/70 bg-[#d6b16a]/20 font-display text-xs tracking-[0.18em] uppercase text-[#faf0da]"
            >
              Reload World
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
