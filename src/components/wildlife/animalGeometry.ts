import * as THREE from 'three';
import { ANIMAL_DEFINITIONS, type AnimalSpeciesId } from '../../data/wildlife/animalDefinitions';

// Deterministic pseudo-random helper so fur markings are crisp and consistent across reloads
function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashId(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export interface SpeciesProportions {
  torsoLen: number;
  torsoW: number;
  torsoH: number;
  torsoY: number;
  shoulderHump: number;
  chestBoost: number;
  waistTuck: number;
  rumpBoost: number;
  neckLen: number;
  neckR0: number;
  neckR1: number;
  neckPitch: number;
  headLen: number;
  headW: number;
  headH: number;
  snoutLen: number;
  snoutW: number;
  snoutH: number;
  legLenUpper: number;
  legLenLower: number;
  legR: number;
  legX: number;
  legZFront: number;
  legZBack: number;
  tailLen: number;
  tailR: number;
  tailPitch: number;
  earLen: number;
  earW: number;
  earSpread: number;
  hasHooves: boolean;
  hoofColor: string;
  noseColor: string;
  eyeColor: string;
  roughness: number;
  furBump: number;
}

export const SPECIES_PROPORTIONS: Record<AnimalSpeciesId, SpeciesProportions> = {
  wolf: {
    torsoLen: 1.12, torsoW: 0.36, torsoH: 0.38, torsoY: 0.68,
    shoulderHump: 0.06, chestBoost: 0.16, waistTuck: 0.18, rumpBoost: 0.04,
    neckLen: 0.34, neckR0: 0.145, neckR1: 0.105, neckPitch: 0.62,
    headLen: 0.24, headW: 0.17, headH: 0.16, snoutLen: 0.22, snoutW: 0.09, snoutH: 0.085,
    legLenUpper: 0.33, legLenLower: 0.32, legR: 0.056, legX: 0.125, legZFront: 0.36, legZBack: -0.36,
    tailLen: 0.56, tailR: 0.072, tailPitch: -0.58, earLen: 0.13, earW: 0.062, earSpread: 0.085,
    hasHooves: false, hoofColor: '#26221e', noseColor: '#1d1a18', eyeColor: '#e0a938',
    roughness: 0.9, furBump: 0.03,
  },
  lion: {
    torsoLen: 1.38, torsoW: 0.44, torsoH: 0.44, torsoY: 0.78,
    shoulderHump: 0.05, chestBoost: 0.22, waistTuck: 0.2, rumpBoost: 0.06,
    neckLen: 0.36, neckR0: 0.185, neckR1: 0.145, neckPitch: 0.55,
    headLen: 0.28, headW: 0.23, headH: 0.22, snoutLen: 0.18, snoutW: 0.12, snoutH: 0.115,
    legLenUpper: 0.37, legLenLower: 0.35, legR: 0.078, legX: 0.165, legZFront: 0.44, legZBack: -0.45,
    tailLen: 0.86, tailR: 0.038, tailPitch: -0.68, earLen: 0.085, earW: 0.065, earSpread: 0.105,
    hasHooves: false, hoofColor: '#3a2b1c', noseColor: '#2e1d18', eyeColor: '#dfaa3c',
    roughness: 0.86, furBump: 0.025,
  },
  tiger: {
    torsoLen: 1.44, torsoW: 0.44, torsoH: 0.43, torsoY: 0.74,
    shoulderHump: 0.04, chestBoost: 0.2, waistTuck: 0.18, rumpBoost: 0.08,
    neckLen: 0.34, neckR0: 0.175, neckR1: 0.14, neckPitch: 0.45,
    headLen: 0.27, headW: 0.23, headH: 0.21, snoutLen: 0.17, snoutW: 0.118, snoutH: 0.108,
    legLenUpper: 0.35, legLenLower: 0.33, legR: 0.076, legX: 0.162, legZFront: 0.46, legZBack: -0.47,
    tailLen: 0.9, tailR: 0.042, tailPitch: -0.5, earLen: 0.078, earW: 0.062, earSpread: 0.105,
    hasHooves: false, hoofColor: '#2a1d14', noseColor: '#8d4840', eyeColor: '#e2a234',
    roughness: 0.84, furBump: 0.022,
  },
  bear: {
    torsoLen: 1.56, torsoW: 0.68, torsoH: 0.66, torsoY: 0.88,
    shoulderHump: 0.16, chestBoost: 0.14, waistTuck: -0.06, rumpBoost: 0.12,
    neckLen: 0.32, neckR0: 0.26, neckR1: 0.21, neckPitch: 0.35,
    headLen: 0.32, headW: 0.28, headH: 0.27, snoutLen: 0.24, snoutW: 0.14, snoutH: 0.13,
    legLenUpper: 0.42, legLenLower: 0.38, legR: 0.12, legX: 0.245, legZFront: 0.48, legZBack: -0.5,
    tailLen: 0.15, tailR: 0.065, tailPitch: -0.9, earLen: 0.088, earW: 0.072, earSpread: 0.13,
    hasHooves: false, hoofColor: '#1d1712', noseColor: '#1c1815', eyeColor: '#4c3422',
    roughness: 0.95, furBump: 0.038,
  },
  fox: {
    torsoLen: 0.78, torsoW: 0.24, torsoH: 0.24, torsoY: 0.46,
    shoulderHump: 0.02, chestBoost: 0.1, waistTuck: 0.16, rumpBoost: 0.04,
    neckLen: 0.24, neckR0: 0.095, neckR1: 0.072, neckPitch: 0.68,
    headLen: 0.17, headW: 0.13, headH: 0.12, snoutLen: 0.18, snoutW: 0.06, snoutH: 0.056,
    legLenUpper: 0.22, legLenLower: 0.21, legR: 0.036, legX: 0.085, legZFront: 0.25, legZBack: -0.25,
    tailLen: 0.56, tailR: 0.082, tailPitch: -0.42, earLen: 0.125, earW: 0.055, earSpread: 0.068,
    hasHooves: false, hoofColor: '#231b17', noseColor: '#1a1513', eyeColor: '#cf962e',
    roughness: 0.88, furBump: 0.026,
  },
  goat: {
    torsoLen: 0.94, torsoW: 0.34, torsoH: 0.36, torsoY: 0.64,
    shoulderHump: 0.04, chestBoost: 0.08, waistTuck: 0.06, rumpBoost: 0.05,
    neckLen: 0.32, neckR0: 0.115, neckR1: 0.082, neckPitch: 0.56,
    headLen: 0.21, headW: 0.145, headH: 0.15, snoutLen: 0.16, snoutW: 0.076, snoutH: 0.08,
    legLenUpper: 0.3, legLenLower: 0.29, legR: 0.048, legX: 0.12, legZFront: 0.31, legZBack: -0.32,
    tailLen: 0.18, tailR: 0.038, tailPitch: 0.55, earLen: 0.12, earW: 0.042, earSpread: 0.085,
    hasHooves: true, hoofColor: '#2c2620', noseColor: '#483b33', eyeColor: '#c9a64c',
    roughness: 0.92, furBump: 0.026,
  },
  cow: {
    torsoLen: 1.66, torsoW: 0.68, torsoH: 0.68, torsoY: 0.95,
    shoulderHump: 0.08, chestBoost: 0.12, waistTuck: -0.05, rumpBoost: 0.08,
    neckLen: 0.42, neckR0: 0.22, neckR1: 0.16, neckPitch: 0.48,
    headLen: 0.32, headW: 0.25, headH: 0.24, snoutLen: 0.25, snoutW: 0.155, snoutH: 0.14,
    legLenUpper: 0.44, legLenLower: 0.42, legR: 0.088, legX: 0.24, legZFront: 0.54, legZBack: -0.54,
    tailLen: 0.72, tailR: 0.03, tailPitch: -1.12, earLen: 0.15, earW: 0.068, earSpread: 0.14,
    hasHooves: true, hoofColor: '#2b221b', noseColor: '#d0948e', eyeColor: '#3a2718',
    roughness: 0.88, furBump: 0.018,
  },
  deer: {
    torsoLen: 1.26, torsoW: 0.38, torsoH: 0.42, torsoY: 0.96,
    shoulderHump: 0.05, chestBoost: 0.16, waistTuck: 0.18, rumpBoost: 0.06,
    neckLen: 0.56, neckR0: 0.14, neckR1: 0.095, neckPitch: 0.52,
    headLen: 0.24, headW: 0.16, headH: 0.16, snoutLen: 0.21, snoutW: 0.075, snoutH: 0.082,
    legLenUpper: 0.48, legLenLower: 0.46, legR: 0.048, legX: 0.135, legZFront: 0.42, legZBack: -0.43,
    tailLen: 0.2, tailR: 0.052, tailPitch: -0.6, earLen: 0.17, earW: 0.058, earSpread: 0.095,
    hasHooves: true, hoofColor: '#251e18', noseColor: '#211c18', eyeColor: '#332215',
    roughness: 0.84, furBump: 0.016,
  },
  rabbit: {
    torsoLen: 0.42, torsoW: 0.22, torsoH: 0.21, torsoY: 0.22,
    shoulderHump: 0, chestBoost: -0.05, waistTuck: 0, rumpBoost: 0.22,
    neckLen: 0.1, neckR0: 0.085, neckR1: 0.075, neckPitch: 0.72,
    headLen: 0.16, headW: 0.135, headH: 0.13, snoutLen: 0.08, snoutW: 0.07, snoutH: 0.068,
    legLenUpper: 0.12, legLenLower: 0.11, legR: 0.036, legX: 0.078, legZFront: 0.12, legZBack: -0.11,
    tailLen: 0.09, tailR: 0.058, tailPitch: 0.15, earLen: 0.22, earW: 0.045, earSpread: 0.05,
    hasHooves: false, hoofColor: '#8d7a67', noseColor: '#c28c8c', eyeColor: '#261812',
    roughness: 0.94, furBump: 0.025,
  },
  sheep: {
    torsoLen: 1.02, torsoW: 0.48, torsoH: 0.48, torsoY: 0.63,
    shoulderHump: 0.02, chestBoost: 0.1, waistTuck: -0.04, rumpBoost: 0.08,
    neckLen: 0.26, neckR0: 0.155, neckR1: 0.105, neckPitch: 0.72,
    headLen: 0.21, headW: 0.155, headH: 0.15, snoutLen: 0.15, snoutW: 0.085, snoutH: 0.085,
    legLenUpper: 0.28, legLenLower: 0.27, legR: 0.048, legX: 0.155, legZFront: 0.31, legZBack: -0.32,
    tailLen: 0.24, tailR: 0.065, tailPitch: -1.1, earLen: 0.11, earW: 0.045, earSpread: 0.095,
    hasHooves: true, hoofColor: '#241f1c', noseColor: '#2a2422', eyeColor: '#483a28',
    roughness: 0.98, furBump: 0.045,
  },
};

// Procedural 256×128 fur/stripe/spot/fleece coat texture per species (SRGBColorSpace)
function createSpeciesCoatTexture(speciesId: AnimalSpeciesId): THREE.CanvasTexture {
  const def = ANIMAL_DEFINITIONS[speciesId];
  const W = 256;
  const H = 128;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  const rand = mulberry32(hashId(speciesId));

  // Base vertical counter-shading: darker dorsal spine, warm mid flank, paler belly
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0.0, def.secondaryColor);
  grad.addColorStop(0.28, def.primaryColor);
  grad.addColorStop(0.7, def.primaryColor);
  grad.addColorStop(1.0, def.accentColor);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  if (def.pattern === 'stripes') {
    // Organic tiger vertical stripes tapering toward belly
    for (let i = 0; i < 16; i++) {
      const bx = (i / 16) * W + rand() * 8;
      const bw = 4 + rand() * 7;
      ctx.fillStyle = def.secondaryColor;
      ctx.globalAlpha = 0.88;
      ctx.beginPath();
      ctx.moveTo(bx, 0);
      for (let y = 0; y <= H * 0.85; y += 16) {
        const wob = (rand() - 0.5) * 9;
        ctx.lineTo(bx + wob + bw * (1 - y / (H * 1.15)), y);
      }
      for (let y = H * 0.85; y >= 0; y -= 16) {
        const wob = (rand() - 0.5) * 9;
        ctx.lineTo(bx + wob - bw * (1 - y / (H * 1.15)), y);
      }
      ctx.closePath();
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  } else if (def.pattern === 'spots') {
    // Authentic dappled stag spots along upper & mid flanks
    ctx.fillStyle = def.accentColor;
    for (let i = 0; i < 64; i++) {
      const sx = rand() * W;
      const sy = H * 0.14 + rand() * H * 0.44;
      const rx = 2.6 + rand() * 3.8;
      const ry = 2.0 + rand() * 2.8;
      ctx.globalAlpha = 0.55 + rand() * 0.35;
      ctx.beginPath();
      ctx.ellipse(sx, sy, rx, ry, (rand() - 0.5) * 0.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  } else if (def.pattern === 'patches') {
    // Irregular dairy/mountain patches for cows & goats
    ctx.fillStyle = def.secondaryColor;
    for (let i = 0; i < 7; i++) {
      const px = rand() * W;
      const py = rand() * H * 0.85;
      const rx = 18 + rand() * 28;
      const ry = 14 + rand() * 24;
      ctx.globalAlpha = 0.85;
      ctx.beginPath();
      ctx.ellipse(px, py, rx, ry, rand() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  } else if (def.pattern === 'fleece') {
    // Soft curly wool tufts with gentle warm crevice shadows
    for (let i = 0; i < 240; i++) {
      const x = rand() * W;
      const y = rand() * H;
      const r = 4 + rand() * 7;
      ctx.fillStyle = rand() > 0.45 ? def.primaryColor : def.accentColor;
      ctx.globalAlpha = 0.55;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  } else if (def.pattern === 'tipped') {
    // Wolf & fox grizzled saddle darkening + subtle pale ticking
    ctx.fillStyle = def.secondaryColor;
    ctx.globalAlpha = 0.46;
    ctx.fillRect(0, 0, W, H * 0.34);
    ctx.globalAlpha = 1;
  }

  // Fine directional fur brushstrokes over every coat for tactile painterly depth
  for (let i = 0; i < 1100; i++) {
    const fx = rand() * W;
    const fy = rand() * H;
    const len = 4 + rand() * 9;
    const light = rand() > 0.5;
    ctx.strokeStyle = light ? def.accentColor : def.secondaryColor;
    ctx.globalAlpha = 0.08 + rand() * 0.14;
    ctx.lineWidth = 0.8 + rand() * 1.1;
    ctx.beginPath();
    ctx.moveTo(fx, fy);
    ctx.lineTo(fx + len, fy + (rand() - 0.5) * 1.8);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

// Lofted organic anatomical quadruped torso along local +Z (tail -Z .. chest +Z)
function createSculptedTorsoGeometry(p: SpeciesProportions, speciesId: AnimalSpeciesId): THREE.BufferGeometry {
  const rings = 16;
  const segs = 14;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const isSheep = speciesId === 'sheep';
  const rand = mulberry32(hashId(speciesId) + 17);

  for (let i = 0; i <= rings; i++) {
    const u = i / rings; // 0 = rump (-Z), 1 = chest (+Z)
    const z = (u - 0.5) * p.torsoLen;

    // End cap closure smooth ellipsoid profile
    const endSin = Math.sin(Math.PI * u);
    const baseProf = Math.pow(Math.max(0.001, endSin), 0.54);

    // Organic ribcage, flank tuck, rump & shoulder hump silhouette
    const chest = Math.exp(-Math.pow((u - 0.78) / 0.2, 2)) * p.chestBoost;
    const waist = Math.exp(-Math.pow((u - 0.42) / 0.2, 2)) * p.waistTuck;
    const rump = Math.exp(-Math.pow((u - 0.18) / 0.18, 2)) * p.rumpBoost;
    const hump = Math.exp(-Math.pow((u - 0.74) / 0.15, 2)) * p.shoulderHump;

    const rx = p.torsoW * 0.5 * (baseProf + chest * 0.35 + rump * 0.28 - waist * 0.28);
    const ry = p.torsoH * 0.5 * (baseProf + chest * 0.45 + rump * 0.2 - waist * 0.24);
    const yCenter = hump + (u > 0.65 ? (u - 0.65) * 0.08 : 0) - waist * 0.03;

    for (let j = 0; j <= segs; j++) {
      const v = j / segs;
      const theta = v * Math.PI * 2; // 0 = top (+Y), PI = belly (-Y)
      const woolBump = isSheep ? 1 + (rand() - 0.5) * 0.12 : 1;
      const px = Math.sin(theta) * rx * woolBump;
      let py = Math.cos(theta) * ry * woolBump;
      // Slightly flatten top spine & lift tuck-up belly on agile species
      if (Math.cos(theta) < -0.25 && waist > 0.05) {
        py += waist * Math.abs(Math.cos(theta)) * 0.16;
      }
      positions.push(px, yCenter + py, z);
      // Map v so 0 = top (dark spine), 0.5 = belly (light) in coat texture
      uvs.push(u * 1.4, Math.abs(Math.sin(theta * 0.5)));
    }
  }

  for (let i = 0; i < rings; i++) {
    for (let j = 0; j < segs; j++) {
      const a = i * (segs + 1) + j;
      const b = a + segs + 1;
      indices.push(a, a + 1, b);
      indices.push(b, a + 1, b + 1);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

// Sculpted branching stag antler pair using CatmullRomCurve3 tubes
function createAntlerRackGeometry(): THREE.BufferGeometry[] {
  const parts: THREE.BufferGeometry[] = [];
  [-1, 1].forEach((side) => {
    const beam = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.055, 0.04, -0.02),
      new THREE.Vector3(side * 0.14, 0.2, -0.05),
      new THREE.Vector3(side * 0.28, 0.38, -0.02),
      new THREE.Vector3(side * 0.34, 0.56, 0.08),
      new THREE.Vector3(side * 0.29, 0.72, 0.16),
    ]);
    parts.push(new THREE.TubeGeometry(beam, 12, 0.015, 6, false));

    const brow = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.11, 0.15, -0.03),
      new THREE.Vector3(side * 0.17, 0.24, 0.14),
      new THREE.Vector3(side * 0.19, 0.34, 0.2),
    ]);
    parts.push(new THREE.TubeGeometry(brow, 6, 0.01, 5, false));

    const trez = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.25, 0.34, -0.02),
      new THREE.Vector3(side * 0.34, 0.44, 0.15),
    ]);
    parts.push(new THREE.TubeGeometry(trez, 6, 0.01, 5, false));

    const crown = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.33, 0.54, 0.07),
      new THREE.Vector3(side * 0.43, 0.68, 0.04),
    ]);
    parts.push(new THREE.TubeGeometry(crown, 6, 0.009, 5, false));
  });
  return parts;
}

