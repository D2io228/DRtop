# DEMIURGE — Architecture

How sections 2–3 of [DESIGN.md](DESIGN.md) are realized. DESIGN.md says *what*; this file says *where and how*.
Marks: **[built]** exists now, **[1.x]**, **[P2]**… arrive with that step or phase. Running it: [README](../README.md).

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

**Data flows one way**: systems write the world; renderer and interface only read it. **React never sees the simulation**, only the `UiSnapshot`.
**Everything pluggable has one contract** (section 8): a later phase registers implementations, it does not edit the core.

## 2. Module map

```
src/main.tsx            React root (StrictMode)
src/engine/             no React, no drawing
  Game, Publisher       [built] owns everything, wires callbacks; turns state into the UI snapshot
  Sim                   [built] one living world: tick, systems, events, effects. No DOM, no clock
  Creator               [built] the draft of the next world: choices, live preview, preset cards
  WorldFlow             [built] generates worlds in slices between frames, reports to the console
  Effects               [built] ring of particle, sound and shake wishes the simulation emits
  FastForward, WorldTest (EcoTest, CivTest, WarTest, HistTest, YearTest, ForceTest), WorldNews, WarNews [built] undrawn jobs in slices (`ff`, `ecotest`, `civtest`, `wartest`, `histtest`: `inspect/proof` reads the whole Chronicle, `yeartest`: seasons and weather, `forcetest`: the books of water and waves); events → toasts and labels (wars: a table); `light` messages rest and keep a distance (`Toasts`)
  Loop, Quality         [built] fixed timestep, budget, tick dropping, effective speed; fewer extras on slow machines
  Scheduler, Fault      [built] ordered systems, staggering, suspension after 3 failures
  Rng, Seed, Noise      [built] sfc32 streams, integer hash, simplex / fBm / ridged / warp
  EventBus, Store, snapshot [built] typed events after each tick; external store with slice identity
  Commands              [built] the typed command API (`game.cmd`)
  Input, Gesture, Calendar [built] hotkeys by code; pointer, wheel and pinch accumulators; tick → season
  Toasts, Settings, Fullscreen, Clipboard, Diagnostics, PerfMonitor, CrashTest, console/   [built]
  config/, strings/     [built] tunables and texts by domain, re-exported by config.ts, strings.ts; `t()` fills in {names} and lets "[keeps|keep]" agree with them
src/world/              [built] World (layers), WorldGen (stages), Heightmap, Erosion, Climate, Hydrology, Heap,
                        Biomes, Landmass, Names, Woods, Founders, BeautySpot
src/sim/                [built] Wind, Vegetation, Grass, Fire, Rain, Storms (lightning), Strike, Trees (`setTree`)
  Animals, Creatures    [built] owns pool, hash, groups, paths, brain; spawn / hurt / kill / conceive
  Brain, Senses         [built] utility scores, side effect free; Behavior, Travel, Forage, Hunting, Courtship act
  Movement, Herding, Bodies, Pathfinding, Ecology, Scent, Crossing [built] steering; falls; A*; counts; food; swimming. Terraform, Landslide: the only way to change the land of a living world (section 4)
src/chronicle/          [built] section 6: Chronicle (entries), Subjects (whom an event is about), Annals (kingdoms and cities at their height), Times (headlines), Ages (named eras), Atlas (plates of old borders), Tally (everybody counted once per season, and every war)
src/folk/, culture/, faith/, plague/ [built] section 4: Plagues, Illness, Contagion, Quarantine, Risen (the walking dead); Folk (records), Person, Nature (traits), Kin, Ties (friends, rivals), Couples, Skill, Deeds, Titles, Guise (how somebody looks, kept after death); Cultures (who lives by which), Culture (values, way of life), Tongues (languages), Drift, Habits
src/mind/, src/family/  [built] SOCIETY.md: characteristics, needs, aims, memories (`s.minds`); households, surnames, marriages, estates (`s.families`)
src/society/, src/politics/ [built] SOCIETY.md: classes, honor, clans (`s.clans`); forms of rule, laws, estates, councils, treasury, plots (`s.states`)
src/court/, src/economy/, src/town/, src/transport/ [built] SOCIETY.md: news, spies, coalitions; shops, prices, loans, leagues, companies (`s.market`); sites, quarters, public buildings, feasts; horses, riders, vehicles, lights (`s.transport`)
src/civ/                [built] section 11: People, Mind, Cities, Work, trades/, Planner, Layout, Buildings, Fields …
src/realm/              [built] section 12: Character, Rulers, Succession (laws, claims), Houses, Opinions, Memory, Might, Terms, Diplomacy, Envoys, Course (the story of a war, from events with its id) …; war/ (same section): Army, Levy, Muster, Strategy, Armies, Sieges (Engines, Garrison, Spoils, Duties), Battles, Battlefield (what stays of one), Morale, Projectiles …
src/dragon/             [built] end of section 12: Dragon (record, flight), Dragons, Life, Aims, Breath, Lair, Wounds, Slayers, Hunt
src/powers/             [built] PowerRegistry and definitions by category; PowerControl (pointer → strokes),
                        Brush, Stroke (memory of one stroke), Hand (spring and throw)
src/inspect/            [built] Selection; builders of `InspectorModel` for everything; tales (entry → sentence), life, story, legends, stats, grounds (the answer to "Why?"): what `engine/Reader` puts into the Chronicle panel; `ui/strata` turns numbers into layers
src/render/
  Renderer              [built] canvas, pixel ratio, isolated layers in order
  Palette, dither, ascii, icons, IconSheet [built] OKLCH ramps, Bayer matrix; character maps → pixels → data URLs
  Stage                 [built] camera + every layer in drawing order + minimap
  Camera                [built] zoom, inertia, springs, flights, follow; no DOM
  Snapshot, Borders, Outline, CityNames, SiteMap, PixelText [built] costly drawing kept as a picture; smooth border curves from the owner layer; name plates; good places; Signs (small marks), WarMarks
  Terrain               [built] picks and crossfades the tiers (TierBlend): FarTerrain (1 px per tile), ChunkTier ×2 (LRU)
  ChunkBaker            [built] one chunk → color codes (section 13): ChunkWindow (tiles around it), GroundTextures, GroundPalette, RiverPainter, Roads, Decals, Crops. No DOM
  Backdrop (the void), Water, MapModes (with RelationMap, SocietyMap, MindMap for cultures and faiths: colors worked out city by city), ForceMaps + PlanetMaps (maps of the forces), CrossSection (cut through the world), Minimap, WorldPreview, CreatorBackdrop   [built]
  art/                  [built] creatures, poses, trees (Easel, boughs), rocks, clouds, cursors, snowfall: pixels without DOM
  SpriteAtlas, Sprites  [built] everything baked once (≈50 ms); Wardrobe bakes a person's outfit (race, age, sex, hair, kingdom) when first worn; Portraits puts a face together from the same art
  Masonry, Structures, art/buildings/ [built] buildings drawn when first seen: Mason (painter), styles per race, plans per type, works
                        (stages, ruins); rows, flags and smoke in Structures, half size in MidTrees, roofs in FarTerrain
  Gallery*, Cursors, EntityLayer [built] rows from north to south; on crowded views `Board` lays all sprites into one pixel buffer; MidTrees
  Fx                    [built] drains the effects ring: shake, flash, hit-stop, bolts, falling trees, labels
  Particles, Glow, Gusts [built] one SoA pool drawn sorted by color; round lights; gust waves and tree poses
  FireLayer, Breeze, SkyLayers   [built] light, smoke, burning pixels; bending grass; particles, lightning, labels
  MeteorLayer, CloudLayer, Overlays [built] fiery trail and shockwaves; the rain cloud; brush preview, selection (Rings, RealmPreview)
  Herds, Markers, Gear, Ambient, LifeMap [built] creatures in their rows with tools and loads; birds, butterflies, leaps; heat map; Battlefields
src/audio/              [built] AudioEngine (first gesture → rig), Mixer (buses, reverb, ceiling), Synth, voices, Sfx (place,
                        limits), Strokes, Ambience (survey of the view, crowd and signature of a town, din of battle), Music, WarDrums, Foley (page + snapshots → UI sounds)
src/ui/                 [built] App (engine host), TopBar, SettingsPanel, DevConsole, PerfOverlay,
                        Toasts, Tooltip, PowerBar, InspectorPanel, ControlsPanel, Button; theme.css holds every
                        token, responsive.css every breakpoint of panels; useDialog keeps focus in modals
tests/                  Vitest, runs without a browser      scripts/audit.mjs   static quality gates
```

