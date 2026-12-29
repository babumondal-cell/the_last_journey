import { useEffect, useRef } from 'react';
import { useThree } from '@react-three/fiber';
import { useLoadingStore } from '../../store/useLoadingStore';
import { prefetchInteriorModels } from '../../systems/LoadingManager';

function nextFrame(): Promise<void> {
  return new Promise((resolve) => requestAnimationFrame(() => resolve()));
}

// Lives inside <Canvas>. Once critical assets are cached & React commits the destination scene,
// executes real GPU shader preparation (compileAsync), shadow/lighting warmup, and a warm render frame.
// Never invents per-shader percentages — moves explicitly between milestone phases (90 -> 95 -> 98 -> 100).
export function SceneWarmup() {
  const { gl, scene, camera } = useThree();
  const runId = useLoadingStore((s) => s.runId);
  const assetsReady = useLoadingStore((s) => s.assetsReady);
  const warmedRunRef = useRef<number>(-1);

  useEffect(() => {
    const initialState = useLoadingStore.getState();
    if (!assetsReady || initialState.stage === 'error' || initialState.stage === 'ready') return;
    if (warmedRunRef.current === runId) return;
    warmedRunRef.current = runId;

    let cancelled = false;
    const isStale = () => cancelled || useLoadingStore.getState().runId !== runId;

    (async () => {
      const store = useLoadingStore.getState();
      const targetZone = store.targetZone;

      // Stage 4 completion: allow two frames for React/R3F/InstancedMesh matrices & colliders to commit
      store.setProgress(82, 'materials', 'PREPARING SCENE', 'Preparing scene and materials...');
      await nextFrame();
      if (isStale()) return;
      store.setProgress(88, 'materials', 'PREPARING SCENE', 'Building terrain and lighting...');
      await nextFrame();
      if (isStale()) return;

      // Stage 5a: Explicit shader compilation milestone (no invented per-shader percentage!)
      store.setProgress(90, 'shaders', 'PREPARING SHADERS', 'Preparing shaders...');
      await nextFrame();
      if (isStale()) return;

      try {
        if (typeof gl.compileAsync === 'function') {
          await gl.compileAsync(scene, camera);
        } else {
          gl.compile(scene, camera);
        }
      } catch (err) {
        console.warn('[SceneWarmup] compileAsync fallback to sync compile:', err);
        try {
          gl.compile(scene, camera);
        } catch {
          // Keep going safely; render frame below will compile remaining programs
        }
      }
      if (isStale()) return;

      // Stage 5b: Lighting & shadow map preparation
      store.setProgress(95, 'shaders', 'PREPARING LIGHTING', 'Preparing lighting...');
      gl.shadowMap.needsUpdate = true;
      await nextFrame();
      if (isStale()) return;

      // Stage 5c: Warm render pass into WebGL backbuffer so textures & materials upload before fade-out
      store.setProgress(98, 'finalizing', 'FINALIZING GRAPHICS', 'Finalizing graphics...');
      try {
        gl.render(scene, camera);
      } catch (err) {
        console.warn('[SceneWarmup] warm render warning:', err);
      }
      await nextFrame();
      if (isStale()) return;

      // Stage 6: 100% — only emitted after tracked assets AND GPU preparation completed!
      store.markZoneWarmed(targetZone);
      store.finishRun(runId);
      // Quietly prefetch interior-only GLBs in background so entering doors needs no loading screen
      if (targetZone !== 'tavern_interior' && targetZone !== 'house_interior') {
        void prefetchInteriorModels();
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [assetsReady, runId, gl, scene, camera]);

  return null;
}
