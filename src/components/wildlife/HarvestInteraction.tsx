import { PackageCheck, X } from 'lucide-react';
import { MATERIAL_META } from '../../data/wildlife/animalLootTables';
import { useGameStore } from '../../store/useGameStore';
import { audioManager } from '../../systems/AudioManager';

export function HarvestInteraction() {
  const harvestModal = useGameStore((s) => s.harvestModal);
  const addMaterials = useGameStore((s) => s.addMaterials);
  const closeHarvestModal = useGameStore((s) => s.closeHarvestModal);
  const pushToast = useGameStore((s) => s.pushToast);

  if (!harvestModal) return null;

  const collectAll = () => {
    addMaterials(harvestModal.loot);
    audioManager.playSfx('chime', 0.6);
    const summary = harvestModal.loot
      .map((d) => `+${d.qty} ${MATERIAL_META[d.material]?.name ?? d.material}`)
      .join(' · ');
    pushToast(`Harvested ${harvestModal.animalName}`, summary || 'Nothing salvageable remained.');
    closeHarvestModal();
  };

  return (
    <div className="absolute inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
      <div className="relative glass-panel max-w-sm w-full rounded-sm p-6 border-[#d6b16a]/65 animate-fade-up">
        <button
          onClick={collectAll}
          className="absolute top-3.5 right-3.5 p-1 text-[#cbbda4] hover:text-white transition"
          aria-label="Collect and close"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="font-display text-xs tracking-[0.22em] uppercase text-[#e6c57a] mb-1">
          Field Harvest
        </div>
        <h3 className="font-display text-xl tracking-[0.12em] uppercase text-[#f7ebd4] mb-4">
          {harvestModal.animalName}
        </h3>

        <div className="space-y-2 mb-5">
          {harvestModal.loot.length === 0 ? (
            <div className="text-xs text-[#cbbda4]/80 py-3 text-center">
              No usable hides or meat remained.
            </div>
          ) : (
            harvestModal.loot.map((item) => {
              const meta = MATERIAL_META[item.material];
              return (
                <div
                  key={item.material}
                  className="flex items-center justify-between gap-3 px-3 py-2.5 rounded-sm bg-white/[0.04] border border-[#d6b16a]/25"
                >
                  <div>
                    <div className="text-xs font-medium text-[#f4e8d2]">{meta?.name ?? item.material}</div>
                    <div className="text-[10px] text-[#c7b99e]/75 capitalize">{meta?.category ?? 'material'}</div>
                  </div>
                  <span className="font-display text-sm text-[#f2cf7e] tabular-nums">×{item.qty}</span>
                </div>
              );
            })
          )}
        </div>

        <button
          onClick={collectAll}
          className="w-full flex items-center justify-center gap-2 py-2.5 min-h-[42px] rounded-sm border border-[#f2d28a]/80 bg-[#d6b16a]/26 hover:bg-[#d6b16a]/42 font-display text-xs tracking-[0.2em] uppercase text-[#fff5dc] transition"
        >
          <PackageCheck className="w-4 h-4" />
          Collect All
        </button>
      </div>
    </div>
  );
}