Import direction: `ui → engine`, `engine/Game → render, audio, world, sim, powers`, `render → world, engine/config`.
`world`, `sim` and `powers` import neither `render` nor `ui`; what they want shown goes through events or the effects queue (section 6).

## 3. Life of a frame [built]

`Loop.onFrame` requests the next frame first, so no exception can end the loop. Then:

| # | Call | Work |
|---|------|------|
| 1 | `Game.beginFrame(dt)` | queued `SimCommand`s, a slice of world generation, toasts; `powers.update`, then `Sim.frame` (land, cloud) |
| 2 | `Game.tickOnce()` × n | `Sim.step`: `tick++`, `Scheduler.tick`, `EventBus.flush` |
| 3 | `Game.render(alpha, dt)` | `Stage.frame`: resize, camera, all layers interpolated by `alpha`, minimap |
| 4 | `Game.endFrame(stats)` | consume gestures, flush late events, record performance, publish if due |

- Accumulator: real `dt` (≤ 250 ms) times the speed; ticks run until it is empty or 7 ms are spent. At most 100 ms stay as debt, the rest is dropped.
- `SimCommand`s and powers change the simulation from outside, between ticks and on real time, so a paused world can be edited.
- Terrain baking gets 3 ms per frame for missing chunks and after an edit, 1.2 ms for outdated ones; then comes the far map. Hit-stop (`Loop.freezeMs`) pauses step 2, not `paused`. During `ff`, step 1 runs 45 ms of ticks and step 3 draws nothing.

