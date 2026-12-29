import { create } from 'zustand';
import {
  INITIAL_QUESTS,
  type QuestStep,
} from '../data/gameData';
import {
  QUALITY_PROFILES,
} from '../data/lightingPresets';
import {
  LANDMARKS,
  type LightingPresetId,
  type QualityId,
  type WeatherId,
  type ZoneId,
} from '../data/worldLayout';

export type GamePhase = 'title' | 'playing' | 'paused';
export type PlayerAnimHint = 'idle' | 'walk' | 'run' | 'jump' | 'interact' | 'read' | 'dialogue';

export interface InteractPrompt {
  id: string;
  label: string;
  hint?: string;
}

export interface ToastNotice {
  id: number;
  title: string;
  body?: string;
}

export interface TeleportRequest {
  x: number;
  y?: number;
  z: number;
  yaw: number;
  zone?: ZoneId;
  nonce: number;
}

interface GameState {
  phase: GamePhase;
  currentZone: ZoneId;
  zoneBannerNonce: number;
  lightingPreset: LightingPresetId;
  autoLightingByZone: boolean;
  weather: WeatherId;
  quality: QualityId;
  renderScale: number;
  exposure: number;
  cameraDistance: number;
  showBackdropVistas: boolean;

  musicVolume: number;
  ambienceVolume: number;
  sfxVolume: number;
  muted: boolean;

  quests: QuestStep[];
  activeDocumentId: string | null;
  activeDialogueId: string | null;
  interactPrompt: InteractPrompt | null;
  showGallery: boolean;
  showSettings: boolean;
  showMap: boolean;
  showControls: boolean;

  secretRoomOpen: boolean;
  activatedRunes: string[];
  ruinsChamberOpen: boolean;
  relicClaimed: boolean;
  letterRead: boolean;
  hasCrossedBridge: boolean;
  toast: ToastNotice | null;
  toastSeq: number;

  teleportRequest: TeleportRequest | null;
  introCutsceneActive: boolean;
  titleSlideIndex: number;

  fpsEstimate: number;

  // Actions
  startGame: (withCutscene?: boolean) => void;
  setPhase: (phase: GamePhase) => void;
  setCurrentZone: (zone: ZoneId) => void;
  setLightingPreset: (preset: LightingPresetId, disableAuto?: boolean) => void;
  setAutoLightingByZone: (auto: boolean) => void;
  setWeather: (weather: WeatherId) => void;
  setQuality: (quality: QualityId) => void;
  setRenderScale: (scale: number) => void;
  setExposure: (exposure: number) => void;
  setCameraDistance: (dist: number) => void;
  setShowBackdropVistas: (show: boolean) => void;
  setVolume: (channel: 'music' | 'ambience' | 'sfx', value: number) => void;
  toggleMute: () => void;

  openDocument: (docId: string | null) => void;
  openDialogue: (nodeId: string | null) => void;
  setInteractPrompt: (prompt: InteractPrompt | null) => void;
  toggleGallery: (show?: boolean) => void;
  toggleSettings: (show?: boolean) => void;
  toggleMap: (show?: boolean) => void;
  toggleControls: (show?: boolean) => void;
  setIntroCutsceneActive: (active: boolean) => void;
  setTitleSlideIndex: (index: number) => void;
  setFpsEstimate: (fps: number) => void;

  completeQuest: (questId: string) => void;
  markBridgeCrossed: () => void;
  toggleSecretRoom: () => void;
  triggerRunePillar: (pillarId: string) => 'progress' | 'solved' | 'reset';
  claimRelic: () => void;
  pushToast: (title: string, body?: string) => void;
  dismissToast: () => void;
  teleportTo: (x: number, z: number, yaw: number, zone?: ZoneId, y?: number) => void;
  clearTeleport: () => void;
  resetGame: () => void;
}

const RUNE_ORDER = ['dawn', 'ash', 'hearth'];

