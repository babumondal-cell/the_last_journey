import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { GLTFProp } from '../../systems/ModelAssets';
import { createSignTexture, createSoftGlowTexture, getTiledTextureSet } from '../../systems/TextureLibrary';
import { registerVirtualLight, unregisterVirtualLight } from '../rendering/ProximityLights';

export function LanternPost({
  position,
  rotationY = 0,
  height = 3.2,
  lightIntensity = 5.5,
  distance = 12,
  color = '#ffaa4e',
}: {
  position: [number, number, number];
  rotationY?: number;
  height?: number;
  lightIntensity?: number;
  distance?: number;
  color?: string;
}) {
  const offset = useMemo(() => (position[0] * 1.3 + position[2] * 0.7) % 10, [position]);

  useEffect(() => {
    const id = `lpost_${position[0].toFixed(1)}_${position[2].toFixed(1)}_${offset.toFixed(1)}`;
    registerVirtualLight({
      id,
      x: position[0] + Math.cos(rotationY) * 0.78,
      y: position[1] + height - 0.56,
      z: position[2] - Math.sin(rotationY) * 0.78,
      color,
      intensity: lightIntensity * 1.4,
      distance,
      flicker: true,
    });
    return () => unregisterVirtualLight(id);
  }, [position[0], position[1], position[2], rotationY, height, color, lightIntensity, distance, offset]);

  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {/* Timber post */}
      <mesh position={[0, height / 2, 0]} castShadow>
        <boxGeometry args={[0.16, height, 0.16]} />
        <meshStandardMaterial color="#3c2c20" roughness={0.92} />
      </mesh>
      {/* Cross arm */}
      <mesh position={[0.42, height - 0.18, 0]} castShadow>
        <boxGeometry args={[0.92, 0.12, 0.12]} />
        <meshStandardMaterial color="#32251a" roughness={0.9} />
      </mesh>
      {/* Iron bracket brace */}
      <mesh position={[0.25, height - 0.42, 0]} rotation={[0, 0, Math.PI / 4]}>
        <boxGeometry args={[0.62, 0.07, 0.07]} />
        <meshStandardMaterial color="#2b2a29" metalness={0.75} roughness={0.45} />
      </mesh>
      {/* Hanging iron lantern cage */}
      <group position={[0.78, height - 0.56, 0]}>
        <mesh position={[0, 0.22, 0]}>
          <cylinderGeometry args={[0.02, 0.02, 0.28, 6]} />
          <meshStandardMaterial color="#262524" metalness={0.8} roughness={0.4} />
        </mesh>
        <mesh>
          <cylinderGeometry args={[0.14, 0.12, 0.34, 6]} />
          <meshStandardMaterial
            color="#ffba63"
            emissive="#ff8d2e"
            emissiveIntensity={2.6}
            toneMapped={false}
          />
        </mesh>
        <mesh position={[0, 0.2, 0]}>
          <coneGeometry args={[0.22, 0.14, 6]} />
          <meshStandardMaterial color="#262422" metalness={0.8} roughness={0.42} />
        </mesh>
      </group>
    </group>
  );
}

export function SmokePlume({ position, scale = 1 }: { position: [number, number, number]; scale?: number }) {
  const ref = useRef<THREE.Group>(null);
  const tex = useMemo(() => createSoftGlowTexture('rgba(195,192,188,1)', 'rgba(170,168,164,0)'), []);

  useEffect(() => () => tex.dispose(), [tex]);

  useFrame((state) => {
    if (!ref.current) return;
    const t = state.clock.elapsedTime;
    ref.current.children.forEach((child, i) => {
      const cycle = ((t * 0.28 + i * 0.2) % 1);
      child.position.set(
        cycle * 1.8 * scale + Math.sin(t * 0.9 + i) * 0.18,
        cycle * 5.6 * scale,
        Math.cos(t * 0.7 + i) * 0.22
      );
      const s = (0.7 + cycle * 2.1) * scale;
      child.scale.set(s, s, 1);
      const mat = (child as THREE.Sprite).material as THREE.SpriteMaterial;
      mat.opacity = Math.sin(cycle * Math.PI) * 0.24;
    });
  });

  return (
    <group ref={ref} position={position}>
      {[0, 1, 2, 3, 4].map((i) => (
        <sprite key={i}>
          <spriteMaterial map={tex} transparent opacity={0.2} depthWrite={false} />
        </sprite>
      ))}
    </group>
  );
}

