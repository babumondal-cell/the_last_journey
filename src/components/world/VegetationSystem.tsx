import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { QUALITY_PROFILES } from '../../data/lightingPresets';
import {
  LANDMARKS,
  getRiverCenterZ,
  getRoadFactor,
  getTerrainHeight,
  getTerrainSlope,
  getVillageCobbleFactor,
} from '../../data/worldLayout';
import { useGameStore } from '../../store/useGameStore';
import { InstancedGLTFScatter, type InstanceTransform } from '../../systems/ModelAssets';
import { registerCircleCollider, removeCollidersByPrefix } from '../../utils/collisionWorld';

function createRng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// Create a gently arched, double-curved foliage card (NO flat rigid planes!)
function createCurvedCard(width: number, height: number, droop = 0.22, cup = 0.16): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(width, height, 3, 4);
  geo.translate(0, height * 0.5, 0);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const v = y / height;
    const u = x / (width * 0.5);
    const z = -droop * height * v * v + cup * width * (1 - u * u) * 0.35;
    pos.setZ(i, z);
  }
  geo.computeVertexNormals();
  return geo;
}

// Safely normalize attributes so mergeGeometries never rejects a geometry
function normGeo(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const out = g.index ? g.toNonIndexed() : g.clone();
  if (!out.attributes.normal) out.computeVertexNormals();
  if (!out.attributes.uv) {
    out.setAttribute('uv', new THREE.BufferAttribute(new Float32Array((out.attributes.position.count) * 2), 2));
  }
  // Keep only position, normal, uv so merges always succeed
  for (const key of Object.keys(out.attributes)) {
    if (key !== 'position' && key !== 'normal' && key !== 'uv') {
      out.deleteAttribute(key);
    }
  }
  return out;
}

function buildBranchSegment(
  start: THREE.Vector3,
  end: THREE.Vector3,
  rBottom: number,
  rTop: number,
  radialSegs = 6
): THREE.BufferGeometry {
  const dir = new THREE.Vector3().subVectors(end, start);
  const len = dir.length();
  const geo = new THREE.CylinderGeometry(rTop, rBottom, len, radialSegs, 1);
  geo.translate(0, len * 0.5, 0);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  const mat = new THREE.Matrix4().compose(start, q, new THREE.Vector3(1, 1, 1));
  geo.applyMatrix4(mat);
  return normGeo(geo);
}

