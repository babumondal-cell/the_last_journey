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
import { getOrStartTexture } from '../../systems/LoadingManager';
import { registerCircleCollider, removeCollidersByPrefix } from '../../utils/collisionWorld';

function createRng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// Create a gently arched, double-curved foliage card (NO flat rigid planes!)
function createCurvedCard(width: number, height: number, droop = 0.24, cup = 0.2): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(width, height, 4, 5);
  geo.translate(0, height * 0.5, 0);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const v = y / height;
    const u = x / (width * 0.5);
    const z = -droop * height * v * v + cup * width * (1 - u * u) * 0.42;
    pos.setZ(i, z);
  }
  geo.computeVertexNormals();
  return geo;
}

// Blend foliage card vertex normals softly outward from the tree crown center (SpeedTree/Witcher 3 trick!)
// Eliminates harsh flat-plane lighting flips so sunlight wraps organically around the entire tree canopy.
function applyCrownNormals(geo: THREE.BufferGeometry, centerY: number, blend = 0.72) {
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const nrm = geo.attributes.normal as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  const n = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.set(pos.getX(i), (pos.getY(i) - centerY) * 1.15 + 0.65, pos.getZ(i));
    if (v.lengthSq() > 0.0001) v.normalize();
    n.set(nrm.getX(i), nrm.getY(i), nrm.getZ(i)).lerp(v, blend).normalize();
    nrm.setXYZ(i, n.x, n.y, n.z);
  }
  nrm.needsUpdate = true;
}

// Safely normalize attributes so mergeGeometries never rejects a geometry
function normGeo(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const out = g.index ? g.toNonIndexed() : g.clone();
  if (!out.attributes.normal) out.computeVertexNormals();
  if (!out.attributes.uv) {
    out.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(out.attributes.position.count * 2), 2));
  }
  for (const key of Object.keys(out.attributes)) {
    if (key !== 'position' && key !== 'normal' && key !== 'uv') {
      out.deleteAttribute(key);
    }
  }
  return out;
}

// Smooth continuous tapered organic branch/trunk built along a CatmullRomCurve3 spline (zero cylinder kinks!)
function buildSmoothSplineBranch(
  points: THREE.Vector3[],
  rBottom: number,
  rTop: number,
  tubularSegs = 12,
  radialSegs = 10,
  rootFlare = 0
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points);
  const geo = new THREE.TubeGeometry(curve, tubularSegs, 1, radialSegs, false);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const center = new THREE.Vector3();
  const dir = new THREE.Vector3();
  const stride = radialSegs + 1;

  for (let i = 0; i <= tubularSegs; i++) {
    const t = i / tubularSegs;
    curve.getPointAt(t, center);
    const flare = rootFlare > 0 ? Math.pow(Math.max(0, 1 - t * 4.5), 2) * rootFlare : 0;
    const radius = THREE.MathUtils.lerp(rBottom, rTop, Math.pow(Math.max(0, t), 0.88)) + flare;
    for (let j = 0; j < stride; j++) {
      const idx = i * stride + j;
      dir.set(pos.getX(idx) - center.x, pos.getY(idx) - center.y, pos.getZ(idx) - center.z);
      if (dir.lengthSq() > 0.00001) {
        dir.normalize().multiplyScalar(radius);
        pos.setXYZ(idx, center.x + dir.x, center.y + dir.y, center.z + dir.z);
      }
    }
  }
  geo.computeVertexNormals();
  return normGeo(geo);
}

