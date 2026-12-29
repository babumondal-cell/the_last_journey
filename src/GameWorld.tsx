import { Suspense } from 'react';
import { Canvas } from '@react-three/fiber';
import { Physics } from '@react-three/rapier';
import * as THREE from 'three';
import { useGameStore } from './store/useGameStore';
import { AtmosphericEffects } from './components/rendering/AtmosphericEffects';
import { LightingSystem } from './components/rendering/LightingSystem';
import { PostProcessing } from './components/rendering/PostProcessing';
import { Terrain } from './components/world/Terrain';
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
  const isTavern = currentZone === 'tavern_interior';
  const isHouse = currentZone === 'house_interior';
  const isInterior = isTavern || isHouse;

  return (
    <>
      <LightingSystem />

      <Physics gravity={[0, -9.81, 0]}>
        {!isInterior && (
          <Suspense fallback={null}>
            <Terrain />
            <WaterSystem />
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
      <PostProcessing />
    </>
  );
}

export function GameWorld() {
  const renderScale = useGameStore((s) => s.renderScale);

  return (
    <div className="absolute inset-0 w-full h-full">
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
        }}
      >
        <color attach="background" args={['#b9ad95']} />
        <SceneContent />
      </Canvas>
    </div>
  );
}
