# DEMIURGE — A world of forces

How water, air, sea, earth and loose things move, and how they push each other. DESIGN.md section 5 stays in force
(units, gravity, talus, one tick of 1/20 s); this file says which models stand behind it, in which units, and who asks
whom. Everything is written for this game in TypeScript from the published equations; no code was copied. Sources at the end.

## 1. The chain

```
 warm sea ─► great storm ─┐                       ┌─► trees fall ─► logs ─► float, jam, hit
 prevailing wind ─► AIR ──┼─► force on everything ├─► roofs and walls break ─► debris
   terrain, clouds, fire ─┘        │              └─► people seek shelter, boats run or sink
                                   ▼
                                  SEAS: waves grow with wind, fetch and time ─► surf, runup, surge ─► WATERS on the coast
 fronts, clouds, thaw ─► rain, melt ─► SOIL fills ─► what it cannot take runs off
                                   │                       ▼
                                   │                     WATERS: rivers rise ─► leave their beds ─► current drags, fields and houses drown
                                   ▼                       ▲   │
                    SLOPES: wet, bare, shaken ground gives way │   ├─► banks and dams are eaten away ─► a dam bursts
                    snow, mud, rock come down ─► a valley is dammed ─► a lake rises
                                   └─► boulders and trunks = THINGS: roll, float, are carried, crush
```

No link of this chain is a die roll that announces its result: chance only decides *when weather comes* and *where exactly*
something weak gives way. The rest follows from the layers.

## 2. Units

| Quantity | Unit in code | Meaning |
|---|---|---|
| length, speed | tiles, tiles/s | as in DESIGN 5; 1 s = 20 ticks |
| height of land, water, waves on land | height units (`world.height`, 0..1) | 1 unit of *water* is told to the player as `WATERS.meters` metres |
| force of the air | share of a full gale | 1 = the strongest ordinary storm (about 30 m/s); a great storm reaches 2. Pressure on walls and trees goes with its square |
| waves | share of a storm sea | 1 = significant wave height of the wildest ordinary storm; a great storm reaches 1.6 |
| soil | `world.soak`, 0..255 | 0 = dust dry, 255 = every pore full |

## 3. Who can be asked (`src/physics/`, all fields of `Sim`)

| System | Question | Answer |
|---|---|---|
| `s.air` (`Air`) | `at(x, y, out)`, `forceAt(x, y)`, `gustAt(x, y)` | vector and force of the wind at a place; the last one with the gust of this moment |
| `s.cyclones` (`Cyclones`) | `list`, `call(s, x, y, size)` | great storms with a name, an eye and a path |
| `s.waters` (`Waters`) | `depthAt(i)`, `currentAt(i, out)` | water above what always stands or runs there; how fast it moves, the everyday flow of rivers included |
| | `pour(s, i, volume)`, `heave(s, x, y, radius, height)` | adds water to a tile; lifts the surface of a sea or lake: a wave runs out from there |
| `s.soil` (`Soil`) | `world.soak` | how full the ground is; rain, thaw and floods fill it, slope, roots, warmth and time drain it |
| `s.seas` (`Seas`) | `heightAt(x, y)`, `swellAt(x, y, out)`, `surgeAt(x, y)` | waves, where they go, and how far the sea stands above its usual level |
| `s.slopes` (`Slopes`) | `steadiness(s, i)`, `loosen(s, x, y, radius)` | factor of safety of a slope (below 1 it gives way); brings down what lies there |
| `s.greatWaves` (`GreatWaves`) | `rise(s, x, y, force, cause, …)`, `list` | heaves up the sea after a quake, a falling star or a slide; every wave keeps its toll |
| `s.strand` (`Strand`) | `taken`, `built`, `sand` | storms take beaches and cliffs, rivers and calm bays build land; the sand is kept account of |
| `s.ice` (`Ice`) | `bears(world, i)`, `world.ice` | does the ice of a tile hold whoever steps on it; how thick it is (0..255) |
| `s.waterWatch` (`WaterWatch`, `src/civ/`) | `City.high` | what a town knows of high water: mark, losses, bells, safe ground, dike |
| `s.things` (`Things`) | `drop(s, kind, x, y, z, vx, vy, vz)`, `shove(s, x, y, radius, force)` | loose bodies: trunks, boulders, planks, barrels, crates … |

`world.flood` (0..255) stays the coarse picture of `waters` for everything that only wants to know "is this under water":
path costs, crops, ground pictures. Nobody but `Waters` writes it.

## 4. Air