### Tick order (registration order in `Sim`)

`cultures`, `houses`, `faiths` (slow) → `wind` → `bodies` → `animals` (think) → `movement` → `vegetation` → `grass` → `fire` → `rain` → `storms` → `auras` → `planting` → `buildings` → `cities` → `kingdoms` → `knowledge` → `envoys` → `wars` → `diplomacy` → `unrest` → `fates` → `treks` → `raids` → `armies` → `sieges` → `battles` → `projectiles` → `routes` → `territory` → `fields` → `traffic` → `meteors` → `ecology` (slow) → `calendar` → `dragons` → `plagues` → `chronicle` → flush [built]. The spatial hash is rebuilt inside `bodies`, before anything queries it.
Phase 5: `climes` → `seasons` → `droughts` → `floods` first, `weather` after `rain`; `quakes` → `volcanoes` → `lava` → `tornadoes` after `meteors`, `blizzards` after `weather`; `boats` → `lanes` → `navy` → `castaways` → `trade` last.
World of forces: `waterWatch` after `floods`; `air` → `things` after `wind`; `cyclones` after `weather`; `soil` → `waters` → `seas` → `greatWaves` → `strand` → `ice` → `slopes` after `storms`; `gales` last.
`every` staggers whole systems: entry *i* runs when `(tick + i % every) % every === 0`. Inside a system, agents think when `(tick + id) % THINK_EVERY === 0`, and grid scans process `tiles / slices` per tick.

### Render order (registration order in `Renderer`)
`effects` (updates `Fx`, draws nothing) → `backdrop` → `terrain` → `water` → `surf` → `borders` → `auras` → `breeze` → arrows in the ground → `entities` (trees, buildings, flames, creatures and landed dragons by foot row) → arrows in flight → `dragons` → `ambient` → `fire` (light) → `meteors` → `cloud` → `particles` → `lightning` → `beams` → `sky` and `cloudLayer` (section 13) → `grading` → `moonPath` → `fireflies` → `mapModes` → `borderOverlay` → `tradeMap` → `warMarks` → `cityNames` → `armyBanners` → `overlays` → `labels` and flash [built]. Decals are baked into the chunks. Color grading: section 13.

## 4. World data [built]

`World` allocates one typed array per layer at `y * W + x` when a world begins and keeps them until the next one.

| Layer | Type | Layer | Type |
|---|---|---|---|
| height 0..1, moisture 0..1, fertility 0..1 | Float32 | grass 0..255, fish, resourceAmount | Uint8 |
| temperature °C, flow | Float32 | treeSpecies, treeStage, resource | Uint8 |
| biome, biomeOverride (0 = by climate) | Uint8 | fire, fuel, ash, scorch | Uint8 |
| water (none, ocean, lake, river), flowDir (D8) | Uint8 | treeAge | Uint16 |
| level (water surface), riverDistance | Float32 | wet (rain moisture), spring (placed by a power) | Uint8 |
| landmass (> 0 land, 0 sea, < 0 lake) | Int32 | building (number in `World.buildings`) | Int32 |
| solid (no walking), timber (how well it burns), aura (bits by kind) | Uint8 | field (farm) · crop · road · traffic · owner (city) | Int32 · Uint8 ×2 · Uint16 · Int16 |

≈ 67 bytes per tile: 17 MB at 512².

- **Derived data** has one owner and one recompute path. `Hydrology.run` commits all water at once, so no edit shows half a river. `Terraform.shape` marks tiles: water, biomes and shores follow in the same frame, loose earth slides, and 400 ms later rivers, lakes, climate and landmasses follow in slices of 3 ms (`finish`: at once).
- **Chunks** (32×32) carry version numbers: `groundVersion`, `treeVersion`, `grassVersion` (slow changes: repainted at most every 1.6 s), and `World.version` for whole-map readers. Whoever changes a tile calls `touch`, `touchTree`, `touchGrass` or `touchRect`. **Active lists** hold burning tiles and airborne bodies.
- **Terrain tiers**: far < 4 ≤ mid < 8 ≤ near (CSS px per tile), 1 / 4 / 8 native pixels per tile, blended over ±0.5; `TierBlend` finishes a blend when the camera rests. A chunk is baked on a grid shifted by half a tile (dual grid): each cell takes the highest material whose mask covers the pixel. Destination rectangles round both edges, so neighbors share them exactly.

### Entity pools [built]

`Creatures`: explicit typed-array fields (a pool built by a factory ran at half the speed), capacity doubling, free list. A handle packs `generation << 16 | index`; resolving a stale handle gives −1. Growth reallocates arrays, so systems read `pool.x` into a local at the start of each tick and never keep it across ticks.