export function Campfire({ position }: { position: [number, number, number] }) {
  const flameRef = useRef<THREE.Group>(null);

  useEffect(() => {
    const id = `camp_${position[0].toFixed(1)}_${position[2].toFixed(1)}`;
    registerVirtualLight({
      id,
      x: position[0],
      y: position[1] + 0.9,
      z: position[2],
      color: '#ff9140',
      intensity: 14,
      distance: 18,
      flicker: true,
    });
    return () => unregisterVirtualLight(id);
  }, [position[0], position[1], position[2]]);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    if (flameRef.current) {
      flameRef.current.children.forEach((c, i) => {
        c.scale.y = 0.85 + Math.sin(t * (10 + i * 3) + i) * 0.28;
        c.rotation.y = t * (i % 2 === 0 ? 1.5 : -1.2);
      });
    }
  });

  return (
    <group position={position}>
      {/* Stone fire ring */}
      {Array.from({ length: 8 }).map((_, i) => {
        const a = (i / 8) * Math.PI * 2;
        return (
          <mesh key={i} position={[Math.cos(a) * 0.72, 0.14, Math.sin(a) * 0.72]} castShadow>
            <dodecahedronGeometry args={[0.24, 0]} />
            <meshStandardMaterial color="#5c5952" roughness={0.94} />
          </mesh>
        );
      })}
      {/* Crossed charred logs */}
      {[0, 1.05, 2.1].map((rot, i) => (
        <mesh key={i} position={[0, 0.16, 0]} rotation={[0.22, rot, Math.PI / 2]}>
          <cylinderGeometry args={[0.08, 0.1, 1.15, 6]} />
          <meshStandardMaterial color="#2a2018" roughness={0.96} />
        </mesh>
      ))}
      {/* Glowing ember bed */}
      <mesh position={[0, 0.08, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.52, 12]} />
        <meshStandardMaterial color="#3c1b0c" emissive="#ff521a" emissiveIntensity={1.6} />
      </mesh>
      {/* Flame tongues */}
      <group ref={flameRef} position={[0, 0.32, 0]}>
        <mesh>
          <coneGeometry args={[0.24, 0.82, 6]} />
          <meshStandardMaterial color="#ff9d2e" emissive="#ff7218" emissiveIntensity={2.8} toneMapped={false} transparent opacity={0.9} />
        </mesh>
        <mesh position={[0.12, -0.05, 0.08]}>
          <coneGeometry args={[0.15, 0.56, 5]} />
          <meshStandardMaterial color="#ffe07a" emissive="#ffaa2c" emissiveIntensity={3.1} toneMapped={false} transparent opacity={0.85} />
        </mesh>
      </group>
      <SmokePlume position={[0, 1.0, 0]} scale={0.75} />
    </group>
  );
}

interface CottageProps {
  position: [number, number, number];
  rotationY?: number;
  width?: number;
  depth?: number;
  height?: number;
  variant: 'thatch' | 'stone' | 'tavern' | 'barn';
  plasterColor?: string;
  hasSmoke?: boolean;
  hasSign?: boolean;
}

