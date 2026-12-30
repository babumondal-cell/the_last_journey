import { create } from 'zustand';
import { INITIAL_QUESTS, type QuestStep } from '../data/gameData';
import { QUALITY_PROFILES } from '../data/lightingPresets';
import {
  LANDMARKS,
  type LightingPresetId,
  type QualityId,
  type WeatherId,
  type ZoneId,
} from '../data/worldLayout';
import { detectDeviceCapabilities } from '../utils/deviceCapabilities';
import type { WaterState } from '../utils/playerState';

const DEVICE_CAPS = detectDeviceCapabilities();
const SAVE_VERSION = 2;

export type GamePhase = 'title' | 'playing' | 'paused';
export type FacialExpressionId = 'auto' | 'neutral' | 'smile' | 'sad' | 'fear' | 'determined';

export interface InventoryItem {
  id: string;
  name: string;
  kind: 'letter' | 'relic' | 'key' | 'supply' | 'keepsake' | 'tool';
  description: string;
  docId?: string;
}

export interface DeployedNet {
  id: string;
  spotId: string;
  x: number;
  z: number;
  deployedAt: number;
  readyAt: number;
}

export interface CaughtFishRecord {
  name: string;
  count: number;
  bestKg: number;
}

export type FishingPhase =
  | 'idle'
  | 'casting'
  | 'waiting'
  | 'bite'
  | 'reeling'
  | 'caught'
  | 'missed'
  | 'scooping';

export interface LastCatchBanner {
  name: string;
  weightKg: number;
  rarity: 'common' | 'uncommon' | 'rare';
  method: 'rod' | 'net';
}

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

const SAVE_KEY = 'the_last_journey_save_v1';

export function hasSavedGame(): boolean {
  try {
    return Boolean(localStorage.getItem(SAVE_KEY));
  } catch {
    return false;
  }
}

export function getSavedZone(): ZoneId {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return 'mountain_road';
    const d = JSON.parse(raw);
    return (d?.currentZone as ZoneId) ?? 'mountain_road';
  } catch {
    return 'mountain_road';
  }
}

interface GameState {
  phase: GamePhase;
  currentZone: ZoneId;
  zoneBannerNonce: number;
  lightingPreset: LightingPresetId;
  autoLightingByZone: boolean;
  weather: WeatherId;
  quality: QualityId;
  recommendedQuality: QualityId;
  qualityReason: string;
  adaptiveQuality: boolean;
  isTouchDevice: boolean;
  touchControlsMode: 'auto' | 'on' | 'off';
  touchSensitivity: number;
  renderScale: number;
  exposure: number;
  cameraDistance: number;
  showBackdropVistas: boolean;
  expressionOverride: FacialExpressionId;

  musicVolume: number;
  ambienceVolume: number;
  sfxVolume: number;
  muted: boolean;

  health: number;
  waterState: WaterState;
  isSittingAtFire: boolean;
  burnFlash: number;

  quests: QuestStep[];
  inventory: InventoryItem[];
  openedChests: string[];
  doorsOpen: Record<string, boolean>;

  fishCaughtTotal: number;
  caughtFishLog: Record<string, CaughtFishRecord>;
  activeNets: DeployedNet[];
  fishingPhase: FishingPhase;
  fishingGear: 'rod' | 'net';
  fishingProgress: number;
  fishingMessage: string;
  lastCaughtFish: LastCatchBanner | null;
  nearFishSpotId: string | null;

  activeDocumentId: string | null;
  activeDialogueId: string | null;
  interactPrompt: InteractPrompt | null;
  showGallery: boolean;
  showSettings: boolean;
  showMap: boolean;
  showInventory: boolean;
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
  returnToTitle: () => void;
  setPhase: (phase: GamePhase) => void;
  setCurrentZone: (zone: ZoneId) => void;
  setLightingPreset: (preset: LightingPresetId, disableAuto?: boolean) => void;
  setAutoLightingByZone: (auto: boolean) => void;
  setWeather: (weather: WeatherId) => void;
  setQuality: (quality: QualityId) => void;
  setAdaptiveQuality: (enabled: boolean) => void;
  setTouchControlsMode: (mode: 'auto' | 'on' | 'off') => void;
  setTouchSensitivity: (val: number) => void;
  setRenderScale: (scale: number) => void;
  setExposure: (exposure: number) => void;
  setCameraDistance: (dist: number) => void;
  setShowBackdropVistas: (show: boolean) => void;
  setExpressionOverride: (expr: FacialExpressionId) => void;
  setVolume: (channel: 'music' | 'ambience' | 'sfx', value: number) => void;
  toggleMute: () => void;