// Smooth real branching Broadleaf Oak/Maple geometry: continuous curved trunk + flaring roots + forked spline boughs
function buildOakArchetype(): { trunkGeo: THREE.BufferGeometry; foliageGeo: THREE.BufferGeometry } {
  const rng = createRng(9123);
  const trunkParts: THREE.BufferGeometry[] = [];
  const leafParts: THREE.BufferGeometry[] = [];

  // Continuous gnarled smooth oak trunk with natural buttress flare
  trunkParts.push(
    buildSmoothSplineBranch(
      [
        new THREE.Vector3(0, -0.78, 0),
        new THREE.Vector3(0.1, 1.35, -0.06),
        new THREE.Vector3(-0.08, 2.95, 0.09),
        new THREE.Vector3(0.05, 4.55, -0.05),
      ],
      0.52,
      0.21,
      14,
      12,
      0.26
    )
  );

  // 5 smooth curving buttress roots melting deeply into hillsides (zero floating bases!)
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.25;
    trunkParts.push(
      buildSmoothSplineBranch(
        [
          new THREE.Vector3(Math.cos(a) * 1.12, -0.72, Math.sin(a) * 1.12),
          new THREE.Vector3(Math.cos(a) * 0.54, 0.12, Math.sin(a) * 0.54),
          new THREE.Vector3(Math.cos(a) * 0.18, 0.92, Math.sin(a) * 0.18),
        ],
        0.19,
        0.12,
        8,
        8
      )
    );
  }

  // 6 smooth organically curving primary limbs & forked secondary boughs + soft curved leaf-branch cards
  const limbCount = 6;
  for (let i = 0; i < limbCount; i++) {
    const a = (i / limbCount) * Math.PI * 2 + (rng() - 0.5) * 0.35;
    const startH = 2.6 + (i % 3) * 0.6;
    const reach = 2.4 + rng() * 1.05;
    const p0 = new THREE.Vector3(0, startH, 0);
    const mid = new THREE.Vector3(Math.cos(a) * reach * 0.55, startH + 1.25 + rng() * 0.55, Math.sin(a) * reach * 0.55);
    const tip = new THREE.Vector3(Math.cos(a) * reach, startH + 2.15 + rng() * 1.1, Math.sin(a) * reach);
    trunkParts.push(buildSmoothSplineBranch([p0, mid, tip], 0.21, 0.055, 10, 8));

    // Forked secondary smooth curve
    const fa = a + (rng() > 0.5 ? 0.58 : -0.58);
    const fTip = new THREE.Vector3(
      mid.x + Math.cos(fa) * 1.5,
      mid.y + 1.05 + rng() * 0.65,
      mid.z + Math.sin(fa) * 1.5
    );
    const fMid = mid.clone().lerp(fTip, 0.5).add(new THREE.Vector3(0, 0.25, 0));
    trunkParts.push(buildSmoothSplineBranch([mid, fMid, fTip], 0.12, 0.04, 8, 7));

    [tip, fTip, mid].forEach((anchor, ai) => {
      const nCards = ai === 2 ? 1 : 2;
      for (let c = 0; c < nCards; c++) {
        const card = createCurvedCard(3.85 + rng() * 1.05, 3.65 + rng() * 0.9, 0.3, 0.24);
        const m = new THREE.Matrix4();
        const rotY = a + c * Math.PI * 0.55 + (rng() - 0.5) * 0.9;
        const tilt = 0.52 + rng() * 0.55;
        const eul = new THREE.Euler(tilt, rotY, (rng() - 0.5) * 0.35);
        const pos = anchor.clone().add(new THREE.Vector3((rng() - 0.5) * 0.45, -0.45 + rng() * 0.28, (rng() - 0.5) * 0.45));
        m.compose(pos, new THREE.Quaternion().setFromEuler(eul), new THREE.Vector3(1, 1, 1));
        card.applyMatrix4(m);
        leafParts.push(normGeo(card));
      }
    });
  }

  // Crown vertical intersecting cards
  for (let c = 0; c < 4; c++) {
    const card = createCurvedCard(4.3, 4.1, 0.24, 0.26);
    const eul = new THREE.Euler(0.28 + (c % 2) * 0.2, (c / 4) * Math.PI + 0.35, 0);
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3((rng() - 0.5) * 0.5, 4.45, (rng() - 0.5) * 0.5),
      new THREE.Quaternion().setFromEuler(eul),
      new THREE.Vector3(1, 1, 1)
    );
    card.applyMatrix4(m);
    leafParts.push(normGeo(card));
  }

  const foliageGeo = mergeGeometries(leafParts, false)!;
  applyCrownNormals(foliageGeo, 5.2, 0.74);

  return {
    trunkGeo: mergeGeometries(trunkParts, false)!,
    foliageGeo,
  };
}

