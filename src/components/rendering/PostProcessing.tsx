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
    <EffectComposer multisampling={0}>
      <Bloom
        mipmapBlur
        luminanceThreshold={0.96}
        intensity={profile.enableBloom ? Math.min(preset.bloomIntensity, 0.28) : 0}
        radius={0.56}
      />
      <HueSaturation saturation={0.22} hue={0.004} />
      <BrightnessContrast brightness={0.025} contrast={0.06} />
      <Vignette
        eskil={false}
        offset={0.42}
        darkness={profile.enableVignette ? 0.14 : 0}
      />
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
    </EffectComposer>
  );
}