export const useGameStore = create<GameState>((set, get) => ({
  phase: 'title',
  currentZone: 'mountain_road',
  zoneBannerNonce: 0,
  lightingPreset: 'MORNING',
  autoLightingByZone: true,
  weather: 'mist',
  quality: 'MEDIUM',
  renderScale: QUALITY_PROFILES.MEDIUM.defaultRenderScale,
  exposure: 1.02,
  cameraDistance: 5.6,
  showBackdropVistas: true,

  musicVolume: 0.34,
  ambienceVolume: 0.58,
  sfxVolume: 0.65,
  muted: false,

  quests: INITIAL_QUESTS.map((q) => ({ ...q })),
  activeDocumentId: null,
  activeDialogueId: null,
  interactPrompt: null,
  showGallery: false,
  showSettings: false,
  showMap: false,
  showControls: false,

  secretRoomOpen: false,
  activatedRunes: [],
  ruinsChamberOpen: false,
  relicClaimed: false,
  letterRead: false,
  hasCrossedBridge: false,
  toast: null,
  toastSeq: 0,

  teleportRequest: null,
  introCutsceneActive: false,
  titleSlideIndex: 0,
  fpsEstimate: 60,

  startGame: (withCutscene = true) =>
    set({
      phase: 'playing',
      showSettings: false,
      showGallery: false,
      showMap: false,
      introCutsceneActive: withCutscene,
      zoneBannerNonce: get().zoneBannerNonce + 1,
    }),

  setPhase: (phase) => set({ phase }),

  setCurrentZone: (zone) => {
    const prev = get();
    if (prev.currentZone === zone) return;
    set({
      currentZone: zone,
      zoneBannerNonce: prev.zoneBannerNonce + 1,
    });
  },

  setLightingPreset: (preset, disableAuto = true) =>
    set({
      lightingPreset: preset,
      autoLightingByZone: disableAuto ? false : get().autoLightingByZone,
    }),

  setAutoLightingByZone: (auto) => set({ autoLightingByZone: auto }),
  setWeather: (weather) => set({ weather }),
  setQuality: (quality) =>
    set({
      quality,
      renderScale: QUALITY_PROFILES[quality].defaultRenderScale,
    }),
  setRenderScale: (renderScale) => set({ renderScale: Math.max(0.6, Math.min(1.5, renderScale)) }),
  setExposure: (exposure) => set({ exposure: Math.max(0.6, Math.min(1.6, exposure)) }),
  setCameraDistance: (cameraDistance) =>
    set({ cameraDistance: Math.max(3.2, Math.min(10.5, cameraDistance)) }),
  setShowBackdropVistas: (showBackdropVistas) => set({ showBackdropVistas }),

  setVolume: (channel, value) => {
    const v = Math.max(0, Math.min(1, value));
    if (channel === 'music') set({ musicVolume: v });
    if (channel === 'ambience') set({ ambienceVolume: v });
    if (channel === 'sfx') set({ sfxVolume: v });
  },

  toggleMute: () => set({ muted: !get().muted }),

  openDocument: (docId) => {
    set({ activeDocumentId: docId });
    if (docId === 'opening_letter' && !get().letterRead) {
      set({ letterRead: true });
      get().completeQuest('read_letter');
      get().pushToast('Quest Updated', 'Cross the stone bridge north toward Ravenbrook Village.');
    }
    if (docId === 'fathers_journal') {
      get().completeQuest('inspect_house');
      get().pushToast('Clue Discovered', 'Rune Order: Dawn (ᛟ) → Ash (ᚦ) → Hearth (ᚱ)');
    }
  },

  openDialogue: (nodeId) => {
    set({ activeDialogueId: nodeId });
    if (nodeId === 'rowan_intro') {
      get().completeQuest('speak_rowan');
    }
  },

  setInteractPrompt: (prompt) => {
    const prev = get().interactPrompt;
    if (prev?.id === prompt?.id && prev?.label === prompt?.label) return;
    set({ interactPrompt: prompt });
  },

  toggleGallery: (show) => set({ showGallery: show ?? !get().showGallery, showSettings: false, showMap: false }),
  toggleSettings: (show) => set({ showSettings: show ?? !get().showSettings, showGallery: false, showMap: false }),
  toggleMap: (show) => set({ showMap: show ?? !get().showMap, showGallery: false, showSettings: false }),
  toggleControls: (show) => set({ showControls: show ?? !get().showControls }),
  setIntroCutsceneActive: (active) => set({ introCutsceneActive: active }),
  setTitleSlideIndex: (index) => set({ titleSlideIndex: index }),
  setFpsEstimate: (fps) => set({ fpsEstimate: fps }),

  completeQuest: (questId) => {
    const quests = get().quests;
    const found = quests.find((q) => q.id === questId);
    if (!found || found.done) return;
    set({
      quests: quests.map((q) => (q.id === questId ? { ...q, done: true } : q)),
    });
  },

  markBridgeCrossed: () => {
    if (get().hasCrossedBridge) return;
    set({ hasCrossedBridge: true });
    get().completeQuest('cross_bridge');
    get().pushToast('Bridge Crossed', 'Ravenbrook Village lies ahead. Seek Elder Rowan by the well.');
  },

  toggleSecretRoom: () => {
    const next = !get().secretRoomOpen;
    set({ secretRoomOpen: next });
    if (next) {
      get().completeQuest('inspect_house');
      get().pushToast('Hidden Study Revealed', 'Thomas Mercer’s private study lies behind the bookcase.');
    }
  },

  triggerRunePillar: (pillarId) => {
    const { activatedRunes, ruinsChamberOpen } = get();
    if (ruinsChamberOpen) return 'solved';
    const expected = RUNE_ORDER[activatedRunes.length];
    if (pillarId === expected) {
      const next = [...activatedRunes, pillarId];
      if (next.length === RUNE_ORDER.length) {
        set({ activatedRunes: next, ruinsChamberOpen: true });
        get().completeQuest('solve_ruins');
        get().pushToast('Sanctuary Unsealed', 'The subterranean vault beneath the arch has opened.');
        return 'solved';
      }
      set({ activatedRunes: next });
      get().pushToast('Rune Awakened', `${next.length} / 3 stones lit in the pilgrim’s order.`);
      return 'progress';
    }
    set({ activatedRunes: [] });
    get().pushToast('The Stones Grow Cold', 'Order broken — begin with Dawn (ᛟ), then Ash (ᚦ), then Hearth (ᚱ).');
    return 'reset';
  },

  claimRelic: () => {
    if (get().relicClaimed) return;
    set({ relicClaimed: true });
    get().completeQuest('claim_relic');
    get().pushToast('The Last Journey Complete', 'You recovered the Lantern of Dawn. Feel free to keep exploring.');
  },

  pushToast: (title, body) => {
    const seq = get().toastSeq + 1;
    set({ toast: { id: seq, title, body }, toastSeq: seq });
  },

  dismissToast: () => set({ toast: null }),

  teleportTo: (x, z, yaw, zone, y) =>
    set({
      teleportRequest: { x, z, y, yaw, zone, nonce: Date.now() },
      introCutsceneActive: false,
      showMap: false,
      activeDialogueId: null,
    }),

  clearTeleport: () => set({ teleportRequest: null }),

  resetGame: () =>
    set({
      phase: 'playing',
      currentZone: 'mountain_road',
      lightingPreset: 'MORNING',
      autoLightingByZone: true,
      weather: 'mist',
      quests: INITIAL_QUESTS.map((q) => ({ ...q })),
      secretRoomOpen: false,
      activatedRunes: [],
      ruinsChamberOpen: false,
      relicClaimed: false,
      letterRead: false,
      hasCrossedBridge: false,
      activeDocumentId: null,
      activeDialogueId: null,
      teleportRequest: {
        x: LANDMARKS.spawn.x,
        z: LANDMARKS.spawn.z,
        yaw: LANDMARKS.spawn.yaw,
        zone: 'mountain_road',
        nonce: Date.now(),
      },
    }),
}));