export function MedievalCottage({
  position,
  rotationY = 0,
  width = 7.4,
  depth = 5.6,
  height = 3.8,
  variant,
  plasterColor = '#c5b89e',
  hasSmoke = true,
  hasSign = false,
}: CottageProps) {
  const stoneTex = useMemo(() => getTiledTextureSet('mossy_stone', 2.2, 1.4), []);
  const plasterTex = useMemo(() => getTiledTextureSet('plaster', 2.0, 1.4), []);
  const oakTex = useMemo(() => getTiledTextureSet('oak_planks', 2.0, 2.0), []);
  const thatchTex = useMemo(() => getTiledTextureSet('thatch_roof', 3.0, 2.0), []);
  const slateTex = useMemo(() => getTiledTextureSet('slate_roof', 3.0, 2.0), []);
  const signTex = useMemo(
    () => (hasSign ? createSignTexture('Gilded Trout', 'Hearth & Ale') : null),
    [hasSign]
  );

  useEffect(() => () => signTex?.dispose(), [signTex]);

  const roofTex = variant === 'stone' ? slateTex : thatchTex;
  const roofH = variant === 'tavern' ? 4.3 : variant === 'thatch' ? 3.5 : 2.9;
  const overhang = 0.65;

  // Build authentic pitched triangular gable geometry
  const gableGeo = useMemo(() => {
    const shape = new THREE.Shape();
    const hw = width / 2;
    shape.moveTo(-hw, 0);
    shape.lineTo(hw, 0);
    shape.lineTo(0, roofH - 0.15);
    shape.closePath();
    const g = new THREE.ExtrudeGeometry(shape, { depth: depth - 0.16, bevelEnabled: false });
    g.translate(0, 0, -(depth - 0.16) / 2);
    g.computeVertexNormals();
    return g;
  }, [width, depth, roofH]);

  useEffect(() => () => gableGeo.dispose(), [gableGeo]);

  const slopeLen = Math.hypot(width / 2 + overhang, roofH);
  const slopeAngle = Math.atan2(roofH, width / 2 + overhang);
  const wallMatProps =
    variant === 'stone'
      ? { map: stoneTex.map, normalMap: stoneTex.normalMap, roughnessMap: stoneTex.armMap, color: '#a5a198' }
      : variant === 'barn'
      ? { map: oakTex.map, normalMap: oakTex.normalMap, roughnessMap: oakTex.armMap, color: '#7a634b' }
      : { map: plasterTex.map, normalMap: plasterTex.normalMap, roughnessMap: plasterTex.armMap, color: plasterColor };

  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {/* Grounded stone plinth foundation extending down into slope so houses never float */}
      <mesh position={[0, -0.35, 0]} castShadow receiveShadow>
        <boxGeometry args={[width + 0.35, 1.9, depth + 0.35]} />
        <meshStandardMaterial
          map={stoneTex.map}
          normalMap={stoneTex.normalMap}
          roughnessMap={stoneTex.armMap}
          roughness={0.95}
          color="#8f8d82"
        />
      </mesh>

      {/* Main timber/plaster/stone body */}
      <mesh position={[0, height / 2 + 0.5, 0]} castShadow receiveShadow>
        <boxGeometry args={[width, height, depth]} />
        <meshStandardMaterial {...wallMatProps} roughness={0.94} />
      </mesh>

      {/* Half-timber structural corner posts and cross-braces */}
      {variant !== 'stone' && (
        <group>
          {[-width / 2, 0, width / 2].map((bx, i) =>
            [-depth / 2, depth / 2].map((bz, j) => (
              <mesh key={`post-${i}-${j}`} position={[bx, height / 2 + 0.5, bz]} castShadow>
                <boxGeometry args={[0.24, height + 0.1, 0.24]} />
                <meshStandardMaterial color="#3c2b1e" roughness={0.92} />
              </mesh>
            ))
          )}
          {/* Horizontal mid beam & eaves beam */}
          {[height * 0.52 + 0.5, height + 0.45].map((by, i) => (
            <group key={`beam-${i}`}>
              <mesh position={[0, by, depth / 2 + 0.04]}>
                <boxGeometry args={[width + 0.15, 0.22, 0.18]} />
                <meshStandardMaterial color="#3c2b1e" roughness={0.92} />
              </mesh>
              <mesh position={[0, by, -depth / 2 - 0.04]}>
                <boxGeometry args={[width + 0.15, 0.22, 0.18]} />
                <meshStandardMaterial color="#3c2b1e" roughness={0.92} />
              </mesh>
            </group>
          ))}
        </group>
      )}

      {/* Extruded front/back gable ends */}
      <mesh geometry={gableGeo} position={[0, height + 0.45, 0]} castShadow receiveShadow>
        <meshStandardMaterial {...wallMatProps} roughness={0.95} />
      </mesh>

      {/* Steep overhanging medieval roof slabs */}
      {[-1, 1].map((side) => (
        <mesh
          key={side}
          position={[side * ((width / 2 + overhang) * 0.5), height + 0.42 + roofH * 0.5 - 0.05, 0]}
          rotation={[0, 0, -side * slopeAngle]}
          castShadow
          receiveShadow
        >
          <boxGeometry args={[slopeLen, 0.34, depth + overhang * 2]} />
          <meshStandardMaterial
            map={roofTex.map}
            normalMap={roofTex.normalMap}
            normalScale={new THREE.Vector2(1.3, 1.3)}
            roughnessMap={roofTex.armMap}
            roughness={0.96}
            color={variant === 'stone' ? '#6d7572' : '#96825c'}
          />
        </mesh>
      ))}

      {/* Ridge timber beam with crossed medieval gable finials */}
      <mesh position={[0, height + 0.4 + roofH, 0]}>
        <boxGeometry args={[0.26, 0.26, depth + overhang * 2 + 0.3]} />
        <meshStandardMaterial color="#39281a" roughness={0.94} />
      </mesh>
      {variant === 'tavern' &&
        [-1, 1].map((zDir) => (
          <group key={zDir} position={[0, height + 0.3 + roofH, zDir * (depth / 2 + overhang)]}>
            <mesh rotation={[0, 0, 0.52]} position={[-0.25, 0.32, 0]}>
              <boxGeometry args={[0.14, 1.5, 0.14]} />
              <meshStandardMaterial color="#342317" roughness={0.92} />
            </mesh>
            <mesh rotation={[0, 0, -0.52]} position={[0.25, 0.32, 0]}>
              <boxGeometry args={[0.14, 1.5, 0.14]} />
              <meshStandardMaterial color="#342317" roughness={0.92} />
            </mesh>
          </group>
        ))}

      {/* Mossy stone chimney + curling smoke */}
      <group position={[width * 0.28, height + roofH * 0.65, -depth * 0.18]}>
        <mesh castShadow receiveShadow>
          <boxGeometry args={[0.92, 2.8, 0.92]} />
          <meshStandardMaterial map={stoneTex.map} normalMap={stoneTex.normalMap} roughness={0.95} color="#7c796e" />
        </mesh>
        {hasSmoke && <SmokePlume position={[0, 1.55, 0]} scale={0.85} />}
      </group>

      {/* Front door with timber awning */}
      <group position={[0, 1.5, depth / 2 + 0.08]}>
        <mesh castShadow>
          <boxGeometry args={[1.38, 2.18, 0.16]} />
          <meshStandardMaterial map={oakTex.map} roughness={0.92} color="#4e3826" />
        </mesh>
        <mesh position={[0, 1.24, 0.38]} rotation={[0.35, 0, 0]} castShadow>
          <boxGeometry args={[2.0, 0.12, 0.95]} />
          <meshStandardMaterial color="#3b2b1d" roughness={0.94} />
        </mesh>
        {/* Warm door iron ring */}
        <mesh position={[0.42, -0.05, 0.1]}>
          <torusGeometry args={[0.08, 0.02, 6, 12]} />
          <meshStandardMaterial color="#2c2824" metalness={0.85} roughness={0.35} />
        </mesh>
      </group>

      {/* Warm glowing diamond-leaded cottage windows */}
      {[-width * 0.28, width * 0.28].map((wx, i) => (
        <group key={`win-${i}`} position={[wx, 2.15, depth / 2 + 0.06]}>
          <mesh>
            <boxGeometry args={[1.05, 1.12, 0.1]} />
            <meshStandardMaterial color="#332418" roughness={0.9} />
          </mesh>
          <mesh position={[0, 0, 0.055]}>
            <planeGeometry args={[0.84, 0.9]} />
            <meshStandardMaterial
              color="#ffd696"
              emissive="#ff9f45"
              emissiveIntensity={1.65}
              toneMapped={false}
            />
          </mesh>
          {/* Mullion cross */}
          <mesh position={[0, 0, 0.07]}>
            <boxGeometry args={[0.07, 0.92, 0.04]} />
            <meshStandardMaterial color="#2c2017" />
          </mesh>
          <mesh position={[0, 0, 0.07]}>
            <boxGeometry args={[0.86, 0.07, 0.04]} />
            <meshStandardMaterial color="#2c2017" />
          </mesh>
        </group>
      ))}

      {/* Upper gable window */}
      <group position={[0, height + 1.55, depth / 2 + 0.02]}>
        <mesh>
          <boxGeometry args={[0.88, 0.96, 0.12]} />
          <meshStandardMaterial color="#332418" roughness={0.9} />
        </mesh>
        <mesh position={[0, 0, 0.07]}>
          <planeGeometry args={[0.66, 0.76]} />
          <meshStandardMaterial color="#ffca80" emissive="#e88a32" emissiveIntensity={1.25} toneMapped={false} />
        </mesh>
      </group>

      {/* Hanging tavern sign matching ravenbrook-street.jpg */}
      {hasSign && signTex && (
        <group position={[width * 0.36, 3.35, depth / 2 + 0.95]}>
          <mesh position={[0, 0.38, -0.45]}>
            <boxGeometry args={[0.1, 0.1, 1.1]} />
            <meshStandardMaterial color="#262422" metalness={0.8} roughness={0.45} />
          </mesh>
          <mesh castShadow>
            <boxGeometry args={[1.4, 0.74, 0.08]} />
            <meshStandardMaterial map={signTex} roughness={0.82} />
          </mesh>
        </group>
      )}
    </group>
  );
}