* **Terrain.** The field is linear in the prevailing wind: it is worked out once for a wind of 1 from the west and once for one
  from the north (mass-consistent: the smallest change that lets no air pile up in front of a mountain, a Poisson equation on
  cells of 4×4 tiles), and every other wind is their sum. Ridges speed it up (Jackson and Hunt), the lee of high ground is
  sheltered by the steepest slope upwind, woods and towns slow it down, the open sea lets it run.
* **Weather.** Below fronts it blows harder, before a thunderstorm runs a gust front, and thunderclouds over open water raise a wind of
  their own. Fires draw air in. There is one wind: what bends trees, raises waves, drives ships and carries ash is the same number.
* **Great storms.** Holland's profile `V(r) = Vmax · sqrt((R/r)^B · exp(1 − (R/r)^B))`, turned inward by about 20°, the
  storm's own way added on one side. They live on warm sea and die over land and cold water (Kaplan and DeMaria: exponential decay).
* **Loads.** A trunk breaks or tips where `force²` × size × exposure exceeds its hold; soaked ground holds less, the edge of a wood
  more than its middle has to bear. Buildings take harm by `force²` against the strength of what they are made of.

## 5. Waters

* **Runoff.** Rain and thaw first go into the soil (the drier and sandier, the more). What is left runs down the drainage tree to
  the nearest bed and arrives there with a delay (a linear reservoir per bed tile).
* **Flow.** Shallow water without the advection term (Bates, Horritt and Fewtrell 2010; the smoothing of de Almeida et al. 2012),
  over a list of wet tiles, on the staggered grid: for the edge between two tiles with surfaces `η` and beds `z`,
  `h = max(η) − max(z)`, `q ← (q − g·h·dt·∂η/∂x) / (1 + g·dt·n²·|q| / h^(7/3))`. No tile gives more than it has.
  Beds also hand water on along `flowDir`, diagonals included (a channel below the grid).
* **Two lengths of a step.** Everyday water takes one step of 0.2 s every four ticks, half of it in one run and half in the next, a great wave steps of 0.05 s. What is too deep for a
  step (`sqrt(g·h)·dt > 0.55` tiles) keeps its place: at sea such a wave runs more slowly, on land the water gets going more slowly and
  ends up as fast as it should. When the length changes, the currents of the open sea are scaled so that the energy of its waves stays what it was
  (`regear`); without that every change pumps energy in, and the sea rises by itself. A film below 15 cm dries four times as fast.
* **A river has room.** Rain of a usual kind (`RUNOFF.usual` per tile of the valley) passes without anybody seeing it; only what comes on top raises the river.
* **The everyday state is the zero.** Only what exceeds the normal rivers, lakes and sea is simulated, so a calm world costs nothing.
* **Sea.** At the coast the surface is that of the sea: surge from `Seas`, or a wave that was heaved up. Water that runs into the sea is gone.
* **What it does.** Drag ~ depth × speed²: from knee-deep and fast on, creatures lose their footing and are carried along; houses
  take harm by depth and by speed; loose things float. Fast water eats its bed and the foot of its banks, slow water drops silt.

## 6. Seas

* Wave energy per cell of 4×4 tiles travels with the waves and grows with wind, fetch and time toward the height of the fetch-limited
  sea (JONSWAP / SMB: `H ∝ U²·tanh(k·(F/U²)^0.42)`); without wind it stays as swell and fades slowly.
* No wave is higher than 0.78 of the depth: what is too much breaks (McCowan) and becomes surf, runup and force on the shore.
* Surge = wind setup over the fetch toward the coast + the low pressure of a great storm.
* A shock (quake below the sea, falling star, land that slides into it) heaves the surface; the wave slows down and rises toward the coast by itself (`c = sqrt(g·h)`).

* **Great waves.** The heave is a lump of water like any other: `Waters` carries it over the sea and the land. The sea draws back first,
  ripples on the open sea are soon gone and high waves cross it, and each wave remembers its cause, the houses and the lives it took.
* **Moving shores.** Where the surf is wild, a tile of beach or cliff at the water line loses height, faster in sand than in rock and never
  below houses; the sand it loses drifts, and settles in calm bays. Rivers bring silt and build land at their mouths.
* **Ice** thickens with the root of the frost it has had (Stefan) and thaws from above; from a certain thickness on it bears people and herds, and it breaks up in high waves and in the thaw.

## 7. Earth

