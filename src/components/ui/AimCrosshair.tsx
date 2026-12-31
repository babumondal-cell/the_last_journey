import { useEffect, useState } from 'react';
import { useGameStore } from '../../store/useGameStore';
import { wildlifeRegistry } from '../../systems/wildlife/AnimalRegistry';

export function AimCrosshair() {
  const phase = useGameStore((s) => s.phase);
  const isTouchDevice = useGameStore((s) => s.isTouchDevice);
  const [bowActive, setBowActive] = useState(false);

  useEffect(() => {
    if (phase !== 'playing') { setBowActive(false); return; }
    const sync = () => setBowActive(wildlifeRegistry.activeWeapon === 'bow');
    sync();
    const id = window.setInterval(sync, 120);
    return () => window.clearInterval(id);
  }, [phase]);

  if (phase !== 'playing' || !bowActive) return null;
  return (
    <div aria-label="Bow aiming reticle" className="pointer-events-none fixed left-1/2 top-1/2 z-20 -translate-x-1/2 -translate-y-1/2 text-[#fff1cd] drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)]">
      <svg width="28" height="28" viewBox="0 0 28 28" fill="none" aria-hidden="true">
        <circle cx="14" cy="14" r="2.2" stroke="currentColor" strokeWidth="1.25" />
        <path d="M14 1.5v7M14 19.5v7M1.5 14h7M19.5 14h7" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" />
      </svg>
      {!isTouchDevice && <span className="absolute left-1/2 top-8 -translate-x-1/2 whitespace-nowrap rounded-sm bg-black/45 px-2 py-1 text-[9px] tracking-wide text-[#fff1cd]/80">Right click locks aim · Esc releases</span>}
    </div>
  );
}
