import {
  EffectComposer,
  Bloom,
  Vignette,
  ToneMapping,
  HueSaturation,
  BrightnessContrast,
} from '@react-three/postprocessing';
import { ToneMappingMode } from 'postprocessing';
import { LIGHTING_PRESETS, QUALITY_PROFILES } from '../../data/lightingPresets';
import { useGameStore } from '../../store/useGameStore';

export function PostProcessing() {
  const quality = useGameStore((s) => s.quality);
  const lightingPreset = useGameStore((s) => s.lightingPreset);
  const profile = QUALITY_PROFILES[quality];
  const preset = LIGHTING_PRESETS[lightingPreset];

  if (!profile.enablePostProcessing) return null;

  return (
    <EffectComposer multisampling={quality === 'HIGH' ? 4 : 0}>
      <Bloom
        mipmapBlur
        luminanceThreshold={1.08}
        intensity={profile.enableBloom ? Math.min(preset.bloomIntensity, 0.28) : 0}
        radius={0.52}
      />
      <HueSaturation saturation={-0.12} hue={-0.01} />
      <BrightnessContrast brightness={-0.015} contrast={0.09} />
      <Vignette
        eskil={false}
        offset={0.32}
        darkness={profile.enableVignette ? 0.34 : 0}
      />
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
    </EffectComposer>
  );
}