* Infinite slope: `FS = (c + c_roots + (1 − m·γw/γ)·z·cosθ·tanφ) / (z·sinθ + k·z·cosθ)` with `m` = soak, `k` = shaking. Below 1 it fails.
* Mud and snow run with Voellmy's friction (`a = g·(sinθ − μ·cosθ) − g·v²/(ξ·h)`), pick up what is loose, and lie down where it is flat.
* What comes to rest is real ground: it can dam a river. A lake rises behind it, runs over, eats the dam, and it bursts.

## 8. Things

Rigid bodies of a few kinds, each with mass, size, density, roundness. In the air: gravity and drag. On the ground: slope, rolling or
sliding friction, bounce (restitution 0.3). In water: buoyancy by density, drag toward the current, wind and waves. They push each other,
hurt whom they hit by momentum, break what is weak, and sleep when nothing moves them (a sleeping body costs nothing). Ice floes are limited in number, so that there is always room for what a storm tears off.

## 9. The living

* **Seeing it come.** Water that rises next to somebody frightens like a fire. People and animals look for the highest dry ground they
  can see and run there, not simply away.
* **The blow of water.** Who is carried along is hurt by `depth × speed`; the front of a great wave strikes by `depth × speed²` above a
  threshold that rivers in spate hardly ever reach. So a flood costs a few lives, and a wave without warning half a village.
* **Memory.** A town keeps the mark of its highest water, what it has cost, and the time before. It watches its river upstream and the sea.
  When a sign returns, the bells ring and everybody climbs to the safe ground it has picked. The first time nobody can know. Nobody leaves
  the harvest for wet feet: how high the river must stand before the bells ring depends on whether it has taken lives there.
* **Dikes.** A town with houses below the mark plans a ring around them, and builders heap it up out of earth, tile by tile, as real ground.
  New houses avoid what lies below the mark.
* **Causes.** Every flood names its source (rain, thaw, a cloud that stands still, a burst dam, the sea, a great wave) and what the
  valley above it is like: burned, felled, died back, or full of rain. A building in ruins names what has ruined it.

## 10. Checks

`forcetest [seeds] [years]` in the console lets worlds live and keeps the books: every drop that rain, thaw, slides and waves bring must have
gone or still be there (≤ 1 % missing), and the height of the waves must follow what the wind of the last seconds should have made of them (correlation of at least 0.5).

## 11. Budget

Measured with about 2,100 beings on a 512² world: 2.2–3.4 ms per tick for the whole simulation against 1.4–1.5 ms before this chapter,
so 0.7–1.9 ms for all of it, depending on how wet the years are. The water takes about 0.1 µs per tile on its list and step, which makes
0.1–0.5 ms per tick, and 1–2 ms while a flood fills whole valleys or a great wave is under way. Work is bounded by lists of what is active, coarse cells and slices, never by the whole map every tick.

## 12. The deep world (`src/planet/`, the field `planet` of `Sim`)

The slow forces below everything above. They have no layers of their own where one exists already: rivers, soil, heights, weather and
climate stay the ones of the chapters before, and `Planet` only decides in which order the slow ones work.

```
 plates ─► tension ─► quake ─► slides, broken houses, great waves          star, volcano ─► dust above ─► cold, dark years ─► hunger
   └─► the land rises, sinks, burns ─► ROCK (strength, density, pores)                                        │
                                            │                                                                 ▼
 rain ─► GROUND WATER ◄── lets through ─────┤                                    ICE grows, creeps, scours ─► SEA LEVEL falls, coasts move
   │        └─► streams run or fail         └─► how fast RIVERS cut, wander, build deltas                     ▲
   ▼                                                                                                          │
 highs, lows, fronts ─► wind ─► CURRENTS ─► warmth and rain of the coasts ─► biomes, fog, storms ─────────────┘
```

* **Crust and plates** (`Crust`, `Plates`). Six to nine plates, chosen so that they explain the mountains that are there. Along each seam
  tension grows with the speed at which the plates pass; the rock of the place says how much it bears. Beyond that it breaks: the longer
  it has held, the worse. Below the sea the same break lifts the water, and the wave follows from the depth (section 6).
* **Relief** (`Relief`, `Meanders`, `Falls`). Rivers cut by stream power (`E = K A^½ S`, `K` by the rock), slopes creep, seams lift. The outer
  bank of a bend loses ground by the turn of the river (Howard, Knutson), so bends grow, are cut off and stay behind as lakes. A river that
  cuts back far enough takes the water of its neighbor. Land a god has shaped is left alone.