  setWaterState: (ws: WaterState) => void;
  setSittingAtFire: (sitting: boolean) => void;
  damageHealth: (amount: number) => void;
  healHealth: (amount: number) => void;
  addItem: (item: InventoryItem) => void;
  openChest: (chestId: string, reward: InventoryItem) => void;
  toggleDoor: (doorId: string) => boolean;

  setFishingGear: (gear: 'rod' | 'net') => void;
  setFishingHUD: (patch: {
    fishingPhase?: FishingPhase;
    fishingProgress?: number;
    fishingMessage?: string;
    lastCaughtFish?: LastCatchBanner | null;
    nearFishSpotId?: string | null;
  }) => void;
  recordFishCatch: (speciesId: string, name: string, weightKg: number, rarity: 'common' | 'uncommon' | 'rare', description: string, method: 'rod' | 'net') => void;
  deployRiverNet: (net: DeployedNet) => void;
  removeRiverNet: (spotId: string) => void;

  openDocument: (docId: string | null) => void;
  openDialogue: (nodeId: string | null) => void;
  setInteractPrompt: (prompt: InteractPrompt | null) => void;
  toggleGallery: (show?: boolean) => void;
  toggleSettings: (show?: boolean) => void;
  toggleMap: (show?: boolean) => void;
  toggleInventory: (show?: boolean) => void;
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
  saveGame: (px?: number, py?: number, pz?: number, yaw?: number) => void;
  loadGame: () => boolean;
  resetGame: () => void;
}

const RUNE_ORDER = ['dawn', 'ash', 'hearth'];

const STARTING_INVENTORY: InventoryItem[] = [
  {
    id: 'opening_letter',
    name: 'Sealed Letter from Father',
    kind: 'letter',
    description: 'Thomas Mercer’s last letter, bearing the cracked raven wax seal.',
    docId: 'opening_letter',
  },
  {
    id: 'brass_compass',
    name: 'Weathered Brass Compass',
    kind: 'keepsake',
    description: 'A traveller’s compass pointing steadily toward the northern ridge.',
  },
  {
    id: 'fishing_rod',
    name: 'Ashwood Fishing Rod',
    kind: 'tool',
    description: 'Supple valley-bent ashwood rod with waxed hemp line. Press F near the river to cast.',
  },
  {
    id: 'fishing_net',
    name: 'Woven River Net',
    kind: 'tool',
    description: 'Cork-rimmed hemp net for shallow scooping or setting traps at fishing spots. Press N near water.',
  },
];

