import * as THREE from 'three';

// Builds a smooth anatomical 3D fish body oriented along +Z (head at +Z, tail at -Z)
// with realistic snout taper, arched back, deep rounded flank, and pinched caudal peduncle.
export function createFishBodyGeometry(): THREE.BufferGeometry {
  const lenSegs = 18;
  const radSegs = 14;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= lenSegs; i++) {
    const t = i / lenSegs; // 0 = tail base (-0.5), 1 = snout tip (+0.5)
    const z = (t - 0.5) * 1.0;

    // Height profile (taller at shoulder t~0.64, pinched at tail peduncle t~0.08)
    let h = 0;
    if (t < 0.08) h = THREE.MathUtils.lerp(0.055, 0.075, t / 0.08);
    else if (t < 0.62) h = 0.075 + Math.sin(((t - 0.08) / 0.54) * Math.PI * 0.5) * 0.145;
    else h = Math.cos(((t - 0.62) / 0.38) * Math.PI * 0.5) * 0.22;
    h = Math.max(0.014, h);

    // Width profile (slim streamlined trout/pike cross-section)
    const w = h * 0.44;
    // Slight dorsal arch so belly curves softly and back rises higher
    const yOff = Math.sin(t * Math.PI) * 0.025;

    for (let j = 0; j <= radSegs; j++) {
      const phi = (j / radSegs) * Math.PI * 2;
      const x = Math.sin(phi) * w;
      const y = Math.cos(phi) * h + yOff;
      positions.push(x, y, z);
      // U along length (0 tail -> 1 nose), V from belly (0) -> back (1)
      uvs.push(t, (Math.cos(phi) + 1) * 0.5);
    }
  }

  const stride = radSegs + 1;
  for (let i = 0; i < lenSegs; i++) {
    for (let j = 0; j < radSegs; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + j + 1;
      const d = i * stride + j + 1;
      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

// Gracefully forked caudal tail fin (hinged at origin so it swishes cleanly around Y!)
export function createTailFinGeometry(): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(0, 0.035);
  s.quadraticCurveTo(-0.14, 0.14, -0.27, 0.22);
  s.quadraticCurveTo(-0.18, 0.06, -0.13, 0.0);
  s.quadraticCurveTo(-0.18, -0.06, -0.27, -0.21);
  s.quadraticCurveTo(-0.14, -0.13, 0, -0.035);
  s.closePath();
  const geo = new THREE.ShapeGeometry(s, 6);
  // Rotate -PI/2 so fin lies vertically in YZ plane extending toward -Z (backward!)
  geo.rotateY(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

// Swept dorsal fin along top ridge
export function createDorsalFinGeometry(): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(0.12, 0);
  s.quadraticCurveTo(0.05, 0.17, -0.11, 0.14);
  s.quadraticCurveTo(-0.16, 0.06, -0.18, 0);
  s.closePath();
  const geo = new THREE.ShapeGeometry(s, 5);
  geo.rotateY(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

// Small delicate paired side pectoral fin
export function createPectoralFinGeometry(): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(0, 0.015);
  s.quadraticCurveTo(-0.08, 0.05, -0.15, -0.04);
  s.quadraticCurveTo(-0.06, -0.06, 0, -0.015);
  s.closePath();
  const geo = new THREE.ShapeGeometry(s, 4);
  geo.rotateY(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

// Translucent striated fin membrane texture with delicate radiating rays
export function createFinTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, size, 0);
  grad.addColorStop(0.0, 'rgba(130,115,82,0.92)');
  grad.addColorStop(0.65, 'rgba(176,162,126,0.72)');
  grad.addColorStop(1.0, 'rgba(195,184,152,0.42)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = 'rgba(72,58,36,0.48)';
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 12; i++) {
    const y = 3 + i * 5.2;
    ctx.beginPath();
    ctx.moveTo(0, size * 0.5);
    ctx.lineTo(size, y);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

// Species-authentic procedural canvas texture with countershading, scales, markings, gill line & eye!
export function createFishTexture(speciesId: string): THREE.CanvasTexture {
  const w = 256;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const palettes: Record<string, { back: string; flank: string; belly: string; spot: string; stripe?: string }> = {
    gilded_trout: { back: '#3d4c2c', flank: '#b59a58', belly: '#e2d8be', spot: '#9c3f26' },
    old_valley_pike: { back: '#243525', flank: '#536846', belly: '#cad0ba', spot: '#b9be8a' },
    ravenbrook_perch: { back: '#394626', flank: '#8e9654', belly: '#dad2b8', spot: '#242e18', stripe: '#2a331b' },
    alpine_grayling: { back: '#35485a', flank: '#8aa2b5', belly: '#dce4ea', spot: '#283644' },
    silver_dace: { back: '#47555b', flank: '#a8b5bc', belly: '#e8edf0', spot: '#5c6b70' },
    river_minnow: { back: '#48523c', flank: '#8e9a7c', belly: '#d6dacb', spot: '#343c2c' },
  };
  const pal = palettes[speciesId] ?? palettes.silver_dace;

  // Vertical countershading gradient (V=1 top/back at y=0, V=0 belly at y=h)
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0.0, pal.back);
  g.addColorStop(0.45, pal.flank);
  g.addColorStop(0.76, pal.belly);
  g.addColorStop(1.0, pal.belly);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  // Subtle overlapping scale arcs across flanks
  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.lineWidth = 1;
  for (let row = 0; row < 12; row++) {
    const sy = 14 + row * 9;
    for (let col = 0; col < 22; col++) {
      const sx = col * 11 + (row % 2) * 5.5;
      ctx.beginPath();
      ctx.arc(sx, sy, 5.5, -Math.PI * 0.45, Math.PI * 0.45);
      ctx.stroke();
    }
  }

  // Perch vertical tiger stripes or trout/pike organic speckles
  if (pal.stripe) {
    ctx.fillStyle = pal.stripe;
    ctx.globalAlpha = 0.48;
    for (let i = 0; i < 6; i++) {
      ctx.beginPath();
      ctx.ellipse(42 + i * 28, 36, 8, 34, 0.08, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  } else {
    ctx.fillStyle = pal.spot;
    for (let i = 0; i < 34; i++) {
      const px = 22 + ((i * 53) % 185);
      const py = 12 + ((i * 37) % 62);
      const r = speciesId === 'old_valley_pike' ? 4.2 : 2.6;
      ctx.globalAlpha = 0.65;
      ctx.beginPath();
      ctx.ellipse(px, py, r * 1.25, r * 0.85, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  // Iridescent lateral line
  ctx.strokeStyle = 'rgba(255,244,210,0.38)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(10, 62);
  ctx.quadraticCurveTo(128, 56, 200, 62);
  ctx.stroke();

  // Dark operculum gill curve near head (U ~ 0.72)
  ctx.strokeStyle = 'rgba(25,22,18,0.65)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(182, 64, 24, -Math.PI * 0.35, Math.PI * 0.35);
  ctx.stroke();

  // Subtle mouth line near snout tip
  ctx.strokeStyle = 'rgba(28,20,14,0.72)';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(254, 72);
  ctx.quadraticCurveTo(240, 74, 228, 70);
  ctx.stroke();

  // Glossy eye on snout side (U ~ 0.84, V ~ 0.62)
  ctx.fillStyle = '#c8a85c';
  ctx.beginPath();
  ctx.arc(216, 48, 7.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#0e1010';
  ctx.beginPath();
  ctx.arc(217, 48, 4.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f8f8f0';
  ctx.beginPath();
  ctx.arc(219, 46, 1.8, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

// Hand-knotted diamond hemp fishing net texture with transparent open mesh holes!
export function createHempNetTexture(repeatX = 6, repeatY = 3): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  const step = 64;
  ctx.lineCap = 'round';

  // Dark shadow backing twine for crisp depth & mipmap survival
  const drawGrid = (color: string, width: number, ox = 0, oy = 0) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    for (let i = -size; i <= size * 2; i += step) {
      ctx.beginPath();
      ctx.moveTo(i + ox, oy);
      ctx.lineTo(i + size + ox, size + oy);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(i + ox, oy);
      ctx.lineTo(i - size + ox, size + oy);
      ctx.stroke();
    }
  };

  drawGrid('#473620', 8.5, 2.0, 2.0);
  drawGrid('#baa070', 6.0, 0, 0);
  drawGrid('#d8c49a', 2.4, -1.2, -1.2);

  // Hand-tied hemp knots at diagonal intersections
  ctx.fillStyle = '#7e633e';
  for (let y = 0; y <= size; y += step / 2) {
    for (let x = 0; x <= size; x += step / 2) {
      if ((Math.round(x / (step / 2)) + Math.round(y / (step / 2))) % 2 === 0) {
        ctx.beginPath();
        ctx.arc(x, y, 5.8, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.needsUpdate = true;
  return tex;
}

// Woven wicker texture for the riverbank fish catch basket
export function createWickerTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#4c3a22';
  ctx.fillRect(0, 0, size, size);

  const rowH = 16;
  const colW = 32;
  for (let r = 0; r < size / rowH; r++) {
    for (let c = 0; c < size / colW; c++) {
      const offset = (r % 2) * (colW * 0.5);
      const x = (c * colW + offset) % size;
      const y = r * rowH;
      const grad = ctx.createLinearGradient(0, y, 0, y + rowH);
      grad.addColorStop(0, '#967649');
      grad.addColorStop(0.5, '#b8945e');
      grad.addColorStop(1, '#5e482b');
      ctx.fillStyle = grad;
      ctx.fillRect(x, y + 1, colW - 2, rowH - 2);
      if (x + colW - 2 > size) {
        ctx.fillRect(0, y + 1, (x + colW - 2) - size, rowH - 2);
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 1.5);
  tex.needsUpdate = true;
  return tex;
}

// Curved organic sagging hemp net bag (LatheGeometry — zero sharp cone point!)
export function createSaggingNetBagGeometry(
  mouthRadius = 0.76,
  depth = 0.85,
  radialSegs = 22
): THREE.LatheGeometry {
  const pts: THREE.Vector2[] = [];
  const steps = 10;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps; // 0 mouth rim -> 1 rounded bottom
    const r = mouthRadius * Math.pow(Math.max(0.04, Math.cos(t * Math.PI * 0.495)), 0.72);
    const y = -Math.pow(t, 0.85) * depth;
    pts.push(new THREE.Vector2(r, y));
  }
  const geo = new THREE.LatheGeometry(pts, radialSegs);
  geo.computeVertexNormals();
  return geo;
}