- Thinking is limited by counts (agents per tick, A* expansions per tick), never by clock, so a seed always replays.
- People are creatures too: kinds 0–5 are animals, from `FIRST_RACE` on peoples; hand, fire, falls and wolves treat all bodies alike. `Animals.think` hands them to `People`. `folk/Folk` keeps a record of everybody (`Person`: name, parents, traits, birth, death) that outlives the body; `pool.who` leads there, `Nature` makes traits and writes their sums (`GIFTS`, from the average of the race) into the body. `Couples` weds (`weighMatch` is itemized), parts and reunites; only `civ/Births` makes children of couples, `civ/Households` gives them one roof. `Ties` grow in `mingle` (each decision of a city) and `converse`; what is shown and why comes from the record alone, so the dead stay readable (`inspect/soul`). `Skill.practise` is called with every stroke and blow, `paceOf`, `prowess` and `edgeIn` are what others ask for; `civ/Vocation` picks trades. `Deeds.honor` is the only way to renown and calls `Titles.entitle` (conditions in `EARNED`); others see `inspect/names.fullName`. `Cultures`: `Person.culture` is counted into `City.customs`, the majority is `City.culture`; `leanOf(culture, value)` (−1..1) is what every rule asks for, and `City.way` holds the way of life of the race as this culture lives it (`wayOf(c)`, never `WAYS[c.race]`). Names come from `culture.tongue` only (`civ/Naming`). `weighDrift` is itemized; at `City.apart` 100 `Tongues.shift` makes a daughter language and `Cultures` a daughter culture. `Faiths` does the same with `Person.faith` → `City.creeds` → `City.faith`, and `City.strain` for schisms; only `Faiths.convert` changes a belief. `Persuasion.weighSermon` is itemized; `trades/priest` preaches at home and walks abroad; tenets are factors in `ALTAR`, asked for with `teaches`; `standOf(a, b)` tells kin from heretics. `Plagues` runs every tick for the few who are ill: `pool.ill` and `pool.coughs` are what others read (`suffers`), `Person.ills` is the record and the immunity; only `infect` makes somebody sick, `tollOf` is itemized. `City.locked` is decided by `Quarantine.review` and asked for by `shunned` and `turnedAway`. The dead are kind `UNDEAD`, after the peoples: `isPerson` is false, `Risen.prowl` thinks for them.
- Spatial hash: 8×8-tile cells, counting sort into `cellStart` and `cellItems` (Int32Array), one per pool, with sorted copies of x, y and kind so that queries read memory in order.

### World generation [built]

`WorldGen` is a generator function in stages `height → erosion → rivers → biomes → forests → animals → views` that yields at safe points; `advance(ms)` resumes it. Slicing never changes the result. Each domain draws from its own salted stream. Coordinates are normalized by map size, so the 128² preview runs the same code without erosion. Climate and hydrology run twice: rivers need rain, and rain needs the coast. `WorldKit` stays with the `Sim` for live edits.

## 5. Randomness [built]

Streams: `worldgen` (world generation, names), `sim` (everything inside a tick), `fx` (backdrop, particles, sound; never read by the simulation).
Per-tile variation is `hash2(x, y, salt)` and consumes no stream. `Rng.getState` / `setState` are for saves [P6].
## 6. Events, effects, commands

**Events** [built] are facts: `{ type, tick, importance 0–3, x?, y?, data? }`. They are queued and delivered after all systems of the tick; the last 512 are kept.

| Phase | Event types |
|---|---|
| built | see `EventType` in `engine/EventBus.ts`: `world.* season.* fire.* species.* building.* city.* trek.* kingdom.* era.* raid.* pact.* ruler.* war.* person.* culture.* faith.* plague.* age.*` … |
| 5 | `storm.*` `snow.*` `climate.*` `drought.*` `river.*` `quake.*` `volcano.*` `tornado.*` `blizzard.*` `sea.*` `boat.*` `route.*` `caravan.robbed` `army.landed` `sea.battle` |

Importance ≥ 1 is a toast candidate. The Chronicle [built] keeps what `FACTS` in `Subjects` names, with a weight of its own (1–3) and a link to everybody whose id (`<name>Id`) is in the data; beyond `CHRONICLE.limit` details go first, historic entries never. Words are made when somebody reads: `tale.*` strings hold variants split by ` | `. A toast stays at least `TOAST_LEAST_MS` unless something graver comes; the others wait, on phones also for the room above an open panel (`roomAbove`). Births and deaths are counters in `Ecology`.
**Effects** are wishes without meaning for the simulation: `sim.effects.burst(id, x, y)`, `shake(trauma)`, `sound(id, x, y)`. A fixed ring [built], filled during ticks, drained by `Fx`, which hands sounds to `AudioEngine.play`; muted in `ff`.
**Commands** [built]: `setSpeed, togglePause, beginWorld, changeSettings, setMapMode, minimapTo, runConsole, selectPower, setBrush, follow` and more of that kind in `Commands`. Hotkeys call the same methods.

## 7. UI snapshot [built]
Slices: `time, flow, creator, world, life, power, shell, settings` always; `population`, `inspector`, `chronicle`, `perf`, `forward` are null and `realms` is empty while nobody looks at them; `toasts, consoleLines, errors` are immutable arrays, replaced on change. All shapes are in `engine/snapshot.ts`.