// Curved swept horns for goat or outward short horns for cow
function createCurvedHornGeometry(speciesId: 'goat' | 'cow'): THREE.BufferGeometry[] {
  const parts: THREE.BufferGeometry[] = [];
  [-1, 1].forEach((side) => {
    const curve =
      speciesId === 'goat'
        ? new THREE.CatmullRomCurve3([
            new THREE.Vector3(side * 0.05, 0.05, -0.01),
            new THREE.Vector3(side * 0.09, 0.17, -0.08),
            new THREE.Vector3(side * 0.12, 0.23, -0.2),
            new THREE.Vector3(side * 0.1, 0.2, -0.28),
          ])
        : new THREE.CatmullRomCurve3([
            new THREE.Vector3(side * 0.1, 0.05, 0.0),
            new THREE.Vector3(side * 0.22, 0.09, 0.05),
            new THREE.Vector3(side * 0.28, 0.18, 0.1),
          ]);
    parts.push(new THREE.TubeGeometry(curve, 8, speciesId === 'goat' ? 0.018 : 0.022, 6, false));
  });
  return parts;
}

// Sculpted tufted tail oriented along -Z/downward from root pivot
function createTailGeometry(p: SpeciesProportions, speciesId: AnimalSpeciesId): THREE.BufferGeometry {
  if (speciesId === 'wolf' || speciesId === 'fox') {
    const pts = [
      new THREE.Vector2(0.01, 0),
      new THREE.Vector2(p.tailR * 0.55, p.tailLen * 0.12),
      new THREE.Vector2(p.tailR * 1.0, p.tailLen * 0.45),
      new THREE.Vector2(p.tailR * 0.72, p.tailLen * 0.78),
      new THREE.Vector2(0.006, p.tailLen),
    ];
    const geo = new THREE.LatheGeometry(pts, 8);
    geo.rotateX(-Math.PI / 2);
    return geo;
  }
  const geo = new THREE.CylinderGeometry(p.tailR * 0.45, p.tailR, p.tailLen, 7, 1);
  geo.translate(0, -p.tailLen * 0.5, 0);
  geo.rotateX(Math.PI / 2);
  return geo;
}

