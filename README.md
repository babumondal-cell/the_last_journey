# THE LAST JOURNEY

A cinematic third-person medieval fantasy adventure built with **React 19**, **TypeScript**, **Vite**, **Three.js**, **React Three Fiber**, **Drei**, **@react-three/rapier**, **@react-three/postprocessing**, **Zustand**, **GSAP**, and **Howler.js**.

---

## Development Commands

```bash
npm install
npm run dev      # Vite dev server on http://localhost:5173
npm run build    # Type-check + production bundle
npm run preview  # Serve dist/ on http://localhost:4173
```

---

## Controls (Desktop & Mobile)

| Action | Desktop | Mobile / Touch |
|---|---|---|
| Move / Swim | `WASD` or Arrow Keys | Bottom-left virtual analog joystick (8-direction + diagonal) |
| Run | Hold `Shift` | Tap `Run` toggle button |
| Jump / Swim Up / Climb Out | `Space` | `Jump` button (switches to `Up` / `Climb` in water) |
| Dive Underwater | `Ctrl` | `Dive` button (appears in deep water) |
| Orbit Camera | Click & Drag mouse | Drag right side of screen |
| Adjust Camera Distance | Mouse Scroll Wheel | Settings → Camera Distance |
| Interact (NPC, Door, Chest, Campfire, Letter, Rune) | `E` | Glowing contextual `Interact` button |
| Traveller's Satchel & Portrait | `I` | Top-right Backpack button |
| Open Father's Letter | `L` | Top-right Parchment button |
| Valley Map & Fast Travel | `M` | Top-right Map button |
| Background Art Gallery (All 11 Backdrops) | `G` | Top-right Gallery button |
| Quick Save / Load | `F5` / Satchel or Settings | Satchel or Settings (`Save` / `Load`, versioned `localStorage`) |
| Settings & Pause | `Esc` | Top-right Settings button |

> **Note on Saves:** Saves use versioned browser `localStorage` (`saveVersion: 2`) and persist reliably across page reloads on the same browser/device. Cross-device cloud sync is not implemented (no backend account server).

## Adaptive Graphics & Device Profiles

- **Automatic detection** (`src/utils/deviceCapabilities.ts`): inspects CPU core count, `deviceMemory`, coarse pointer / touch capability, screen dimensions, and WebGL renderer hints (not solely user-agent strings) to recommend `LOW`, `MEDIUM`, or `HIGH`.
- **Auto-adjust on low FPS**: optional watchdog in `PlayerController.tsx` steps down quality (`HIGH → MEDIUM → LOW`) only after sustained low frame rate (`< 18 FPS` for ~10s) to avoid thrashing.
- **Manual override**: players can choose `LOW`, `MEDIUM`, or `HIGH` plus Render Scale, Exposure, Touch Controls (`Auto / On / Off`), and Touch Camera Sensitivity inside Settings.

---

## Five Connected Locations + Interiors

1. **Mountain Road** — Winding golden-hour dirt pass, alpine peaks, wooden signpost, roadside lantern, mossy boulders, and the **Stone Arch Crossing** over the animated river & waterfall.
2. **Ravenbrook Village** — Cobbled central square with mossy stone water well, distinct half-timbered thatched cottages, stone blacksmith cottage, church bell tower, rotating windmill, market stalls, wooden carts, grazing sheep, notice board, NPCs (**Elder Rowan**, **Garrick**), and the enterable **Gilded Trout Inn** interior (with **Mara**, roaring hearth, chandeliers, and backlit leaded windows).
3. **The Mercer Homestead (Family House)** — Abandoned two-storey weathered wooden house on the eastern knoll with mossy roof, broken fence, garden, and enterable candlelit interior featuring fireplace, steaming stone basin, oil paintings, dining furniture, and a **sliding bookshelf revealing the Hidden Study Room** with Thomas Mercer's ledger.
4. **Dark Forest** — Dense multi-species instanced trees (pines, oaks, gnarled dead snags), uneven mossy terrain, fallen logs, ferns, glowing abandoned campsite, guide lanterns, and the creeping-mist **Forest Ruin Archway**.
5. **Ancient Ruins** — Flagstone sanctuary, shattered columns, glowing orange runic standing stone, interactive **3-Rune Pillar Puzzle** (`Dawn ᛟ` → `Ash ᚦ` → `Hearth ᚱ`), rising sealed vault gate, flickering torches, and the **Lantern of Dawn** altar.

