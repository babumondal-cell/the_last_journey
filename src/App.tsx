import { Component, useEffect, type ErrorInfo, type ReactNode } from 'react';
import { GameWorld } from './GameWorld';
import { DialogueModal, DocumentModal } from './components/ui/DocumentAndDialogueModals';
import { FishingHUD } from './components/ui/FishingHUD';
import { HarvestInteraction } from './components/wildlife/HarvestInteraction';
import { WildlifeHUD } from './components/wildlife/WildlifeHUD';
import { HUD } from './components/ui/HUD';
import { InventoryModal } from './components/ui/InventoryModal';
import { LoadingScreen } from './components/ui/LoadingScreen';
import { AimCrosshair } from './components/ui/AimCrosshair';
import { MobileControls } from './components/ui/MobileControls';
import { GalleryModal, MapModal, SettingsModal } from './components/ui/SettingsGalleryMapModals';
import { TitleScreen } from './components/ui/TitleScreen';
import { useGameStore } from './store/useGameStore';
import { audioManager } from './systems/AudioManager';

class CanvasErrorBoundary extends Component<
  { children: ReactNode },
  { hasError: boolean; message: string }
> {
  state = { hasError: false, message: '' };
  static getDerivedStateFromError(err: Error) {
    return { hasError: true, message: err.message };
  }
  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('3D Renderer error:', error, info);
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#0b0d0f] text-[#efe6d5] p-8 text-center">
          <img
            src="/assets/backgrounds/ravenbrook-panorama.jpg"
            alt="Fallback backdrop"
            className="absolute inset-0 w-full h-full object-cover opacity-35"
          />
          <div className="relative z-10 glass-panel p-8 max-w-md rounded-sm">
            <h1 className="font-display text-xl tracking-[0.2em] text-[#e6c57a] mb-3">
              WebGL Context Unavailable
            </h1>
            <p className="text-sm text-[#d8cbb2]">{this.state.message}</p>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export function App() {
  const phase = useGameStore((s) => s.phase);
  const musicVolume = useGameStore((s) => s.musicVolume);
  const ambienceVolume = useGameStore((s) => s.ambienceVolume);
  const sfxVolume = useGameStore((s) => s.sfxVolume);
  const muted = useGameStore((s) => s.muted);

  useEffect(() => {
    audioManager.setSettings(musicVolume, ambienceVolume, sfxVolume, muted);
  }, [musicVolume, ambienceVolume, sfxVolume, muted]);

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#0b0d0f]">
      <CanvasErrorBoundary>
        <GameWorld />
      </CanvasErrorBoundary>

      {phase === 'title' && <TitleScreen />}
      {phase === 'playing' && <HUD />}
      {phase === 'playing' && <FishingHUD />}
      {phase === 'playing' && <WildlifeHUD />}
      {phase === 'playing' && <AimCrosshair />}
      {phase === 'playing' && <MobileControls />}
      <HarvestInteraction />

      <DocumentModal />
      <DialogueModal />
      <GalleryModal />
      <InventoryModal />
      <MapModal />
      <SettingsModal />
      <LoadingScreen />
    </div>
  );
}

export default App;