`Store.publish` compares each slice shallowly and keeps the old object if nothing changed; `useSlice(key)` then skips the render. `time` and `perf` come every 200 ms or right after a command, the others on change.
## 8. Contracts for later steps
- `System`: `id`, `every`, `init(sim)` when a world begins, `tick(sim)`, `onRegionEdited?(rect)`.
- `RenderLayer`: `id`, `begin?(sim)` when a world begins, `draw(ctx, view)`. `view` is one reused object.
- `PowerDef`: DESIGN.md 3.2 plus `end` and `steady`; one entry in a `powers/*.ts` list makes button, key, tooltip, brush panel, preview and stroke. Icon and words are the only other files. `InspectorModel`: any object of that shape is shown.
- `ConsoleCommand`: one row in `console/commands.ts`. Icon: one ASCII map in `render/icons/`; its export name is the `IconId`.
- Sound: one id in `engine/Effects`, one voice in `audio/voices.ts` or `townVoices.ts`, one rule (loudness, limits, range) in `config/audio.ts`.
- Hotkey: one entry in `config/input.ts`, one case in `Commands.hotkey`. Keycaps in tooltips read the same entry.

## 9. Robustness
| Failure | Handled by | Result |
|---|---|---|
| system, layer or sound throws | `Scheduler`, `Renderer`, `AudioEngine` | counted; third in a row suspends it, toast + console |
| event handler throws | `EventBus` | reported, the other handlers still run |
| panel throws; anything uncaught (`crashtest` tries all) | `ErrorBoundary` per panel; `Diagnostics` | "Reload panel" card; listed in the console |
| fullscreen, clipboard, storage blocked | their modules | in-page view, textarea copy, session settings |
| StrictMode, hot reload | one `AbortController` per engine | `dispose` removes every listener; `stats` shows 1 engine, 1 loop |

## 10. Performance rules for hot code
No allocation, closure, `forEach`, spread or destructuring per tick, tile, agent or frame. Copy fields and typed arrays to locals first. A canvas call costs 4–6 µs without a GPU whatever its size, so thousands of sprites go through `Board` (in `SpriteAtlas.put`, callers notice nothing); small marks stay `fillRect`.

## 11. Settlements [built]

`Cities` keeps the list; every season it closes the books, and in between it counts people (`census`), gives beds, trades (`Jobs`: food first, then builders and the rest by shortage) and the next building (`Planner`, on a place found by `Layout`). A `City` is a plain record with stock per good. `Growth.blockersOf` is both the rule for births and the text of the Inspector.

One person, one thought every 10 ticks: `Mind.consider` scores the deeds (a pure function, the Inspector shows the top three), `People` runs the winner: `Home` (eat, sleep, talk), `Work` (steps `labor → haul`, one `Trade` per job in `trades/`), `Quench`, `Combat`, `Nomads`, `Settling`. Goods exist once: in a store, at a site or on somebody's back (`load`, `carry`). People indoors leave the hash and are not drawn; `Shelter.leave` is the only way out. `Movement` calls `Traffic.tread` for every tile a person enters; all levels follow from that.
`Supply` knows for every good its goal, what can be spared or bought, and why it is missing (`reasonOf`, read by Inspector and `Planner`); `Places` ties workers to buildings; `Commerce` compares journeys, `trades/trader.ts` walks them.
A new trade = one row in `JOBS`, one file in `trades/`, one tool in `art/gear.ts`, its texts.

`Kingdoms` own cities (`City.realm`), colors and capitals. `Territory` floods `World.owner` (city per tile) from all cities once per season and counts up `version`, on which `Borders`, the political map and the minimap wait. `Treks` sends settlers out (`pool.trek`) and founds their city.
`Knowledge` adds up four lessons per season, `src/science/` turns them into discoveries in twelve fields (`City.ages`); each field opens its buildings by `BuildingDef.era` and sets metal, harvest or look (`Planner.renew`). See SOCIETY.md, S.11.
`WAYS` (config) holds what sets the four peoples apart, as factors on shared rules; no code asks for a race by name except to draw it.
`Raids` leads bands (`gather → out → loot → home`; `pool.raid`), `Plunder` picks targets and loot, `Grudges` keeps wrongs between kingdoms: they end trade, close borders and fade. `Combat` serves people, beasts and soldiers. `Routes` floods one field per city for `Walk.travelTo` over long ways.
`Auras` keeps the gods' circles and draws them into `World.aura`; whoever needs a factor reads `FATE.toil[s.auras.at(…)]` (births, harm, soil …).
`Bill` prices new and renewed buildings alike. `Ring` draws a wall line as data, `Walls` has it built piece by piece; `variant` of a piece = its joints.

## 12. Kingdoms and war [built as far as described]

