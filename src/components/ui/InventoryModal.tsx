import { BookOpen, Compass, Fish, Heart, Key, Package, Save, Sparkles, Upload, X } from 'lucide-react';
import { hasSavedGame, useGameStore } from '../../store/useGameStore';
import { audioManager } from '../../systems/AudioManager';
import { playerRuntime } from '../../utils/playerState';

export function InventoryModal() {
  const showInventory = useGameStore((s) => s.showInventory);
  const toggleInventory = useGameStore((s) => s.toggleInventory);
  const inventory = useGameStore((s) => s.inventory);
  const health = useGameStore((s) => s.health);
  const quests = useGameStore((s) => s.quests);
  const fishCaughtTotal = useGameStore((s) => s.fishCaughtTotal);
  const caughtFishLog = useGameStore((s) => s.caughtFishLog);
  const openDocument = useGameStore((s) => s.openDocument);
  const saveGame = useGameStore((s) => s.saveGame);
  const loadGame = useGameStore((s) => s.loadGame);
  const pushToast = useGameStore((s) => s.pushToast);

  if (!showInventory) return null;

  const iconFor = (kind: string) => {
    if (kind === 'letter') return <BookOpen className="w-4 h-4 text-[#e6c57a]" />;
    if (kind === 'key') return <Key className="w-4 h-4 text-[#d8b16a]" />;
    if (kind === 'relic') return <Sparkles className="w-4 h-4 text-[#ffd27a]" />;
    if (kind === 'keepsake') return <Compass className="w-4 h-4 text-[#b8c4a8]" />;
    if (kind === 'tool') return <Fish className="w-4 h-4 text-[#9cc6d1]" />;
    return <Package className="w-4 h-4 text-[#9fb898]" />;
  };

  return (
    <div className="absolute inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
      <div className="relative glass-panel max-w-4xl w-full h-[520px] max-h-[88vh] overflow-hidden rounded-sm flex flex-col md:flex-row animate-fade-up">
        <button
          onClick={() => toggleInventory(false)}
          className="absolute top-3.5 right-3.5 z-20 p-1.5 text-[#cbbda4] hover:text-white transition"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Left column: Elias's uploaded character portrait & stats */}
        <div className="md:w-[40%] shrink-0 h-56 md:h-full relative bg-[#161310] overflow-hidden border-b md:border-b-0 md:border-r border-[#d6b16a]/25">
          <img
            src="/assets/characters/elias-portrait.jpg"
            alt="Elias Mercer"
            className="w-full h-full object-cover object-top"
          />
          <div
            className="absolute inset-x-0 bottom-0 p-4"
            style={{
              background: 'linear-gradient(to top, rgba(10,11,12,0.96) 28%, transparent 100%)',
            }}
          >
            <h2 className="font-display text-lg tracking-[0.18em] uppercase text-[#f4ebd8]">
              Elias Mercer
            </h2>
            <div className="text-[11px] font-lore italic text-[#d6c5a3]">
              Traveller Returning Home
            </div>
            <div className="mt-2 flex items-center gap-2 text-xs text-[#e8dcc4]">
              <Heart className="w-3.5 h-3.5 text-[#c85a4a] fill-[#c85a4a]" />
              <div className="flex-1 h-1.5 bg-white/15 rounded-full overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-[#b84638] to-[#de785c]"
                  style={{ width: `${health}%` }}
                />
              </div>
              <span className="text-[10px]">{health}/100</span>
            </div>
          </div>
        </div>

        {/* Right column: Satchel items, quests & Save/Load */}
        <div className="md:w-[60%] flex-1 h-full overflow-y-auto scrollbar-thin p-6 flex flex-col gap-5">
          <div>
            <h3 className="font-display text-sm tracking-[0.22em] uppercase text-[#e6c57a] border-b border-[#d6b16a]/25 pb-2 mb-3">
              Traveller’s Satchel ({inventory.length})
            </h3>
            <div className="space-y-2">
              {inventory.map((it) => (
                <div
                  key={it.id}
                  className="flex items-start justify-between gap-3 p-2.5 rounded-sm bg-white/[0.03] border border-white/10"
                >
                  <div className="flex items-start gap-2.5">
                    <div className="mt-0.5">{iconFor(it.kind)}</div>
                    <div>
                      <div className="text-xs font-medium text-[#f2e8d4]">{it.name}</div>
                      <div className="text-[11px] text-[#c7b99e]/80 leading-snug">{it.description}</div>
                    </div>
                  </div>
                  {it.docId && (
                    <button
                      onClick={() => {
                        audioManager.playSfx('parchment');
                        toggleInventory(false);
                        openDocument(it.docId!);
                      }}
                      className="shrink-0 text-[10px] uppercase tracking-[0.14em] px-2.5 py-1 rounded-sm border border-[#d6b16a]/50 text-[#e6c57a] hover:bg-[#d6b16a]/20 transition"
                    >
                      Read
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div>
            <h3 className="font-display text-xs tracking-[0.22em] uppercase text-[#cbbda4] mb-2">
              Angler’s Catch Log ({fishCaughtTotal} caught)
            </h3>
            {fishCaughtTotal === 0 ? (
              <div className="text-[11px] text-[#c7b99e]/70">
                Stand near Ravenbrook’s river and press <strong>F</strong> (Rod) or <strong>N</strong> (Net) to fish.
              </div>
            ) : (
              <div className="space-y-1 text-[11px]">
                {Object.entries(caughtFishLog).map(([id, rec]) => (
                  <div key={id} className="flex justify-between text-[#e8dcc4]">
                    <span>{rec.name} × {rec.count}</span>
                    <span className="text-[#e6c57a]">Best {rec.bestKg.toFixed(2)} kg</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div>
            <h3 className="font-display text-xs tracking-[0.22em] uppercase text-[#cbbda4] mb-2">
              Journal ({quests.filter((q) => q.done).length} / {quests.length})
            </h3>
            <div className="space-y-1 text-[11px]">
              {quests.map((q) => (
                <div key={q.id} className={q.done ? 'text-[#9ab389] line-through opacity-80' : 'text-[#e8dcc4]'}>
                  {q.done ? '✓ ' : '◦ '}
                  {q.title}
                </div>
              ))}
            </div>
          </div>

          <div className="mt-auto flex items-center gap-2 border-t border-white/10 pt-4">
            <button
              onClick={() => saveGame(playerRuntime.x, playerRuntime.y, playerRuntime.z, playerRuntime.yaw)}
              className="flex items-center gap-2 px-4 py-2 min-h-[40px] rounded-sm border border-[#d6b16a]/60 bg-[#d6b16a]/15 hover:bg-[#d6b16a]/28 text-xs uppercase tracking-[0.14em] text-[#faf0da] transition"
            >
              <Save className="w-3.5 h-3.5" />
              Save Game
            </button>
            <button
              onClick={() => {
                if (!hasSavedGame()) {
                  pushToast('No Saved Game', 'Save your journey first using F5 or Save Game.');
                  return;
                }
                if (loadGame()) toggleInventory(false);
              }}
              className="flex items-center gap-2 px-4 py-2 min-h-[40px] rounded-sm border border-white/20 hover:border-[#d6b16a]/55 text-xs uppercase tracking-[0.14em] text-[#e0d4bc] transition"
            >
              <Upload className="w-3.5 h-3.5" />
              Load Save
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