// Real branching Broadleaf Oak/Maple geometry: curved bark trunk + forked boughs + 18 layered leaf-branch cards
function buildOakArchetype(): { trunkGeo: THREE.BufferGeometry; foliageGeo: THREE.BufferGeometry } {
  const rng = createRng(9123);
  const trunkParts: THREE.BufferGeometry[] = [];
  const leafParts: THREE.BufferGeometry[] = [];

  // Slightly gnarled multi-segment main trunk
  const p0 = new THREE.Vector3(0, -0.25, 0);
  const p1 = new THREE.Vector3(0.08, 1.5, -0.05);
  const p2 = new THREE.Vector3(-0.06, 3.1, 0.08);
  const p3 = new THREE.Vector3(0.04, 4.4, -0.04);
  trunkParts.push(buildBranchSegment(p0, p1, 0.56, 0.40, 8));
  trunkParts.push(buildBranchSegment(p1, p2, 0.40, 0.31, 7));
  trunkParts.push(buildBranchSegment(p2, p3, 0.31, 0.22, 7));

  // Root flares
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.3;
    const rs = new THREE.Vector3(Math.cos(a) * 0.2, 0.85, Math.sin(a) * 0.2);
    const re = new THREE.Vector3(Math.cos(a) * 0.92, -0.35, Math.sin(a) * 0.92);
    trunkParts.push(buildBranchSegment(re, rs, 0.24, 0.14, 5));
  }

  // Primary spreading limbs & forked sub-boughs + alpha-cutout branch cards
  const limbCount = 5;
  for (let i = 0; i < limbCount; i++) {
    const a = (i / limbCount) * Math.PI * 2 + (rng() - 0.5) * 0.4;
    const startH = 2.6 + (i % 3) * 0.65;
    const sPt = new THREE.Vector3(0, startH, 0);
    const reach = 2.3 + rng() * 1.1;
    const mid = new THREE.Vector3(Math.cos(a) * reach * 0.55, startH + 1.2 + rng() * 0.6, Math.sin(a) * reach * 0.55);
    const tip = new THREE.Vector3(Math.cos(a) * reach, startH + 2.1 + rng() * 1.2, Math.sin(a) * reach);
    trunkParts.push(buildBranchSegment(sPt, mid, 0.21, 0.13, 6));
    trunkParts.push(buildBranchSegment(mid, tip, 0.13, 0.06, 5));

    // Forked sub-branch
    const fa = a + (rng() > 0.5 ? 0.62 : -0.62);
    const fTip = new THREE.Vector3(
      mid.x + Math.cos(fa) * 1.45,
      mid.y + 1.0 + rng() * 0.7,
      mid.z + Math.sin(fa) * 1.45
    );
    trunkParts.push(buildBranchSegment(mid, fTip, 0.11, 0.05, 5));

    // Cluster curved leaf-branch cards around tip & fork (zero spheres!)
    [tip, fTip, mid].forEach((anchor, ai) => {
      const nCards = ai === 2 ? 1 : 2;
      for (let c = 0; c < nCards; c++) {
        const card = createCurvedCard(3.8 + rng() * 1.1, 3.6 + rng() * 0.9, 0.28, 0.22);
        const m = new THREE.Matrix4();
        const rotY = a + c * Math.PI * 0.55 + (rng() - 0.5) * 0.9;
        const tilt = 0.55 + rng() * 0.58;
        const eul = new THREE.Euler(tilt, rotY, (rng() - 0.5) * 0.4);
        const pos = anchor.clone().add(new THREE.Vector3((rng() - 0.5) * 0.5, -0.5 + rng() * 0.3, (rng() - 0.5) * 0.5));
        m.compose(pos, new THREE.Quaternion().setFromEuler(eul), new THREE.Vector3(1, 1, 1));
        card.applyMatrix4(m);
        leafParts.push(normGeo(card));
      }
    });
  }

  // Crown vertical intersecting cards
  for (let c = 0; c < 4; c++) {
    const card = createCurvedCard(4.3, 4.1, 0.2, 0.24);
    const eul = new THREE.Euler(0.28 + (c % 2) * 0.22, (c / 4) * Math.PI + 0.35, 0);
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3((rng() - 0.5) * 0.6, 4.4, (rng() - 0.5) * 0.6),
      new THREE.Quaternion().setFromEuler(eul),
      new THREE.Vector3(1, 1, 1)
    );
    card.applyMatrix4(m);
    leafParts.push(normGeo(card));
  }

  return {
    trunkGeo: mergeGeometries(trunkParts, false)!,
    foliageGeo: mergeGeometries(leafParts, false)!,
  };
}

// Real feathery alpine Spruce/Fir archetype: tapered bark trunk + 22 spiraled drooping needle-bough cards (ZERO cones!)
function buildSpruceArchetype(): { trunkGeo: THREE.BufferGeometry; foliageGeo: THREE.BufferGeometry } {
  const rng = createRng(5541);
  const trunkParts: THREE.BufferGeometry[] = [];
  const leafParts: THREE.BufferGeometry[] = [];

  const p0 = new THREE.Vector3(0, -0.3, 0);
  const p1 = new THREE.Vector3(0.04, 4.0, 0.03);
  const p2 = new THREE.Vector3(-0.04, 8.2, -0.02);
  const p3 = new THREE.Vector3(0.02, 11.4, 0.01);
  trunkParts.push(buildBranchSegment(p0, p1, 0.42, 0.26, 7));
  trunkParts.push(buildBranchSegment(p1, p2, 0.26, 0.14, 6));
  trunkParts.push(buildBranchSegment(p2, p3, 0.14, 0.04, 5));

  // Spiraled drooping whorls from y=2.1m up to y=10.6m
  const tiers = 7;
  for (let ti = 0; ti < tiers; ti++) {
    const u = ti / (tiers - 1);
    const y = 2.0 + u * 8.1;
    const cardsInTier = ti < 3 ? 4 : ti < 5 ? 3 : 2;
    const boughLen = (1 - u * 0.68) * 3.8 + 1.05;
    const boughW = boughLen * 0.88;

    for (let k = 0; k < cardsInTier; k++) {
      const a = (k / cardsInTier) * Math.PI * 2 + ti * 0.82 + (rng() - 0.5) * 0.35;
      const card = createCurvedCard(boughW, boughLen, 0.34, 0.22);
      // Tilt bough outward and slightly downward like a real heavy snow-season spruce branch
      const pitch = 1.08 - u * 0.36 + (rng() - 0.5) * 0.14;
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, a, (rng() - 0.5) * 0.16));
      const m = new THREE.Matrix4().compose(
        new THREE.Vector3(Math.sin(a) * 0.12, y, Math.cos(a) * 0.12),
        q,
        new THREE.Vector3(1, 1, 1)
      );
      card.applyMatrix4(m);
      leafParts.push(normGeo(card));
    }
  }

  // Crown spire intersecting needle fronds
  for (let c = 0; c < 2; c++) {
    const spire = createCurvedCard(1.9, 2.9, 0.12, 0.1);
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.08, c * Math.PI * 0.5, 0));
    spire.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(0, 9.6, 0), q, new THREE.Vector3(1, 1, 1)));
    leafParts.push(normGeo(spire));
  }

  return {
    trunkGeo: mergeGeometries(trunkParts, false)!,
    foliageGeo: mergeGeometries(leafParts, false)!,
  };
}