* **One amount of water** (`Hydrosphere`, `Aquifers`, `Glaciers`). What is not in ice, lakes, snow, soil and ground lies in the sea; its level is the
  answer, not a setting. Tides run twice a day, most of all around the equinoxes. Ground water creeps after Darcy along its slope
  through the pores of the rock, feeds the streams, and fails after years of drought. Ice flows by the cube of its thickness and by its slope (thin ice, simplified from Glen's law),
  scours rock and leaves moraines.
* **Currents** (`world/Currents`, `Whirlpools`). The wind over the year drives gyres (Stommel: friction, and a world that turns), solved once per climate and
  shape of the coasts. They carry warmth to the shores, ships and driftwood along, and turn where two of them pass in a strait at running tide.
* **Great air** (`Pressure`, `Dust`, `Mist`, `Hail`, `Haze`, `Smoke`). Pressure in hPa from warm and cold ground, highs, and a low behind every front; the wind blows
  around them. Thunder needs charge, hail a strong updraft over warm land, fog a clear night below a high or a cold sea.
* **Warmth** (`Warmth`). Every stuff follows the air at its own pace: sand within days, a lake within a season. The land around towns, woods
  and bogs has its own air. Hot ground dries wood, melts snow and sets fire to what touches it.
* **Ground** (`Earth`, `Dunes`, `Firmness`). Feet press it, rain turns it to mud and washes its minerals out, roots hold and loosen it. Sand walks in slabs
  (Werner). How firm it is decides how hard a quake shakes the houses on it.
* **The long winter** (`Veil`). Dust of a great star or volcano takes light and warmth for years; harvests, hunger and exodus follow from that alone.
* **Perils** (`Hazards`). Chances within a hundred years, read from the state of the world. The map, the Inspector and the tests ask the same function.

What it costs: about 1 ms per tick more than without it, most of it for water that the tide moves (0.3–0.8 ms for all waters), the count of rivers and
climate after the land has changed (0.2–0.4 ms, in slices), and warmth, air and ground (together 0.3 ms). All fields work in turns.

### Ages (`src/world/DeepTime.ts`, `Drift.ts`, `Wear.ts`)

A thousand to a million years go by between two worlds, in beats. In each beat the plates carry their land (backwards tracing, so nothing is
lost between two tiles), it parts into seas and piles up into ranges, heavy ground dives and lights volcanoes above it, and the rivers of the
whole land cut it down again: every tile drains over the lowest way to the sea (priority flood), then the bed is solved from the mouth to the
springs with an implicit step, which stays stable however long the beat is. What is carried fills lakes and builds deltas; waves
take the coast. At last the level of the sea is set so that it holds as much water as before. Climate, rivers, woods and herds then come from
the same pipeline that makes every world, so nothing in an old world is a special case. Peoples do not outlive an age.

## Sources

Bates, Horritt, Fewtrell 2010, *J. Hydrology* 387 (inertial shallow water) · de Almeida et al. 2012, *Water Resources Research* 48 ·
Neal, Schumann, Bates 2012, *Water Resources Research* 48 (channels below the grid) · Mei, Decaudin, Hu 2007, *Pacific Graphics*
(hydraulic erosion: capacity ~ speed × slope) · Hasselmann et al. 1973 (JONSWAP) · CERC *Shore Protection Manual* (SMB curves) ·
McCowan 1894 (breaking) · Holland 1980, *Monthly Weather Review* 108 · Kaplan, DeMaria 1995, *J. Applied Meteorology* 34 ·
Sherman 1978, *J. Applied Meteorology* 17 (mass-consistent wind, MATHEW) · Jackson, Hunt 1975, *Q. J. R. Met. Soc.* 101 ·
Montgomery, Dietrich 1994, *Water Resources Research* 30 (infinite slope and soil water) · Voellmy 1955 (avalanches) ·

The deep world: Whipple, Tucker 1999, *J. Geophysical Research* 104 (stream power) · Braun, Willett 2013, *Geomorphology* 180 (implicit step from the
mouth to the springs) · Barnes, Lehman, Mulla 2014, *Computers & Geosciences* 62 (priority flood) · Howard, Knutson 1984, *Water Resources
Research* 20 (meanders) · Stommel 1948, *Trans. American Geophysical Union* 29 (gyres) · Darcy 1856 · Glen 1955, *Proc. Royal Society A* 228
(flow of ice) · Werner 1995, *Geology* 23 (dunes) · Reid 1910 (elastic rebound) · Cortial et al. 2019, *Computer Graphics Forum* 38 (plates for worlds).