---

## Rendering Architecture

- `src/GameWorld.tsx` — Scene composition root (R3F `<Canvas>`, Rapier `<Physics>`, ACES Filmic tone mapping, sRGB output, PCF soft shadows).
- `src/components/rendering/`
  - `LightingSystem.tsx` — Smoothly interpolating presets (`MORNING`, `AFTERNOON`, `SUNSET`, `NIGHT`, `FOREST`, `RUINS`), tuned directional shadows (1024/2048/4096), HemisphereLight, cool counter-fill, local 1K HDRI `<Environment>`, atmospheric gradient sky dome, and fog.
  - `PostProcessing.tsx` — Selective bloom (luminance threshold 0.95), subtle vignette, and ACES Filmic tone mapping (bypassed on `LOW`).
  - `AtmosphericEffects.tsx` — Floating dust motes, falling leaves, optional rain streaks, and feathered panoramic **horizon backdrop vistas** using the project-supplied paintings.
- `src/components/world/`
  - `Terrain.tsx` — Deterministic 168×168 displaced heightfield with vertex-color biomes, PBR grass/mud/cobble layers, rocky slopes, and snow-capped alpine peaks.
  - `WaterSystem.tsx` — Custom GLSL flowing river shader with bank foam & sun glints + animated waterfall & mist.
  - `VegetationSystem.tsx` — `InstancedMesh` multi-species pines/oaks/snags/boulders/logs/grass/wildflowers + Poly Haven CC0 GLTF ferns & bushes.
- `src/components/locations/` — Modular medieval buildings, bridge, village, interiors, forest, and ruins.
- `src/components/character/` — Articulated medieval humanoid rig + responsive third-person controller with GSAP intro sweep, smooth rotation, jump/land states, and ground-clamped shoulder camera.
- `src/systems/` — `AudioManager.ts` (Howler.js spatial ambience + SFX), `TextureLibrary.ts` (cached PBR loader + color-space setup), `ModelAssets.tsx` (GLTF preload/clone hooks).
- `src/store/useGameStore.ts` — Low-frequency game state only (per-frame data lives in `src/utils/playerState.ts`).

---

## Graphics Presets

- **LOW**: 1024 shadow map, 55% vegetation density, 850 grass tufts, 0.8× render scale, post-processing disabled.
- **MEDIUM**: 2048 shadow map, 82% vegetation density, 1650 grass tufts, 1.0× render scale, selective bloom & vignette.
- **HIGH**: 4096 shadow map, 100% vegetation density, 2400 grass tufts, longer fog draw distance, 4× MSAA post-processing.

---

## Asset Sources & Licenses

All runtime assets are stored locally under `public/assets/` and indexed in [`public/assets/manifest.json`](public/assets/manifest.json).

- **HDRIs (`public/assets/hdris/`)** — Poly Haven, **CC0 1.0**: `alps_field`, `autumn_field_puresky`, `belfast_sunset_puresky`.
- **PBR Texture Sets (`public/assets/textures/`, 1K Albedo + OpenGL Normal + packed ARM)** — Poly Haven, **CC0 1.0**: `aerial_grass_rock`, `brown_mud_02`, `leaves_forest_ground`, `mossy_cobblestone`, `mossy_stone_wall`, `old_stone_wall_02`, `oak_wood_planks`, `wood_planks_grey`, `thatch_roof_angled`, `roof_slates_02`, `bark_brown_02`, `clay_plaster`, `rock_boulder_cracked`.
- **GLTF Models (`public/assets/props/`, `public/assets/vegetation/`)** — Poly Haven, **CC0 1.0**: `wine_barrel_01`, `wooden_crate_02`, `wooden_lantern_01`, `lantern_chandelier_01`, `dining_table`, `dining_chair_02`, `wooden_bookshelf_worn`, `book_encyclopedia_set_01`, `fern_02`, `wild_rooibos_bush`.
- **Audio (`public/assets/audio/`)** — Original procedural stereo/mono synthesis generated via Python DSP and encoded to MP3 via `ffmpeg`.
- **Background Art (`public/assets/backgrounds/`)** — All 11 project-supplied scenic background artworks, featured in the animated Title Screen carousel, the Background Art Gallery (`G`), Document & Dialogue backdrops, Fast-Travel Map, and distant feathered horizon vistas.
