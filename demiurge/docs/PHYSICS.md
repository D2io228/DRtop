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
| `s.things` (`Things`) | `drop(s, kind, x, y, z, vx, vy, vz)`, `shove(s, x, y, radius, force)` | loose bodies: trunks, boulders, planks, barrels, crates … |

`world.flood` (0..255) stays the coarse picture of `waters` for everything that only wants to know "is this under water":
path costs, crops, ground pictures. Nobody but `Waters` writes it.

## 4. Air

* **Terrain.** The field is linear in the prevailing wind: it is worked out once for a wind of 1 from the west and once for one
  from the north (mass-consistent: the smallest change that lets no air pile up in front of a mountain, a Poisson equation on
  cells of 4×4 tiles), and every other wind is their sum. Ridges speed it up (Jackson and Hunt), the lee of high ground is
  sheltered by the steepest slope upwind, woods and towns slow it down, the open sea lets it run.
* **Weather.** Below fronts it blows harder, before a thunderstorm runs a gust front. Fires draw air in.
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
  Stable while `sqrt(g·h)·dt < 0.7` tiles. Beds also hand water on along `flowDir`, diagonals included (a channel below the grid).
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

## 7. Earth

* Infinite slope: `FS = (c + c_roots + (1 − m·γw/γ)·z·cosθ·tanφ) / (z·sinθ + k·z·cosθ)` with `m` = soak, `k` = shaking. Below 1 it fails.
* Mud and snow run with Voellmy's friction (`a = g·(sinθ − μ·cosθ) − g·v²/(ξ·h)`), pick up what is loose, and lie down where it is flat.
* What comes to rest is real ground: it can dam a river. A lake rises behind it, runs over, eats the dam, and it bursts.

## 8. Things

Rigid bodies of a few kinds, each with mass, size, density, roundness. In the air: gravity and drag. On the ground: slope, rolling or
sliding friction, bounce (restitution 0.3). In water: buoyancy by density, drag toward the current, wind and waves. They push each other,
hurt whom they hit by momentum, break what is weak, and sleep when nothing moves them (a sleeping body costs nothing).

## 9. Budget

All of it together: ≤ 0.6 ms per tick on average in ordinary years on a 512² world, ≤ 2 ms while a great storm or a great wave is on
the map; no single tick above 8 ms. Work is bounded by lists of what is active, coarse cells and slices, never by the whole map every tick.

## Sources

Bates, Horritt, Fewtrell 2010, *J. Hydrology* 387 (inertial shallow water) · de Almeida et al. 2012, *Water Resources Research* 48 ·
Neal, Schumann, Bates 2012, *Water Resources Research* 48 (channels below the grid) · Mei, Decaudin, Hu 2007, *Pacific Graphics*
(hydraulic erosion: capacity ~ speed × slope) · Hasselmann et al. 1973 (JONSWAP) · CERC *Shore Protection Manual* (SMB curves) ·
McCowan 1894 (breaking) · Holland 1980, *Monthly Weather Review* 108 · Kaplan, DeMaria 1995, *J. Applied Meteorology* 34 ·
Sherman 1978, *J. Applied Meteorology* 17 (mass-consistent wind, MATHEW) · Jackson, Hunt 1975, *Q. J. R. Met. Soc.* 101 ·
Montgomery, Dietrich 1994, *Water Resources Research* 30 (infinite slope and soil water) · Voellmy 1955 (avalanches)