`Kingdom.ruler` is a record that outlives the person; `Rulers.reign` runs with every census: it brings the ruler to the capital, notices an empty throne (`mourn` is called by `Animals.kill`) and crowns the strongest of all `claimants`. `Character.traitsOf` adds what a god has done to the traits of the record; whoever needs an effect asks `swayOf(kingdom, 'wit')` and never looks at single traits. A ruler has the trade `ruler` and wears it: crown and scepter in `Gear`.
`Opinions.opinions(s, k, o)` lists what `k` thinks of `o` as `Reason`s `{key, points}`; the opinion is their sum, and the interface shows the very same list: `inspect/breakdown.ts` turns any such list into a `Breakdown` that adds up, `ui/Items.tsx` draws it in panels and tooltips (`tipProps({ items })`). The Kingdoms panel (`inspect/kingdom.ts`) and `render/RelationMap` build on it. What fades lies in `Kingdom.deeds` (`Memory.remember`) and in the older grudges; the rest is worked out on the spot. What a decision was weighed by stays with it: `realm/Because` packs the reasons into one text (`because` in event data, `Marriage`, `Belief`, `Reign`, `Faith`, `Culture`, `War`), `inspect/grounds.ts` (`GROUNDS`: question and words per event) unpacks it for the Chronicle, the Inspector and messages. `Terms.weigh` does the same for a pact, from both sides.
`Diplomacy` holds one `Bond` per pair (none = peace) and gives every ruler one move per season; `Envoys` carry it there on foot (one at a time on the way out: `busy`), and `Diplomacy.hear` answers. Whoever harms or trades asks `diplomacy.friends / relation` first (`Plunder`, `Foes`, `Commerce`).
`Causes.weighWar` lists what speaks for a war, `Wars` keeps the wars (`parties` per side, leaders first; `marks` per `SCORES`), `Peace` says how one stands (`standing`), how tired everybody is (`weariness`) and who gives in (`weighPeace`), `Treaty.treatyOf` what the score buys; `settle` makes it happen. `Kingdoms.cede` hands a city over by treaty (its people remember it), `Kingdoms.move` for any other reason.
`Loyalty.weighLoyalty` lists what ties a city to its crown; `Unrest` moves `City.loyalty` there and lets crowds gather, `Secession` holds everything that breaks or joins kingdoms (`rebel`, `depose`, `dispute`, `unite`).
`Strategy.planOf` picks a city to march from and one to march on, `Levy` calls the people (`HOSTS` per race), `Armies` leads them through the `STAGE`s. An `Army` is a banner on a way (`Routes.march`, marks one tile apart); `Army.placeOf(post)` is somebody's place behind it. `pool.army / post / arm` say who belongs where; `Mind` weighs following the banner like any deed. It eats from its cities' stores, then from the bags, then from the land (`Ranks.eat`).
`Battles` begins when two banners see each other (`PHASE`s: lines, closing in, melee, chase); `Morale.moraleOf` is once more a list of `Reason`s, and below `BATTLE.morale.breaks` an army routs. `Projectiles.fire` lets anything fly in the gravity of `Bodies`; it hits where it lands (`Combat.pierce`), and `render/Missiles` draws it.
`Sieges` keeps one `Siege` per city (`SIEGE_PHASE`s: coming, works, batter, storm, sack): `Gates.bar` shuts the gates (`world.solid` = `SHUT`), `Scout` finds ways that do not leave a city, a garrison is an `Army` in `STAGE.guard`. A taken city is `City.held` until the treaty.
`Fates` holds what the powers over kingdoms begin (`pool.mad`, `pool.hero`, `Kingdom.discord / inspired`); whoever needs a factor asks the pure helpers in `Touched`. `Heroes` sends and mourns them. A power with two clicks keeps the first in `PowerCtx.pick`.
A `Dragon` is no creature of the pool: `Life.live` moves it through its `MOOD`s, `Aims` weighs cities as `Reason`s, `Breath` feeds `Fire`, `Lair.wither` kills the land around it. It frightens through `Heat` like a fire (`Dragons.scare`), and `Dragons.blame` keeps its record. Whoever it harms gets angry; `Hunt.huntOf` turns that into a `Plan` with a `prey` instead of a war, and the same `Armies` march.

## 13. Living planet [P5, built as far as described]

