import { useEffect, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import gsap from 'gsap';
import * as THREE from 'three';
import { ZONE_METADATA, detectOutdoorZone, getSurfaceKind, getWalkSurfaceHeight } from '../../data/worldLayout';
import { useGameStore } from '../../store/useGameStore';
import { audioManager } from '../../systems/AudioManager';
import { interactableRegistry, playerRuntime } from '../../utils/playerState';
import { RiggedCharacter } from './HumanoidRig';

const GRAVITY = -22;
const WALK_SPEED = 5.4;
const RUN_SPEED = 10.6;
const JUMP_VEL = 8.4;

export function PlayerController() {
  const { camera, gl } = useThree();
  const groupRef = useRef<THREE.Group>(null);
  const [animState, setAnimState] = useState<
    'idle' | 'walk' | 'run' | 'jump' | 'land' | 'interact' | 'read' | 'dialogue'
  >('idle');
  const lastAnimRef = useRef(animState);

  const keysRef = useRef<Record<string, boolean>>({});
  const draggingRef = useRef(false);
  const lastMouseRef = useRef({ x: 0, y: 0 });
  const lookTargetRef = useRef(new THREE.Vector3());
  const desiredCamRef = useRef(new THREE.Vector3());
  const forwardRef = useRef(new THREE.Vector3());
  const rightRef = useRef(new THREE.Vector3());
  const moveDirRef = useRef(new THREE.Vector3());
  const fpsAccumRef = useRef({ frames: 0, time: 0 });
  const audioTimerRef = useRef(0);
  const zoneCheckRef = useRef(0);

  const phase = useGameStore((s) => s.phase);
  const activeDocumentId = useGameStore((s) => s.activeDocumentId);
  const activeDialogueId = useGameStore((s) => s.activeDialogueId);
  const showSettings = useGameStore((s) => s.showSettings);
  const showGallery = useGameStore((s) => s.showGallery);
  const showMap = useGameStore((s) => s.showMap);
  const introCutsceneActive = useGameStore((s) => s.introCutsceneActive);
  const setIntroCutsceneActive = useGameStore((s) => s.setIntroCutsceneActive);
  const teleportRequest = useGameStore((s) => s.teleportRequest);
  const clearTeleport = useGameStore((s) => s.clearTeleport);
  const setCameraDistance = useGameStore((s) => s.setCameraDistance);
  const setInteractPrompt = useGameStore((s) => s.setInteractPrompt);
  const setCurrentZone = useGameStore((s) => s.setCurrentZone);
  const setLightingPreset = useGameStore((s) => s.setLightingPreset);
  const markBridgeCrossed = useGameStore((s) => s.markBridgeCrossed);
  const setFpsEstimate = useGameStore((s) => s.setFpsEstimate);

  const uiBlocked =
    phase !== 'playing' ||
    Boolean(activeDocumentId) ||
    Boolean(activeDialogueId) ||
    showSettings ||
    showGallery ||
    showMap;

  // Handle teleport requests (fast travel, interior transitions, reset)
  useEffect(() => {
    if (!teleportRequest) return;
    const isInt =
      teleportRequest.zone === 'tavern_interior' || teleportRequest.zone === 'house_interior';
    playerRuntime.x = teleportRequest.x;
    playerRuntime.z = teleportRequest.z;
    playerRuntime.y =
      teleportRequest.y !== undefined
        ? teleportRequest.y
        : isInt
        ? 0
        : getWalkSurfaceHeight(teleportRequest.x, teleportRequest.z);
    playerRuntime.yaw = teleportRequest.yaw;
    playerRuntime.camYaw = teleportRequest.yaw;
    playerRuntime.verticalVel = 0;
    playerRuntime.speed = 0;
    playerRuntime.grounded = true;
    playerRuntime.inInterior = isInt ? (teleportRequest.zone as 'tavern_interior' | 'house_interior') : null;

    if (groupRef.current) {
      groupRef.current.position.set(playerRuntime.x, playerRuntime.y, playerRuntime.z);
      groupRef.current.rotation.y = playerRuntime.yaw;
    }

    if (teleportRequest.zone) {
      setCurrentZone(teleportRequest.zone);
      if (useGameStore.getState().autoLightingByZone) {
        setLightingPreset(ZONE_METADATA[teleportRequest.zone].defaultPreset, false);
      }
    }
    clearTeleport();
  }, [teleportRequest, clearTeleport, setCurrentZone, setLightingPreset]);

  // GSAP cinematic intro camera sweep from highland valley overlook behind Elias
  useEffect(() => {
    if (!introCutsceneActive || phase !== 'playing') return;
    const proxy = { progress: 0 };
    const startPos = new THREE.Vector3(playerRuntime.x - 10, playerRuntime.y + 11.5, playerRuntime.z + 18);
    const tween = gsap.to(proxy, {
      progress: 1,
      duration: 2.6,
      ease: 'power2.inOut',
      onUpdate: () => {
        const d = useGameStore.getState().cameraDistance;
        const endX = playerRuntime.x - Math.sin(playerRuntime.camYaw) * d;
        const endZ = playerRuntime.z - Math.cos(playerRuntime.camYaw) * d;
        const endY = Math.max(getWalkSurfaceHeight(endX, endZ) + 0.9, playerRuntime.y + 2.45);
        camera.position.lerpVectors(startPos, new THREE.Vector3(endX, endY, endZ), proxy.progress);
        camera.lookAt(playerRuntime.x + 2 * (1 - proxy.progress), playerRuntime.y + 1.8, playerRuntime.z - 8 * (1 - proxy.progress));
      },
      onComplete: () => {
        setIntroCutsceneActive(false);
      },
    });
    return () => {
      tween.kill();
    };
  }, [introCutsceneActive, phase, camera, setIntroCutsceneActive]);

  // Keyboard & mouse orbit / wheel listeners
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const code = e.code;
      keysRef.current[code] = true;

      const s = useGameStore.getState();
      if (s.phase !== 'playing') return;

      if (code === 'KeyE' && !s.activeDialogueId && !s.activeDocumentId) {
        const id = playerRuntime.nearestInteractableId;
        if (id) {
          const item = interactableRegistry.get(id);
          if (item) {
            playerRuntime.interactTimer = 0.45;
            item.onInteract();
          }
        }
      }
      if (code === 'KeyL' && !s.activeDialogueId) {
        audioManager.playSfx('parchment');
        s.openDocument(s.activeDocumentId === 'opening_letter' ? null : 'opening_letter');
      }
      if (code === 'KeyM') {
        s.toggleMap();
      }
      if (code === 'KeyG') {
        s.toggleGallery();
      }
      if (code === 'Escape') {
        if (s.activeDocumentId) s.openDocument(null);
        else if (s.activeDialogueId) s.openDialogue(null);
        else if (s.showGallery) s.toggleGallery(false);
        else if (s.showMap) s.toggleMap(false);
        else s.toggleSettings();
      }
      if (code === 'KeyC' && s.introCutsceneActive) {
        s.setIntroCutsceneActive(false);
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current[e.code] = false;
    };

    const dom = gl.domElement;
    const onPointerDown = (e: PointerEvent) => {
      audioManager.unlock();
      if (useGameStore.getState().phase !== 'playing') return;
      draggingRef.current = true;
      lastMouseRef.current = { x: e.clientX, y: e.clientY };
    };
    const onPointerUp = () => {
      draggingRef.current = false;
    };
    const onPointerMove = (e: PointerEvent) => {
      if (useGameStore.getState().phase !== 'playing') return;
      if (document.pointerLockElement === dom) {
        playerRuntime.camYaw -= e.movementX * 0.004;
        playerRuntime.camPitch = THREE.MathUtils.clamp(
          playerRuntime.camPitch + e.movementY * 0.0032,
          -0.12,
          0.95
        );
      } else if (draggingRef.current) {
        const dx = e.clientX - lastMouseRef.current.x;
        const dy = e.clientY - lastMouseRef.current.y;
        lastMouseRef.current = { x: e.clientX, y: e.clientY };
        playerRuntime.camYaw -= dx * 0.0052;
        playerRuntime.camPitch = THREE.MathUtils.clamp(
          playerRuntime.camPitch + dy * 0.004,
          -0.12,
          0.95
        );
      }
    };
    const onWheel = (e: WheelEvent) => {
      const cur = useGameStore.getState().cameraDistance;
      setCameraDistance(cur + Math.sign(e.deltaY) * 0.45);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    dom.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointermove', onPointerMove);
    dom.addEventListener('wheel', onWheel, { passive: true });
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      dom.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointermove', onPointerMove);
      dom.removeEventListener('wheel', onWheel);
    };
  }, [gl.domElement, setCameraDistance]);

  useFrame((state, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);

    // Light FPS meter pushed once every ~0.8s
    fpsAccumRef.current.frames += 1;
    fpsAccumRef.current.time += rawDelta;
    if (fpsAccumRef.current.time >= 0.8) {
      setFpsEstimate(Math.round(fpsAccumRef.current.frames / fpsAccumRef.current.time));
      fpsAccumRef.current.frames = 0;
      fpsAccumRef.current.time = 0;
    }

    // Gentle orbital camera preview behind title screen
    if (phase === 'title') {
      const t = state.clock.elapsedTime;
      camera.position.set(
        -8 + Math.sin(t * 0.08) * 14,
        14 + Math.sin(t * 0.06) * 2.5,
        46 + Math.cos(t * 0.08) * 8
      );
      camera.lookAt(0, 3.2, 4);
      if (groupRef.current) {
        groupRef.current.position.set(playerRuntime.x, playerRuntime.y, playerRuntime.z);
        groupRef.current.rotation.y = playerRuntime.yaw;
      }
      return;
    }

    // Movement input
    const k = keysRef.current;
    let inZ = 0;
    let inX = 0;
    if (!uiBlocked && !introCutsceneActive) {
      if (k.KeyW || k.ArrowUp) inZ += 1;
      if (k.KeyS || k.ArrowDown) inZ -= 1;
      if (k.KeyD || k.ArrowRight) inX += 1;
      if (k.KeyA || k.ArrowLeft) inX -= 1;
    }
    const wantRun = Boolean(k.ShiftLeft || k.ShiftRight);
    const hasInput = inX !== 0 || inZ !== 0;

    forwardRef.current.set(Math.sin(playerRuntime.camYaw), 0, Math.cos(playerRuntime.camYaw)).normalize();
    rightRef.current.set(-forwardRef.current.z, 0, forwardRef.current.x).normalize();

    moveDirRef.current
      .set(0, 0, 0)
      .addScaledVector(forwardRef.current, inZ)
      .addScaledVector(rightRef.current, inX);
    if (moveDirRef.current.lengthSq() > 0) {
      moveDirRef.current.normalize();
    }

    const targetSpeed = hasInput ? (wantRun ? RUN_SPEED : WALK_SPEED) : 0;
    playerRuntime.speed = THREE.MathUtils.lerp(
      playerRuntime.speed,
      targetSpeed,
      1 - Math.exp(-dt * (hasInput ? 9.5 : 11.5))
    );
    playerRuntime.isRunning = wantRun && playerRuntime.speed > 6.2;

    if (playerRuntime.speed > 0.08 && !uiBlocked) {
      let nx = playerRuntime.x + moveDirRef.current.x * playerRuntime.speed * dt;
      let nz = playerRuntime.z + moveDirRef.current.z * playerRuntime.speed * dt;

      if (playerRuntime.inInterior) {
        nx = THREE.MathUtils.clamp(nx, -7.2, 7.2);
        const minZ =
          playerRuntime.inInterior === 'house_interior' && useGameStore.getState().secretRoomOpen
            ? -8.2
            : -4.2;
        nz = THREE.MathUtils.clamp(nz, minZ, 7.6);
      } else {
        // Keep Elias comfortably within the playable valley & prevent swimming out of bounds
        const rad = Math.hypot(nx, nz);
        if (rad > 104) {
          nx *= 104 / rad;
          nz *= 104 / rad;
        }
      }

      playerRuntime.x = nx;
      playerRuntime.z = nz;

      // Smooth character yaw rotation
      if (hasInput) {
        const targetYaw = Math.atan2(moveDirRef.current.x, moveDirRef.current.z);
        let diff = targetYaw - playerRuntime.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        playerRuntime.yaw += diff * (1 - Math.exp(-dt * 12));
      }

      // Footsteps SFX
      if (playerRuntime.grounded && playerRuntime.speed > 1.2) {
        const surface = playerRuntime.inInterior ? 'wood' : getSurfaceKind(playerRuntime.x, playerRuntime.z);
        audioManager.playFootstep(surface, playerRuntime.isRunning);
      }
    }

    // Jump & gravity
    const groundY = playerRuntime.inInterior
      ? 0
      : getWalkSurfaceHeight(playerRuntime.x, playerRuntime.z);

    if (!uiBlocked && !introCutsceneActive && k.Space && playerRuntime.grounded) {
      playerRuntime.verticalVel = JUMP_VEL;
      playerRuntime.grounded = false;
    }

    playerRuntime.verticalVel += GRAVITY * dt;
    playerRuntime.y += playerRuntime.verticalVel * dt;
    if (playerRuntime.y <= groundY) {
      if (!playerRuntime.grounded && playerRuntime.verticalVel < -4) {
        playerRuntime.landTimer = 0.2;
      }
      playerRuntime.y = groundY;
      playerRuntime.verticalVel = 0;
      playerRuntime.grounded = true;
    }

    if (playerRuntime.landTimer > 0) playerRuntime.landTimer -= dt;
    if (playerRuntime.interactTimer > 0) playerRuntime.interactTimer -= dt;

    // Resolve animation state
    let nextAnim: typeof animState = 'idle';
    if (activeDocumentId) nextAnim = 'read';
    else if (activeDialogueId) nextAnim = 'dialogue';
    else if (playerRuntime.interactTimer > 0) nextAnim = 'interact';
    else if (!playerRuntime.grounded) nextAnim = 'jump';
    else if (playerRuntime.landTimer > 0) nextAnim = 'land';
    else if (playerRuntime.speed > 6.5) nextAnim = 'run';
    else if (playerRuntime.speed > 0.45) nextAnim = 'walk';
    playerRuntime.animState = nextAnim;
    if (nextAnim !== lastAnimRef.current) {
      lastAnimRef.current = nextAnim;
      setAnimState(nextAnim);
    }

    // Update Elias mesh transform directly (zero React re-render)
    if (groupRef.current) {
      groupRef.current.position.set(playerRuntime.x, playerRuntime.y, playerRuntime.z);
      groupRef.current.rotation.y = playerRuntime.yaw;
    }

    // Smooth cinematic shoulder third-person camera with terrain collision clamping
    if (!introCutsceneActive) {
      const dist = playerRuntime.inInterior
        ? Math.min(useGameStore.getState().cameraDistance, 4.9)
        : useGameStore.getState().cameraDistance;
      const pitch = playerRuntime.camPitch;
      const horiz = Math.cos(pitch) * dist;
      const vert = Math.sin(pitch) * dist + 1.85;
      const shoulder = playerRuntime.inInterior ? 0.35 : 0.55;

      let camX = playerRuntime.x - Math.sin(playerRuntime.camYaw) * horiz + rightRef.current.x * shoulder;
      let camZ = playerRuntime.z - Math.cos(playerRuntime.camYaw) * horiz + rightRef.current.z * shoulder;
      let camY = playerRuntime.y + vert;

      if (playerRuntime.inInterior) {
        camX = THREE.MathUtils.clamp(camX, -7.6, 7.6);
        camZ = THREE.MathUtils.clamp(camZ, -8.3, 7.9);
        camY = THREE.MathUtils.clamp(camY, 0.9, 4.5);
      } else {
        const minCamY = getWalkSurfaceHeight(camX, camZ) + 0.72;
        if (camY < minCamY) camY = minCamY;
      }

      desiredCamRef.current.set(camX, camY, camZ);
      camera.position.lerp(desiredCamRef.current, 1 - Math.exp(-dt * 11));

      lookTargetRef.current.set(
        playerRuntime.x + rightRef.current.x * (shoulder * 0.45),
        playerRuntime.y + 1.52,
        playerRuntime.z + rightRef.current.z * (shoulder * 0.45)
      );
      camera.lookAt(lookTargetRef.current);
    }

    // Periodic zone, bridge quest, interactable & spatial audio updates (~12 Hz)
    zoneCheckRef.current += dt;
    if (zoneCheckRef.current >= 0.08) {
      zoneCheckRef.current = 0;

      if (!playerRuntime.inInterior) {
        const z = detectOutdoorZone(playerRuntime.x, playerRuntime.z);
        const s = useGameStore.getState();
        if (z !== s.currentZone) {
          setCurrentZone(z);
          if (s.autoLightingByZone) {
            setLightingPreset(ZONE_METADATA[z].defaultPreset, false);
          }
        }
        if (playerRuntime.z < 34 && !s.hasCrossedBridge) {
          markBridgeCrossed();
        }
      }

      // Find nearest interactable inside current space
      let bestId: string | null = null;
      let bestDist = Infinity;
      interactableRegistry.forEach((it) => {
        if (playerRuntime.inInterior && it.interiorOnly !== playerRuntime.inInterior) return;
        if (!playerRuntime.inInterior && it.interiorOnly) return;
        const d = Math.hypot(playerRuntime.x - it.x, playerRuntime.z - it.z);
        if (d < it.radius && d < bestDist) {
          bestDist = d;
          bestId = it.id;
        }
      });
      playerRuntime.nearestInteractableId = bestId;
      if (bestId) {
        const it = interactableRegistry.get(bestId)!;
        setInteractPrompt({ id: it.id, label: it.label, hint: it.hint ?? 'E' });
      } else {
        setInteractPrompt(null);
      }
    }

    audioTimerRef.current += dt;
    if (audioTimerRef.current >= 0.16) {
      audioTimerRef.current = 0;
      const st = useGameStore.getState();
      audioManager.updateSpatial(
        playerRuntime.x,
        playerRuntime.z,
        st.currentZone,
        st.weather,
        st.phase === 'playing'
      );
    }
  });

  const currentZone = useGameStore((s) => s.currentZone);
  const carryLantern =
    currentZone === 'dark_forest' ||
    currentZone === 'ancient_ruins' ||
    currentZone === 'house_interior' ||
    currentZone === 'tavern_interior';

  return (
    <group ref={groupRef} position={[playerRuntime.x, playerRuntime.y, playerRuntime.z]}>
      <RiggedCharacter
        model="elias"
        animState={animState}
        targetHeight={1.82}
        tintColor="#e6dfd2"
        hasLantern={carryLantern}
        hideWeapon
      />
    </group>
  );
}
