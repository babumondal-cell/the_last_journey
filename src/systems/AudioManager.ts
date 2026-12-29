import { Howl, Howler } from 'howler';
import { LANDMARKS, getRiverCenterZ, type WeatherId, type ZoneId } from '../data/worldLayout';

type LoopKey = 'wind' | 'river' | 'birds' | 'fireplace' | 'rain' | 'ruins' | 'village' | 'music' | 'underwater';
type SfxKey = 'step_grass' | 'step_stone' | 'step_wood' | 'door' | 'parchment' | 'chime' | 'rune' | 'splash' | 'swim' | 'sizzle';

class AudioManagerImpl {
  private loops: Partial<Record<LoopKey, Howl>> = {};
  private sfx: Partial<Record<SfxKey, Howl>> = {};
  private initialized = false;
  private musicVol = 0.34;
  private ambVol = 0.58;
  private sfxVol = 0.65;
  private muted = false;
  private lastStepTime = 0;

  init() {
    this.initialized = true;
    const loopFiles: LoopKey[] = ['wind', 'river', 'birds', 'fireplace', 'rain', 'ruins', 'village', 'music', 'underwater'];
    for (const k of loopFiles) {
      if (this.loops[k]) continue;
      this.loops[k] = new Howl({
        src: [`/assets/audio/${k}.mp3`],
        loop: true,
        volume: 0,
        preload: true,
        html5: false,
      });
      this.loops[k]!.play();
    }
    const sfxFiles: SfxKey[] = ['step_grass', 'step_stone', 'step_wood', 'door', 'parchment', 'chime', 'rune', 'splash', 'swim', 'sizzle'];
    for (const k of sfxFiles) {
      if (this.sfx[k]) continue;
      this.sfx[k] = new Howl({
        src: [`/assets/audio/${k}.mp3`],
        loop: false,
        volume: this.sfxVol,
        preload: true,
      });
    }
  }

  // Real preload tracking for immediate loops & SFX (safe against duplicates and blocked codecs)
  preloadEssential(loops: LoopKey[], sfxKeys: SfxKey[]): Promise<void> {
    const waiters: Promise<void>[] = [];
    const track = (howl: Howl) => {
      if (howl.state() === 'loaded') return;
      waiters.push(
        new Promise<void>((resolve) => {
          const timer = window.setTimeout(resolve, 4000);
          const done = () => {
            window.clearTimeout(timer);
            resolve();
          };
          howl.once('load', done);
          howl.once('loaderror', done);
        })
      );
    };

    for (const k of loops) {
      if (!this.loops[k]) {
        this.loops[k] = new Howl({
          src: [`/assets/audio/${k}.mp3`],
          loop: true,
          volume: 0,
          preload: true,
          html5: false,
        });
      }
      track(this.loops[k]!);
    }
    for (const k of sfxKeys) {
      if (!this.sfx[k]) {
        this.sfx[k] = new Howl({
          src: [`/assets/audio/${k}.mp3`],
          loop: false,
          volume: this.sfxVol,
          preload: true,
        });
      }
      track(this.sfx[k]!);
    }
    return Promise.all(waiters).then(() => undefined);
  }

  unlock() {
    this.init();
    if (Howler.ctx && Howler.ctx.state === 'suspended') {
      Howler.ctx.resume().catch(() => {});
    }
  }

  setSettings(music: number, ambience: number, sfx: number, muted: boolean) {
    this.musicVol = music;
    this.ambVol = ambience;
    this.sfxVol = sfx;
    this.muted = muted;
    Howler.mute(muted);
  }

  updateSpatial(
    px: number,
    pz: number,
    zone: ZoneId,
    weather: WeatherId,
    playing: boolean,
    underwater = false
  ) {
    if (!this.initialized || this.muted) return;
    const amb = this.ambVol * (playing ? 1 : 0.45);
    const mus = this.musicVol * (playing ? 1 : 0.72);
    const muffle = underwater ? 0.2 : 1.0;

    const riverDist = Math.abs(pz - getRiverCenterZ(px));
    const riverW = zone.endsWith('interior') ? 0.04 : Math.max(0, 1 - riverDist / 38);
    const villageDist = Math.hypot(px - LANDMARKS.villageWell.x, pz - LANDMARKS.villageWell.z);
    const villageW = zone.endsWith('interior') ? 0.14 : Math.max(0, 1 - villageDist / 48);
    const ruinsDist = Math.hypot(px - LANDMARKS.ruinsPlaza.x, pz - LANDMARKS.ruinsPlaza.z);
    const ruinsW = zone === 'ancient_ruins' ? 0.85 : Math.max(0, 1 - ruinsDist / 36) * 0.7;
    const birdsW =
      zone === 'mountain_road' || zone === 'ravenbrook' || zone === 'dark_forest'
        ? weather === 'rain'
          ? 0.08
          : zone === 'dark_forest'
          ? 0.3
          : 0.46
        : 0.02;
    const fireW =
      zone === 'tavern_interior' || zone === 'house_interior'
        ? 0.72
        : Math.max(0, 1 - Math.hypot(px - LANDMARKS.campsite.x, pz - LANDMARKS.campsite.z) / 20) * 0.7;
    const windW = zone.endsWith('interior')
      ? 0.08
      : zone === 'mountain_road'
      ? 0.56
      : zone === 'ancient_ruins'
      ? 0.42
      : 0.28;
    const rainW = weather === 'rain' ? (zone.endsWith('interior') ? 0.22 : 0.65) : 0;

    this.lerpVol('wind', windW * amb * muffle);
    this.lerpVol('river', riverW * 0.82 * amb * muffle);
    this.lerpVol('birds', birdsW * amb * muffle);
    this.lerpVol('fireplace', fireW * amb * muffle);
    this.lerpVol('rain', rainW * amb * muffle);
    this.lerpVol('ruins', ruinsW * 0.65 * amb * muffle);
    this.lerpVol('village', villageW * 0.48 * amb * muffle);
    this.lerpVol('underwater', underwater ? 0.88 * amb : 0);
    this.lerpVol('music', mus * (zone === 'ancient_ruins' ? 0.45 : 0.88) * (underwater ? 0.45 : 1));
  }

  private lerpVol(key: LoopKey, target: number) {
    const h = this.loops[key];
    if (!h) return;
    const cur = h.volume();
    const next = cur + (target - cur) * 0.1;
    if (Math.abs(next - cur) > 0.002) {
      h.volume(Math.max(0, Math.min(1, next)));
    }
  }

  playFootstep(surface: 'grass' | 'stone' | 'wood', running: boolean) {
    if (!this.initialized || this.muted) return;
    const now = performance.now();
    const interval = running ? 290 : 455;
    if (now - this.lastStepTime < interval) return;
    this.lastStepTime = now;
    const key: SfxKey =
      surface === 'stone' ? 'step_stone' : surface === 'wood' ? 'step_wood' : 'step_grass';
    const sound = this.sfx[key];
    if (!sound) return;
    sound.volume(this.sfxVol * (running ? 0.55 : 0.36));
    sound.rate(0.9 + Math.random() * 0.22);
    sound.play();
  }

  playSfx(key: 'door' | 'parchment' | 'chime' | 'rune' | 'splash' | 'swim' | 'sizzle', volScale = 0.7) {
    if (!this.initialized || this.muted) return;
    const sound = this.sfx[key];
    if (!sound) return;
    sound.volume(this.sfxVol * volScale);
    sound.rate(0.96 + Math.random() * 0.08);
    sound.play();
  }
}

export const audioManager = new AudioManagerImpl();