// Smooth feathery alpine Spruce/Fir archetype: continuous curved bark trunk + 9 layered drooping whorls
function buildSpruceArchetype(): { trunkGeo: THREE.BufferGeometry; foliageGeo: THREE.BufferGeometry } {
  const rng = createRng(5541);
  const trunkParts: THREE.BufferGeometry[] = [];
  const leafParts: THREE.BufferGeometry[] = [];

  trunkParts.push(
    buildSmoothSplineBranch(
      [
        new THREE.Vector3(0, -0.78, 0),
        new THREE.Vector3(0.05, 3.8, 0.03),
        new THREE.Vector3(-0.04, 7.9, -0.02),
        new THREE.Vector3(0.02, 11.4, 0.01),
      ],
      0.39,
      0.035,
      14,
      10,
      0.16
    )
  );

  // 9 denser drooping spiraled whorls with soft crown-blended normals
  const tiers = 9;
  for (let ti = 0; ti < tiers; ti++) {
    const u = ti / (tiers - 1);
    const y = 1.9 + u * 8.3;
    const cardsInTier = ti < 4 ? 4 : ti < 7 ? 3 : 2;
    const boughLen = (1 - u * 0.68) * 3.7 + 0.95;
    const boughW = boughLen * 0.86;

    for (let k = 0; k < cardsInTier; k++) {
      const a = (k / cardsInTier) * Math.PI * 2 + ti * 0.86 + (rng() - 0.5) * 0.35;
      const card = createCurvedCard(boughW, boughLen, 0.38, 0.24);
      const pitch = 1.06 - u * 0.36 + (rng() - 0.5) * 0.14;
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, a, (rng() - 0.5) * 0.14));
      const m = new THREE.Matrix4().compose(
        new THREE.Vector3(Math.sin(a) * 0.1, y, Math.cos(a) * 0.1),
        q,
        new THREE.Vector3(1, 1, 1)
      );
      card.applyMatrix4(m);
      leafParts.push(normGeo(card));
    }
  }

  for (let c = 0; c < 3; c++) {
    const spire = createCurvedCard(1.85, 2.85, 0.16, 0.14);
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.08, (c * Math.PI) / 3, 0));
    spire.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(0, 9.65, 0), q, new THREE.Vector3(1, 1, 1)));
    leafParts.push(normGeo(spire));
  }

  const foliageGeo = mergeGeometries(leafParts, false)!;
  applyCrownNormals(foliageGeo, 5.8, 0.68);

  return {
    trunkGeo: mergeGeometries(trunkParts, false)!,
    foliageGeo,
  };
}

