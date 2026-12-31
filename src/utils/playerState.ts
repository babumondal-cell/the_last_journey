import { LANDMARKS, getTerrainHeight } from '../data/worldLayout';

export type WaterState = 'dry' | 'shallow' | 'deep' | 'underwater';
export type PlayerAnimState =
  | 'idle'
  | 'walk'
  | 'run'
  | 'crouch_idle'
  | 'crouch_walk'
  | 'jump'
  | 'fall'
  | 'land'
  | 'shallow_walk'
  | 'swim'
  | 'tread_water'
  | 'dive'
  | 'climb_out'
  | 'sit_rest'
  | 'interact'
  | 'read'
  | 'talk'
  | 'fishing'
  | 'net_scoop'
  | 'melee_attack'
  | 'bow_shot';

// High-frequency mutable fishing state shared between FishingSystem, HumanoidRig & PlayerController
export const fishingRuntime = {
  active: false,
  mode: 'idle' as 'idle' | 'casting' | 'waiting' | 'bite' | 'reeling' | 'caught' | 'missed' | 'scooping',
  gear: 'rod' as 'rod' | 'net',
  reelHeld: false,
  strikePressed: false,
  cancelPressed: false,
  bobberX: 0,
  bobberY: -0.75,
  bobberZ: 40,
  castTargetX: 0,
  castTargetZ: 40,
  rodBend: 0,
  scoopProgress: 0,
  celebrateUntil: 0,
  jumpFishY: -10,
  jumpFishColor: '#cfa85c',
  jumpFishSpeciesId: 'gilded_trout',
  jumpFishScale: 0.72,
};

// High-frequency mutable state read directly inside useFrame and minimap canvas rAF.
// Never triggers React re-renders.
export const playerRuntime = {
  x: LANDMARKS.spawn.x as number,
  y: getTerrainHeight(LANDMARKS.spawn.x, LANDMARKS.spawn.z) as number,
  z: LANDMARKS.spawn.z as number,
  yaw: LANDMARKS.spawn.yaw as number,
  camYaw: LANDMARKS.spawn.yaw as number,
  camPitch: 0.24,
  aimDirX: 0,
  aimDirY: 0,
  aimDirZ: 1,
  aimPointX: 0,
  aimPointY: 0,
  aimPointZ: 0,
  isAiming: false,
  pointerLocked: false,
  aimTargetAnimalId: null as string | null,
  aimTargetAnimalName: null as string | null,
  aimTargetDist: 0,
  speed: 0,
  verticalVel: 0,
  grounded: true,
  isRunning: false,
  isCrouching: false,
  crouchToggled: false,
  waterState: 'dry' as WaterState,
  waterDepth: 0,
  isDiving: false,
  isSitting: false,
  climbTimer: 0,
  burnCooldown: 0,
  lastHitId: null as string | null,
  lastHitTag: null as string | null,
  animState: 'idle' as PlayerAnimState,
  landTimer: 0,
  interactTimer: 0,
  inInterior: null as null | 'tavern_interior' | 'house_interior',
  outdoorReturn: { x: LANDMARKS.tavernDoor.x as number, z: (LANDMARKS.tavernDoor.z + 2.6) as number, yaw: Math.PI },
  nearestInteractableId: null as string | null,
  drawCalls: 0,
  triangles: 0,
};

export interface InteractableDef {
  id: string;
  label: string;
  hint?: string;
  x: number;
  y: number;
  z: number;
  radius: number;
  interiorOnly?: null | 'tavern_interior' | 'house_interior';
  outdoorOnly?: boolean;
  onInteract: () => void;
}

export const interactableRegistry = new Map<string, InteractableDef>();