export interface SpeciesAssetBundle {
  torsoGeo: THREE.BufferGeometry;
  neckGeo: THREE.BufferGeometry;
  craniumGeo: THREE.BufferGeometry;
  snoutGeo: THREE.BufferGeometry;
  jawGeo: THREE.BufferGeometry;
  noseGeo: THREE.BufferGeometry;
  eyeGeo: THREE.BufferGeometry;
  earGeo: THREE.BufferGeometry;
  upperLegGeo: THREE.BufferGeometry;
  lowerLegGeo: THREE.BufferGeometry;
  pawGeo: THREE.BufferGeometry;
  tailGeo: THREE.BufferGeometry;
  extraGeos: THREE.BufferGeometry[];
  coatTex: THREE.CanvasTexture;
  coatMat: THREE.MeshStandardMaterial;
  darkMat: THREE.MeshStandardMaterial;
  accentMat: THREE.MeshStandardMaterial;
  noseMat: THREE.MeshStandardMaterial;
  eyeMat: THREE.MeshStandardMaterial;
  hoofMat: THREE.MeshStandardMaterial;
  maneMat?: THREE.MeshStandardMaterial;
  hornMat?: THREE.MeshStandardMaterial;
}

const bundleCache = new Map<AnimalSpeciesId, SpeciesAssetBundle>();