`Seasons` knows the air of the day: `airAt(world, i)` = climate + `swing`, `line` = the snowline (°C), `snowOn` = how deep snow lies (0..1). Whoever wants to know about cold or snow asks there; nothing else looks at the calendar.
Ground is baked as 16-bit **codes**, not colors (`render/Codes`: ramp step, leaves of a day, water, what lies under snow). `Tint` holds the live tables of the season (`SeasonLook`) and turns codes into pixels, so a season repaints finished chunks and never bakes them again; `leafTimes` is the one calendar of leaves for all three tiers.
`Foliage` picks the look of every tree and roof by day, variant, climate and snow (one packed number: what is there, what fades in, how far); `Grove` bakes those looks when they are first needed, `Litter` lets leaves, petals and snow fall.
Crops and grass grow by light × pace of the air (`cropPace`, `grassPace`: curves `CROP_AIR`, `GRASS_AIR`). `bountyOf(mean)` is a year's harvest relative to land of 14 °C; `Supply.climateAt`, the plans for farms and the choice of a place for a city (`worthOf`) all use it.
`render/DayClock` keeps the hour: it belongs to the picture (24 s of play at every speed), and nothing in `sim/` knows it. `Grading` lies above the world and below map modes, borders and names. It multiplies the picture with a **map of light** (hour + lamps), then adds what glows. Whoever shines implements `LightSource.shine(ctx, view)` and stands in the list of `Stage`: called once while `glow.falls` for the light it throws, once for its own glow. `LampLight` paints the lamps of buildings per chunk (`LampPainter`, `Hours`: every lamp has its own minutes), `LampTier` and `FarLamps` keep the pictures; `daylight.ts` holds the curves.
`sim/Weather` moves `Front`s with the wind and paints coarse maps (4×4 tiles) of cloud, rain and thunder: `rainAt, cloudAt, thunderAt, dampAt, snowShare`. `Drifts` wets the ground, lays and melts snow of the fronts (`world.drift`), `Storms` throws the lightning; ambience, inspector and `render/sky/` only read. `Heavens` is the state shared by `ShadeLayer` (shadow on the ground), `SkyLayer` (clouds from above), `DownpourLayer` (rain, snow, splashes); `FogLayer` lies in the valleys (`FogMap`) as thick as `mistAt(hour)`.
`Climes` holds the changes of the climate (`ClimeCause`: dial, ice age, heatwave, ash) as curves in time; `offset` is their sum, `ahead` what it will be. `Climate.shift` follows at 2.5 °C per year, and the same system lets biomes follow tile by tile. `Droughts` dries regions (`world.dry`), `Floods.rise` lets a river leave its bed (`world.flood`), `Exodus` leads the people of a city that starves for too long to a better one. `Supply.climateAt` tells cities what harvest to expect. A power shows what its size means through `gauge`, the world's own temperature through `dial`.
`Quakes` sends a ring through the land (`Fissures` as decals, `Basalt` weathers later), damages what it passes and counts in `Toll`. `Volcanoes` grows a `Cone`, `Eruption` throws bombs through `Projectiles`' gravity and ash through `Climes`; `Lava` is a cellular automaton over active tiles (height + depth, viscosity by heat) that turns to land through `Terraform.shape`. All that frightens (`DREAD` in `Heat`) uses one map of fear with fire and dragons.
`Tornadoes` wanders with the wind and takes `Bodies` along on orbits (`TornadoLayer` draws the funnel, `Particles` what flies in it). `Blizzards.call` is a slow, cold, dense `Front` of `Weather`; `Blizzards` adds only what the cold does to bodies.
`src/sea/`: `Boats` (system) owns the `Fleet` (arrays, handles like creatures). `SeaWays` keeps a coarse `SeaChart` and one course per goal, computed in slices (`toward` = null: ask again). `Harbors` knows berths and slips, `Shipyard` lays keels, `Crews` brings people on board and ashore, `Orders` sends boats, `Sailing` moves them with wind and oars. What they do on a trip is a `Duty` (`Duties.ts`; `Fishing` is the first): a new kind of trip = a key in `ORDERS` and a duty. `Harm` holds everything that hurts boats. `render/Flotilla` draws them, `Boathouse` bakes them, `Wakes` keeps the foam.
`src/trade/`: `TradeRoutes` (`sim.trade`) is a system on top of the single traders: every bargain, on foot or at a quay, goes through `Stall.haggle` → `Commerce.bargain` and then `trade.journey`, which opens a `TradeRoute` out of repeated journeys, keeps its books (`Route`: goods both ways, worth per year, `gainOf` as itemized reasons) and passes on gold, knowledge and faith (`Whispers`); rats come along by `Contagion.stow`. `Survey` finds the real way (`Routes.march` on land, `SeaWays` over water) and says what closes a route. `dealWith(s, c, o, how)` takes a `Carrier` (room, toll, habit), so a bag, a caravan and a ship use one code. `Caravans` moves a leader along the marks of the way; companions and pack animals have slots in the `trail` the leader leaves (`Caravan.placeAt`), and `render/PackTrain` draws the animals from it. `Merchants` decides when a town builds a trade ship and who is called on board, `Overseas` lists the ports, and `sea/Trading` is the `Duty` that loads, sails, haggles and returns. `realm/Opinions` reads `trade.bond`. The map mode `trade` is the layer `render/TradeMap`; `TradeLines` holds the curves and answers `at(x, y, reach)` for a click, `Selection.route` and `inspect/route` make the card.
War at sea has two halves. **The army** (`src/war/`): `realm/Causes` weighs a war over the water (cause `waters`) and `Strategy` picks a goal there when `sea/Lanes` knows a `Lane` to it (port, sea road, beach, walk; one search per harbor, in slices); `Muster` gives the army a `Voyage`, and `Crossing` takes it through the legs of `LEG` (port, embark, sail, land, ashore, back, board, home), with `Boarding` for the single soldier. From `ashore` to `back` it is an army like any other. **The ships** (`src/sea/`): `Navy` (system) keeps what rulers want from their shipyards and wakes the captains; the duties are `Ferry` (transports) and `Guard` (warships: patrol, escort, hunt); `Press` calls crews, `Gunnery` shoots and rams, `Batteries` are the towers ashore, `SeaFights` keeps the books and emits `sea.battle`. `Castaways` (system) finds shelter for whoever is left on a foreign shore. `render/SeaMarks` draws the line to the beach and the anchor; `inspect/voyage` and `inspect/ships` hold the texts. Tunables: `config/navy.ts`. Try it: `wartest 6 80 sea`.
`audio/Scene` samples the view twice a second (water, woods, warmth, snow, rain, gale, people); `levelsOf` mixes the endless sounds of `Beds` from it, `chanceOf` lets the animals of `Calls` speak by hour and season. All of it goes through `Mixer.air`, which snow closes. `Music.update` takes a `Sky` (night, dawn, clouds, frost). Tunables: `config/soundscape.ts`.
What a frame costs besides our own code: a canvas that has been drawn from is copied when something is added to it. So `SpriteAtlas` bakes onto small pages, `Grove` hands over forty sprites at a time, `ArmyBanners` keeps its pictures, `SkyLayer` paints again only when a front has moved a tile, and `ShadeLayer` works at a third of the resolution. The first thing `Quality` gives up is the frosted glass of the panels (`shell.frost`).

