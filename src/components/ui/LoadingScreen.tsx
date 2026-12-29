import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import { ZONE_METADATA } from '../../data/worldLayout';
import {
  LOADING_STORY_MESSAGES,
  ZONE_LOADING_BACKDROPS,
  useLoadingStore,
} from '../../store/useLoadingStore';
import { runSceneLoad } from '../../systems/LoadingManager';

export function LoadingScreen() {
  const visible = useLoadingStore((s) => s.visible);
  const fadingOut = useLoadingStore((s) => s.fadingOut);
  const mode = useLoadingStore((s) => s.mode);
  const targetZone = useLoadingStore((s) => s.targetZone);
  const progress = useLoadingStore((s) => s.progress);
  const stage = useLoadingStore((s) => s.stage);
  const stageLabel = useLoadingStore((s) => s.stageLabel);
  const detailText = useLoadingStore((s) => s.detailText);
  const loadedCount = useLoadingStore((s) => s.loadedCount);
  const totalCount = useLoadingStore((s) => s.totalCount);
  const failedAssets = useLoadingStore((s) => s.failedAssets);
  const hasCriticalError = useLoadingStore((s) => s.hasCriticalError);
  const errorMessage = useLoadingStore((s) => s.errorMessage);
  const completeFadeOut = useLoadingStore((s) => s.completeFadeOut);

  const [messageIdx, setMessageIdx] = useState(0);
  const [slideIdx, setSlideIdx] = useState(0);
  const [showFade, setShowFade] = useState(false);

  const backdrops = ZONE_LOADING_BACKDROPS[targetZone] ?? ZONE_LOADING_BACKDROPS.mountain_road;
  const zoneMeta = ZONE_METADATA[targetZone];

  // Rotate atmospheric story phrases every 3.4s while loading
  useEffect(() => {
    if (!visible || stage === 'ready' || stage === 'error') return;
    const id = window.setInterval(() => {
      setMessageIdx((prev) => (prev + 1) % LOADING_STORY_MESSAGES.length);
    }, 3400);
    return () => window.clearInterval(id);
  }, [visible, stage]);

  // Gently cycle secondary contextual backdrop artwork when destination has multiple images
  useEffect(() => {
    setSlideIdx(0);
    if (!visible || backdrops.length <= 1) return;
    const id = window.setInterval(() => {
      setSlideIdx((prev) => (prev + 1) % backdrops.length);
    }, 5200);
    return () => window.clearInterval(id);
  }, [visible, backdrops.length, targetZone]);

  // Smooth fade-out after 100% "Your journey begins" is reached
  useEffect(() => {
    if (!visible || stage !== 'ready') {
      setShowFade(false);
      return;
    }
    const startFade = window.setTimeout(() => {
      setShowFade(true);
      useLoadingStore.setState({ fadingOut: true });
    }, 550);
    const finishFade = window.setTimeout(() => {
      completeFadeOut();
    }, 1300);
    return () => {
      window.clearTimeout(startFade);
      window.clearTimeout(finishFade);
    };
  }, [visible, stage, completeFadeOut]);

  const embers = useMemo(
    () =>
      Array.from({ length: 16 }, (_, i) => ({
        left: `${(i * 6.3 + 4) % 94}%`,
        delay: `${(i * 0.7) % 8}s`,
        duration: `${9 + (i % 5) * 2}s`,
        size: 2 + (i % 3),
      })),
    []
  );

  if (!visible) return null;

  const isShaderPhase = stage === 'materials' || stage === 'shaders' || stage === 'finalizing';
  const showCounter =
    totalCount > 0 && (stage === 'essentials' || stage === 'environment' || stage === 'characters');
  const storyLine =
    stage === 'ready'
      ? 'Your journey begins'
      : stage === 'error'
      ? 'The path ahead is clouded'
      : LOADING_STORY_MESSAGES[messageIdx];

  return (
    <div
      className={`fixed inset-0 z-[70] flex flex-col justify-between overflow-hidden bg-[#0b0d0f] transition-opacity duration-700 ease-out ${
        showFade || fadingOut ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
      role="status"
      aria-live="polite"
      aria-label={`Loading ${zoneMeta.title}: ${Math.round(progress)}%`}
    >
      {/* Contextual full-bleed artwork (reuses existing uploaded background paintings!) */}
      {backdrops.map((src, i) => (
        <div
          key={src}
          className="absolute inset-0 transition-opacity duration-[1600ms] ease-in-out"
          style={{ opacity: i === slideIdx ? 1 : 0 }}
        >
          <img
            src={src}
            alt={zoneMeta.title}
            className="w-full h-full object-cover ken-burns"
          />
        </div>
      ))}

      {/* Atmospheric vignette + legibility scrim matching Title Screen */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'radial-gradient(ellipse at 50% 44%, rgba(10,12,14,0.28) 0%, rgba(10,12,14,0.72) 68%, rgba(6,7,9,0.96) 100%)',
        }}
      />
      <div
        className="absolute inset-x-0 bottom-0 h-64 pointer-events-none"
        style={{
          background:
            'linear-gradient(to top, rgba(6,7,9,0.96) 12%, rgba(6,7,9,0.68) 58%, transparent)',
        }}
      />

      {/* Subtle drifting fog bands (GPU-composited) */}
      <div className="loading-fog-band pointer-events-none" />

      {/* Soft golden rising ember particles */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        {embers.map((e, i) => (
          <span
            key={i}
            className="absolute -bottom-3 rounded-full bg-[#ffbe6b]"
            style={{
              left: e.left,
              width: e.size,
              height: e.size,
              boxShadow: '0 0 8px rgba(255,176,72,0.85)',
              animation: `emberRise ${e.duration} linear ${e.delay} infinite`,
            }}
          />
        ))}
      </div>

      {/* Top delicate location header */}
      <div className="relative z-10 flex items-center justify-between px-6 sm:px-10 pt-[max(22px,env(safe-area-inset-top))] text-[10px] sm:text-xs tracking-[0.26em] uppercase text-[#e6d5b2]/75 font-display">
        <span>Ravenbrook Valley</span>
        <span className="truncate ml-4">{zoneMeta.title}</span>
      </div>

      {/* Centerpiece title & rotating atmospheric story subtitle */}
      <div className="relative z-10 flex flex-col items-center text-center px-6 my-auto">
        <div className="flex items-center gap-2.5 sm:gap-4 mb-3">
          <span className="h-px w-8 sm:w-16 bg-gradient-to-r from-transparent to-[#d6b16a]/80" />
          <span className="whitespace-nowrap text-[9px] sm:text-[11px] tracking-[0.24em] sm:tracking-[0.38em] uppercase text-[#d6b16a] font-display">
            A Chronicle of Ember &amp; Fog
          </span>
          <span className="h-px w-8 sm:w-16 bg-gradient-to-l from-transparent to-[#d6b16a]/80" />
        </div>

        <h1
          className="font-display font-semibold text-3xl sm:text-5xl lg:text-6xl tracking-[0.16em] text-[#f4ebd8]"
          style={{ textShadow: '0 8px 34px rgba(0,0,0,0.85)' }}
        >
          THE LAST JOURNEY
        </h1>

        <p
          key={storyLine}
          className={`font-lore italic text-lg sm:text-2xl mt-4 max-w-xl leading-relaxed animate-fade-up ${
            stage === 'ready' ? 'text-[#f6dba0]' : 'text-[#dfd1b8]/92'
          }`}
        >
          {storyLine}
        </p>

        {/* Critical Error Card with touch-friendly Retry button */}
        {stage === 'error' && hasCriticalError && (
          <div className="mt-7 glass-panel max-w-md w-full rounded-sm p-5 sm:p-6 border-[#c85a4a]/55 text-center animate-fade-up">
            <div className="flex items-center justify-center gap-2 text-[#e88b76] font-display text-xs tracking-[0.2em] uppercase mb-2">
              <AlertTriangle className="w-4 h-4" />
              <span>Resource Load Error</span>
            </div>
            <p className="text-xs sm:text-sm text-[#e6d9c2]/90 leading-relaxed mb-4">
              {errorMessage ?? 'Unable to load required world files. Please check your connection and try again.'}
            </p>
            {failedAssets.length > 0 && (
              <div className="text-[10px] text-[#cbbda4]/75 mb-4 max-h-16 overflow-y-auto scrollbar-thin">
                {failedAssets.slice(0, 4).map((f) => (
                  <div key={f.url} className="truncate">
                    • {f.label}
                  </div>
                ))}
              </div>
            )}
            <button
              onClick={() => {
                useLoadingStore.getState().clearFailures();
                void runSceneLoad(mode, targetZone);
              }}
              className="inline-flex items-center justify-center gap-2 px-6 py-3 min-h-[44px] rounded-sm border border-[#e6c57a]/75 bg-[#d6b16a]/22 hover:bg-[#d6b16a]/36 font-display text-xs tracking-[0.2em] uppercase text-[#faf0da] transition"
            >
              <RotateCcw className="w-4 h-4" />
              Retry Loading
            </button>
          </div>
        )}
      </div>

      {/* Bottom progress bar & atmospheric detail readout */}
      <div className="relative z-10 w-full max-w-2xl mx-auto px-6 sm:px-10 pb-[max(26px,env(safe-area-inset-bottom))]">
        <div className="flex items-baseline justify-between gap-4 mb-2">
          <div className="flex flex-col min-w-0">
            <span className="font-display text-[11px] sm:text-xs tracking-[0.24em] uppercase text-[#e6c57a]">
              {stageLabel}
            </span>
            <span className="text-[11px] sm:text-xs text-[#d6c8b0]/82 truncate mt-0.5">
              {detailText}
            </span>
          </div>
          <span className="font-display text-xl sm:text-2xl tracking-[0.08em] text-[#f4ebd8] shrink-0">
            {Math.round(progress)}%
          </span>
        </div>

        {/* Sleek antique-gold progress track */}
        <div className="relative w-full h-1.5 sm:h-2 rounded-full bg-white/12 border border-[#d6b16a]/25 overflow-hidden">
          <div
            className="h-full rounded-full transition-[width] duration-200 ease-out relative"
            style={{
              width: `${Math.max(2, progress)}%`,
              background:
                'linear-gradient(90deg, rgba(168,128,62,0.92) 0%, rgba(226,192,118,0.98) 70%, rgba(255,232,175,1) 100%)',
              boxShadow: '0 0 14px rgba(230,197,122,0.65)',
            }}
          />
        </div>

        <div className="flex items-center justify-between gap-3 mt-2 text-[10px] tracking-[0.16em] uppercase text-[#cbbda4]/72">
          <span className="truncate">
            {stage === 'ready'
              ? `${zoneMeta.title} — Ready`
              : isShaderPhase
              ? 'Preparing graphics pipeline...'
              : `Preparing ${zoneMeta.title}...`}
          </span>
          <span className="shrink-0">
            {showCounter ? `${loadedCount} / ${totalCount} assets` : isShaderPhase ? 'GPU warmup' : ''}
          </span>
        </div>
      </div>
    </div>
  );
}