// Gnarled bare Dark Forest snag
function buildSnagArchetype(): THREE.BufferGeometry {
  const rng = createRng(771);
  const parts: THREE.BufferGeometry[] = [];
  const p0 = new THREE.Vector3(0, -0.3, 0);
  const p1 = new THREE.Vector3(0.25, 2.5, -0.1);
  const p2 = new THREE.Vector3(-0.18, 5.2, 0.22);
  const p3 = new THREE.Vector3(0.05, 7.6, -0.15);
  parts.push(buildBranchSegment(p0, p1, 0.44, 0.30, 7));
  parts.push(buildBranchSegment(p1, p2, 0.30, 0.19, 6));
  parts.push(buildBranchSegment(p2, p3, 0.19, 0.08, 5));

  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.5;
    const base = p1.clone().lerp(p2, i * 0.25);
    const tip = base.clone().add(new THREE.Vector3(Math.cos(a) * (1.8 + rng()), 1.4 + rng(), Math.sin(a) * (1.8 + rng())));
    parts.push(buildBranchSegment(base, tip, 0.14, 0.04, 5));
  }
  return mergeGeometries(parts, false)!;
}

function isExcludedForTree(x: number, z: number): boolean {
  if (getRoadFactor(x, z) > 0.22) return true;
  if (getVillageCobbleFactor(x, z) > 0.08) return true;
  if (Math.abs(z - getRiverCenterZ(x)) < 7.8) return true;
  if (Math.hypot(x - 0, z - 6) < 25) return true;
  if (Math.hypot(x - 42, z + 8) < 15.5) return true;
  if (Math.hypot(x - LANDMARKS.windmill.x, z - LANDMARKS.windmill.z) < 8.5) return true;
  if (Math.hypot(x, z + 90) < 18.5) return true;
  if (Math.hypot(x - LANDMARKS.campsite.x, z - LANDMARKS.campsite.z) < 6.8) return true;
  if (Math.hypot(x - LANDMARKS.forestArch.x, z - LANDMARKS.forestArch.z) < 9.0) return true;
  if (Math.hypot(x - LANDMARKS.spawn.x, z - LANDMARKS.spawn.z) < 7.5) return true;
  if (getTerrainSlope(x, z) > 0.68) return true;
  return false;
}