## 14. World of forces [built]

Models, units and who asks whom stand in [PHYSICS.md](PHYSICS.md); this is where they live. `src/physics/` holds systems with few questions and small answers; whoever wants to know about wind, water, waves or the hold of a slope asks them and never keeps a second model.
`Air` = `AirTerrain` (two solved fields) + `AirStir` (fronts, storms, fires); `Gales` and `Windthrow` do the harm. `Cyclones` with `Holland`'s profile drives `Air`, `Weather` and `Seas` alike.
`Waters` owns the solver `Shallow` (notes and friction of a tile in `WaterTile`; list of wet tiles, `flow.lift` only through `Waters.lift`, or `books()` stops adding up), `Runoff`, `Beds`, `Banks`, `Dams` and `Coast`; `Spate` acts on bodies, `Wading` and `Swimming` on their steps. It is the only writer of `World.flood`. `Origin` tells where high water came from.
`Seas` works on `SeaCells`; `Shore` and `Breaking` turn it into surf, `GreatWaves` heaves it, `Strand` moves the coast. `Slopes` = `Steadiness` + `Slides` (`Clods` in motion, `SlideHarm`, `Scars`, `SlideReport`), `Burials` for whom it covers.
`Things` keeps `Loose` bodies (`Rolling`, `Push`, `Hits`), `Remains` makes them out of what breaks, `Gather` and `Keeping` bring them into stores. Changes of the ground go through `land.lay(i, height)` + `land.refresh(s)`.
`civ/WaterWatch` keeps `City.high` (mark, losses, bells, safe ground); `civ/Dikes` plans the ring and gives builders `pool.spot` ≥ 2²⁴ as tiles of it; `World.bank` is the height heaped up (drawn by `Roads.paintDikes`; `Terraform` takes it down again). Canals and drains work the same way: spots ≥ 2²⁵ are tiles of `World.ditch` (`town/Waterworks`), `World.watered` tells the fields. `HighGround.fearWater` feeds the same `Heat` as fire and dragons. Pictures: `render/Surf`, `StormNames`, the maps of water and danger in `MapModes`.

## 15. The deep world [built]

Slow forces, chapter 12 of [PHYSICS.md](PHYSICS.md). `src/planet/` holds them, `s.planet` (`Planet`) orders them; coarse fields count in cells of `PLOT` = 8 tiles and are read smoothly through `between`.
`Crust` owns plates (`Plates.platesOf`, `seamsOf`), rock (`world.rock`) and tension; `Relief`, `Meanders` and `Glaciers` change the ground, always through `land.settle` (`Dunes` keep their sand on a layer of its own), and tell the waters by `land.owe` what can wait. `Hydrosphere` alone moves the level of the sea, as a shift of all heights: `SEA` stays a constant. `Aquifers.fill` is `world.ground`.
`Pressure` reads the fronts of `Weather` and gives wind to `Air`; `Dust`, `Smoke`, `Mist` share its cells; `Warmth` works through the map in rows. `Veil.dim` is the one place that says how dark the sky is. `Hazards`, `Firmness` and `Falls` keep nothing and only answer.
Ages: `Commands.ages` → `AgesControl` → command `passAges` → `pastOf(sim)` → `WorldFlow.begin(params, name, DeepTime)`; `WorldGen` lets its stage `height` run through `Drift` and `Wear`, `Game.enter` sets the calendar (`beginCalendar`) and tells `age.passed`. `yearOf`/`tickOf` are the only ways between ticks and years.
Pictures: `render/PlanetMaps` colors nine modes of `MapModes`, `CrossSection` the cut, `AgesView` the land while ages go by.
