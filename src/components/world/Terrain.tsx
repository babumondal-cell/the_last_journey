import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import {
  WORLD_SIZE,
  WATER_LEVEL,
  fbm,
  getRiverCenterZ,
  getRoadFactor,
  getTerrainHeight,
  getTerrainSlope,
  getVillageCobbleFactor,
} from '../../data/worldLayout';
import { getTiledTextureSet } from '../../systems/TextureLibrary';

// Multi-texture PBR Splat Terrain:
// Seamlessly blends grass_ground, brown_mud (irregular dirt road), forest_floor, mossy rock cliffs,
// and alpine snow caps directly in #include <map_fragment>, preserving ALL Three.js shadows,
// normal maps, HDRI environment reflections, fog, and ACES Filmic tone mapping.
export function Terrain() {
  const { geometry, cobbleGeo } = useMemo(() => {
    const segs = 192;
    const geo = new THREE.PlaneGeometry(WORLD_SIZE, WORLD_SIZE, segs, segs);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.attributes.position as THREE.BufferAttribute;
    const splat = new Float32Array(pos.count * 4); // r=mud/road, g=forestFloor, b=rock, a=snow
    const uv2 = new Float32Array(pos.count * 2);

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const y = getTerrainHeight(x, z);
      pos.setY(i, y);

      uv2[i * 2] = (x / WORLD_SIZE + 0.5) * 32;
      uv2[i * 2 + 1] = (z / WORLD_SIZE + 0.5) * 32;

      const slope = getTerrainSlope(x, z);
      const nEdge = fbm(x * 0.22 + 5.1, z * 0.22 - 2.3, 3) * 0.28;
      const rfRaw = getRoadFactor(x, z);
      const riverDist = Math.abs(z - getRiverCenterZ(x));

      // Irregular weathered road edges blending naturally into grass
      const wMud = Math.max(
        THREE.MathUtils.clamp((rfRaw + nEdge * 0.65 - 0.14) / 0.52, 0, 1),
        THREE.MathUtils.clamp(1 - (y - (WATER_LEVEL - 0.55)) / 1.35, 0, 0.92),
        riverDist < 7.2 ? THREE.MathUtils.clamp((1 - riverDist / 7.2) * 0.72, 0, 0.72) : 0
      );

      // Leaf-strewn damp Dark Forest floor
      const wForest = THREE.MathUtils.clamp((-24 - z + nEdge * 14) / 22, 0, 0.94);

      // Exposed cliff rock on slopes and high mountain walls
      const wRock = Math.max(
        THREE.MathUtils.clamp((slope - 0.38 + nEdge * 0.12) / 0.42, 0, 1),
        THREE.MathUtils.clamp((y - 13.5 + nEdge * 5.0) / 11, 0, 0.85),
        THREE.MathUtils.clamp((1 - Math.hypot(x, z + 90) / 19) * 0.72, 0, 0.72)
      );

      // High alpine snow caps
      const wSnow =
        y > 24
          ? THREE.MathUtils.clamp((y - 24 + nEdge * 4.5) / 12, 0, 0.92) *
            THREE.MathUtils.clamp(1.22 - slope * 0.6, 0.15, 1)
          : 0;

      splat[i * 4] = wMud;
      splat[i * 4 + 1] = wForest;
      splat[i * 4 + 2] = wRock;
      splat[i * 4 + 3] = wSnow;
    }

    geo.setAttribute('aSplat', new THREE.BufferAttribute(splat, 4));
    geo.setAttribute('uv2', new THREE.BufferAttribute(uv2, 2));
    geo.computeVertexNormals();

    // Feathered Ravenbrook mossy cobblestone village plaza hugging the terrain
    const sq = new THREE.CircleGeometry(11.6, 48);
    sq.rotateX(-Math.PI / 2);
    const sp = sq.attributes.position as THREE.BufferAttribute;
    const sc = new Float32Array(sp.count * 4);
    for (let i = 0; i < sp.count; i++) {
      const lx = sp.getX(i);
      const lz = sp.getZ(i) + 6;
      sp.setZ(i, lz);
      const dist = Math.hypot(lx, lz - 6);
      const wobble = fbm(lx * 0.35, lz * 0.35, 2) * 1.4;
      const alpha = THREE.MathUtils.clamp(1 - (dist + wobble - 6.6) / 4.2, 0, 1);
      sp.setY(i, getTerrainHeight(lx, lz) + (alpha > 0.04 ? 0.032 : -0.15));
      sc[i * 4] = 0.88;
      sc[i * 4 + 1] = 0.84;
      sc[i * 4 + 2] = 0.78;
      sc[i * 4 + 3] = alpha;
    }
    sq.setAttribute('color', new THREE.BufferAttribute(sc, 4));
    sq.computeVertexNormals();

    return { geometry: geo, cobbleGeo: sq };
  }, []);

  const grassTex = useMemo(() => getTiledTextureSet('grass_ground', 36, 36), []);
  const mudTex = useMemo(() => getTiledTextureSet('brown_mud', 1, 1), []);
  const forestTex = useMemo(() => getTiledTextureSet('forest_floor', 1, 1), []);
  const rockTex = useMemo(() => getTiledTextureSet('rock', 1, 1), []);
  const cobbleTex = useMemo(() => getTiledTextureSet('mossy_cobble', 7.5, 7.5), []);

  const splatMaterial = useMemo(() => {
    const mat = new THREE.MeshStandardMaterial({
      map: grassTex.map,
      normalMap: grassTex.normalMap,
      normalScale: new THREE.Vector2(1.15, 1.15),
      roughnessMap: grassTex.armMap,
      aoMap: grassTex.armMap,
      aoMapIntensity: 0.65,
      roughness: 0.96,
      metalness: 0.02,
      envMapIntensity: 0.42,
    });

    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uMudMap = { value: mudTex.map };
      shader.uniforms.uForestMap = { value: forestTex.map };
      shader.uniforms.uRockMap = { value: rockTex.map };

      shader.vertexShader =
        `attribute vec4 aSplat;
         varying vec4 vSplat;
         varying vec3 vTerrainWorldPos;\n` +
        shader.vertexShader.replace(
          '#include <worldpos_vertex>',
          `#include <worldpos_vertex>
           vSplat = aSplat;
           vTerrainWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`
        );

      shader.fragmentShader =
        `uniform sampler2D uMudMap;
         uniform sampler2D uForestMap;
         uniform sampler2D uRockMap;
         varying vec4 vSplat;
         varying vec3 vTerrainWorldPos;\n` +
        shader.fragmentShader.replace(
          '#include <map_fragment>',
          `vec2 tUvGrass = vTerrainWorldPos.xz * 0.14;
           vec2 tUvDetail = vTerrainWorldPos.xz * 0.24;
           vec2 tUvMacro = vTerrainWorldPos.xz * 0.028;

           vec4 grassA = texture2D(map, tUvGrass);
           vec4 grassB = texture2D(map, tUvMacro * 2.1 + vec2(0.37, 0.71));
           vec3 grassCol = mix(grassA.rgb, grassB.rgb, 0.35) * vec3(0.84, 0.88, 0.68);

           vec3 mudCol = texture2D(uMudMap, tUvDetail).rgb * vec3(0.88, 0.79, 0.68);
           vec3 forestCol = texture2D(uForestMap, tUvDetail * 0.92).rgb * vec3(0.76, 0.82, 0.66);
           vec3 rockCol = texture2D(uRockMap, vTerrainWorldPos.xz * 0.095 + vTerrainWorldPos.y * 0.06).rgb * vec3(0.84, 0.82, 0.78);
           vec3 snowCol = vec3(0.80, 0.84, 0.88);

           vec3 finalCol = grassCol;
           finalCol = mix(finalCol, forestCol, clamp(vSplat.g, 0.0, 1.0));
           finalCol = mix(finalCol, mudCol, clamp(vSplat.r, 0.0, 1.0));
           finalCol = mix(finalCol, rockCol, clamp(vSplat.b, 0.0, 1.0));
           finalCol = mix(finalCol, snowCol, clamp(vSplat.a, 0.0, 1.0));

           // Subtle macro breakup eliminates repeating tile patterns completely
           float macro = 0.86 + 0.24 * sin(vTerrainWorldPos.x * 0.055) * cos(vTerrainWorldPos.z * 0.048);
           diffuseColor.rgb *= finalCol * macro;`
        );
    };
    mat.customProgramCacheKey = () => 'tlj-pbr-splat-terrain-v1';
    return mat;
  }, [grassTex, mudTex, forestTex, rockTex]);

  useEffect(() => {
    return () => {
      geometry.dispose();
      cobbleGeo.dispose();
      splatMaterial.dispose();
    };
  }, [geometry, cobbleGeo, splatMaterial]);

  return (
    <group name="terrain-pbr-splat">
      <mesh geometry={geometry} material={splatMaterial} receiveShadow />

      {/* Feathered Ravenbrook mossy cobblestone square */}
      <mesh geometry={cobbleGeo} receiveShadow>
        <meshStandardMaterial
          map={cobbleTex.map}
          normalMap={cobbleTex.normalMap}
          normalScale={new THREE.Vector2(1.25, 1.25)}
          roughnessMap={cobbleTex.armMap}
          roughness={0.92}
          metalness={0.04}
          color="#a8a092"
          transparent
          opacity={0.9}
          depthWrite={false}
          polygonOffset
          polygonOffsetFactor={-1}
        />
      </mesh>
    </group>
  );
}
