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
    sunPosition: [68, 32, 42],
    sunColor: '#ffdcb0',
    sunIntensity: 3.1,
    hemiSky: '#a8c1d8',
    hemiGround: '#4a4332',
    hemiIntensity: 0.92,
    fogColor: '#c9bfa8',
    fogNear: 52,
    fogFar: 235,
    skyTop: '#56789c',
    skyHorizon: '#e8d0a6',
    hdri: '/assets/hdris/alps_field_1k.hdr',
    envIntensity: 0.55,
    exposure: 1.02,
    bloomIntensity: 0.24,
    fillColor: '#8aaad0',
    fillIntensity: 0.42,
    warmTint: '#ffeed6',
  },
  AFTERNOON: {
    id: 'AFTERNOON',
    label: 'Afternoon',
    sunPosition: [44, 68, 32],
    sunColor: '#fff2dc',
    sunIntensity: 3.35,
    hemiSky: '#b7cee6',
    hemiGround: '#4c4636',
    hemiIntensity: 1.05,
    fogColor: '#bfc6c2',
    fogNear: 42,
    fogFar: 205,
    skyTop: '#4e7aa8',
    skyHorizon: '#cdd4d1',
    hdri: '/assets/hdris/autumn_field_puresky_1k.hdr',
    envIntensity: 0.62,
    exposure: 0.98,
    bloomIntensity: 0.16,
    fillColor: '#9eb6cf',
    fillIntensity: 0.4,
    warmTint: '#f7f4ec',
  },
  SUNSET: {
    id: 'SUNSET',
    label: 'Sunset',
    sunPosition: [-72, 22, 18],
    sunColor: '#ffaa62',
    sunIntensity: 3.25,
    hemiSky: '#8c83a3',
    hemiGround: '#3d3024',
    hemiIntensity: 0.85,
    fogColor: '#b58d72',
    fogNear: 48,
    fogFar: 225,
    skyTop: '#364463',
    skyHorizon: '#e89d65',
    hdri: '/assets/hdris/belfast_sunset_puresky_1k.hdr',
    envIntensity: 0.58,
    exposure: 1.04,
    bloomIntensity: 0.34,
    fillColor: '#7b87a8',
    fillIntensity: 0.36,
    warmTint: '#ffdfc0',
  },
  NIGHT: {
    id: 'NIGHT',
    label: 'Night',
    sunPosition: [-40, 58, -30],
    sunColor: '#8aaad6',
    sunIntensity: 1.05,
    hemiSky: '#22314a',
    hemiGround: '#1a1814',
    hemiIntensity: 0.62,
    fogColor: '#1a2434',
    fogNear: 20,
    fogFar: 132,
    skyTop: '#0d1422',
    skyHorizon: '#233149',
    hdri: '/assets/hdris/autumn_field_puresky_1k.hdr',
    envIntensity: 0.24,
    exposure: 1.08,
    bloomIntensity: 0.42,
    fillColor: '#486085',
    fillIntensity: 0.32,
    warmTint: '#c8d6eb',
  },
  FOREST: {
    id: 'FOREST',
    label: 'Forest',
    sunPosition: [26, 48, -28],
    sunColor: '#cbe0ba',
    sunIntensity: 2.0,
    hemiSky: '#63807c',
    hemiGround: '#242b21',
    hemiIntensity: 0.88,
    fogColor: '#425b58',
    fogNear: 14,
    fogFar: 88,
    skyTop: '#2a4142',
    skyHorizon: '#6f8e88',
    hdri: '/assets/hdris/alps_field_1k.hdr',
    envIntensity: 0.36,
    exposure: 1.04,
    bloomIntensity: 0.22,
    fillColor: '#5c847e',
    fillIntensity: 0.44,
    warmTint: '#d6eadc',
  },
  RUINS: {
    id: 'RUINS',
    label: 'Ruins',
    sunPosition: [-35, 38, -50],
    sunColor: '#98aed6',
    sunIntensity: 1.55,
    hemiSky: '#4e5d84',
    hemiGround: '#20212b',
    hemiIntensity: 0.82,
    fogColor: '#36435e',
    fogNear: 14,
    fogFar: 94,
    skyTop: '#1d263e',
    skyHorizon: '#6b779b',
    hdri: '/assets/hdris/belfast_sunset_puresky_1k.hdr',
    envIntensity: 0.34,
    exposure: 1.08,
    bloomIntensity: 0.4,
    fillColor: '#697ca8',
    fillIntensity: 0.45,
    warmTint: '#cbd7f0',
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
    vegetationDensity: 0.55,
    grassCount: 850,
    drawDistanceScale: 0.78,
    enablePostProcessing: false,
    enableBloom: false,
    enableVignette: false,
    enableAtmosphereParticles: false,
    defaultRenderScale: 0.8,
    anisotropy: 2,
  },
  MEDIUM: {
    id: 'MEDIUM',
    label: 'Medium',
    shadowMapSize: 2048,
    vegetationDensity: 0.82,
    grassCount: 1650,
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
    shadowMapSize: 4096,
    vegetationDensity: 1.0,
    grassCount: 2400,
    drawDistanceScale: 1.22,
    enablePostProcessing: true,
    enableBloom: true,
    enableVignette: true,
    enableAtmosphereParticles: true,
    defaultRenderScale: 1.0,
    anisotropy: 8,
  },
};