export const useGameStore = create<GameState>((set, get) => ({
  phase: 'title',
  currentZone: 'mountain_road',
  zoneBannerNonce: 0,
  lightingPreset: 'MORNING',
  autoLightingByZone: true,
  weather: 'mist',
  quality: DEVICE_CAPS.recommendedQuality,
  recommendedQuality: DEVICE_CAPS.recommendedQuality,
  qualityReason: DEVICE_CAPS.reason,
  adaptiveQuality: true,
  isTouchDevice: DEVICE_CAPS.isTouchDevice,
  touchControlsMode: 'auto',
  touchSensitivity: 1.0,
  renderScale: QUALITY_PROFILES[DEVICE_CAPS.recommendedQuality].defaultRenderScale,
  exposure: 1.02,
  cameraDistance: 5.4,
  showBackdropVistas: true,
  expressionOverride: 'auto',

  musicVolume: 0.34,
  ambienceVolume: 0.58,
  sfxVolume: 0.65,
  muted: false,

  health: 100,
  waterState: 'dry',
  isSittingAtFire: false,
  burnFlash: 0,

  quests: INITIAL_QUESTS.map((q) => ({ ...q })),
  inventory: STARTING_INVENTORY.map((it) => ({ ...it })),
  openedChests: [],
  doorsOpen: { tavern_door: false, house_door: false },

  fishCaughtTotal: 0,
  caughtFishLog: {},
  activeNets: [],
  fishingPhase: 'idle',
  fishingGear: 'rod',
  fishingProgress: 0,
  fishingMessage: '',
  lastCaughtFish: null,
  nearFishSpotId: null,

  activeDocumentId: null,
  activeDialogueId: null,
  interactPrompt: null,
  showGallery: false,
  showSettings: false,
  showMap: false,
  showInventory: false,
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
      showInventory: false,
      introCutsceneActive: withCutscene,
      zoneBannerNonce: get().zoneBannerNonce + 1,
    }),

  returnToTitle: () =>
    set({
      phase: 'title',
      showSettings: false,
      showGallery: false,
      showMap: false,
      showInventory: false,
      activeDocumentId: null,
      activeDialogueId: null,
      introCutsceneActive: false,
      isSittingAtFire: false,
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
  setAdaptiveQuality: (adaptiveQuality) => set({ adaptiveQuality }),
  setTouchControlsMode: (touchControlsMode) => set({ touchControlsMode }),
  setTouchSensitivity: (touchSensitivity) =>
    set({ touchSensitivity: Math.max(0.4, Math.min(2.2, touchSensitivity)) }),
  setRenderScale: (renderScale) => set({ renderScale: Math.max(0.6, Math.min(1.5, renderScale)) }),
  setExposure: (exposure) => set({ exposure: Math.max(0.6, Math.min(1.6, exposure)) }),
  setCameraDistance: (cameraDistance) =>
    set({ cameraDistance: Math.max(3.0, Math.min(10.5, cameraDistance)) }),
  setShowBackdropVistas: (showBackdropVistas) => set({ showBackdropVistas }),
  setExpressionOverride: (expressionOverride) => set({ expressionOverride }),

  setVolume: (channel, value) => {
    const v = Math.max(0, Math.min(1, value));
    if (channel === 'music') set({ musicVolume: v });
    if (channel === 'ambience') set({ ambienceVolume: v });
    if (channel === 'sfx') set({ sfxVolume: v });
  },

  toggleMute: () => set({ muted: !get().muted }),

  setWaterState: (ws) => {
    if (get().waterState === ws) return;
    set({ waterState: ws });
  },

  setSittingAtFire: (sitting) => {
    set({ isSittingAtFire: sitting });
    if (sitting) {
      get().healHealth(20);
      get().pushToast('Resting by the Fire', 'Warm embers ease the chill of the road. Press W or E to rise.');
    }
  },

  damageHealth: (amount) =>
    set((s) => ({
      health: Math.max(15, s.health - amount),
      burnFlash: s.burnFlash + 1,
    })),

  healHealth: (amount) =>
    set((s) => ({ health: Math.min(100, s.health + amount) })),

  addItem: (item) =>
    set((s) =>
      s.inventory.some((x) => x.id === item.id)
        ? s
        : { inventory: [...s.inventory, item] }
    ),

  openChest: (chestId, reward) => {
    if (get().openedChests.includes(chestId)) return;
    set((s) => ({
      openedChests: [...s.openedChests, chestId],
      inventory: s.inventory.some((x) => x.id === reward.id)
        ? s.inventory
        : [...s.inventory, reward],
    }));
    get().pushToast(`Found: ${reward.name}`, reward.description);
  },

  toggleDoor: (doorId) => {
    const next = !get().doorsOpen[doorId];
    set((s) => ({ doorsOpen: { ...s.doorsOpen, [doorId]: next } }));
    return next;
  },

  setFishingGear: (fishingGear) => set({ fishingGear }),
  setFishingHUD: (patch) => set((s) => ({ ...s, ...patch })),
  recordFishCatch: (speciesId, name, weightKg, rarity, description, method) => {
    const prevLog = get().caughtFishLog;
    const existing = prevLog[speciesId];
    const nextLog: Record<string, CaughtFishRecord> = {
      ...prevLog,
      [speciesId]: {
        name,
        count: (existing?.count ?? 0) + 1,
        bestKg: Math.max(existing?.bestKg ?? 0, weightKg),
      },
    };
    const itemId = `fish_${speciesId}`;
    const inv = get().inventory;
    const nextInv = inv.some((x) => x.id === itemId)
      ? inv.map((x) =>
          x.id === itemId
            ? { ...x, name: `${name} (${nextLog[speciesId].count})`, description: `${description} Best catch: ${nextLog[speciesId].bestKg.toFixed(2)} kg.` }
            : x
        )
      : [...inv, { id: itemId, name: `${name} (1)`, kind: 'supply' as const, description: `${description} Best catch: ${weightKg.toFixed(2)} kg.` }];

    set({
      fishCaughtTotal: get().fishCaughtTotal + 1,
      caughtFishLog: nextLog,
      inventory: nextInv,
      lastCaughtFish: { name, weightKg, rarity, method },
    });
    get().pushToast(
      `Caught ${name}!`,
      `${weightKg.toFixed(2)} kg (${rarity}) — via ${method === 'rod' ? 'Ashwood Rod' : 'Woven Net'}.`
    );
  },
  deployRiverNet: (net) => {
    set((s) => ({
      activeNets: [...s.activeNets.filter((n) => n.spotId !== net.spotId), net],
    }));
    get().pushToast('River Net Set', 'Cork floats bob gently in the current. Return in a few moments to haul it in.');
  },
  removeRiverNet: (spotId) =>
    set((s) => ({ activeNets: s.activeNets.filter((n) => n.spotId !== spotId) })),

  openDocument: (docId) => {
    set({ activeDocumentId: docId });
    if (docId === 'opening_letter' && !get().letterRead) {
      set({ letterRead: true });
      get().completeQuest('read_letter');
      get().pushToast('Quest Updated', 'Cross the stone bridge north toward Ravenbrook Village.');
    }
    if (docId === 'fathers_journal') {
      get().completeQuest('inspect_house');
      get().addItem({
        id: 'fathers_journal',
        name: 'Hidden Ledger of the Three Stones',
        kind: 'letter',
        description: 'Reveals the pilgrim order: Dawn (ᛟ) → Ash (ᚦ) → Hearth (ᚱ).',
        docId: 'fathers_journal',
      });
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

  toggleGallery: (show) =>
    set({
      showGallery: show ?? !get().showGallery,
      showSettings: false,
      showMap: false,
      showInventory: false,
    }),
  toggleSettings: (show) =>
    set({
      showSettings: show ?? !get().showSettings,
      showGallery: false,
      showMap: false,
      showInventory: false,
    }),
  toggleMap: (show) =>
    set({
      showMap: show ?? !get().showMap,
      showGallery: false,
      showSettings: false,
      showInventory: false,
    }),
  toggleInventory: (show) =>
    set({
      showInventory: show ?? !get().showInventory,
      showGallery: false,
      showSettings: false,
      showMap: false,
    }),
  toggleControls: (show) => set({ showControls: show ?? !get().showControls }),
  setIntroCutsceneActive: (active) => set({ introCutsceneActive: active }),
  setTitleSlideIndex: (index) => set({ titleSlideIndex: index }),
  setFpsEstimate: (fps) => set({ fpsEstimate: fps }),

  completeQuest: (questId) => {
    const quests = get().quests;
    const found = quests.find((q) => q.id === questId);
    if (!found || found.done) return;
    set({ quests: quests.map((q) => (q.id === questId ? { ...q, done: true } : q)) });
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
    get().addItem({
      id: 'lantern_of_dawn',
      name: 'Lantern of Dawn',
      kind: 'relic',
      description: 'An ancient heirloom radiating calm golden warmth.',
    });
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
      showInventory: false,
      activeDialogueId: null,
      isSittingAtFire: false,
    }),

  clearTeleport: () => set({ teleportRequest: null }),

  saveGame: (px, py, pz, yaw) => {
    try {
      const s = get();
      const payload = {
        saveVersion: SAVE_VERSION,
        savedAt: new Date().toISOString(),
        currentZone: s.currentZone,
        lightingPreset: s.lightingPreset,
        weather: s.weather,
        quality: s.quality,
        health: s.health,
        quests: s.quests,
        inventory: s.inventory,
        openedChests: s.openedChests,
        doorsOpen: s.doorsOpen,
        secretRoomOpen: s.secretRoomOpen,
        activatedRunes: s.activatedRunes,
        ruinsChamberOpen: s.ruinsChamberOpen,
        relicClaimed: s.relicClaimed,
        letterRead: s.letterRead,
        hasCrossedBridge: s.hasCrossedBridge,
        fishCaughtTotal: s.fishCaughtTotal,
        caughtFishLog: s.caughtFishLog,
        activeNets: s.activeNets,
        pos: px !== undefined && pz !== undefined ? { x: px, y: py ?? 0, z: pz, yaw: yaw ?? 0 } : null,
      };
      localStorage.setItem(SAVE_KEY, JSON.stringify(payload));
      s.pushToast('Journey Saved', 'Your progress in Ravenbrook Valley has been recorded.');
    } catch {
      get().pushToast('Save Failed', 'Local storage is unavailable.');
    }
  },

  loadGame: () => {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return false;
      const d = JSON.parse(raw);
      set({
        phase: 'playing',
        currentZone: d.currentZone ?? 'mountain_road',
        lightingPreset: d.lightingPreset ?? 'MORNING',
        weather: d.weather ?? 'mist',
        health: d.health ?? 100,
        quests: Array.isArray(d.quests) ? d.quests : INITIAL_QUESTS.map((q) => ({ ...q })),
        inventory: Array.isArray(d.inventory) ? d.inventory : STARTING_INVENTORY.map((x) => ({ ...x })),
        openedChests: d.openedChests ?? [],
        doorsOpen: d.doorsOpen ?? { tavern_door: false, house_door: false },
        secretRoomOpen: Boolean(d.secretRoomOpen),
        activatedRunes: d.activatedRunes ?? [],
        ruinsChamberOpen: Boolean(d.ruinsChamberOpen),
        relicClaimed: Boolean(d.relicClaimed),
        letterRead: Boolean(d.letterRead),
        hasCrossedBridge: Boolean(d.hasCrossedBridge),
        fishCaughtTotal: Number(d.fishCaughtTotal ?? 0),
        caughtFishLog: d.caughtFishLog ?? {},
        activeNets: Array.isArray(d.activeNets) ? d.activeNets : [],
        fishingPhase: 'idle',
        fishingProgress: 0,
        lastCaughtFish: null,
        showSettings: false,
        showMap: false,
        showInventory: false,
        teleportRequest: d.pos
          ? { x: d.pos.x, y: d.pos.y, z: d.pos.z, yaw: d.pos.yaw, zone: d.currentZone, nonce: Date.now() }
          : null,
      });
      get().pushToast('Journey Restored', 'Welcome back to Ravenbrook Valley.');
      return true;
    } catch {
      return false;
    }
  },

  resetGame: () =>
    set({
      phase: 'playing',
      currentZone: 'mountain_road',
      lightingPreset: 'MORNING',
      autoLightingByZone: true,
      weather: 'mist',
      health: 100,
      waterState: 'dry',
      isSittingAtFire: false,
      quests: INITIAL_QUESTS.map((q) => ({ ...q })),
      inventory: STARTING_INVENTORY.map((x) => ({ ...x })),
      openedChests: [],
      doorsOpen: { tavern_door: false, house_door: false },
      secretRoomOpen: false,
      activatedRunes: [],
      ruinsChamberOpen: false,
      relicClaimed: false,
      letterRead: false,
      hasCrossedBridge: false,
      fishCaughtTotal: 0,
      caughtFishLog: {},
      activeNets: [],
      fishingPhase: 'idle',
      fishingProgress: 0,
      lastCaughtFish: null,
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
