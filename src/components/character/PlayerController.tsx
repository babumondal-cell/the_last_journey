import { useEffect, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import gsap from 'gsap';
import * as THREE from 'three';
import {
  LANDMARKS,
  WATER_LEVEL,
  ZONE_METADATA,
  detectOutdoorZone,
  getBridgeDeckInfluence,
  getSurfaceKind,
  getTerrainHeight,
  getTerrainSlope,
  getWalkSurfaceHeight,
} from '../../data/worldLayout';
import { useGameStore } from '../../store/useGameStore';
import { useLoadingStore } from '../../store/useLoadingStore';
import { audioManager } from '../../systems/AudioManager';
import {
  classifyWaterState,
  getColliderCount,
  getWaterDepthAt,
  resolveCameraCollision,
  resolvePlayerCollisions,
} from '../../utils/collisionWorld';
import { consumeMobileCameraDelta, mobileInput } from '../../utils/mobileInput';
import { fishingRuntime, interactableRegistry, playerRuntime, type PlayerAnimState } from '../../utils/playerState';
import { wildlifeRegistry } from '../../systems/wildlife/AnimalRegistry';
import { raycastAimTarget } from '../../systems/wildlife/AnimalCombat';
import { wildlifeActions } from '../wildlife/WildlifeWorld';
import { EliasTraveler } from './HumanoidRig';

const GRAVITY = -22;
const WALK_SPEED = 5.1;
const CROUCH_SPEED = 2.6;
const SHALLOW_SPEED = 3.4;
const SWIM_SPEED = 4.0;
const RUN_SPEED = 8.4;
const JUMP_VEL = 8.4;
const MAX_SLOPE = 0.88; // Prevents walking up sheer rocky cliffs (~41°)

// Water ripple rings + droplets visible whenever Elias wades or swims in the river!
function WaterSplashFX() {
  const ringRef = useRef<THREE.Mesh>(null);
  const dropsRef = useRef<THREE.Group>(null);

  useFrame((state) => {
    const ws = playerRuntime.waterState;
    const active = ws === 'shallow' || ws === 'deep';
    const t = state.clock.elapsedTime;
    if (ringRef.current) {
      ringRef.current.visible = active;
      if (active) {
        const pulse = (t * (playerRuntime.speed > 0.6 ? 1.8 : 0.75)) % 1;
        ringRef.current.position.set(playerRuntime.x, WATER_LEVEL + 0.04, playerRuntime.z);
        ringRef.current.scale.setScalar(0.55 + pulse * 1.45);
        (ringRef.current.material as THREE.MeshBasicMaterial).opacity = (1 - pulse) * 0.55;
      }
    }
    if (dropsRef.current) {
      dropsRef.current.visible = active && playerRuntime.speed > 0.5;
      if (dropsRef.current.visible) {
        dropsRef.current.position.set(playerRuntime.x, WATER_LEVEL + 0.06, playerRuntime.z);
        dropsRef.current.children.forEach((d, i) => {
          const ph = (t * 2.6 + i * 0.17) % 1;
          const a = i * (Math.PI * 2 / 8) + t * 0.8;
          d.position.set(Math.cos(a) * (0.28 + ph * 0.85), Math.sin(ph * Math.PI) * 0.42, Math.sin(a) * (0.28 + ph * 0.85));
          d.scale.setScalar((1 - ph) * 0.09);
        });
      }
    }
  });

  return (
    <group>
      <mesh ref={ringRef} rotation={[-Math.PI / 2, 0, 0]} visible={false}>
        <ringGeometry args={[0.42, 0.54, 24]} />
        <meshBasicMaterial color="#d9ecef" transparent opacity={0.45} depthWrite={false} />
      </mesh>
      <group ref={dropsRef} visible={false}>
        {Array.from({ length: 8 }).map((_, i) => (
          <mesh key={i}>
            <sphereGeometry args={[1, 6, 6]} />
            <meshBasicMaterial color="#e4f2f4" transparent opacity={0.75} />
          </mesh>
        ))}
      </group>
    </group>
  );
}

export function PlayerController() {
  const { camera, gl } = useThree();
  const groupRef = useRef<THREE.Group>(null);
  const [animState, setAnimState] = useState<PlayerAnimState>('idle');
  const [displaySpeed, setDisplaySpeed] = useState(0);
  const lastAnimRef = useRef<PlayerAnimState>('idle');

  const keysRef = useRef<Record<string, boolean>>({});
  const draggingRef = useRef(false);
  const pointerTravelRef = useRef(0);
  const aimToggledRef = useRef(false);
  const rightAimHeldRef = useRef(false);
  const curDistRef = useRef(6.2);
  const curShoulderRef = useRef(0.48);
  const curPivotYRef = useRef(1.48);
  const touchDeltaBufRef = useRef({ x: 0, y: 0 });
  const lastMouseRef = useRef({ x: 0, y: 0 });
  const lookTargetRef = useRef(new THREE.Vector3());
  const desiredCamRef = useRef(new THREE.Vector3());
  const forwardRef = useRef(new THREE.Vector3());
  const rightRef = useRef(new THREE.Vector3());
  const moveDirRef = useRef(new THREE.Vector3());
  const aimDirRef = useRef(new THREE.Vector3());
  const fpsAccumRef = useRef({ frames: 0, time: 0, lowStreak: 0, cooldown: 0 });
  const audioTimerRef = useRef(0);
  const zoneCheckRef = useRef(0);
  const waterStepRef = useRef(0);

  const phase = useGameStore((s) => s.phase);
  const activeDocumentId = useGameStore((s) => s.activeDocumentId);
  const activeDialogueId = useGameStore((s) => s.activeDialogueId);
  const showSettings = useGameStore((s) => s.showSettings);
  const showGallery = useGameStore((s) => s.showGallery);
  const showMap = useGameStore((s) => s.showMap);
  const showInventory = useGameStore((s) => s.showInventory);
  const playerDead = useGameStore((s) => s.playerDead);
  const harvestModal = useGameStore((s) => s.harvestModal);
  const isSittingAtFire = useGameStore((s) => s.isSittingAtFire);
  const setSittingAtFire = useGameStore((s) => s.setSittingAtFire);
  const setWaterState = useGameStore((s) => s.setWaterState);
  const damageHealth = useGameStore((s) => s.damageHealth);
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
  const loadingVisible = useLoadingStore((s) => s.visible);

  const uiBlocked =
    phase !== 'playing' ||
    loadingVisible ||
    playerDead ||
    Boolean(harvestModal) ||
    Boolean(activeDocumentId) ||
    Boolean(activeDialogueId) ||
    showSettings ||
    showGallery ||
    showMap ||
    showInventory;

  // Expose live runtime metrics & safe test hook for automated gameplay verification (Tests 1-10)
  useEffect(() => {
    (window as unknown as Record<string, unknown>).__TLJ_DEBUG__ = {
      getState: () => ({
        x: Number(playerRuntime.x.toFixed(2)),
        y: Number(playerRuntime.y.toFixed(2)),
        z: Number(playerRuntime.z.toFixed(2)),
        yaw: Number(playerRuntime.yaw.toFixed(2)),
        speed: Number(playerRuntime.speed.toFixed(2)),
        animState: playerRuntime.animState,
        waterState: playerRuntime.waterState,
        waterDepth: Number(playerRuntime.waterDepth.toFixed(2)),
        lastHitId: playerRuntime.lastHitId,
        lastHitTag: playerRuntime.lastHitTag,
        inInterior: playerRuntime.inInterior,
        colliders: getColliderCount(),
        drawCalls: playerRuntime.drawCalls,
        triangles: playerRuntime.triangles,
        zone: useGameStore.getState().currentZone,
        health: useGameStore.getState().health,
        isSitting: useGameStore.getState().isSittingAtFire,
        doorsOpen: useGameStore.getState().doorsOpen,
        inventory: useGameStore.getState().inventory.map((i) => i.id),
      }),
      teleport: (x: number, z: number, yaw = Math.PI, zone?: 'mountain_road' | 'ravenbrook' | 'family_house' | 'dark_forest' | 'ancient_ruins') => {
        useGameStore.getState().teleportTo(x, z, yaw, zone);
      },
      interact: () => {
        const id = playerRuntime.nearestInteractableId;
        if (id) {
          interactableRegistry.get(id)?.onInteract();
          return id;
        }
        return null;
      },
      getAnimals: () =>
        wildlifeRegistry.animals.map((a) => ({
          id: a.id,
          speciesId: a.speciesId,
          name: a.name,
          x: Number(a.x.toFixed(2)),
          y: Number(a.y.toFixed(2)),
          z: Number(a.z.toFixed(2)),
          yaw: Number(a.yaw.toFixed(2)),
          state: a.state,
          health: a.health,
          maxHealth: a.maxHealth,
        })),
      poseAnimal: (id: string, x: number, z: number, yaw = 0, st: typeof wildlifeRegistry.animals[number]['state'] = 'idle', speed = 0) => {
        const a = wildlifeRegistry.animals.find((it) => it.id === id);
        if (!a) return false;
        a.x = x;
        a.z = z;
        a.homeX = x;
        a.homeZ = z;
        a.goalX = x;
        a.goalZ = z;
        a.y = getTerrainHeight(x, z);
        a.yaw = yaw;
        a.state = st;
        a.speed = speed;
        a.stateTimer = 30;
        a.decisionTimer = 30;
        a.targetPlayer = false;
        a.targetAnimalId = null;
        return true;
      },
    };
  }, []);

  // Handle teleport requests (fast travel, interior transitions, save restore, reset)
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
    playerRuntime.isSitting = false;
    playerRuntime.waterState = 'dry';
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

  // GSAP cinematic intro sweep behind Elias (waits until loading screen finishes fading out!)
  useEffect(() => {
    if (!introCutsceneActive || phase !== 'playing' || loadingVisible) return;
    const proxy = { progress: 0 };
    const startPos = new THREE.Vector3(playerRuntime.x - 9, playerRuntime.y + 8.5, playerRuntime.z + 14);
    const tween = gsap.to(proxy, {
      progress: 1,
      duration: 2.2,
      ease: 'power2.inOut',
      onUpdate: () => {
        const d = useGameStore.getState().cameraDistance;
        const endX = playerRuntime.x - Math.sin(playerRuntime.camYaw) * d;
        const endZ = playerRuntime.z - Math.cos(playerRuntime.camYaw) * d;
        const endY = Math.max(getWalkSurfaceHeight(endX, endZ) + 0.9, playerRuntime.y + 2.35);
        camera.position.lerpVectors(startPos, new THREE.Vector3(endX, endY, endZ), proxy.progress);
        camera.lookAt(playerRuntime.x, playerRuntime.y + 1.65, playerRuntime.z - 6 * (1 - proxy.progress));
      },
      onComplete: () => setIntroCutsceneActive(false),
    });
    return () => {
      tween.kill();
    };
  }, [introCutsceneActive, phase, loadingVisible, camera, setIntroCutsceneActive]);

  // Keyboard & mouse orbit / wheel listeners
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const code = e.code;
      keysRef.current[code] = true;
      const s = useGameStore.getState();
      if (s.phase !== 'playing' || useLoadingStore.getState().visible) return;

      if (code === 'KeyE' && !s.activeDialogueId && !s.activeDocumentId) {
        if (s.isSittingAtFire) {
          s.setSittingAtFire(false);
          playerRuntime.isSitting = false;
          return;
        }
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
      if (code === 'KeyI' && !s.activeDialogueId) {
        s.toggleInventory();
      }
      if (code === 'KeyM') {
        s.toggleMap();
      }
      if (code === 'KeyG') {
        s.toggleGallery();
      }
      if (code === 'F5') {
        e.preventDefault();
        s.saveGame(playerRuntime.x, playerRuntime.y, playerRuntime.z, playerRuntime.yaw);
      }
      if (code === 'Escape') {
        if (s.activeDocumentId) s.openDocument(null);
        else if (s.activeDialogueId) s.openDialogue(null);
        else if (s.showInventory) s.toggleInventory(false);
        else if (s.showGallery) s.toggleGallery(false);
        else if (s.showMap) s.toggleMap(false);
        else s.toggleSettings();
      }
      if (code === 'KeyV' && !s.activeDialogueId && !s.activeDocumentId && !s.showSettings && !s.showMap && !s.showInventory) {
        aimToggledRef.current = !aimToggledRef.current;
      }
      if (code === 'KeyC') {
        if (s.introCutsceneActive) {
          s.setIntroCutsceneActive(false);
        } else if (!s.activeDocumentId && !s.activeDialogueId && !s.showSettings && !s.showMap && !s.showInventory) {
          playerRuntime.crouchToggled = !playerRuntime.crouchToggled;
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current[e.code] = false;
    };
    const onBlur = () => {
      keysRef.current = {};
    };

    const dom = gl.domElement;
    const onPointerLockChange = () => {
      playerRuntime.pointerLocked = document.pointerLockElement === dom;
      if (!playerRuntime.pointerLocked && !rightAimHeldRef.current) {
        draggingRef.current = false;
      }
    };
    const onPointerDown = (e: PointerEvent) => {
      audioManager.unlock();
      const s = useGameStore.getState();
      if (s.phase !== 'playing' || useLoadingStore.getState().visible) return;
      if (s.activeDocumentId || s.activeDialogueId || s.showSettings || s.showMap || s.showInventory || s.showGallery || s.harvestModal || s.playerDead) return;
      if (e.button === 2) {
        e.preventDefault();
        rightAimHeldRef.current = true;
        if (document.pointerLockElement !== dom) {
          try {
            const p = dom.requestPointerLock?.() as unknown as Promise<void> | undefined;
            p?.catch?.(() => {});
          } catch {
            // Pointer lock optional if unsupported or blocked by sandbox
          }
        }
        return;
      }
      if (e.button !== 0) return;
      if (document.pointerLockElement === dom) {
        // Pointer-locked PC combat: left-click immediately attacks/shoots active weapon!
        wildlifeActions.attackActive();
        return;
      }
      draggingRef.current = true;
      pointerTravelRef.current = 0;
      lastMouseRef.current = { x: e.clientX, y: e.clientY };
    };
    const onPointerUp = (e: PointerEvent) => {
      if (e.button === 2) {
        rightAimHeldRef.current = false;
        return;
      }
      if (e.button === 0 && draggingRef.current) {
        draggingRef.current = false;
        const s = useGameStore.getState();
        // Clean quick left-click (< 6px drag) fires active weapon when unlocked!
        if (
          pointerTravelRef.current < 6 &&
          s.phase === 'playing' &&
          !s.activeDocumentId &&
          !s.activeDialogueId &&
          !s.showSettings &&
          !s.showMap &&
          !s.showInventory &&
          !s.showGallery &&
          !s.harvestModal &&
          !s.playerDead
        ) {
          wildlifeActions.attackActive();
        }
      }
    };
    const onPointerMove = (e: PointerEvent) => {
      const s = useGameStore.getState();
      if (s.phase !== 'playing' || useLoadingStore.getState().visible) return;
      const sensH = s.mouseSensitivity;
      const sensV = s.mouseSensitivity * s.mouseSensitivityY;
      if (document.pointerLockElement === dom) {
        playerRuntime.camYaw -= e.movementX * 0.0038 * sensH;
        playerRuntime.camPitch = THREE.MathUtils.clamp(playerRuntime.camPitch + e.movementY * 0.003 * sensV, -0.26, 1.02);
      } else if (draggingRef.current) {
        const dx = e.clientX - lastMouseRef.current.x;
        const dy = e.clientY - lastMouseRef.current.y;
        pointerTravelRef.current += Math.hypot(dx, dy);
        lastMouseRef.current = { x: e.clientX, y: e.clientY };
        playerRuntime.camYaw -= dx * 0.005 * sensH;
        playerRuntime.camPitch = THREE.MathUtils.clamp(playerRuntime.camPitch + dy * 0.0038 * sensV, -0.26, 1.02);
      }
    };
    const onContextMenu = (e: MouseEvent) => e.preventDefault();
    const onWheel = (e: WheelEvent) => {
      setCameraDistance(useGameStore.getState().cameraDistance + Math.sign(e.deltaY) * 0.45);
    };

    document.addEventListener('pointerlockchange', onPointerLockChange);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    dom.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointermove', onPointerMove);
    dom.addEventListener('wheel', onWheel, { passive: true });
    dom.addEventListener('contextmenu', onContextMenu);
    return () => {
      document.removeEventListener('pointerlockchange', onPointerLockChange);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      dom.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointermove', onPointerMove);
      dom.removeEventListener('wheel', onWheel);
      dom.removeEventListener('contextmenu', onContextMenu);
    };
  }, [gl.domElement, setCameraDistance]);

  useFrame((state, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);

    // Lightweight perf monitor + conservative adaptive quality watchdog (ignores startup & screenshot spikes)
    fpsAccumRef.current.frames += 1;
    fpsAccumRef.current.time += rawDelta;
    if (fpsAccumRef.current.cooldown > 0) fpsAccumRef.current.cooldown -= rawDelta;
    if (fpsAccumRef.current.time >= 0.85) {
      const fps = Math.round(fpsAccumRef.current.frames / fpsAccumRef.current.time);
      setFpsEstimate(fps);
      playerRuntime.drawCalls = gl.info.render.calls;
      playerRuntime.triangles = gl.info.render.triangles;
      const st = useGameStore.getState();
      if (
        st.phase === 'playing' &&
        st.adaptiveQuality &&
        !document.hidden &&
        state.clock.elapsedTime > 7 &&
        fpsAccumRef.current.cooldown <= 0 &&
        fps > 3
      ) {
        if (fps < 16 && st.quality !== 'LOW') {
          fpsAccumRef.current.lowStreak += 1;
          if (fpsAccumRef.current.lowStreak >= 12) {
            const nextQ = st.quality === 'HIGH' ? 'MEDIUM' : 'LOW';
            st.setQuality(nextQ);
            st.pushToast('Graphics Adjusted', `Switched to ${nextQ} quality for smoother playback.`);
            fpsAccumRef.current.lowStreak = 0;
            fpsAccumRef.current.cooldown = 20;
          }
        } else {
          fpsAccumRef.current.lowStreak = Math.max(0, fpsAccumRef.current.lowStreak - 1);
        }
      }
      fpsAccumRef.current.frames = 0;
      fpsAccumRef.current.time = 0;
    }

    // Release pointer lock automatically if menus open or player dies
    if (uiBlocked && document.pointerLockElement === gl.domElement) {
      document.exitPointerLock?.();
    }

    // Apply multi-touch right-side camera drag with smooth velocity damping (portrait & landscape!)
    if (phase === 'playing' && !uiBlocked) {
      const { dx, dy } = consumeMobileCameraDelta();
      const tb = touchDeltaBufRef.current;
      tb.x += dx;
      tb.y += dy;
      const damp = 1 - Math.exp(-dt * 18);
      const stepX = tb.x * damp;
      const stepY = tb.y * damp;
      tb.x -= stepX;
      tb.y -= stepY;
      if (Math.abs(stepX) > 0.001 || Math.abs(stepY) > 0.001) {
        playerRuntime.camYaw -= stepX * 0.0058;
        playerRuntime.camPitch = THREE.MathUtils.clamp(playerRuntime.camPitch + stepY * 0.0044, -0.26, 1.02);
      }
    }

    if (phase === 'title') {
      const t = state.clock.elapsedTime;
      camera.position.set(-8 + Math.sin(t * 0.08) * 14, 14 + Math.sin(t * 0.06) * 2.5, 46 + Math.cos(t * 0.08) * 8);
      camera.lookAt(0, 3.2, 4);
      if (groupRef.current) {
        groupRef.current.position.set(playerRuntime.x, playerRuntime.y, playerRuntime.z);
        groupRef.current.rotation.y = playerRuntime.yaw;
      }
      return;
    }

    const k = keysRef.current;
    let inZ = 0;
    let inX = 0;
    let analogMag = 1;
    if (!uiBlocked && !introCutsceneActive) {
      if (k.KeyW || k.ArrowUp) inZ += 1;
      if (k.KeyS || k.ArrowDown) inZ -= 1;
      if (k.KeyD || k.ArrowRight) inX += 1;
      if (k.KeyA || k.ArrowLeft) inX -= 1;

      // Seamless multi-touch virtual joystick analog input
      if (mobileInput.magnitude > 0.01) {
        inX += mobileInput.moveX;
        inZ += mobileInput.moveY;
        analogMag = Math.max(0.28, mobileInput.magnitude);
      }
    }
    const wantRun = Boolean(k.ShiftLeft || k.ShiftRight || mobileInput.runHeld || mobileInput.runLatched);
    const hasInput = Math.hypot(inX, inZ) > 0.05;
    const holdCrouch = Boolean(k.ControlLeft || k.ControlRight);

    // Cancel gentle idle wait if player walks away; lock movement strictly during cast/bite/reel/scoop
    if (fishingRuntime.active && fishingRuntime.mode === 'waiting' && hasInput) {
      fishingRuntime.cancelPressed = true;
    }
    const fishingLocked =
      fishingRuntime.active &&
      fishingRuntime.mode !== 'waiting';
    if (fishingLocked) {
      inX = 0;
      inZ = 0;
    }

    // Stand up smoothly if player presses movement while resting at a campfire
    if (isSittingAtFire && (hasInput || k.Space || mobileInput.jumpPressed)) {
      setSittingAtFire(false);
      playerRuntime.isSitting = false;
      mobileInput.jumpPressed = false;
    }

    // Water volume detection
    const onBridge = !playerRuntime.inInterior && getBridgeDeckInfluence(playerRuntime.x, playerRuntime.z) > 0.5;
    const rawBedY = playerRuntime.inInterior ? 0 : getTerrainHeight(playerRuntime.x, playerRuntime.z);
    const depth = playerRuntime.inInterior ? 0 : getWaterDepthAt(playerRuntime.x, playerRuntime.z, rawBedY);
    playerRuntime.waterDepth = depth;
    const isSwimming = !playerRuntime.inInterior && !onBridge && depth >= 1.05;

    // Auto-stand from crouch when sprinting, jumping, swimming, sitting, or fishing!
    if ((wantRun && hasInput) || isSwimming || isSittingAtFire || fishingRuntime.active || k.Space || mobileInput.jumpPressed) {
      playerRuntime.crouchToggled = false;
      mobileInput.crouchLatched = false;
    }
    const isCrouching =
      !isSwimming &&
      !isSittingAtFire &&
      !fishingRuntime.active &&
      playerRuntime.grounded &&
      !wantRun &&
      (playerRuntime.crouchToggled || holdCrouch || mobileInput.crouchLatched);
    playerRuntime.isCrouching = isCrouching;

    forwardRef.current.set(Math.sin(playerRuntime.camYaw), 0, Math.cos(playerRuntime.camYaw)).normalize();
    rightRef.current.set(-forwardRef.current.z, 0, forwardRef.current.x).normalize();

    moveDirRef.current
      .set(0, 0, 0)
      .addScaledVector(forwardRef.current, inZ)
      .addScaledVector(rightRef.current, inX);
    if (moveDirRef.current.lengthSq() > 0) moveDirRef.current.normalize();

    const maxSpd = isSwimming
      ? SWIM_SPEED
      : isCrouching
      ? CROUCH_SPEED
      : !onBridge && depth >= 0.22
      ? SHALLOW_SPEED
      : wantRun
      ? RUN_SPEED
      : WALK_SPEED;

    const targetSpeed = hasInput && !isSittingAtFire ? maxSpd * analogMag : 0;
    const accelRate = isSwimming ? 5.2 : hasInput ? (wantRun ? 9.2 : 11.0) : 13.0;
    playerRuntime.speed = THREE.MathUtils.lerp(playerRuntime.speed, targetSpeed, 1 - Math.exp(-dt * accelRate));
    playerRuntime.isRunning = !isSwimming && !isCrouching && depth < 0.22 && wantRun && playerRuntime.speed > 5.8;

    if (playerRuntime.speed > 0.06 && !uiBlocked && !isSittingAtFire) {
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
        const rad = Math.hypot(nx, nz);
        if (rad > 104) {
          nx *= 104 / rad;
          nz *= 104 / rad;
        }
        // Slope limit check prevents climbing sheer mountain walls
        const nextSlope = getTerrainSlope(nx, nz);
        const curH = getWalkSurfaceHeight(playerRuntime.x, playerRuntime.z);
        const nextH = getWalkSurfaceHeight(nx, nz);
        if (nextH > curH + 0.02 && nextSlope > MAX_SLOPE && getBridgeDeckInfluence(nx, nz) < 0.5) {
          nx = playerRuntime.x;
          nz = playerRuntime.z;
          playerRuntime.speed *= 0.2;
        }
      }

      // Resolve SOLID collisions against rocks, tree trunks, buildings, fences, stalls, carts, walls & closed doors!
      const col = resolvePlayerCollisions(nx, nz, playerRuntime.y, 0.44, isCrouching ? 1.18 : 1.82, playerRuntime.inInterior);
      playerRuntime.x = col.x;
      playerRuntime.z = col.z;
      playerRuntime.lastHitId = col.hitId;
      playerRuntime.lastHitTag = col.hitTag;

      // Smooth yaw rotation
      if (hasInput) {
        const targetYaw = Math.atan2(moveDirRef.current.x, moveDirRef.current.z);
        let diff = targetYaw - playerRuntime.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        playerRuntime.yaw += diff * (1 - Math.exp(-dt * (isSwimming ? 7 : 12)));
      }

      // Footsteps / authentic water splash & swim stroke SFX!
      if (isSwimming) {
        waterStepRef.current += dt;
        if (waterStepRef.current > 0.62) {
          waterStepRef.current = 0;
          audioManager.playSfx('swim', 0.42);
        }
      } else if (!onBridge && depth >= 0.22) {
        waterStepRef.current += dt;
        if (waterStepRef.current > 0.44) {
          waterStepRef.current = 0;
          audioManager.playSfx('splash', 0.36);
        }
      } else if (playerRuntime.grounded && playerRuntime.speed > 1.2 && !isCrouching) {
        const surface = playerRuntime.inInterior ? 'wood' : getSurfaceKind(playerRuntime.x, playerRuntime.z);
        audioManager.playFootstep(surface, playerRuntime.isRunning);
      }
    }

    // Vertical physics: Buoyancy / Swimming vs Land Gravity
    const groundY = playerRuntime.inInterior ? 0 : getWalkSurfaceHeight(playerRuntime.x, playerRuntime.z);

    if (isSwimming) {
      playerRuntime.grounded = false;
      const surfaceTargetY = WATER_LEVEL - 1.18; // Floats chest/head naturally at waterline!
      const diving = Boolean(k.ControlLeft || k.ControlRight || mobileInput.diveHeld);
      const surfacing = Boolean(k.Space || mobileInput.surfaceHeld);
      playerRuntime.isDiving = diving;

      if (diving) {
        playerRuntime.verticalVel = THREE.MathUtils.lerp(playerRuntime.verticalVel, -2.6, dt * 6);
      } else if (surfacing) {
        playerRuntime.verticalVel = THREE.MathUtils.lerp(playerRuntime.verticalVel, 3.2, dt * 6);
      } else {
        // Gentle buoyancy spring back to waterline
        const buoy = (surfaceTargetY - playerRuntime.y) * 5.2;
        playerRuntime.verticalVel = THREE.MathUtils.lerp(playerRuntime.verticalVel, buoy, dt * 4.5);
      }
      playerRuntime.y += playerRuntime.verticalVel * dt;
      // Never sink beneath riverbed or shoot high into air; smooth climb lift onto shallow bank
      playerRuntime.y = THREE.MathUtils.clamp(playerRuntime.y, groundY + 0.08, WATER_LEVEL - 0.55);
      if (depth < 1.2 && surfacing) {
        playerRuntime.climbTimer = 0.42;
        playerRuntime.y = THREE.MathUtils.lerp(playerRuntime.y, groundY + 0.2, dt * 8);
      }
    } else {
      playerRuntime.isDiving = false;
      if (!uiBlocked && !introCutsceneActive && !isSittingAtFire && !fishingRuntime.active && (k.Space || mobileInput.jumpPressed) && playerRuntime.grounded) {
        playerRuntime.verticalVel = JUMP_VEL;
        playerRuntime.grounded = false;
      }
      mobileInput.jumpPressed = false;
      playerRuntime.verticalVel += GRAVITY * dt;
      playerRuntime.y += playerRuntime.verticalVel * dt;
      if (playerRuntime.y <= groundY) {
        if (!playerRuntime.grounded && playerRuntime.verticalVel < -4) {
          playerRuntime.landTimer = 0.22;
        }
        playerRuntime.y = groundY;
        playerRuntime.verticalVel = 0;
        playerRuntime.grounded = true;
      }
    }

    // Classify water state & push to store only on transitions
    const ws = playerRuntime.inInterior
      ? 'dry'
      : classifyWaterState(depth, playerRuntime.y + 1.62, onBridge);
    playerRuntime.waterState = ws;
    setWaterState(ws);

    // Gentle campfire burn check (if player literally walks onto the burning logs!)
    if (playerRuntime.burnCooldown > 0) playerRuntime.burnCooldown -= dt;
    if (!playerRuntime.inInterior && !isSittingAtFire && playerRuntime.burnCooldown <= 0) {
      const fireDist = Math.hypot(playerRuntime.x - LANDMARKS.campsite.x, playerRuntime.z - LANDMARKS.campsite.z);
      if (fireDist < 1.02) {
        playerRuntime.burnCooldown = 1.6;
        damageHealth(8);
        audioManager.playSfx('sizzle', 0.65);
        // Gentle step-back away from flames
        const ang = Math.atan2(playerRuntime.x - LANDMARKS.campsite.x, playerRuntime.z - LANDMARKS.campsite.z);
        playerRuntime.x += Math.sin(ang) * 0.9;
        playerRuntime.z += Math.cos(ang) * 0.9;
        useGameStore.getState().pushToast('Too Close to the Fire', 'Elias stepped back from the embers (-8 Health).');
      }
    }

    if (playerRuntime.landTimer > 0) playerRuntime.landTimer -= dt;
    if (playerRuntime.interactTimer > 0) playerRuntime.interactTimer -= dt;
    if (playerRuntime.climbTimer > 0) playerRuntime.climbTimer -= dt;

    // Resolve rich Animation State Machine
    let nextAnim: PlayerAnimState = 'idle';
    if (isSittingAtFire) nextAnim = 'sit_rest';
    else if (fishingRuntime.mode === 'scooping') nextAnim = 'net_scoop';
    else if (fishingRuntime.active) nextAnim = 'fishing';
    else if (activeDocumentId) nextAnim = 'read';
    else if (activeDialogueId) nextAnim = 'talk';
    else if (playerRuntime.climbTimer > 0) nextAnim = 'climb_out';
    else if (ws === 'deep' || ws === 'underwater') {
      nextAnim = playerRuntime.isDiving ? 'dive' : playerRuntime.speed > 0.4 ? 'swim' : 'tread_water';
    } else if (ws === 'shallow' && playerRuntime.speed > 0.4) nextAnim = 'shallow_walk';
    else if (wildlifeRegistry.playerAttackTimer > 0) nextAnim = wildlifeRegistry.activeWeapon === 'bow' ? 'bow_shot' : 'melee_attack';
    else if (playerRuntime.interactTimer > 0) nextAnim = 'interact';
    else if (!playerRuntime.grounded) nextAnim = playerRuntime.verticalVel > 0.4 ? 'jump' : 'fall';
    else if (playerRuntime.landTimer > 0) nextAnim = 'land';
    else if (isCrouching) nextAnim = playerRuntime.speed > 0.3 ? 'crouch_walk' : 'crouch_idle';
    else if (playerRuntime.speed > 5.8) nextAnim = 'run';
    else if (playerRuntime.speed > 0.35) nextAnim = 'walk';

    playerRuntime.animState = nextAnim;
    if (nextAnim !== lastAnimRef.current) {
      lastAnimRef.current = nextAnim;
      setAnimState(nextAnim);
    }

    if (groupRef.current) {
      groupRef.current.position.set(playerRuntime.x, playerRuntime.y, playerRuntime.z);
      groupRef.current.rotation.y = playerRuntime.yaw;
    }

    // Smooth shoulder third-person camera with Aim Zoom, terrain AND solid building/rock collision sweep!
    if (!introCutsceneActive) {
      const isAimingNow =
        !uiBlocked &&
        !playerRuntime.inInterior &&
        !fishingRuntime.active &&
        (rightAimHeldRef.current || aimToggledRef.current || mobileInput.aimToggled || (playerRuntime.pointerLocked && wildlifeRegistry.activeWeapon === 'bow'));
      playerRuntime.isAiming = isAimingNow;

      const baseDist = playerRuntime.inInterior
        ? Math.min(useGameStore.getState().cameraDistance, 4.8)
        : useGameStore.getState().cameraDistance;
      const targetDist = isAimingNow ? Math.max(2.9, baseDist * 0.6) : baseDist;
      const targetShoulder = isAimingNow ? 0.78 : playerRuntime.inInterior ? 0.32 : 0.48;
      const targetPivotY = playerRuntime.y + (playerRuntime.isCrouching ? (isAimingNow ? 1.14 : 1.04) : isAimingNow ? 1.6 : 1.48);

      const camK = 1 - Math.exp(-dt * 11);
      curDistRef.current = THREE.MathUtils.lerp(curDistRef.current, targetDist, camK);
      curShoulderRef.current = THREE.MathUtils.lerp(curShoulderRef.current, targetShoulder, camK);
      curPivotYRef.current = THREE.MathUtils.lerp(curPivotYRef.current, targetPivotY, camK);

      const dist = curDistRef.current;
      const shoulder = curShoulderRef.current;
      const pitch = playerRuntime.camPitch;
      const horiz = Math.cos(pitch) * dist;
      const vert = Math.sin(pitch) * dist + (isAimingNow ? 1.72 : 1.82);

      const pivotX = playerRuntime.x + rightRef.current.x * (shoulder * (isAimingNow ? 0.85 : 0.45));
      const pivotY = curPivotYRef.current;
      const pivotZ = playerRuntime.z + rightRef.current.z * (shoulder * (isAimingNow ? 0.85 : 0.45));

      let camX = playerRuntime.x - Math.sin(playerRuntime.camYaw) * horiz + rightRef.current.x * shoulder;
      let camZ = playerRuntime.z - Math.cos(playerRuntime.camYaw) * horiz + rightRef.current.z * shoulder;
      let camY = playerRuntime.y + vert;

      // Prevent camera entering walls, buildings, trees, rocks!
      const pulled = resolveCameraCollision(pivotX, pivotY, pivotZ, camX, camY, camZ, playerRuntime.inInterior);
      camX = pulled.x;
      camY = pulled.y;
      camZ = pulled.z;

      if (playerRuntime.inInterior) {
        camX = THREE.MathUtils.clamp(camX, -7.6, 7.6);
        camZ = THREE.MathUtils.clamp(camZ, -8.3, 7.9);
        camY = THREE.MathUtils.clamp(camY, 0.9, 4.5);
      } else {
        const minCamY = getWalkSurfaceHeight(camX, camZ) + 0.68;
        if (camY < minCamY) camY = minCamY;
      }

      desiredCamRef.current.set(camX, camY, camZ);
      camera.position.lerp(desiredCamRef.current, 1 - Math.exp(-dt * 12));
      lookTargetRef.current.set(pivotX, pivotY, pivotZ);
      camera.lookAt(lookTargetRef.current);
      camera.getWorldDirection(aimDirRef.current);
      playerRuntime.aimDirX = aimDirRef.current.x;
      playerRuntime.aimDirY = aimDirRef.current.y;
      playerRuntime.aimDirZ = aimDirRef.current.z;

      // True center-reticle raycast against animals, solid obstacles, and terrain (zero allocations!)
      const aimHit = raycastAimTarget(
        camera.position.x,
        camera.position.y,
        camera.position.z,
        aimDirRef.current.x,
        aimDirRef.current.y,
        aimDirRef.current.z,
        52
      );
      playerRuntime.aimPointX = aimHit.x;
      playerRuntime.aimPointY = aimHit.y;
      playerRuntime.aimPointZ = aimHit.z;
      playerRuntime.aimTargetAnimalId = aimHit.animalId;
      playerRuntime.aimTargetAnimalName = aimHit.animalName;
      playerRuntime.aimTargetDist = aimHit.distance;
      if (isAimingNow && aimHit.animalId) {
        wildlifeRegistry.selectedTargetId = aimHit.animalId;
      }
    }

    // Periodic low-frequency state sync (~10 Hz)
    zoneCheckRef.current += dt;
    if (zoneCheckRef.current >= 0.1) {
      zoneCheckRef.current = 0;
      setDisplaySpeed(playerRuntime.speed);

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
    if (audioTimerRef.current >= 0.18) {
      audioTimerRef.current = 0;
      const st = useGameStore.getState();
      audioManager.updateSpatial(
        playerRuntime.x,
        playerRuntime.z,
        st.currentZone,
        st.weather,
        st.phase === 'playing',
        playerRuntime.waterState === 'underwater'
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
    <>
      <group ref={groupRef} position={[playerRuntime.x, playerRuntime.y, playerRuntime.z]}>
        <EliasTraveler animState={animState} moveSpeed={displaySpeed} hasLantern={carryLantern} />
      </group>
      <WaterSplashFX />
    </>
  );
}
