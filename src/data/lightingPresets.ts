import type { LightingPresetId, QualityId } from './worldLayout';

export interface LightingPresetConfig {
  id: LightingPresetId;
  label: string;
  sunPosition: [number, number, number];
  sunColor: string;
  sunIntensity: number;
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  fogColor: string;
  fogNear: number;
  fogFar: number;
  skyTop: string;
  skyHorizon: string;
  hdri: string;
  envIntensity: number;
  exposure: number;
  bloomIntensity: number;
  fillColor: string;
  fillIntensity: number;
  warmTint: string;
}

export const LIGHTING_PRESETS: Record<LightingPresetId, LightingPresetConfig> = {
  MORNING: {
    id: 'MORNING',
    label: 'Morning',
    sunPosition: [68, 42, 42],
    sunColor: '#fff1cc',
    sunIntensity: 3.15,
    hemiSky: '#7cc6ff',
    hemiGround: '#5b8c3e',
    hemiIntensity: 1.28,
    fogColor: '#a9dcf5',
    fogNear: 68,
    fogFar: 285,
    skyTop: '#185ec7',
    skyHorizon: '#8fd2f5',
    hdri: '/assets/hdris/alps_field_1k.hdr',
    envIntensity: 0.72,
    exposure: 1.08,
    bloomIntensity: 0.22,
    fillColor: '#7ebfff',
    fillIntensity: 0.62,
    warmTint: '#fff5d9',
  },
  AFTERNOON: {
    id: 'AFTERNOON',
    label: 'Afternoon',
    sunPosition: [44, 72, 32],
    sunColor: '#fff8e2',
    sunIntensity: 3.35,
    hemiSky: '#6ec0ff',
    hemiGround: '#5c9442',
    hemiIntensity: 1.32,
    fogColor: '#a4d9f7',
    fogNear: 64,
    fogFar: 275,
    skyTop: '#1458c4',
    skyHorizon: '#88cef5',
    hdri: '/assets/hdris/autumn_field_puresky_1k.hdr',
    envIntensity: 0.76,
    exposure: 1.06,
    bloomIntensity: 0.18,
    fillColor: '#82c4ff',
    fillIntensity: 0.58,
    warmTint: '#fffbef',
  },
  SUNSET: {
    id: 'SUNSET',
    label: 'Sunset',
    sunPosition: [-72, 24, 18],
    sunColor: '#ffb25c',
    sunIntensity: 3.3,
    hemiSky: '#8c9fe0',
    hemiGround: '#6c5a38',
    hemiIntensity: 1.15,
    fogColor: '#ebb58e',
    fogNear: 60,
    fogFar: 265,
    skyTop: '#3352a8',
    skyHorizon: '#ffbc78',
    hdri: '/assets/hdris/belfast_sunset_puresky_1k.hdr',
    envIntensity: 0.72,
    exposure: 1.08,
    bloomIntensity: 0.28,
    fillColor: '#849be0',
    fillIntensity: 0.56,
    warmTint: '#ffe3bd',
  },
  NIGHT: {
    id: 'NIGHT',
    label: 'Night',
    sunPosition: [-40, 58, -30],
    sunColor: '#a6d2ff',
    sunIntensity: 1.55,
    hemiSky: '#2c5b94',
    hemiGround: '#1e3836',
    hemiIntensity: 0.92,
    fogColor: '#254a73',
    fogNear: 34,
    fogFar: 185,
    skyTop: '#0d2248',
    skyHorizon: '#356699',
    hdri: '/assets/hdris/autumn_field_puresky_1k.hdr',
    envIntensity: 0.36,
    exposure: 1.12,
    bloomIntensity: 0.36,
    fillColor: '#5889c4',
    fillIntensity: 0.5,
    warmTint: '#cce4ff',
  },
  FOREST: {
    id: 'FOREST',
    label: 'Forest',
    sunPosition: [26, 52, -28],
    sunColor: '#defad0',
    sunIntensity: 2.35,
    hemiSky: '#68b8a8',
    hemiGround: '#325c36',
    hemiIntensity: 1.18,
    fogColor: '#78b5a6',
    fogNear: 26,
    fogFar: 135,
    skyTop: '#246c72',
    skyHorizon: '#9fd6c4',
    hdri: '/assets/hdris/alps_field_1k.hdr',
    envIntensity: 0.54,
    exposure: 1.08,
    bloomIntensity: 0.24,
    fillColor: '#6cb8a6',
    fillIntensity: 0.58,
    warmTint: '#dcf7e2',
  },
  RUINS: {
    id: 'RUINS',
    label: 'Ruins',
    sunPosition: [-35, 42, -50],
    sunColor: '#bad6ff',
    sunIntensity: 1.95,
    hemiSky: '#5880bd',
    hemiGround: '#2f4552',
    hemiIntensity: 1.05,
    fogColor: '#5679a6',
    fogNear: 28,
    fogFar: 145,
    skyTop: '#1b3564',
    skyHorizon: '#78a0cf',
    hdri: '/assets/hdris/belfast_sunset_puresky_1k.hdr',
    envIntensity: 0.48,
    exposure: 1.1,
    bloomIntensity: 0.32,
    fillColor: '#7aa4e0',
    fillIntensity: 0.56,
    warmTint: '#d6e6ff',
  },
};

export interface QualityProfile {
  id: QualityId;
  label: string;
  shadowMapSize: number;
  vegetationDensity: number;
  grassCount: number;
  drawDistanceScale: number;
  enablePostProcessing: boolean;
  enableBloom: boolean;
  enableVignette: boolean;
  enableAtmosphereParticles: boolean;
  defaultRenderScale: number;
  anisotropy: number;
}

export const QUALITY_PROFILES: Record<QualityId, QualityProfile> = {
  LOW: {
    id: 'LOW',
    label: 'Low',
    shadowMapSize: 1024,
    vegetationDensity: 0.6,
    grassCount: 550,
    drawDistanceScale: 0.82,
    enablePostProcessing: false,
    enableBloom: false,
    enableVignette: false,
    enableAtmosphereParticles: false,
    defaultRenderScale: 0.85,
    anisotropy: 2,
  },
  MEDIUM: {
    id: 'MEDIUM',
    label: 'Medium',
    shadowMapSize: 1024,
    vegetationDensity: 0.82,
    grassCount: 950,
    drawDistanceScale: 1.0,
    enablePostProcessing: true,
    enableBloom: true,
    enableVignette: true,
    enableAtmosphereParticles: true,
    defaultRenderScale: 1.0,
    anisotropy: 4,
  },
  HIGH: {
    id: 'HIGH',
    label: 'High',
    shadowMapSize: 2048,
    vegetationDensity: 1.0,
    grassCount: 1350,
    drawDistanceScale: 1.2,
    enablePostProcessing: true,
    enableBloom: true,
    enableVignette: true,
    enableAtmosphereParticles: true,
    defaultRenderScale: 1.0,
    anisotropy: 8,
  },
};