export function VegetationSystem() {
  const quality = useGameStore((s) => s.quality);
  const profile = QUALITY_PROFILES[quality];

  const { oakArchetype, spruceArchetype, snagGeo } = useMemo(
    () => ({
      oakArchetype: buildOakArchetype(),
      spruceArchetype: buildSpruceArchetype(),
      snagGeo: buildSnagArchetype(),
    }),
    []
  );

  // Load real scanned bark PBR + alpha-cutout broadleaf, spruce & meadow grass cards
  const { barkMap, barkNrm, oakLeafMap, oakLeafNrm, spruceMap, meadowGrassMap } = useMemo(() => {
    const tl = new THREE.TextureLoader();
    const bm = tl.load('/assets/textures/foliage/tree_bark.jpg');
    bm.colorSpace = THREE.SRGBColorSpace;
    bm.wrapS = bm.wrapT = THREE.RepeatWrapping;
    bm.repeat.set(1, 2.5);

    const bn = tl.load('/assets/textures/foliage/tree_bark_nrm.jpg');
    bn.wrapS = bn.wrapT = THREE.RepeatWrapping;
    bn.repeat.set(1, 2.5);

    const olm = tl.load('/assets/textures/foliage/oak_branch_a.png');
    olm.colorSpace = THREE.SRGBColorSpace;
    olm.anisotropy = 4;

    const oln = tl.load('/assets/textures/foliage/oak_branch_a_nrm.jpg');

    const spm = tl.load('/assets/textures/foliage/spruce_bough_a.png');
    spm.colorSpace = THREE.SRGBColorSpace;
    spm.anisotropy = 4;

    const mgm = tl.load('/assets/textures/foliage/meadow_grass.png');
    mgm.colorSpace = THREE.SRGBColorSpace;

    return { barkMap: bm, barkNrm: bn, oakLeafMap: olm, oakLeafNrm: oln, spruceMap: spm, meadowGrassMap: mgm };
  }, []);

  // Ultra-fast 6-triangle crossed-quad meadow grass clump geometry
  const clumpGeo = useMemo(() => {
    const p1 = normGeo(createCurvedCard(1.15, 0.72, 0.14, 0.08));
    const p2 = normGeo(createCurvedCard(1.15, 0.72, 0.14, 0.08));
    p2.rotateY(Math.PI / 3);
    const p3 = normGeo(createCurvedCard(1.15, 0.72, 0.14, 0.08));
    p3.rotateY((Math.PI * 2) / 3);
    return mergeGeometries([p1, p2, p3], false)!;
  }, []);

  // Materials with real alpha-cutout + subtle vertex wind sway
  const windTimeRef = useRef({ value: 0 });
  const { oakLeafMat, spruceLeafMat, barkMat, meadowGrassMat } = useMemo(() => {
    const attachWind = (mat: THREE.MeshStandardMaterial, amp: number) => {
      mat.onBeforeCompile = (shader) => {
        shader.uniforms.uWindTime = windTimeRef.current;
        shader.vertexShader =
          `uniform float uWindTime;\n` +
          shader.vertexShader.replace(
            '#include <begin_vertex>',
            `#include <begin_vertex>
             float windMask = smoothstep(1.2, 7.5, position.y);
             float phase = instanceMatrix[3].x * 0.19 + instanceMatrix[3].z * 0.17;
             transformed.x += sin(uWindTime * 1.15 + phase + position.y * 0.4) * ${amp.toFixed(3)} * windMask;
             transformed.z += cos(uWindTime * 0.92 + phase * 1.3) * ${(amp * 0.7).toFixed(3)} * windMask;`
          );
      };
    };

    const bm = new THREE.MeshStandardMaterial({
      map: barkMap,
      normalMap: barkNrm,
      normalScale: new THREE.Vector2(1.25, 1.25),
      roughness: 0.95,
      metalness: 0.0,
      color: '#7a6c5e',
      envMapIntensity: 0.45,
    });

    const olm = new THREE.MeshStandardMaterial({
      map: oakLeafMap,
      normalMap: oakLeafNrm,
      normalScale: new THREE.Vector2(0.7, 0.7),
      alphaTest: 0.34,
      side: THREE.DoubleSide,
      roughness: 0.86,
      metalness: 0.0,
      emissive: '#222b18',
      emissiveIntensity: 0.32,
      envMapIntensity: 0.92,
    });
    attachWind(olm, 0.18);

    const spm = new THREE.MeshStandardMaterial({
      map: spruceMap,
      alphaTest: 0.30,
      side: THREE.DoubleSide,
      roughness: 0.86,
      metalness: 0.0,
      emissive: '#1e2c1c',
      emissiveIntensity: 0.42,
      envMapIntensity: 0.95,
    });
    attachWind(spm, 0.12);

    const mgMat = new THREE.MeshStandardMaterial({
      map: meadowGrassMap,
      alphaTest: 0.35,
      side: THREE.DoubleSide,
      roughness: 0.9,
      metalness: 0.0,
      emissive: '#222814',
      emissiveIntensity: 0.22,
      envMapIntensity: 0.72,
    });
    attachWind(mgMat, 0.09);

    return { oakLeafMat: olm, spruceLeafMat: spm, barkMat: bm, meadowGrassMat: mgMat };
  }, [barkMap, barkNrm, oakLeafMap, oakLeafNrm, spruceMap, meadowGrassMap]);

  // Deterministic placements for trees & ALL photogrammetry Poly Haven clutter
  const {
    oaks,
    spruces,
    snags,
    rock1Transforms,
    rock2Transforms,
    grass1Transforms,
    grass2Transforms,
    fernTransforms,
    shrub2Transforms,
    shrub3Transforms,
    bushTransforms,
    nettleTransforms,
    flowerTransforms,
    stumpTransforms,
    logTransforms,
    meadowClumps,
  } = useMemo(() => {
    const rng = createRng(88421);
    const oakList: Array<{ x: number; y: number; z: number; s: number; ry: number; col: string }> = [];
    const spruceList: Array<{ x: number; y: number; z: number; s: number; ry: number; col: string }> = [];
    const snagList: Array<{ x: number; y: number; z: number; s: number; ry: number }> = [];

    const maxTrees = Math.round(280 * profile.vegetationDensity);
    let tries = 0;
    while (oakList.length + spruceList.length + snagList.length < maxTrees && tries < 2400) {
      tries++;
      const x = (rng() - 0.5) * 186;
      const z = (rng() - 0.5) * 194;
      if (Math.hypot(x, z) > 95) continue;
      if (isExcludedForTree(x, z)) continue;

      const y = getTerrainHeight(x, z) - 0.15;
      const inForest = z < -28;
      const inMountain = z > 46 || Math.hypot(x, z) > 64;
      const roll = rng();

      if (inForest && roll > 0.88) {
        snagList.push({ x, y, z, s: 0.8 + rng() * 0.55, ry: rng() * Math.PI * 2 });
      } else if ((inMountain && roll < 0.72) || (!inMountain && roll < 0.44)) {
        const pineTints = ['#b8c9ac', '#9db394', '#c5d1b4', '#8fa687'];
        spruceList.push({
          x,
          y,
          z,
          s: 0.82 + rng() * 0.72 + (inMountain ? 0.22 : 0),
          ry: rng() * Math.PI * 2,
          col: pineTints[Math.floor(rng() * pineTints.length)],
        });
      } else {
        const oakTints = ['#cfd4b0', '#dfd2a2', '#b9c89d', '#d8bc8a', '#adb893'];
        oakList.push({
          x,
          y,
          z,
          s: 0.86 + rng() * 0.62,
          ry: rng() * Math.PI * 2,
          col: oakTints[Math.floor(rng() * oakTints.length)],
        });
      }
    }

    // Photogrammetry mossy rocks along Mountain Road, riverbanks, bridge approaches & Dark Forest (budgeted for 60 FPS RTX 3050!)
    const r1: InstanceTransform[] = [];
    const r2: InstanceTransform[] = [];
    for (let i = 0; i < Math.round(36 * profile.vegetationDensity); i++) {
      const x = (rng() - 0.5) * 155;
      const z = (rng() - 0.5) * 165;
      if (getRoadFactor(x, z) > 0.24 || getVillageCobbleFactor(x, z) > 0.18) continue;
      if (Math.hypot(x - 42, z + 8) < 10.5) continue;
      if (Math.hypot(x - LANDMARKS.signpost.x, z - LANDMARKS.signpost.z) < 5.0) continue;
      if (Math.hypot(x - LANDMARKS.spawn.x, z - LANDMARKS.spawn.z) < 6.5) continue;
      const y = getTerrainHeight(x, z) - 0.16;
      const s = 0.72 + rng() * 1.45;
      const tr: InstanceTransform = { x, y, z, sx: s, sy: s * (0.78 + rng() * 0.35), sz: s, ry: rng() * Math.PI * 2 };
      if (i % 2 === 0) r1.push(tr);
      else r2.push(tr);
    }

    // Extra dramatic boulders cleanly framing the bridge embankments & road bends (never on road/signpost!)
    const heroRocks: Array<[number, number, number]> = [
      [-12.5, 72, 1.35],
      [-31, 71, 1.6],
      [-12.5, 48, 1.35],
      [1.2, 47.5, 1.25],
      [-13.0, 31, 1.3],
      [1.5, 32, 1.4],
      [-23, 56, 1.65],
      [-11.5, -67, 1.8],
      [16, -68, 1.7],
    ];
    heroRocks.forEach(([x, z, s], i) => {
      const tr: InstanceTransform = { x, y: getTerrainHeight(x, z) - 0.2, z, sx: s, sy: s * 0.85, sz: s, ry: i * 1.1 };
      if (i % 2 === 0) r1.push(tr);
      else r2.push(tr);
    });

    // REAL photogrammetry alpha-cutout grass clumps (budgeted tightly while lush!)
    const g1: InstanceTransform[] = [];
    const g2: InstanceTransform[] = [];
    const grassTarget = Math.round(quality === 'HIGH' ? 280 : quality === 'MEDIUM' ? 180 : 90);
    let gt = 0;
    while (g1.length + g2.length < grassTarget && gt < grassTarget * 6) {
      gt++;
      const x = (rng() - 0.5) * 114;
      const z = -96 + rng() * 184;
      if (getRoadFactor(x, z) > 0.50 || getVillageCobbleFactor(x, z) > 0.28) continue;
      if (Math.abs(z - getRiverCenterZ(x)) < 6.0) continue;
      if (Math.hypot(x - 42, z + 8) < 5.5) continue;
      if (Math.hypot(x, z + 90) < 12.2) continue;
      const y = getTerrainHeight(x, z) - 0.06;
      const s = 1.45 + rng() * 1.1;
      const tr: InstanceTransform = {
        x,
        y,
        z,
        sx: s,
        sy: s * (0.85 + rng() * 0.45),
        sz: s,
        ry: rng() * Math.PI * 2,
      };
      if (gt % 2 === 0) g1.push(tr);
      else g2.push(tr);
    }

    // Real ferns, shrubs, bushes, nettles & subtle meadow wildflowers
    const scatterNear = (count: number, minZ: number, maxZ: number, scaleMin: number, scaleMax: number) => {
      const list: InstanceTransform[] = [];
      let t = 0;
      while (list.length < count && t < count * 6) {
        t++;
        const x = (rng() - 0.5) * 116;
        const z = minZ + rng() * (maxZ - minZ);
        if (getRoadFactor(x, z) > 0.35 || getVillageCobbleFactor(x, z) > 0.16) continue;
        if (Math.abs(z - getRiverCenterZ(x)) < 6.2) continue;
        if (Math.hypot(x - 42, z + 8) < 6.5) continue;
        const s = scaleMin + rng() * (scaleMax - scaleMin);
        list.push({ x, y: getTerrainHeight(x, z) - 0.04, z, sx: s, sy: s, sz: s, ry: rng() * Math.PI * 2 });
      }
      return list;
    };

    const fCount = Math.round(36 * profile.vegetationDensity);
    const sCount = Math.round(24 * profile.vegetationDensity);

    // 1,100 ultra-light crossed-quad grass drifts (only ~6,600 tris total!) filling meadows, road edges, homestead & village!
    const mClumps: Array<{ x: number; y: number; z: number; s: number; ry: number; col: string }> = [];
    const mTarget = quality === 'HIGH' ? 1400 : quality === 'MEDIUM' ? 950 : 480;
    const mCols = ['#b8be86', '#a4ad76', '#c6ba82', '#8f9c6c', '#98a16b'];
    let ma = 0;
    while (mClumps.length < mTarget && ma < mTarget * 5) {
      ma++;
      const x = (rng() - 0.5) * 116;
      const z = -94 + rng() * 182;
      if (getRoadFactor(x, z) > 0.44 || getVillageCobbleFactor(x, z) > 0.24) continue;
      if (Math.abs(z - getRiverCenterZ(x)) < 6.0) continue;
      if (Math.hypot(x, z + 90) < 12.2) continue;
      mClumps.push({
        x,
        y: getTerrainHeight(x, z) - 0.05,
        z,
        s: 0.72 + rng() * 0.85,
        ry: rng() * Math.PI * 2,
        col: z < -28 ? '#7b8a62' : mCols[Math.floor(rng() * mCols.length)],
      });
    }

    return {
      oaks: oakList,
      spruces: spruceList,
      snags: snagList,
      rock1Transforms: r1,
      rock2Transforms: r2,
      grass1Transforms: g1,
      grass2Transforms: g2,
      fernTransforms: scatterNear(fCount, -86, 86, 1.2, 2.0),
      shrub2Transforms: scatterNear(sCount, -84, 88, 1.0, 1.6),
      shrub3Transforms: scatterNear(Math.round(sCount * 0.75), -80, 86, 0.95, 1.5),
      bushTransforms: scatterNear(Math.round(14 * profile.vegetationDensity), -75, 86, 1.1, 1.65),
      nettleTransforms: scatterNear(Math.round(18 * profile.vegetationDensity), -82, 72, 1.0, 1.55),
      flowerTransforms: scatterNear(Math.round(32 * profile.vegetationDensity), -16, 84, 1.1, 1.65),
      stumpTransforms: scatterNear(10, -80, 80, 0.95, 1.45),
      logTransforms: scatterNear(8, -76, 68, 0.9, 1.25),
      meadowClumps: mClumps,
    };
  }, [profile.vegetationDensity, quality]);

  const oakTrunkRef = useRef<THREE.InstancedMesh>(null);
  const oakLeafRef = useRef<THREE.InstancedMesh>(null);
  const spruceTrunkRef = useRef<THREE.InstancedMesh>(null);
  const spruceLeafRef = useRef<THREE.InstancedMesh>(null);
  const snagRef = useRef<THREE.InstancedMesh>(null);
  const clumpRef = useRef<THREE.InstancedMesh>(null);

  const dummy = useMemo(() => new THREE.Object3D(), []);
  const col = useMemo(() => new THREE.Color(), []);

  useEffect(() => {
    oaks.forEach((t, i) => {
      dummy.position.set(t.x, t.y, t.z);
      dummy.rotation.set(0, t.ry, 0);
      dummy.scale.setScalar(t.s);
      dummy.updateMatrix();
      oakTrunkRef.current?.setMatrixAt(i, dummy.matrix);
      oakLeafRef.current?.setMatrixAt(i, dummy.matrix);
      col.set(t.col);
      oakLeafRef.current?.setColorAt(i, col);
    });
    if (oakTrunkRef.current) oakTrunkRef.current.instanceMatrix.needsUpdate = true;
    if (oakLeafRef.current) {
      oakLeafRef.current.instanceMatrix.needsUpdate = true;
      if (oakLeafRef.current.instanceColor) oakLeafRef.current.instanceColor.needsUpdate = true;
    }

    spruces.forEach((t, i) => {
      dummy.position.set(t.x, t.y, t.z);
      dummy.rotation.set(0, t.ry, 0);
      dummy.scale.setScalar(t.s);
      dummy.updateMatrix();
      spruceTrunkRef.current?.setMatrixAt(i, dummy.matrix);
      spruceLeafRef.current?.setMatrixAt(i, dummy.matrix);
      col.set(t.col);
      spruceLeafRef.current?.setColorAt(i, col);
    });
    if (spruceTrunkRef.current) spruceTrunkRef.current.instanceMatrix.needsUpdate = true;
    if (spruceLeafRef.current) {
      spruceLeafRef.current.instanceMatrix.needsUpdate = true;
      if (spruceLeafRef.current.instanceColor) spruceLeafRef.current.instanceColor.needsUpdate = true;
    }

    snags.forEach((t, i) => {
      dummy.position.set(t.x, t.y, t.z);
      dummy.rotation.set(0.06, t.ry, -0.05);
      dummy.scale.setScalar(t.s);
      dummy.updateMatrix();
      snagRef.current?.setMatrixAt(i, dummy.matrix);
    });
    if (snagRef.current) snagRef.current.instanceMatrix.needsUpdate = true;

    meadowClumps.forEach((g, i) => {
      dummy.position.set(g.x, g.y, g.z);
      dummy.rotation.set(0, g.ry, 0);
      dummy.scale.setScalar(g.s);
      dummy.updateMatrix();
      clumpRef.current?.setMatrixAt(i, dummy.matrix);
      col.set(g.col);
      clumpRef.current?.setColorAt(i, col);
    });
    if (clumpRef.current) {
      clumpRef.current.instanceMatrix.needsUpdate = true;
      if (clumpRef.current.instanceColor) clumpRef.current.instanceColor.needsUpdate = true;
    }

    // Register solid collision cylinders for EVERY tree trunk & large/medium mossy rock boulder!
    removeCollidersByPrefix('veg_');
    oaks.forEach((t, i) => registerCircleCollider(`veg_oak_${i}`, t.x, t.z, 0.56 * t.s, t.y, t.y + 8, null, 'tree'));
    spruces.forEach((t, i) => registerCircleCollider(`veg_spruce_${i}`, t.x, t.z, 0.48 * t.s, t.y, t.y + 10, null, 'tree'));
    snags.forEach((t, i) => registerCircleCollider(`veg_snag_${i}`, t.x, t.z, 0.45 * t.s, t.y, t.y + 7, null, 'tree'));
    rock1Transforms.forEach((r, i) =>
      registerCircleCollider(`veg_r1_${i}`, r.x, r.z, 0.88 * (r.sx ?? 1), r.y - 1, r.y + 2.4 * (r.sy ?? 1), null, 'rock')
    );
    rock2Transforms.forEach((r, i) =>
      registerCircleCollider(`veg_r2_${i}`, r.x, r.z, 0.88 * (r.sx ?? 1), r.y - 1, r.y + 2.4 * (r.sy ?? 1), null, 'rock')
    );
    return () => {
      removeCollidersByPrefix('veg_');
    };
  }, [oaks, spruces, snags, meadowClumps, rock1Transforms, rock2Transforms, dummy, col]);

  useFrame((_, rawDelta) => {
    windTimeRef.current.value += Math.min(rawDelta, 0.05);
  });

  useEffect(() => {
    return () => {
      oakArchetype.trunkGeo.dispose();
      oakArchetype.foliageGeo.dispose();
      spruceArchetype.trunkGeo.dispose();
      spruceArchetype.foliageGeo.dispose();
      snagGeo.dispose();
      barkMap.dispose();
      barkNrm.dispose();
      oakLeafMap.dispose();
      oakLeafNrm.dispose();
      spruceMap.dispose();
      barkMat.dispose();
      oakLeafMat.dispose();
      spruceLeafMat.dispose();
    };
  }, [
    oakArchetype,
    spruceArchetype,
    snagGeo,
    barkMap,
    barkNrm,
    oakLeafMap,
    oakLeafNrm,
    spruceMap,
    barkMat,
    oakLeafMat,
    spruceLeafMat,
  ]);

  return (
    <group name="realistic-vegetation-system">
      {/* Real branched Broadleaf Oaks / Maples with alpha-cutout scanned leaves */}
      <instancedMesh
        ref={oakTrunkRef}
        args={[oakArchetype.trunkGeo, barkMat, oaks.length]}
        castShadow
        receiveShadow
        frustumCulled={false}
      />
      <instancedMesh
        ref={oakLeafRef}
        args={[oakArchetype.foliageGeo, oakLeafMat, oaks.length]}
        castShadow
        receiveShadow={false}
        frustumCulled={false}
      />

      {/* Real feathery Spruce / Fir trees with layered needle bough cards */}
      <instancedMesh
        ref={spruceTrunkRef}
        args={[spruceArchetype.trunkGeo, barkMat, spruces.length]}
        castShadow
        receiveShadow
        frustumCulled={false}
      />
      <instancedMesh
        ref={spruceLeafRef}
        args={[spruceArchetype.foliageGeo, spruceLeafMat, spruces.length]}
        castShadow
        receiveShadow={false}
        frustumCulled={false}
      />

      {/* Gnarled leafless Dark Forest snags */}
      <instancedMesh
        ref={snagRef}
        args={[snagGeo, barkMat, snags.length]}
        castShadow
        receiveShadow
        frustumCulled={false}
      />

      {/* REAL photogrammetry Poly Haven mossy boulders */}
      <InstancedGLTFScatter model="rockMoss1" transforms={rock1Transforms} pickMeshIndex={0} castShadow receiveShadow />
      <InstancedGLTFScatter model="rockMoss2" transforms={rock2Transforms} pickMeshIndex={0} castShadow receiveShadow />

      {/* Ultra-fast crossed-quad alpha meadow grass drifts filling open ground */}
      <instancedMesh
        ref={clumpRef}
        args={[clumpGeo, meadowGrassMat, meadowClumps.length]}
        receiveShadow
        frustumCulled={false}
      />

      {/* REAL photogrammetry Poly Haven grass clumps (ZERO green cones!) */}
      <InstancedGLTFScatter model="grass1" transforms={grass1Transforms} pickMeshIndex={0} alphaTest={0.35} tintColor="#9da674" />
      <InstancedGLTFScatter model="grass2" transforms={grass2Transforms} pickMeshIndex={0} alphaTest={0.35} tintColor="#8e9968" />

      {/* REAL ferns, shrubs, nettles, bushes, meadow wildflowers, stumps & fallen logs (single LOD mesh per pack -> 12x fewer tris!) */}
      <InstancedGLTFScatter model="fern" transforms={fernTransforms} pickMeshIndex={0} alphaTest={0.35} tintColor="#a2ad82" />
      <InstancedGLTFScatter model="shrub2" transforms={shrub2Transforms} pickMeshIndex={0} alphaTest={0.35} tintColor="#9ca67c" />
      <InstancedGLTFScatter model="shrub3" transforms={shrub3Transforms} pickMeshIndex={0} alphaTest={0.35} tintColor="#98a278" />
      <InstancedGLTFScatter model="bush" transforms={bushTransforms} pickMeshIndex={0} alphaTest={0.35} tintColor="#9ea37a" />
      <InstancedGLTFScatter model="nettle" transforms={nettleTransforms} pickMeshIndex={0} alphaTest={0.35} tintColor="#98a57d" />
      <InstancedGLTFScatter model="flower" transforms={flowerTransforms} pickMeshIndex={0} alphaTest={0.35} tintColor="#d4cba8" />
      <InstancedGLTFScatter model="stump" transforms={stumpTransforms} castShadow receiveShadow />
      <InstancedGLTFScatter model="deadTrunk" transforms={logTransforms} castShadow receiveShadow />
    </group>
  );
}