// Smooth gnarled bare Dark Forest snag built with continuous splines
function buildSnagArchetype(): THREE.BufferGeometry {
  const rng = createRng(771);
  const parts: THREE.BufferGeometry[] = [];
  const p0 = new THREE.Vector3(0, -0.76, 0);
  const p1 = new THREE.Vector3(0.24, 2.4, -0.1);
  const p2 = new THREE.Vector3(-0.18, 5.2, 0.22);
  const p3 = new THREE.Vector3(0.06, 7.6, -0.15);
  parts.push(buildSmoothSplineBranch([p0, p1, p2, p3], 0.42, 0.06, 14, 10, 0.18));

  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.5;
    const base = p1.clone().lerp(p2, i * 0.2);
    const mid = base.clone().add(new THREE.Vector3(Math.cos(a) * 0.95, 0.8 + rng() * 0.35, Math.sin(a) * 0.95));
    const tip = base.clone().add(new THREE.Vector3(Math.cos(a) * (1.85 + rng()), 1.45 + rng(), Math.sin(a) * (1.85 + rng())));
    parts.push(buildSmoothSplineBranch([base, mid, tip], 0.14, 0.03, 8, 7));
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

  // Load real scanned bark PBR + alpha-cutout broadleaf, spruce & meadow grass cards via shared LoadingManager cache
  const { barkMap, barkNrm, oakLeafMap, oakLeafNrm, spruceMap, meadowGrassMap } = useMemo(() => {
    const bm = getOrStartTexture('/assets/textures/foliage/tree_bark.jpg', { srgb: true, wrap: true, repeatX: 1, repeatY: 2.5 });
    const bn = getOrStartTexture('/assets/textures/foliage/tree_bark_nrm.jpg', { srgb: false, wrap: true, repeatX: 1, repeatY: 2.5 });
    const olm = getOrStartTexture('/assets/textures/foliage/oak_branch_a.png', { srgb: true, anisotropy: 4 });
    const oln = getOrStartTexture('/assets/textures/foliage/oak_branch_a_nrm.jpg', { srgb: false });
    const spm = getOrStartTexture('/assets/textures/foliage/spruce_bough_a.png', { srgb: true, anisotropy: 4 });
    const mgm = getOrStartTexture('/assets/textures/foliage/meadow_grass.png', { srgb: true });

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

  // Materials with real alpha-cutout + painterly sunlit canopy gradients + rolling traveling wind wave!
  const windTimeRef = useRef({ value: 0 });
  const { oakLeafMat, spruceLeafMat, barkMat, meadowGrassMat } = useMemo(() => {
    const attachCanopyShader = (mat: THREE.MeshStandardMaterial, amp: number, yLow: number, yHigh: number) => {
      mat.onBeforeCompile = (shader) => {
        shader.uniforms.uWindTime = windTimeRef.current;
        shader.vertexShader =
          `uniform float uWindTime;
           varying float vCanopyH;\n` +
          shader.vertexShader.replace(
            '#include <begin_vertex>',
            `#include <begin_vertex>
             vCanopyH = clamp((position.y - ${yLow.toFixed(2)}) / ${(yHigh - yLow).toFixed(2)}, 0.0, 1.0);
             float windMask = smoothstep(${yLow.toFixed(2)}, ${yHigh.toFixed(2)}, position.y);
             float wx = instanceMatrix[3].x;
             float wz = instanceMatrix[3].z;
             float wave = sin(uWindTime * 1.45 + wx * 0.12 + wz * 0.09);
             transformed.x += (wave * 0.8 + sin(uWindTime * 2.1 + position.y * 0.5 + wx * 0.25) * 0.3) * ${amp.toFixed(3)} * windMask;
             transformed.z += cos(uWindTime * 1.1 + wz * 0.14 + wx * 0.08) * ${(amp * 0.65).toFixed(3)} * windMask;`
          );
        shader.fragmentShader =
          `varying float vCanopyH;\n` +
          shader.fragmentShader.replace(
            '#include <map_fragment>',
            `#include <map_fragment>
             // Stylized painterly sunlit crown vs cool teal-emerald underside gradient!
             vec3 shadeTint = mix(vec3(0.55, 0.72, 0.78), vec3(1.24, 1.18, 0.80), vCanopyH);
             diffuseColor.rgb *= shadeTint;`
          );
      };
      mat.customProgramCacheKey = () => `tlj-painterly-canopy-${amp}-${yLow}-${yHigh}`;
    };

    const bm = new THREE.MeshStandardMaterial({
      map: barkMap,
      normalMap: barkNrm,
      normalScale: new THREE.Vector2(0.9, 0.9),
      roughness: 0.92,
      metalness: 0.0,
      color: '#9e8266',
      envMapIntensity: 0.68,
    });

    const olm = new THREE.MeshStandardMaterial({
      map: oakLeafMap,
      normalMap: oakLeafNrm,
      normalScale: new THREE.Vector2(0.5, 0.5),
      alphaTest: 0.34,
      side: THREE.DoubleSide,
      roughness: 0.78,
      metalness: 0.0,
      emissive: '#30331c',
      emissiveIntensity: 0.16,
      envMapIntensity: 1.0,
    });
    attachCanopyShader(olm, 0.24, 2.2, 7.6);

    const spm = new THREE.MeshStandardMaterial({
      map: spruceMap,
      alphaTest: 0.30,
      side: THREE.DoubleSide,
      roughness: 0.78,
      metalness: 0.0,
      emissive: '#16382b',
      emissiveIntensity: 0.22,
      envMapIntensity: 1.0,
    });
    attachCanopyShader(spm, 0.16, 1.8, 10.5);

    const mgMat = new THREE.MeshStandardMaterial({
      map: meadowGrassMap,
      alphaTest: 0.34,
      side: THREE.DoubleSide,
      roughness: 0.82,
      metalness: 0.0,
      emissive: '#284a16',
      emissiveIntensity: 0.15,
      envMapIntensity: 0.88,
    });
    attachCanopyShader(mgMat, 0.18, 0.05, 0.72);

    return { oakLeafMat: olm, spruceLeafMat: spm, barkMat: bm, meadowGrassMat: mgMat };
  }, [barkMap, barkNrm, oakLeafMap, oakLeafNrm, spruceMap, meadowGrassMap]);

  // Deterministic placements for trees & ALL photogrammetry Poly Haven clutter
  // Keep outdoor light count lean; only render unused vars clean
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
    meadowClumps,
  } = useMemo(() => {
    const rng = createRng(88421);
    const oakList: Array<{ x: number; y: number; z: number; s: number; ry: number; col: string }> = [];
    const spruceList: Array<{ x: number; y: number; z: number; s: number; ry: number; col: string }> = [];
    const snagList: Array<{ x: number; y: number; z: number; s: number; ry: number }> = [];

    const maxTrees = Math.round(290 * profile.vegetationDensity);
    let tries = 0;
    while (oakList.length + spruceList.length + snagList.length < maxTrees && tries < 2200) {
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
        snagList.push({ x, y, z, s: 0.85 + rng() * 0.58, ry: rng() * Math.PI * 2 });
      } else if ((inMountain && roll < 0.72) || (!inMountain && roll < 0.44)) {
        // Vibrant painterly teal-emerald alpine pine tones
        const pineTints = ['#2e7654', '#38845a', '#28694b', '#438d5b'];
        spruceList.push({
          x,
          y,
          z,
          s: 0.92 + rng() * 0.72 + (inMountain ? 0.22 : 0),
          ry: rng() * Math.PI * 2,
          col: pineTints[Math.floor(rng() * pineTints.length)],
        });
      } else {
        // Sunlit layered meadow greens, with restrained variation between crowns.
        const oakTints = ['#5a9b43', '#6eaa4b', '#4e8b40', '#7bb653', '#60934a'];
        oakList.push({
          x,
          y,
          z,
          s: 0.92 + rng() * 0.68,
          ry: rng() * Math.PI * 2,
          col: oakTints[Math.floor(rng() * oakTints.length)],
        });
      }
    }

    // Photogrammetry mossy rocks along Mountain Road, riverbanks & Dark Forest (tightly budgeted!)
    const r1: InstanceTransform[] = [];
    const r2: InstanceTransform[] = [];
    for (let i = 0; i < Math.round(20 * profile.vegetationDensity); i++) {
      const x = (rng() - 0.5) * 150;
      const z = (rng() - 0.5) * 160;
      if (getRoadFactor(x, z) > 0.24 || getVillageCobbleFactor(x, z) > 0.18) continue;
      if (Math.hypot(x - 42, z + 8) < 10.5) continue;
      if (Math.hypot(x - LANDMARKS.signpost.x, z - LANDMARKS.signpost.z) < 5.0) continue;
      if (Math.hypot(x - LANDMARKS.spawn.x, z - LANDMARKS.spawn.z) < 6.5) continue;
      const y = getTerrainHeight(x, z) - 0.16;
      const s = 0.78 + rng() * 1.45;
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

    // REAL photogrammetry alpha-cutout grass clumps (tightly budgeted!)
    const g1: InstanceTransform[] = [];
    const g2: InstanceTransform[] = [];
    const grassTarget = Math.round(quality === 'HIGH' ? 260 : quality === 'MEDIUM' ? 190 : 115);
    let gt = 0;
    while (g1.length + g2.length < grassTarget && gt < grassTarget * 6) {
      gt++;
      const x = (rng() - 0.5) * 114;
      const z = -96 + rng() * 184;
      if (getRoadFactor(x, z) > 0.50 || getVillageCobbleFactor(x, z) > 0.28) continue;
      if (Math.abs(z - getRiverCenterZ(x)) < 6.0) continue;
      if (Math.hypot(x - 42, z + 8) < 5.5) continue;
      if (Math.hypot(x - LANDMARKS.spawn.x, z - LANDMARKS.spawn.z) < 4.2) continue;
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

    const fCount = Math.round(28 * profile.vegetationDensity);
    const sCount = Math.round(14 * profile.vegetationDensity);

    // Lightweight crossed-quad meadow grass drifts blended cleanly to vibrant sunlit meadow palette
    const mClumps: Array<{ x: number; y: number; z: number; s: number; ry: number; col: string }> = [];
    const mTarget = Math.round(profile.grassCount * 1.7);
    const mCols = ['#6eaa49', '#80b953', '#5e9840', '#91c45c', '#699e45'];
    const grassPatches = Array.from({ length: Math.ceil(mTarget / 7) }, () => ({
      x: (rng() - 0.5) * 104,
      z: -88 + rng() * 168,
    }));
    let ma = 0;
    while (mClumps.length < mTarget && ma < mTarget * 5) {
      ma++;
      // Loose meadow patches read as natural drifts instead of an even carpet.
      const patch = grassPatches[Math.floor(rng() * grassPatches.length)];
      const x = patch.x + (rng() - 0.5) * 8.5;
      const z = patch.z + (rng() - 0.5) * 8.5;
      if (getRoadFactor(x, z) > 0.44 || getVillageCobbleFactor(x, z) > 0.24) continue;
      if (Math.abs(z - getRiverCenterZ(x)) < 6.0) continue;
      if (Math.hypot(x - LANDMARKS.spawn.x, z - LANDMARKS.spawn.z) < 4.2) continue;
      mClumps.push({
        x,
        y: getTerrainHeight(x, z) - 0.05,
        z,
        s: 0.78 + rng() * 0.9,
        ry: rng() * Math.PI * 2,
        col: z < -28 ? '#4f8e5b' : mCols[Math.floor(rng() * mCols.length)],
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
      if (oakTrunkRef.current) {
        oakTrunkRef.current.instanceMatrix.needsUpdate = true;
        oakTrunkRef.current.computeBoundingSphere();
      }
      if (oakLeafRef.current) {
        oakLeafRef.current.instanceMatrix.needsUpdate = true;
        if (oakLeafRef.current.instanceColor) oakLeafRef.current.instanceColor.needsUpdate = true;
        oakLeafRef.current.computeBoundingSphere();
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
    if (spruceTrunkRef.current) {
      spruceTrunkRef.current.instanceMatrix.needsUpdate = true;
      spruceTrunkRef.current.computeBoundingSphere();
    }
    if (spruceLeafRef.current) {
      spruceLeafRef.current.instanceMatrix.needsUpdate = true;
      if (spruceLeafRef.current.instanceColor) spruceLeafRef.current.instanceColor.needsUpdate = true;
      spruceLeafRef.current.computeBoundingSphere();
    }

    snags.forEach((t, i) => {
      dummy.position.set(t.x, t.y, t.z);
      dummy.rotation.set(0.06, t.ry, -0.05);
      dummy.scale.setScalar(t.s);
      dummy.updateMatrix();
      snagRef.current?.setMatrixAt(i, dummy.matrix);
    });
    if (snagRef.current) {
      snagRef.current.instanceMatrix.needsUpdate = true;
      snagRef.current.computeBoundingSphere();
    }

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
      clumpRef.current.computeBoundingSphere();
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
    // Do NOT dispose shared cached foliage textures on interior/outdoor transitions!
    return () => {
      oakArchetype.trunkGeo.dispose();
      oakArchetype.foliageGeo.dispose();
      spruceArchetype.trunkGeo.dispose();
      spruceArchetype.foliageGeo.dispose();
      snagGeo.dispose();
      barkMat.dispose();
      oakLeafMat.dispose();
      spruceLeafMat.dispose();
    };
  }, [
    oakArchetype,
    spruceArchetype,
    snagGeo,
    barkMat,
    oakLeafMat,
    spruceLeafMat,
  ]);

  return (
    <group name="realistic-vegetation-system">
      {/* Real branched Broadleaf Oaks / Maples — trunks cast clean soft shadows; foliage avoids jagged alpha-discard shadow slashes! */}
      <instancedMesh
        ref={oakTrunkRef}
        args={[oakArchetype.trunkGeo, barkMat, oaks.length]}
        castShadow
        receiveShadow
        frustumCulled
      />
      <instancedMesh
        ref={oakLeafRef}
        args={[oakArchetype.foliageGeo, oakLeafMat, oaks.length]}
        castShadow={false}
        receiveShadow={false}
        frustumCulled
      />

      {/* Real feathery Spruce / Fir trees with soft muted alpine pine cards */}
      <instancedMesh
        ref={spruceTrunkRef}
        args={[spruceArchetype.trunkGeo, barkMat, spruces.length]}
        castShadow
        receiveShadow
        frustumCulled
      />
      <instancedMesh
        ref={spruceLeafRef}
        args={[spruceArchetype.foliageGeo, spruceLeafMat, spruces.length]}
        castShadow={false}
        receiveShadow={false}
        frustumCulled
      />

      {/* Gnarled leafless Dark Forest snags */}
      <instancedMesh
        ref={snagRef}
        args={[snagGeo, barkMat, snags.length]}
        castShadow
        receiveShadow
        frustumCulled
      />

      {/* REAL photogrammetry Poly Haven mossy boulders (lighter LOD sub-meshes -> 2.2x fewer tris!) */}
      <InstancedGLTFScatter model="rockMoss1" transforms={rock1Transforms} pickMeshIndex={2} castShadow={false} receiveShadow />
      <InstancedGLTFScatter model="rockMoss2" transforms={rock2Transforms} pickMeshIndex={1} castShadow={false} receiveShadow />

      {/* Ultra-fast crossed-quad alpha meadow grass drifts blended seamlessly with terrain */}
      <instancedMesh
        ref={clumpRef}
        args={[clumpGeo, meadowGrassMat, meadowClumps.length]}
        receiveShadow
        frustumCulled
      />

      {/* REAL photogrammetry Poly Haven grass clumps (lightest clean sub-meshes!) */}
      <InstancedGLTFScatter model="grass1" transforms={grass1Transforms} pickMeshIndex={0} alphaTest={0.35} tintColor="#76ba42" />
      <InstancedGLTFScatter model="grass2" transforms={grass2Transforms} pickMeshIndex={0} alphaTest={0.35} tintColor="#62ab3e" />

      {/* REAL ferns, shrubs, nettles, bushes & wildflowers using lightest sub-mesh in each pack */}
      <InstancedGLTFScatter model="fern" transforms={fernTransforms} pickMeshIndex={2} alphaTest={0.35} tintColor="#4da35c" />
      <InstancedGLTFScatter model="shrub2" transforms={shrub2Transforms} pickMeshIndex={3} alphaTest={0.35} tintColor="#5db04e" />
      <InstancedGLTFScatter model="shrub3" transforms={shrub3Transforms} pickMeshIndex={2} alphaTest={0.35} tintColor="#4c9f52" />
      <InstancedGLTFScatter model="bush" transforms={bushTransforms} pickMeshIndex={4} alphaTest={0.35} tintColor="#62b548" />
      <InstancedGLTFScatter model="nettle" transforms={nettleTransforms} pickMeshIndex={3} alphaTest={0.35} tintColor="#4e9e56" />
      <InstancedGLTFScatter model="flower" transforms={flowerTransforms} pickMeshIndex={4} alphaTest={0.35} tintColor="#fff0a8" />
    </group>
  );
}
