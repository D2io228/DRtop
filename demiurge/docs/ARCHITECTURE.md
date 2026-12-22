# DEMIURGE — Architecture

How sections 2–3 of [DESIGN.md](DESIGN.md) are realized. DESIGN.md says *what*; this file says *where and how*.
Status marks: **[built]** exists now, **[1.x]** arrives with that Phase 1 step, **[P2]**… with that phase.

## 1. Big picture

```
 keyboard / pointer ─► Input ─► Commands ◄─ React panels (clicks)
                                   │
            ┌──────────────────────┴───────────── Game ───────────────────────────────┐
            │  Loop ─► command queue ─► Scheduler ─► systems ─► EventBus              │
            │                              │  read/write                │ toasts,       │
            │                              ▼                            ▼ Chronicle     │
            │                      World layers + pools          counters, history     │
            │                              │ read only                                  │
            │                              ▼                                            │
            │  Renderer ─► layers ─► one canvas            Store ─► React (≈5 Hz)      │
            └──────────────────────────────────────────────────────────────────────────┘
```

Three rules keep this extensible:

1. **Data flows one way.** Systems write the world; the renderer and the interface only read it.
2. **React never sees the simulation**, only the `UiSnapshot`. The simulation never sees React.
3. **Everything pluggable has one contract**: `System`, `RenderLayer`, `PowerDef`, `InspectorModel`, `ConsoleCommand`.
   A later phase adds implementations and registers them in `Game`; it does not edit the core.

## 2. Module map

```
src/main.tsx            React root (StrictMode)
src/engine/             no React, no drawing
  Game                  [built] owns everything, wires callbacks, publishes the snapshot
  Loop                  [built] fixed timestep, budget, tick dropping, effective speed
  Scheduler, Fault      [built] ordered systems, staggering, suspension after 3 failures
  Rng, Seed, Noise      [built] sfc32 streams, integer hash, simplex / fBm / ridged / warp
  EventBus              [built] typed events, delivered at the end of the tick
  Store, snapshot       [built] external store with slice identity; snapshot types
  Commands              [built] the typed command API (`game.cmd`)
  Input, Gesture        [built] hotkeys by code; pointer, wheel and pinch accumulators
  Calendar              [built] tick → year and season
  Toasts, Settings, Fullscreen, Clipboard, Diagnostics, PerfMonitor, CrashTest   [built]
  console/              [built] ConsoleLog, command table
  config/, strings/     [built] tunables and texts by domain, re-exported by config.ts, strings.ts
src/world/              [1.2] World, WorldGen, Erosion, Climate, Hydrology, Biomes, Landmass, Names
src/sim/                [1.6] Wind, Vegetation, Grass, Fire, Rain
                        [1.7] SpatialHash, Pathfinding, Steering, Bodies, Animals, Ecology
src/powers/             [1.8] PowerRegistry, Brush, definitions by category
src/render/
  Renderer              [built] canvas, pixel ratio, isolated layers in order
  Palette, dither       [built] OKLCH ramps, packed pixels, Bayer matrix
  ascii, icons, IconSheet [built] character maps → pixels with auto-outline → data URLs
  Backdrop              [built] the void around the world
  Camera, FarTerrain, ChunkTerrain, Water, Minimap, Overlays   [1.3]
  SpriteAtlas           [1.5] bakes through ascii.ts   EntityLayer [1.5]
  Particles, Effects    [1.6]
src/audio/              [1.10]
src/ui/                 [built] App (engine host), TopBar, SettingsPanel, DevConsole, PerfOverlay,
                        Toasts, Tooltip, ErrorBoundary, Button, Icon; theme.css holds every token
tests/                  Vitest, runs without a browser      scripts/audit.mjs   static quality gates
```

Import direction: `ui → engine`, `engine/Game → render, world, sim, powers`, `render → world, engine/config`.
`world`, `sim` and `powers` import neither `render` nor `ui`; what they want shown goes through events
or the effects queue (section 6).

## 3. Life of a frame [built]

`Loop.onFrame` requests the next frame first, so no exception can end the loop. Then:

| # | Call | Work |
|---|------|------|
| 1 | `Game.beginFrame(dt)` | drain queued `SimCommand`s, toast lifetimes; [1.3] camera input and easing |
| 2 | `Game.tickOnce()` × n | `tick++`, `Scheduler.tick`, `EventBus.flush` |
| 3 | `Game.render(alpha, dt)` | all layers, interpolated by `alpha` |
| 4 | `Game.endFrame(stats)` | consume gestures, flush late events, record performance, publish if due |

- Accumulator: real `dt` is clamped to 250 ms and multiplied by the speed. Ticks run until the accumulator is empty
  or 7 ms are spent. At most 100 ms of real time stays as debt; the rest is dropped.
