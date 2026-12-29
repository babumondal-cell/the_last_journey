import * as THREE from 'three';
import { getOrStartTexture } from './LoadingManager';

export type TextureSetId =
  | 'grass_ground'
  | 'brown_mud'
  | 'forest_floor'
  | 'mossy_cobble'
  | 'mossy_stone'
  | 'old_stone'
  | 'oak_planks'
  | 'grey_planks'
  | 'thatch_roof'
  | 'slate_roof'
  | 'bark'
  | 'plaster'
  | 'rock';

export interface PBRTextureSet {
  map: THREE.Texture;
  normalMap: THREE.Texture;
  armMap: THREE.Texture;
}

const setCache = new Map<TextureSetId, PBRTextureSet>();
const clonedCache = new Map<string, PBRTextureSet>();

function configureTex(tex: THREE.Texture, isColor: boolean, repeatX = 1, repeatY = 1, anisotropy = 4) {
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

export function loadTextureSet(id: TextureSetId): PBRTextureSet {
  const cached = setCache.get(id);
  if (cached) return cached;
  const base = `/assets/textures/${id}`;
  const map = configureTex(getOrStartTexture(`${base}/albedo.jpg`, { srgb: true, wrap: true }), true);
  const normalMap = configureTex(getOrStartTexture(`${base}/normal.jpg`, { srgb: false, wrap: true }), false);
  const armMap = configureTex(getOrStartTexture(`${base}/arm.jpg`, { srgb: false, wrap: true }), false);
  const bundle = { map, normalMap, armMap };
  setCache.set(id, bundle);
  return bundle;
}

export function getTiledTextureSet(
  id: TextureSetId,
  repeatX: number,
  repeatY = repeatX,
  anisotropy = 4
): PBRTextureSet {
  const key = `${id}:${repeatX}:${repeatY}`;
  const existing = clonedCache.get(key);
  if (existing) return existing;
  const base = loadTextureSet(id);
  const map = base.map.clone();
  const normalMap = base.normalMap.clone();
  const armMap = base.armMap.clone();
  configureTex(map, true, repeatX, repeatY, anisotropy);
  configureTex(normalMap, false, repeatX, repeatY, anisotropy);
  configureTex(armMap, false, repeatX, repeatY, anisotropy);
  const bundle = { map, normalMap, armMap };
  clonedCache.set(key, bundle);
  return bundle;
}

export function createPBRMaterial(
  id: TextureSetId,
  options: {
    repeat?: [number, number];
    color?: string;
    roughness?: number;
    metalness?: number;
    normalScale?: number;
    aoIntensity?: number;
    bumpScale?: number;
    side?: THREE.Side;
  } = {}
): THREE.MeshStandardMaterial {
  const [rx, ry] = options.repeat ?? [1, 1];
  const tex = getTiledTextureSet(id, rx, ry);
  const ns = options.normalScale ?? 1.0;
  return new THREE.MeshStandardMaterial({
    color: options.color ?? '#ffffff',
    map: tex.map,
    normalMap: tex.normalMap,
    normalScale: new THREE.Vector2(ns, ns),
    roughnessMap: tex.armMap,
    aoMap: tex.armMap,
    aoMapIntensity: options.aoIntensity ?? 0.65,
    metalnessMap: tex.armMap,
    roughness: options.roughness ?? 1.0,
    metalness: options.metalness ?? 0.08,
    side: options.side ?? THREE.FrontSide,
  });
}

// Procedural subtle glowing rune canvas texture for the ancient standing stone and pillars
export function createRuneCanvasTexture(symbols: string[], glowColor = '#ff8b3d'): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, 256, 512);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = glowColor;
  ctx.shadowBlur = 24;
  ctx.fillStyle = glowColor;
  ctx.font = 'bold 74px Georgia, serif';
  symbols.forEach((sym, i) => {
    const y = 100 + i * (320 / Math.max(1, symbols.length));
    ctx.fillText(sym, 128, y);
  });
  ctx.strokeStyle = glowColor;
  ctx.lineWidth = 2;
  ctx.globalAlpha = 0.5;
  ctx.beginPath();
  ctx.moveTo(68, 56);
  ctx.lineTo(68, 456);
  ctx.moveTo(188, 56);
  ctx.lineTo(188, 456);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

// Procedural tavern hanging fish sign texture matching ravenbrook-street.jpg
export function createSignTexture(title: string, subtitle: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#3a291b';
  ctx.fillRect(0, 0, 512, 256);
  ctx.strokeStyle = '#9c7844';
  ctx.lineWidth = 10;
  ctx.strokeRect(14, 14, 484, 228);
  ctx.fillStyle = '#dfd0ad';
  ctx.font = 'bold 46px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText(title, 256, 112);
  ctx.fillStyle = '#c4a66a';
  ctx.font = 'italic 28px Georgia, serif';
  ctx.fillText(subtitle, 256, 172);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

// Procedural oil painting texture for Family House interior
export function createPaintingTexture(variant: 0 | 1): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 192;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 192);
  if (variant === 0) {
    grad.addColorStop(0, '#c89b6e');
    grad.addColorStop(0.55, '#6a5b4e');
    grad.addColorStop(1, '#26241e');
  } else {
    grad.addColorStop(0, '#44586c');
    grad.addColorStop(0.55, '#3b4a42');
    grad.addColorStop(1, '#1b1d18');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 192);
  ctx.fillStyle = variant === 0 ? '#312b26' : '#212a29';
  ctx.beginPath();
  ctx.moveTo(0, 130);
  ctx.lineTo(54, 72);
  ctx.lineTo(118, 112);
  ctx.lineTo(176, 54);
  ctx.lineTo(256, 120);
  ctx.lineTo(256, 192);
  ctx.lineTo(0, 192);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = variant === 0 ? '#e8bd7a' : '#8da2be';
  ctx.beginPath();
  ctx.arc(variant === 0 ? 190 : 72, 46, 16, 0, Math.PI * 2);
  ctx.fill();
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Soft radial particle sprite for smoke, mist, embers & dust
export function createSoftGlowTexture(innerColor = 'rgba(255,220,165,1)', outerColor = 'rgba(255,160,80,0)'): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 32);
  grad.addColorStop(0, innerColor);
  grad.addColorStop(0.45, innerColor.replace(',1)', ',0.45)'));
  grad.addColorStop(1, outerColor);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

export function disposeAllTextureSets() {
  setCache.forEach((s) => {
    s.map.dispose();
    s.normalMap.dispose();
    s.armMap.dispose();
  });
  setCache.clear();
  clonedCache.forEach((s) => {
    s.map.dispose();
    s.normalMap.dispose();
    s.armMap.dispose();
  });
  clonedCache.clear();
}
