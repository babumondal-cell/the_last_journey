import { LANDMARKS, getTerrainHeight } from '../data/worldLayout';

// High-frequency mutable state read directly inside useFrame and minimap canvas rAF.
// Never triggers React re-renders.
export const playerRuntime = {
  x: LANDMARKS.spawn.x as number,
  y: getTerrainHeight(LANDMARKS.spawn.x, LANDMARKS.spawn.z) as number,
  z: LANDMARKS.spawn.z as number,
  yaw: LANDMARKS.spawn.yaw as number,
  camYaw: LANDMARKS.spawn.yaw as number,
  camPitch: 0.24,
  speed: 0,
  verticalVel: 0,
  grounded: true,
  isRunning: false,
  animState: 'idle' as 'idle' | 'walk' | 'run' | 'jump' | 'land' | 'interact' | 'read' | 'dialogue',
  landTimer: 0,
  interactTimer: 0,
  inInterior: null as null | 'tavern_interior' | 'house_interior',
  outdoorReturn: { x: LANDMARKS.tavernDoor.x as number, z: (LANDMARKS.tavernDoor.z + 2.6) as number, yaw: Math.PI },
  nearestInteractableId: null as string | null,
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