- Effective speed is measured over 500 ms and shown only below 95% of the requested speed.
- `SimCommand`s are the only way to change the simulation from outside. They run between ticks, also while paused,
  so "same seed + same inputs = same world" holds and editing a paused world works.
- [1.3] Chunk baking gets what is left of the frame, capped at 3 ms. [1.6] Hit-stop pauses step 2 without
  touching `paused`. [1.7] `ff` calls `tickOnce` in 12 ms slices with step 3 skipped.

### Tick order (registration order in `Game`)

`powers` [1.8] → `bodies` → `animals.think` → `animals.move` [1.7] → `vegetation` → `grass` → `fire` → `rain` [1.6]
→ `ecology` (slow) [1.7] → `calendar` [built] → flush. The spatial hash is rebuilt inside `bodies`, before anything queries it.

Phase 2+ inserts: `units.think`, `units.move` after animals; `construction`, `economy`, `cities`, `traffic` after rain;
[P3] `armies`, `projectiles` with bodies, `diplomacy` (slow); [P4] `characters`, `culture`, `religion`, `plague` (slow);
[P5] `climate`, `weather`, `lava`, `ships`.

`every` staggers whole systems: entry *i* runs when `(tick + i % every) % every === 0`. Inside a system, agents think
when `(tick + id) % THINK_EVERY === 0`, and grid scans process `tiles / slices` per tick.

### Render order (registration order in `Renderer`)

`backdrop` [built] → `terrain` → `water` → `decals` [1.3] → `shadows` → `entities` (trees and creatures by foot row) [1.5]
→ `particles` → `glow` (additive) [1.6] → `birds` [1.7], `clouds` [P5] → `overlays` [1.3] → `labels` → `flash` [1.6].
[P2] borders go after decals, buildings into `entities`, city names into `labels`. [P5] color grading precedes `overlays`.
A layer that throws gets the context reset, so it cannot corrupt the layers after it.

## 4. World data [1.2]

`World` allocates one typed array per layer at `y * W + x` when a world begins and keeps them until the next one.

| Layer | Type | Layer | Type |
|---|---|---|---|
| height 0..1, moisture 0..1, fertility 0..1 | Float32 | grass 0..255, fish, resourceAmount | Uint8 |
| temperature °C, flow | Float32 | treeSpecies, treeStage, resource | Uint8 |
| biome, biomeOverride (0 = by climate) | Uint8 | fire, fuel, ash, scorch | Uint8 |
| water (none, ocean, lake, river), flowDir (D8) | Uint8 | treeAge | Uint16 |
| landmass | Int32 | [P2] owner Int16 · traffic Uint16 · building Int32 | — |

≈ 40 bytes per tile: 10.5 MB at 512². Phase 2 layers are allocated when their phase arrives.

- **Derived data** has one owner and one recompute path. A height edit marks a `Rect`; `World.commitEdit(rect)` re-derives
  biomes at once, calls `Scheduler.regionEdited(rect)`, marks chunks dirty and schedules the debounced jobs:
  landmass flood fill, hydrology (400 ms after the stroke, ≤ 3 ms per frame).
- **Chunks** (32×32) carry a version number. Renderers compare versions instead of subscribing to changes, so a
  tile change costs one increment. **Active lists** hold burning tiles, dirty chunks, airborne bodies.

### Entity pools [1.7]

`Pool` base: capacity doubling, free list in an Int32Array, `alive` Uint8, `generation` Uint16. A handle packs
`generation << 16 | index`; resolving a stale handle gives −1. Growth reallocates arrays, so systems read
`pool.x` into a local at the start of each tick and never keep it across ticks.

- Creatures: x, y, z, prevX, prevY, prevZ, vx, vy, vz, hunger, energy, health, age, animPhase (Float32);
  species, state, flags, variant (Uint8); target, group, mate, cooldown (Int32).
- Particles: own pool, 6,000 fixed, oldest dies first, `fx` stream only.
- [P2] Units extend the creature base with job, city, carried goods, equipment. [P4] Persons are records keyed by unit
  handle (name, traits, family) and outlive the unit, because history refers to them.
- Spatial hash: 8×8-tile cells, counting sort into `cellStart` and `cellItems` (Int32Array), one per pool.

### World generation [1.2]

An async pipeline of named stages: `height → erosion → cleanup → climate → hydrology → biomes → resources → vegetation
→ animals → landmass → names → beauty spot`. A stage is a generator function that yields at safe points; the driver
resumes it until 12 ms are used, then waits for the next frame. It draws only from `rng.worldgen` and hashes. Coordinates
are normalized by map size, so the 128² preview runs the same code with erosion off.

## 5. Randomness [built]

| Stream | Used by |
|---|---|
| `worldgen` | world generation and names |
| `sim` | everything inside a tick |
| `fx` | backdrop, particles, glints, sound variation; never read by the simulation |