export function VillageWell({ position }: { position: [number, number, number] }) {
  const stoneTex = useMemo(() => getTiledTextureSet('mossy_stone', 2, 1), []);
  const roofTex = useMemo(() => getTiledTextureSet('thatch_roof', 1.8, 1.2), []);
  return (
    <group position={position}>
      {/* Stone well base cylinder */}
      <mesh position={[0, 0.6, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[1.48, 1.62, 1.25, 16]} />
        <meshStandardMaterial
          map={stoneTex.map}
          normalMap={stoneTex.normalMap}
          roughnessMap={stoneTex.armMap}
          roughness={0.94}
          color="#969285"
        />
      </mesh>
      {/* Dark reflective water inside well */}
      <mesh position={[0, 1.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[1.08, 16]} />
        <meshStandardMaterial color="#183238" roughness={0.14} metalness={0.35} />
      </mesh>
      {/* Rim */}
      <mesh position={[0, 1.24, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[1.28, 0.22, 8, 18]} />
        <meshStandardMaterial map={stoneTex.map} roughness={0.92} color="#8f8b7e" />
      </mesh>
      {/* Timber upright posts */}
      {[-1.25, 1.25].map((px, i) => (
        <mesh key={i} position={[px, 2.25, 0]} castShadow>
          <boxGeometry args={[0.18, 2.4, 0.18]} />
          <meshStandardMaterial color="#423121" roughness={0.92} />
        </mesh>
      ))}
      {/* Windlass crank & rope */}
      <mesh position={[0, 2.45, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.09, 0.09, 2.55, 8]} />
        <meshStandardMaterial color="#58422b" roughness={0.9} />
      </mesh>
      <mesh position={[0, 1.85, 0]}>
        <cylinderGeometry args={[0.025, 0.025, 1.1, 6]} />
        <meshStandardMaterial color="#99825a" roughness={0.95} />
      </mesh>
      {/* Pitched shingle hood */}
      <mesh position={[0, 3.65, 0]} rotation={[0, Math.PI / 4, 0]} castShadow>
        <coneGeometry args={[2.15, 1.45, 4]} />
        <meshStandardMaterial map={roofTex.map} normalMap={roofTex.normalMap} roughness={0.96} color="#8c7a57" />
      </mesh>
    </group>
  );
}

export function MarketStall({
  position,
  rotationY = 0,
  clothColor = '#7d4a36',
}: {
  position: [number, number, number];
  rotationY?: number;
  clothColor?: string;
}) {
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {/* Wooden counter */}
      <mesh position={[0, 0.52, 0]} castShadow receiveShadow>
        <boxGeometry args={[3.4, 1.04, 1.35]} />
        <meshStandardMaterial color="#5a432d" roughness={0.94} />
      </mesh>
      {/* Four poles */}
      {[-1.55, 1.55].map((px) =>
        [-0.58, 0.58].map((pz) => (
          <mesh key={`${px}-${pz}`} position={[px, 1.45, pz]} castShadow>
            <boxGeometry args={[0.12, 2.9, 0.12]} />
            <meshStandardMaterial color="#423020" roughness={0.92} />
          </mesh>
        ))
      )}
      {/* Sloped canvas awning */}
      <mesh position={[0, 2.8, 0]} rotation={[0.18, 0, 0]} castShadow>
        <boxGeometry args={[3.8, 0.08, 2.15]} />
        <meshStandardMaterial color={clothColor} roughness={0.96} />
      </mesh>
      {/* Real Poly Haven CC0 crates & barrels beside stall */}
      <GLTFProp model="barrel" position={[-2.1, 0, 0.2]} scale={0.92} />
      <GLTFProp model="crate" position={[2.0, 0, -0.15]} rotation={[0, 0.35, 0]} scale={0.78} />
    </group>
  );
}

export function WoodenCart({ position, rotationY = 0 }: { position: [number, number, number]; rotationY?: number }) {
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <mesh position={[0, 0.72, 0]} castShadow receiveShadow>
        <boxGeometry args={[2.1, 0.52, 3.2]} />
        <meshStandardMaterial color="#59422b" roughness={0.94} />
      </mesh>
      {[-1.12, 1.12].map((wx, i) => (
        <mesh key={i} position={[wx, 0.58, 0]} rotation={[0, Math.PI / 2, 0]} castShadow>
          <torusGeometry args={[0.56, 0.08, 6, 14]} />
          <meshStandardMaterial color="#3c2b1d" roughness={0.92} />
        </mesh>
      ))}
      {/* Pull shafts */}
      {[-0.65, 0.65].map((sx, i) => (
        <mesh key={i} position={[sx, 0.58, 2.4]} rotation={[0.14, 0, 0]} castShadow>
          <boxGeometry args={[0.11, 0.11, 1.85]} />
          <meshStandardMaterial color="#463321" roughness={0.94} />
        </mesh>
      ))}
      <GLTFProp model="barrel" position={[-0.35, 0.98, -0.55]} scale={0.72} />
      <GLTFProp model="crate" position={[0.42, 0.98, 0.55]} rotation={[0, 0.4, 0]} scale={0.62} />
    </group>
  );
}

export function WoodenFenceRow({
  start,
  end,
  getHeight,
  broken = false,
}: {
  start: [number, number];
  end: [number, number];
  getHeight: (x: number, z: number) => number;
  broken?: boolean;
}) {
  const len = Math.hypot(end[0] - start[0], end[1] - start[1]);
  const count = Math.max(2, Math.round(len / 2.3));
  const angle = Math.atan2(end[0] - start[0], end[1] - start[1]);
  return (
    <group>
      {Array.from({ length: count }).map((_, i) => {
        const t = i / (count - 1);
        const x = start[0] + (end[0] - start[0]) * t;
        const z = start[1] + (end[1] - start[1]) * t;
        const y = getHeight(x, z);
        const tilt = broken ? Math.sin(i * 2.1) * 0.14 : 0;
        return (
          <group key={i} position={[x, y, z]} rotation={[0, angle, tilt]}>
            <mesh position={[0, 0.58, 0]} castShadow>
              <boxGeometry args={[0.13, 1.18, 0.13]} />
              <meshStandardMaterial color="#4c3c2a" roughness={0.95} />
            </mesh>
            {i < count - 1 && !(broken && i % 3 === 1) && (
              <>
                <mesh position={[0, 0.85, len / (count - 1) / 2]}>
                  <boxGeometry args={[0.07, 0.1, len / (count - 1)]} />
                  <meshStandardMaterial color="#5c4933" roughness={0.95} />
                </mesh>
                <mesh position={[0, 0.45, len / (count - 1) / 2]}>
                  <boxGeometry args={[0.07, 0.1, len / (count - 1)]} />
                  <meshStandardMaterial color="#53412e" roughness={0.95} />
                </mesh>
              </>
            )}
          </group>
        );
      })}
    </group>
  );
}
