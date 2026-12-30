import { useState } from 'react';
import { BookOpen, Check, Compass, Fish, Flame, Hammer, Heart, Key, Package, Save, Shield, Sparkles, Upload, Utensils, X } from 'lucide-react';
import { MATERIAL_META, type MaterialId } from '../../data/wildlife/animalLootTables';
import { CRAFTING_RECIPES } from '../../data/wildlife/craftingRecipes';
import { hasSavedGame, useGameStore } from '../../store/useGameStore';
import { audioManager } from '../../systems/AudioManager';
import { playerRuntime } from '../../utils/playerState';

export function InventoryModal() {
  const showInventory = useGameStore((s) => s.showInventory);
  const toggleInventory = useGameStore((s) => s.toggleInventory);
  const inventory = useGameStore((s) => s.inventory);
  const materials = useGameStore((s) => s.materials);
  const upgrades = useGameStore((s) => s.upgrades);
  const health = useGameStore((s) => s.health);
  const hunger = useGameStore((s) => s.hunger);
  const quests = useGameStore((s) => s.quests);
  const fishCaughtTotal = useGameStore((s) => s.fishCaughtTotal);
  const caughtFishLog = useGameStore((s) => s.caughtFishLog);
  const openDocument = useGameStore((s) => s.openDocument);
  const consumeFood = useGameStore((s) => s.consumeFood);
  const craftRecipe = useGameStore((s) => s.craftRecipe);
  const saveGame = useGameStore((s) => s.saveGame);
  const loadGame = useGameStore((s) => s.loadGame);
  const pushToast = useGameStore((s) => s.pushToast);

  const [tab, setTab] = useState<'satchel' | 'crafting'>('satchel');

  if (!showInventory) return null;

  const iconFor = (kind: string) => {
    if (kind === 'letter') return <BookOpen className="w-4 h-4 text-[#e6c57a]" />;
    if (kind === 'key') return <Key className="w-4 h-4 text-[#d8b16a]" />;
    if (kind === 'relic') return <Sparkles className="w-4 h-4 text-[#ffd27a]" />;
    if (kind === 'keepsake') return <Compass className="w-4 h-4 text-[#b8c4a8]" />;
    if (kind === 'tool') return <Fish className="w-4 h-4 text-[#9cc6d1]" />;
    return <Package className="w-4 h-4 text-[#9fb898]" />;
  };

  const ownedMaterials = (Object.entries(materials) as Array<[MaterialId, number | undefined]>).filter(
    ([, qty]) => (qty ?? 0) > 0
  );

  return (
    <div className="absolute inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
      <div className="relative glass-panel max-w-4xl w-full h-[560px] max-h-[90vh] overflow-hidden rounded-sm flex flex-col md:flex-row animate-fade-up">
        <button
          onClick={() => toggleInventory(false)}
          className="absolute top-3.5 right-3.5 z-20 p-1.5 text-[#cbbda4] hover:text-white transition"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Left column: Elias's uploaded character portrait & survival stats */}
        <div className="md:w-[38%] shrink-0 h-52 md:h-full relative bg-[#161310] overflow-hidden border-b md:border-b-0 md:border-r border-[#d6b16a]/25">
          <img
            src="/assets/characters/elias-portrait.jpg"
            alt="Elias Mercer"
            className="w-full h-full object-cover object-top"
          />
          <div
            className="absolute inset-x-0 bottom-0 p-4"
            style={{
              background: 'linear-gradient(to top, rgba(10,11,12,0.97) 36%, transparent 100%)',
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
              <span className="text-[10px] w-11 text-right tabular-nums">{health}/100</span>
            </div>
            <div className="mt-1.5 flex items-center gap-2 text-xs text-[#e8dcc4]">
              <Flame className="w-3.5 h-3.5 text-[#d89c4a] fill-[#d89c4a]" />
              <div className="flex-1 h-1.5 bg-white/15 rounded-full overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-[#b37a32] to-[#ebc06a]"
                  style={{ width: `${hunger}%` }}
                />
              </div>
              <span className="text-[10px] w-11 text-right tabular-nums">{Math.round(hunger)}/100</span>
            </div>
            {upgrades.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1">
                {upgrades.map((u) => {
                  const rec = CRAFTING_RECIPES.find((r) => r.unlockUpgrade?.id === u);
                  return (
                    <span
                      key={u}
                      className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-sm border border-[#9cc6a0]/45 bg-[#1c2b1e]/80 text-[9px] uppercase tracking-[0.1em] text-[#cfe8cf]"
                    >
                      <Shield className="w-2.5 h-2.5" />
                      {rec?.unlockUpgrade?.label ?? u}
                    </span>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Right column: Tabbed Satchel & Survival Crafting */}
        <div className="md:w-[62%] flex-1 h-full overflow-y-auto scrollbar-thin p-5 sm:p-6 flex flex-col gap-4">
          <div className="flex items-center gap-2 border-b border-[#d6b16a]/25 pb-3 pr-8">
            <button
              onClick={() => setTab('satchel')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-sm border text-[10px] sm:text-xs uppercase tracking-[0.16em] font-display transition ${
                tab === 'satchel'
                  ? 'border-[#e6c57a] bg-[#d6b16a]/22 text-[#faf0da]'
                  : 'border-white/12 text-[#cbbda4] hover:border-[#d6b16a]/45'
              }`}
            >
              <Package className="w-3.5 h-3.5" />
              Satchel & Log
            </button>
            <button
              onClick={() => setTab('crafting')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-sm border text-[10px] sm:text-xs uppercase tracking-[0.16em] font-display transition ${
                tab === 'crafting'
                  ? 'border-[#e6c57a] bg-[#d6b16a]/22 text-[#faf0da]'
                  : 'border-white/12 text-[#cbbda4] hover:border-[#d6b16a]/45'
              }`}
            >
              <Hammer className="w-3.5 h-3.5" />
              Survival & Crafting ({ownedMaterials.length})
            </button>
          </div>

          {tab === 'satchel' ? (
            <>
              <div>
                <h3 className="font-display text-xs tracking-[0.22em] uppercase text-[#e6c57a] mb-2">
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
            </>
          ) : (
            <>
              {/* Harvested provisions & crafting materials */}
              <div>
                <h3 className="font-display text-xs tracking-[0.22em] uppercase text-[#e6c57a] mb-2">
                  Provisions & Hunting Materials
                </h3>
                {ownedMaterials.length === 0 ? (
                  <div className="text-[11px] text-[#c7b99e]/75">
                    Hunt wildlife with <strong>Q</strong> (Spear) or <strong>R</strong> (Bow), then harvest with <strong>E</strong>. Milk calm cows for Fresh Milk.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {ownedMaterials.map(([matId, qty]) => {
                      const meta = MATERIAL_META[matId];
                      if (!meta) return null;
                      return (
                        <div
                          key={matId}
                          className="flex items-center justify-between gap-2 p-2.5 rounded-sm bg-white/[0.03] border border-white/10"
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-medium text-[#f2e8d4] truncate">
                              {meta.name} <span className="text-[#e6c57a]">×{qty}</span>
                            </div>
                            <div className="text-[10px] text-[#c7b99e]/75 truncate">
                              {meta.hungerRestore
                                ? `+${meta.hungerRestore} Hunger · +${meta.healthRestore ?? 0} HP`
                                : meta.category}
                            </div>
                          </div>
                          {meta.category === 'food' && (
                            <button
                              onClick={() => {
                                audioManager.playSfx('chime', 0.35);
                                consumeFood(matId);
                              }}
                              className="shrink-0 flex items-center gap-1 px-2 py-1 rounded-sm border border-[#d6b16a]/55 bg-[#d6b16a]/15 hover:bg-[#d6b16a]/30 text-[10px] uppercase tracking-[0.12em] text-[#f8e6bd] transition"
                            >
                              <Utensils className="w-3 h-3" />
                              {matId === 'fresh_milk' ? 'Drink' : 'Eat'}
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Survival crafting recipes & equipment upgrades */}
              <div>
                <h3 className="font-display text-xs tracking-[0.22em] uppercase text-[#e6c57a] mb-2">
                  Field Crafting & Gear Upgrades
                </h3>
                <div className="space-y-2">
                  {CRAFTING_RECIPES.map((rec) => {
                    const alreadyOwned = Boolean(rec.unlockUpgrade && upgrades.includes(rec.unlockUpgrade.id));
                    const canCraft =
                      !alreadyOwned &&
                      rec.ingredients.every((ing) => (materials[ing.material] ?? 0) >= ing.qty);
                    return (
                      <div
                        key={rec.id}
                        className="flex items-start justify-between gap-3 p-2.5 rounded-sm bg-white/[0.03] border border-white/10"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-medium text-[#f2e8d4] flex items-center gap-2 flex-wrap">
                            <span>{rec.name}</span>
                            {rec.unlockUpgrade && (
                              <span className="text-[9px] uppercase tracking-[0.1em] px-1.5 py-0.5 rounded-sm bg-[#d6b16a]/15 border border-[#d6b16a]/35 text-[#e6c57a]">
                                {rec.unlockUpgrade.effect}
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] text-[#c7b99e]/80 mt-0.5 leading-snug">{rec.description}</div>
                          <div className="flex flex-wrap gap-1.5 mt-1.5">
                            {rec.ingredients.map((ing) => {
                              const have = materials[ing.material] ?? 0;
                              const ok = have >= ing.qty;
                              return (
                                <span
                                  key={ing.material}
                                  className={`text-[9px] px-1.5 py-0.5 rounded-sm border ${
                                    ok
                                      ? 'border-[#89b578]/45 text-[#bfe0b0] bg-[#1e2e19]/60'
                                      : 'border-[#c86a5a]/35 text-[#dfb0a8] bg-[#2a1714]/50'
                                  }`}
                                >
                                  {MATERIAL_META[ing.material]?.name ?? ing.material} {have}/{ing.qty}
                                </span>
                              );
                            })}
                          </div>
                        </div>

                        {alreadyOwned ? (
                          <span className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-sm border border-[#89b578]/50 text-[10px] uppercase tracking-[0.12em] text-[#b8e0a6]">
                            <Check className="w-3 h-3" />
                            Owned
                          </span>
                        ) : (
                          <button
                            disabled={!canCraft}
                            onClick={() => {
                              if (craftRecipe(rec.id)) {
                                audioManager.playSfx('chime', 0.65);
                              }
                            }}
                            className={`shrink-0 px-3 py-1.5 min-h-[32px] rounded-sm border text-[10px] uppercase tracking-[0.14em] transition ${
                              canCraft
                                ? 'border-[#e6c57a]/75 bg-[#d6b16a]/22 hover:bg-[#d6b16a]/38 text-[#fff0cf]'
                                : 'border-white/10 text-white/30 cursor-not-allowed'
                            }`}
                          >
                            Craft
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          )}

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