Per-tile variation is `hash2(x, y, salt)` and consumes no stream. New domains [P4: names, history] get their own salted
stream, so adding one never shifts the others. `Rng.getState` / `setState` are for saves [P6].

## 6. Events, effects, commands

**Events** [built] are facts: `{ type, tick, importance 0–3, x?, y?, data? }`. They are queued and delivered after all
systems of the tick; the last 512 are kept.

| Phase | Event types |
|---|---|
| built | `world.begun` · `season.changed` · `year.changed` · `fault.suspended` |
| 1 | `fire.started` · `fire.ended` · `species.extinct` · `species.returned` · `lake.formed` · `power.impact` |
| 2 | `city.founded` · `city.grew` · `kingdom.founded` · `era.reached` · `building.finished` |
| 3 | `war.declared` · `battle.ended` · `city.captured` · `treaty.signed` · `kingdom.split` · `ruler.died` |
| 4–5 | `person.*` · `culture.*` · `religion.*` · `plague.*` · `disaster.*` · `season.weather` |

Importance ≥ 1 is a toast candidate, ≥ 2 enters the Chronicle [P4]. Births and deaths are counters in `Ecology`.

**Effects** [1.6] are requests without meaning for the simulation: `fx.burst(type, x, y)`, `fx.shake(trauma)`,
`fx.sound(id, x, y)`. A fixed ring buffer filled during ticks and drained by render and audio, cleared in `ff`.

**Commands** [built]: `setSpeed, togglePause, beginWorld, copySeed, copyError, changeSettings, togglePerf, toggleSettings,
toggleConsole, close, toggleFullscreen, runConsole, completeConsole, toastAction, dismissToast, hoverToasts`.
[1.3] `flyTo, setMapMode` · [1.8] `selectPower, setBrush, inspect, follow`. Hotkeys call the same methods.

## 7. UI snapshot [built]

```ts
interface UiSnapshot {
  time:         { year, season, seasonProgress, paused, speedIndex, effectiveSpeed | null }
  world:        { seed }                       // [1.4] name  [1.7] counts per species
  shell:        { settingsOpen, consoleOpen, fullscreen, crashPanel }
  settings:     { reduceMotion, showPerf }     // each option arrives with its feature
  perf:         PerfSlice | null               // null while the overlay is closed
  toasts, consoleLines, errors                 // immutable arrays, replaced on change
}                                              // [1.3] mapMode  [1.8] power, inspector  [P2+] cities, kingdoms
```

`Store.publish` compares each slice shallowly and keeps the old object if nothing changed; `useSlice(key)` then skips
the render. `time` and `perf` are published every 200 ms or on the next frame after a command, the others on change.
Values are rounded before publishing (season progress has 60 steps), so an unchanged display never causes a render.

## 8. Contracts for later steps

- `System`: `id`, `every`, `init(g)` when a world begins, `tick(g)`, `onRegionEdited?(rect)`.
- `RenderLayer`: `id`, `begin?()` when a world begins, `draw(ctx, view)`. `view` is one reused object.
- `PowerDef`, `InspectorModel`: exactly as in DESIGN.md 3.2. The power bar, tooltips, keycaps and brush panel are
  generated from `PowerRegistry`; the Inspector renders any model.
- `ConsoleCommand`: one row in `console/commands.ts` with name, usage, description key, `run`.
- Hotkey: one entry in `config/input.ts`, one case in `Commands.hotkey`. Keycaps in tooltips read the same entry.
- Icon: one ASCII map in `render/icons/`; its export name becomes an `IconId`.

## 9. Robustness

| Failure | Handled by | Result |
|---|---|---|
| system or layer throws | `Scheduler`, `Renderer` | counted; third in a row suspends it, toast + console |
| event handler throws | `EventBus` | reported, the other handlers still run |
| panel throws | `ErrorBoundary` per panel | "Reload panel" card in its place |
| anything uncaught | `Diagnostics.listen` | listed in the Dev Console |
| fullscreen, clipboard, storage blocked | their modules | in-page view, textarea copy, session-only settings |
| StrictMode, hot reload | one `AbortController` per engine | `dispose` removes every listener; `stats` shows 1 engine, 1 loop |

Identical errors are merged and counted. `crashtest [system | layer | panel]` exercises the real paths.

## 10. Performance rules for hot code

- No allocation, closure, `forEach`, spread or destructuring per tick, tile, agent or frame.
- Copy fields and typed arrays to locals before a loop; keep integer loops free of floats (the backdrop's inner loop got 1.4× faster).
- Pixels are packed `Uint32` values from ramps; color strings exist only in config and baked sprites.
- Every system and layer is timed by its `Fault` record and listed in F3. A new entry must justify its number there.

## 11. Running it

`npm install`, then `npm run dev`. `npm run check` = types, unit tests, static audit. `npm run build` → `dist/`.
