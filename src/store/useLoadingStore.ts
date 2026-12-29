import { create } from 'zustand';
import type { ZoneId } from '../data/worldLayout';

export type LoadingMode = 'initial' | 'enter_game' | 'transition';

export type LoadingStage =
  | 'idle'
  | 'essentials'
  | 'environment'
  | 'characters'
  | 'materials'
  | 'shaders'
  | 'finalizing'
  | 'ready'
  | 'error';

export interface FailedAssetInfo {
  label: string;
  url: string;
  critical: boolean;
  reason?: string;
}

// Rotating atmospheric story phrases requested by art direction
export const LOADING_STORY_MESSAGES: string[] = [
  'The mountains remember...',
  'Preparing the road to Ravenbrook...',
  'Awakening the ancient forest...',
  'Lighting the forgotten halls...',
  'The journey is almost ready...',
];

// Contextual artwork per destination zone using the existing 11 uploaded paintings
export const ZONE_LOADING_BACKDROPS: Record<ZoneId, string[]> = {
  mountain_road: [
    '/assets/backgrounds/mountain-road.jpg',
    '/assets/backgrounds/stone-bridge-stream.jpg',
  ],
  ravenbrook: [
    '/assets/backgrounds/ravenbrook-panorama.jpg',
    '/assets/backgrounds/ravenbrook-street.jpg',
  ],
  family_house: [
    '/assets/backgrounds/ravenbrook-street.jpg',
    '/assets/backgrounds/family-house-interior.jpg',
  ],
  dark_forest: [
    '/assets/backgrounds/dark-forest-gate.jpg',
    '/assets/backgrounds/forest-ruins-arch.jpg',
  ],
  ancient_ruins: [
    '/assets/backgrounds/ancient-ruins-runes.jpg',
    '/assets/backgrounds/mountain-fortress.jpg',
  ],
  tavern_interior: ['/assets/backgrounds/tavern-interior.jpg'],
  house_interior: ['/assets/backgrounds/family-house-interior.jpg'],
};

interface LoadingState {
  visible: boolean;
  fadingOut: boolean;
  mode: LoadingMode;
  targetZone: ZoneId;
  runId: number;
  progress: number;
  stage: LoadingStage;
  stageLabel: string;
  detailText: string;
  loadedCount: number;
  totalCount: number;
  assetsReady: boolean;
  worldBooted: boolean;
  failedAssets: FailedAssetInfo[];
  hasCriticalError: boolean;
  errorMessage: string | null;
  shadersWarmedZones: Partial<Record<ZoneId, boolean>>;
  pendingAction: (() => void) | null;

  beginRun: (mode: LoadingMode, targetZone: ZoneId, onAssetsReady?: () => void) => number;
  setProgress: (next: number, stage?: LoadingStage, stageLabel?: string, detailText?: string) => void;
  setResourceCounts: (loaded: number, total: number) => void;
  markAssetsReady: (runId: number) => void;
  markWorldBooted: () => void;
  markZoneWarmed: (zone: ZoneId) => void;
  recordFailure: (info: FailedAssetInfo) => void;
  setFatalError: (message: string) => void;
  clearFailures: () => void;
  finishRun: (runId: number) => void;
  completeFadeOut: () => void;
  dismissNonCriticalAndContinue: () => void;
}

export const useLoadingStore = create<LoadingState>((set, get) => ({
  visible: false,
  fadingOut: false,
  mode: 'enter_game',
  targetZone: 'mountain_road',
  runId: 0,
  progress: 0,
  stage: 'idle',
  stageLabel: 'LOADING WORLD',
  detailText: '',
  loadedCount: 0,
  totalCount: 0,
  assetsReady: false,
  worldBooted: false,
  failedAssets: [],
  hasCriticalError: false,
  errorMessage: null,
  shadersWarmedZones: {},
  pendingAction: null,

  beginRun: (mode, targetZone, onAssetsReady) => {
    const nextRun = get().runId + 1;
    set({
      visible: true,
      fadingOut: false,
      mode,
      targetZone,
      runId: nextRun,
      progress: 0,
      stage: 'essentials',
      stageLabel: mode === 'initial' ? 'LOADING WORLD' : 'TRAVELING',
      detailText:
        mode === 'initial'
          ? 'The mountains remember...'
          : 'Preparing the road ahead...',
      loadedCount: 0,
      totalCount: 0,
      assetsReady: false,
      failedAssets: [],
      hasCriticalError: false,
      errorMessage: null,
      pendingAction: onAssetsReady ?? null,
    });
    return nextRun;
  },

  // Strictly monotonic within a loading run — percentage can NEVER jump backwards!
  setProgress: (next, stage, stageLabel, detailText) => {
    const cur = get();
    const clamped = Math.max(cur.progress, Math.min(100, next));
    set({
      progress: clamped,
      stage: stage ?? cur.stage,
      stageLabel: stageLabel ?? cur.stageLabel,
      detailText: detailText ?? cur.detailText,
    });
  },

  setResourceCounts: (loadedCount, totalCount) => set({ loadedCount, totalCount }),

  markAssetsReady: (runId) => {
    const cur = get();
    if (cur.runId !== runId) return;
    const cb = cur.pendingAction;
    set({
      assetsReady: true,
      pendingAction: null,
      worldBooted: true,
    });
    if (cb) cb();
  },

  markWorldBooted: () => set({ worldBooted: true }),

  markZoneWarmed: (zone) =>
    set((s) => ({
      shadersWarmedZones: { ...s.shadersWarmedZones, [zone]: true },
    })),

  recordFailure: (info) =>
    set((s) => {
      if (s.failedAssets.some((f) => f.url === info.url)) return s;
      return {
        failedAssets: [...s.failedAssets, info],
        hasCriticalError: s.hasCriticalError || info.critical,
      };
    }),

  setFatalError: (message) =>
    set({
      stage: 'error',
      stageLabel: 'LOADING INTERRUPTED',
      errorMessage: message,
      detailText: message,
      hasCriticalError: true,
    }),

  clearFailures: () =>
    set({
      failedAssets: [],
      hasCriticalError: false,
      errorMessage: null,
    }),

  finishRun: (runId) => {
    const cur = get();
    if (cur.runId !== runId || cur.stage === 'error') return;
    set({
      progress: 100,
      stage: 'ready',
      stageLabel: 'WORLD READY',
      detailText: 'Your journey begins',
      fadingOut: false,
    });
  },

  completeFadeOut: () =>
    set({
      visible: false,
      fadingOut: false,
    }),

  dismissNonCriticalAndContinue: () => {
    const cur = get();
    if (cur.hasCriticalError) return;
    set({
      errorMessage: null,
      stage: cur.assetsReady ? 'materials' : 'environment',
    });
  },
}));
