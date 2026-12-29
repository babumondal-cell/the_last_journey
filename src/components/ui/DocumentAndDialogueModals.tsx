import { X } from 'lucide-react';
import { DIALOGUES, DOCUMENTS } from '../../data/gameData';
import { useGameStore } from '../../store/useGameStore';
import { audioManager } from '../../systems/AudioManager';

export function DocumentModal() {
  const activeDocumentId = useGameStore((s) => s.activeDocumentId);
  const openDocument = useGameStore((s) => s.openDocument);
  if (!activeDocumentId) return null;
  const doc = DOCUMENTS[activeDocumentId];
  if (!doc) return null;

  return (
    <div className="absolute inset-0 z-40 flex items-center justify-center p-4 sm:p-8 pt-[max(16px,env(safe-area-inset-top))] pb-[max(16px,env(safe-area-inset-bottom))] overflow-hidden">
      {/* User-supplied painting behind atmospheric scrim */}
      <img
        src={doc.backdrop}
        alt={doc.title}
        className="absolute inset-0 w-full h-full object-cover opacity-55 blur-[2px] scale-105"
      />
      <div className="absolute inset-0 bg-black/68" />

      <div className="relative z-10 max-w-xl w-full parchment-panel rounded-sm p-8 sm:p-10 animate-fade-up">
        <button
          onClick={() => openDocument(null)}
          className="absolute top-4 right-4 p-1.5 rounded-sm text-[#4f3a20] hover:bg-black/10 transition"
          aria-label="Close document"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="text-[11px] font-display tracking-[0.22em] uppercase text-[#6e5028] mb-1">
          {doc.date}
        </div>
        <h2 className="font-display text-2xl font-semibold text-[#2a1d11] mb-6 border-b border-[#6e5028]/30 pb-3">
          {doc.title}
        </h2>

        <div className="font-lore text-lg leading-relaxed space-y-4 text-[#2c2116]">
          {doc.body.map((p, i) => (
            <p key={i}>{p}</p>
          ))}
        </div>

        <div className="mt-8 flex items-center justify-between border-t border-[#6e5028]/25 pt-4">
          <span className="font-lore italic text-sm text-[#573e21]">{doc.author}</span>
          <button
            onClick={() => openDocument(null)}
            className="px-5 py-2 text-xs font-display tracking-[0.18em] uppercase bg-[#3c2a16] text-[#f2e5cb] rounded-sm hover:bg-[#52391d] transition"
          >
            Fold Letter
          </button>
        </div>
      </div>
    </div>
  );
}

export function DialogueModal() {
  const activeDialogueId = useGameStore((s) => s.activeDialogueId);
  const openDialogue = useGameStore((s) => s.openDialogue);
  const openDocument = useGameStore((s) => s.openDocument);
  const pushToast = useGameStore((s) => s.pushToast);

  if (!activeDialogueId) return null;
  const node = DIALOGUES[activeDialogueId];
  if (!node) return null;

  const handleChoice = (choice: NonNullable<typeof node.choices>[number]) => {
    if (choice.action === 'quest_house') {
      pushToast('Homestead Unlocked', 'Follow the eastern lane past the market to the Mercer house.');
    } else if (choice.action === 'quest_ruins') {
      pushToast('Ruins Clue', 'Head north past the Hollow Gate into the Ancient Ruins.');
    } else if (choice.action === 'open_letter') {
      audioManager.playSfx('parchment');
      openDialogue(null);
      openDocument('opening_letter');
      return;
    }

    if (choice.next) {
      openDialogue(choice.next);
    } else {
      openDialogue(null);
    }
  };

  return (
    <div className="absolute inset-0 z-40 flex flex-col justify-end overflow-hidden">
      {/* Subtle location art backdrop */}
      <img
        src={node.backdrop}
        alt={node.speaker}
        className="absolute inset-0 w-full h-full object-cover opacity-35"
      />
      <div
        className="absolute inset-0"
        style={{
          background: 'linear-gradient(to top, rgba(8,9,11,0.94) 10%, rgba(8,9,11,0.52) 60%, rgba(8,9,11,0.28) 100%)',
        }}
      />

      <div className="relative z-10 max-w-3xl w-full mx-auto px-4 sm:px-6 pb-[max(24px,env(safe-area-inset-bottom))] animate-fade-up">
        <div className="glass-panel rounded-sm p-6 sm:p-7">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-3.5">
              <div className="w-12 h-12 shrink-0 rounded-sm border border-[#d6b16a]/65 bg-gradient-to-br from-[#2a2218] to-[#12100d] flex items-center justify-center font-display text-lg text-[#e6c57a] shadow-md">
                {node.speaker.split(' ').pop()?.charAt(0) ?? '•'}
              </div>
              <div>
                <h3 className="font-display text-lg tracking-[0.14em] text-[#e6c57a]">
                  {node.speaker}
                </h3>
                <span className="text-[11px] uppercase tracking-[0.18em] text-[#bfb39d]/80">
                  {node.role}
                </span>
              </div>
            </div>
            <button
              onClick={() => openDialogue(null)}
              className="text-xs text-[#cbbda4]/75 hover:text-white transition"
            >
              [Esc]
            </button>
          </div>

          <p className="font-lore text-xl leading-relaxed text-[#f2e8d4] my-4">
            “{node.line}”
          </p>

          <div className="flex flex-col gap-2 mt-4">
            {(node.choices ?? []).map((c, i) => (
              <button
                key={i}
                onClick={() => handleChoice(c)}
                className="text-left px-4 py-2.5 rounded-sm border border-[#d6b16a]/30 bg-white/[0.03] hover:bg-[#d6b16a]/18 hover:border-[#d6b16a]/70 text-sm text-[#efe5d1] transition"
              >
                <span className="text-[#e6c57a] mr-2">▸</span>
                {c.label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
