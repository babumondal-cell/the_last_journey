import { useEffect, useMemo, useState } from 'react';
import { History, Image as ImageIcon, Play, SlidersHorizontal } from 'lucide-react';
import { GALLERY_BACKDROPS } from '../../data/gameData';
import { getSavedZone, hasSavedGame, useGameStore } from '../../store/useGameStore';
import { audioManager } from '../../systems/AudioManager';
import { runSceneLoad } from '../../systems/LoadingManager';

export function TitleScreen() {
  const titleSlideIndex = useGameStore((s) => s.titleSlideIndex);
  const setTitleSlideIndex = useGameStore((s) => s.setTitleSlideIndex);
  const startGame = useGameStore((s) => s.startGame);
  const loadGame = useGameStore((s) => s.loadGame);
  const toggleSettings = useGameStore((s) => s.toggleSettings);
  const toggleGallery = useGameStore((s) => s.toggleGallery);
  const [canContinue, setCanContinue] = useState(false);

  useEffect(() => {
    setCanContinue(hasSavedGame());
  }, []);

  // Smoothly cycle through all 11 user-supplied background paintings
  useEffect(() => {
    const timer = window.setInterval(() => {
      const cur = useGameStore.getState().titleSlideIndex;
      setTitleSlideIndex((cur + 1) % GALLERY_BACKDROPS.length);
    }, 6500);
    return () => window.clearInterval(timer);
  }, [setTitleSlideIndex]);

  const embers = useMemo(
    () =>
      Array.from({ length: 18 }, (_, i) => ({
        left: `${(i * 5.7 + 3) % 96}%`,
        delay: `${(i * 0.9) % 10}s`,
        duration: `${10 + (i % 6) * 2.2}s`,
        size: 2 + (i % 3),
      })),
    []
  );

  const active = GALLERY_BACKDROPS[titleSlideIndex];

  return (
    <div className="absolute inset-0 z-30 flex flex-col justify-between overflow-hidden bg-[#0b0d0f]">
      {/* Crossfading full-bleed Ken Burns user-supplied background paintings */}
      {GALLERY_BACKDROPS.map((bg, i) => (
        <div
          key={bg.id}
          className="absolute inset-0 transition-opacity duration-[1800ms] ease-in-out"
          style={{ opacity: i === titleSlideIndex ? 1 : 0 }}
        >
          <img
            src={bg.file}
            alt={bg.title}
            className="w-full h-full object-cover ken-burns"
          />
        </div>
      ))}

      {/* Atmospheric vignette + legibility scrim */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'radial-gradient(ellipse at 50% 42%, rgba(10,12,14,0.18) 0%, rgba(10,12,14,0.62) 68%, rgba(7,8,10,0.92) 100%)',
        }}
      />
      <div
        className="absolute inset-x-0 bottom-0 h-56 pointer-events-none"
        style={{
          background: 'linear-gradient(to top, rgba(7,8,10,0.92), rgba(7,8,10,0.35) 55%, transparent)',
        }}
      />

      {/* Subtle warm rising embers */}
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

      {/* Top delicate header */}
      <div className="relative z-10 flex items-center justify-between px-6 sm:px-8 pt-[max(24px,env(safe-area-inset-top))] text-xs tracking-[0.26em] uppercase text-[#e6d5b2]/75 font-display">
        <span>Ravenbrook Valley</span>
        <span>{active.location}</span>
      </div>

      {/* Centered majestic medieval title & minimal controls */}
      <div className="relative z-10 flex flex-col items-center text-center px-6 animate-fade-up">
        <div className="flex items-center gap-4 mb-4">
          <span className="h-px w-16 bg-gradient-to-r from-transparent to-[#d6b16a]/80" />
          <span className="text-[11px] tracking-[0.42em] uppercase text-[#d6b16a] font-display">
            A Chronicle of Ember & Fog
          </span>
          <span className="h-px w-16 bg-gradient-to-l from-transparent to-[#d6b16a]/80" />
        </div>

        <h1
          className="font-display font-semibold text-3xl sm:text-5xl lg:text-7xl tracking-[0.16em] text-[#f4ebd8]"
          style={{ textShadow: '0 8px 34px rgba(0,0,0,0.85)' }}
        >
          THE LAST JOURNEY
        </h1>

        <p className="font-lore italic text-lg sm:text-xl text-[#ddd0b8]/90 mt-4 max-w-xl leading-relaxed">
          {active.caption}
        </p>

        <div className="mt-10 flex flex-wrap items-center justify-center gap-3 sm:gap-4">
          <button
            onClick={() => {
              audioManager.unlock();
              audioManager.playSfx('chime', 0.6);
              void runSceneLoad('enter_game', 'mountain_road', () => {
                startGame(true);
              });
            }}
            className="group flex items-center gap-3 px-8 sm:px-9 py-3.5 min-h-[44px] rounded-sm font-display text-sm tracking-[0.24em] uppercase border border-[#d6b16a]/75 bg-[#d6b16a]/18 hover:bg-[#d6b16a]/32 text-[#faf1de] transition-all duration-300 shadow-[0_12px_36px_rgba(0,0,0,0.6)]"
          >
            <Play className="w-4 h-4 fill-[#e8c882] text-[#e8c882] transition-transform group-hover:scale-110" />
            Begin Journey
          </button>

          {canContinue && (
            <button
              onClick={() => {
                audioManager.unlock();
                audioManager.playSfx('chime', 0.55);
                const savedZone = getSavedZone();
                void runSceneLoad('enter_game', savedZone, () => {
                  if (!loadGame()) startGame(false);
                });
              }}
              className="flex items-center gap-2.5 px-6 py-3.5 min-h-[44px] rounded-sm font-display text-xs tracking-[0.2em] uppercase border border-[#d6b16a]/55 bg-[#1a1610]/70 hover:bg-[#d6b16a]/22 text-[#f4e8ce] transition"
            >
              <History className="w-4 h-4 text-[#e6c57a]" />
              Continue Journey
            </button>
          )}

          <button
            onClick={() => toggleGallery(true)}
            className="flex items-center gap-2 px-5 py-3.5 min-h-[44px] rounded-sm font-display text-xs tracking-[0.2em] uppercase glass-panel hover:border-[#d6b16a]/65 text-[#e8dcc4] transition"
          >
            <ImageIcon className="w-4 h-4 text-[#d6b16a]" />
            Art Backdrops ({GALLERY_BACKDROPS.length})
          </button>

          <button
            onClick={() => toggleSettings(true)}
            className="flex items-center gap-2 px-5 py-3.5 min-h-[44px] rounded-sm font-display text-xs tracking-[0.2em] uppercase glass-panel hover:border-[#d6b16a]/65 text-[#e8dcc4] transition"
          >
            <SlidersHorizontal className="w-4 h-4 text-[#d6b16a]" />
            Settings
          </button>
        </div>
      </div>

      {/* Bottom selectable filmstrip displaying all 11 uploaded background images */}
      <div className="relative z-10 px-6 pb-[max(20px,env(safe-area-inset-bottom))] flex flex-col items-center gap-2">
        <div className="flex items-center gap-2 overflow-x-auto touch-pan-x no-scrollbar max-w-full py-1 px-2">
          {GALLERY_BACKDROPS.map((bg, i) => (
            <button
              key={bg.id}
              onClick={() => setTitleSlideIndex(i)}
              title={`${bg.title} — ${bg.location}`}
              className={`relative shrink-0 w-16 h-10 rounded-sm overflow-hidden border transition-all duration-300 ${
                i === titleSlideIndex
                  ? 'border-[#e6c57a] scale-110 shadow-[0_0_14px_rgba(230,197,122,0.55)] opacity-100'
                  : 'border-white/20 opacity-55 hover:opacity-90'
              }`}
            >
              <img src={bg.file} alt={bg.title} className="w-full h-full object-cover" />
            </button>
          ))}
        </div>
        <div className="text-[11px] tracking-[0.18em] uppercase text-[#c7b99e]/70">
          {active.title} • {titleSlideIndex + 1} / {GALLERY_BACKDROPS.length}
        </div>
      </div>
    </div>
  );
}