export function getSpeciesAssets(speciesId: AnimalSpeciesId): SpeciesAssetBundle {
  const existing = bundleCache.get(speciesId);
  if (existing) return existing;

  const def = ANIMAL_DEFINITIONS[speciesId];
  const p = SPECIES_PROPORTIONS[speciesId];

  const torsoGeo = createSculptedTorsoGeometry(p, speciesId);

  const neckGeo = new THREE.CylinderGeometry(p.neckR1, p.neckR0, p.neckLen, 10, 1);
  neckGeo.translate(0, p.neckLen * 0.5, 0);

  const craniumGeo = new THREE.SphereGeometry(p.headW * 0.58, 12, 10);
  craniumGeo.scale(1.0, p.headH / p.headW, p.headLen / p.headW);

  const snoutGeo = new THREE.CylinderGeometry(p.snoutW * 0.36, p.snoutW * 0.58, p.snoutLen, 8, 1);
  snoutGeo.rotateX(Math.PI / 2);
  snoutGeo.scale(1.0, p.snoutH / Math.max(0.01, p.snoutW), 1.0);
  snoutGeo.translate(0, 0, p.snoutLen * 0.48);

  const jawGeo = new THREE.BoxGeometry(p.snoutW * 0.68, p.snoutH * 0.44, p.snoutLen * 0.85);
  jawGeo.translate(0, -p.snoutH * 0.2, p.snoutLen * 0.42);

  const noseGeo = new THREE.SphereGeometry(p.snoutW * 0.24, 7, 6);
  const eyeGeo = new THREE.SphereGeometry(p.headW * 0.11, 7, 6);

  const earGeo =
    speciesId === 'rabbit'
      ? new THREE.CapsuleGeometry(p.earW * 0.48, p.earLen * 0.72, 4, 7)
      : speciesId === 'lion' || speciesId === 'tiger' || speciesId === 'bear'
        ? new THREE.SphereGeometry(p.earW * 0.62, 8, 6)
        : new THREE.ConeGeometry(p.earW * 0.68, p.earLen, 7);
  if (speciesId === 'rabbit') {
    earGeo.scale(0.82, 1.0, 0.45);
    earGeo.translate(0, p.earLen * 0.5, 0);
  } else if (speciesId !== 'lion' && speciesId !== 'tiger' && speciesId !== 'bear') {
    earGeo.scale(1.0, 1.0, 0.55);
    earGeo.translate(0, p.earLen * 0.5, 0);
  }

  const upperLegGeo = new THREE.CylinderGeometry(p.legR * 0.78, p.legR * 1.12, p.legLenUpper, 8, 1);
  upperLegGeo.translate(0, -p.legLenUpper * 0.5, 0);

  const lowerLegGeo = new THREE.CylinderGeometry(p.legR * 0.56, p.legR * 0.74, p.legLenLower, 8, 1);
  lowerLegGeo.translate(0, -p.legLenLower * 0.5, 0);

  const pawGeo = p.hasHooves
    ? new THREE.CylinderGeometry(p.legR * 0.6, p.legR * 0.68, 0.055, 7)
    : new THREE.SphereGeometry(p.legR * 0.85, 7, 6);
  if (!p.hasHooves) pawGeo.scale(1.0, 0.55, 1.32);

  const tailGeo = createTailGeometry(p, speciesId);

  const extraGeos: THREE.BufferGeometry[] = [];
  if (speciesId === 'deer') {
    extraGeos.push(...createAntlerRackGeometry());
  } else if (speciesId === 'goat' || speciesId === 'cow') {
    extraGeos.push(...createCurvedHornGeometry(speciesId));
  }

  const coatTex = createSpeciesCoatTexture(speciesId);
  const coatMat = new THREE.MeshStandardMaterial({
    map: coatTex,
    roughness: p.roughness,
    metalness: 0.0,
    envMapIntensity: 0.62,
  });
  const darkMat = new THREE.MeshStandardMaterial({
    color: def.secondaryColor,
    roughness: Math.min(0.98, p.roughness + 0.04),
    metalness: 0.0,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: def.accentColor,
    roughness: p.roughness,
    metalness: 0.0,
  });
  const noseMat = new THREE.MeshStandardMaterial({
    color: p.noseColor,
    roughness: 0.32,
    metalness: 0.08,
  });
  const eyeMat = new THREE.MeshStandardMaterial({
    color: p.eyeColor,
    roughness: 0.12,
    metalness: 0.1,
  });
  const hoofMat = new THREE.MeshStandardMaterial({
    color: p.hoofColor,
    roughness: 0.72,
    metalness: 0.05,
  });
  const maneMat =
    speciesId === 'lion'
      ? new THREE.MeshStandardMaterial({
          color: '#6b421f',
          roughness: 0.96,
          metalness: 0.0,
        })
      : undefined;
  const hornMat =
    speciesId === 'deer' || speciesId === 'goat' || speciesId === 'cow'
      ? new THREE.MeshStandardMaterial({
          color: speciesId === 'deer' ? '#cbbca0' : '#4a4236',
          roughness: 0.76,
          metalness: 0.02,
        })
      : undefined;

  const bundle: SpeciesAssetBundle = {
    torsoGeo,
    neckGeo,
    craniumGeo,
    snoutGeo,
    jawGeo,
    noseGeo,
    eyeGeo,
    earGeo,
    upperLegGeo,
    lowerLegGeo,
    pawGeo,
    tailGeo,
    extraGeos,
    coatTex,
    coatMat,
    darkMat,
    accentMat,
    noseMat,
    eyeMat,
    hoofMat,
    maneMat,
    hornMat,
  };
  bundleCache.set(speciesId, bundle);
  return bundle;
}

export function disposeAllSpeciesAssets() {
  for (const b of bundleCache.values()) {
    b.torsoGeo.dispose();
    b.neckGeo.dispose();
    b.craniumGeo.dispose();
    b.snoutGeo.dispose();
    b.jawGeo.dispose();
    b.noseGeo.dispose();
    b.eyeGeo.dispose();
    b.earGeo.dispose();
    b.upperLegGeo.dispose();
    b.lowerLegGeo.dispose();
    b.pawGeo.dispose();
    b.tailGeo.dispose();
    b.extraGeos.forEach((g) => g.dispose());
    b.coatTex.dispose();
    b.coatMat.dispose();
    b.darkMat.dispose();
    b.accentMat.dispose();
    b.noseMat.dispose();
    b.eyeMat.dispose();
    b.hoofMat.dispose();
    b.maneMat?.dispose();
    b.hornMat?.dispose();
  }
  bundleCache.clear();
}
