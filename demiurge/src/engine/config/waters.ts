/**
 * Running water (docs/PHYSICS.md, section 5). Water in the ground is counted in steps of `world.soak` (0..255), water on
 * top of it in height units, currents in tiles per second.
 */

/** Water in the ground: how it gets in, and how it leaves. */
export const SOIL = {
  /** Runs until every tile has been looked at once. */
  visits: 20,
  /** Water that one visit of the heaviest rain brings, and one tick under the full cloud of the player, who pours as nature never does. */
  rain: 46,
  cloud: 4,
  /** Water in a full cover of the snow of the season, and in the deepest drift. */
  snow: 72,
  drift: 56,
  /** The most that open, dry ground takes per tick, and the share of it that is left just before it is full. */
  sip: 3.4,
  last: 0.05,
  /** Air (°C) below which the ground is frozen shut, and from which on it is all open. */
  frozen: [-3, 3],
  /** What the climate alone keeps in the ground, per share of moisture, and how much of that a drought (of 255) leaves. */
  usual: 130,
  drought: 300,
  /** Heat above so many °C dries the ground below what is usual, by this share per degree, down to a rest. */
  mild: 14,
  heat: 0.022,
  parched: 0.45,
  /** Share of what is too much that leaves per visit: on flat bare ground, per unit of slope, below grown trees, and per degree of warm air. */
  drain: [0.13, 9, 0.09, 0.006],
  most: 0.6,
  /** Share of what is missing that dew, small rains and the ground around give back per visit. */
  gain: 0.2,
} as const;

/** How well the ground lets water in, by what it is made of. */
export const LETS_IN = { sand: 1.5, soil: 1, grass: 0.85, forest: 1.05, snow: 0.6, rock: 0.22, water: 0, road: 0.3 } as const;

/** From the slopes to the beds. */
export const RUNOFF = {
  /** Height units of water in one step of `world.soak`. */
  unit: 2.2e-5,
  /** Share of a river from which on a valley counts as a bed: a brook that only wakes in heavy rain. */
  brook: 0.28,
  /** Ticks until most of the water of a bed has arrived: the least, and per tile of the way down to it. */
  delay: [18, 7],
  /** Water that arrives per tick and tile of the catchment without anybody seeing the river rise (height units). */
  usual: 8e-6,
  /** Less than this is not worth counting any longer (height units on one tile). */
  least: 2e-6,
  /** Tiles worked on between two chances to pause while the beds are looked for, and tiles per tick. */
  slice: 9000,
} as const;

/** The flow of water over land, in beds, and over the surface of lakes and the sea. */
export const WATERS = {
  /** Ticks between two runs, and the longest step of the calculation, in tiles that the fastest wave crosses. */
  every: 2,
  courant: 0.55,
  /** Steps per run while a great wave is on its way. What is too deep for a step has more inertia than it should, and the same speed in the end. */
  steps: 2,
  /** Runs that everyday water is content with one step for: half of it in one of them, half in the next. From this force on (0..1), a great wave wants `steps` in every run. */
  rests: 2,
  hurries: 0.1,
  /** Gravity: tiles per second² for a slope of one height unit per tile. */
  gravity: 3000,
  /** Roughness (Manning) of a river bed, of a dry valley, of open land, and of land with trees or houses. */
  rough: { river: 2.6e-4, brook: 4.5e-4, land: 1.1e-3, wild: 2.1e-3, open: 1e-4 },
  /** Water never runs faster than this many times the speed of its own waves. */
  froude: 1.25,
  /** Weight of an edge against its two neighbors: takes the ripples out of flat water. */
  smooth: 0.8,
  /** A film this thin clings to the ground. */
  film: 0.0002,
  /** Depth of the everyday water in a river of the least flow, how it grows with the flow, and the most. */
  bed: { least: 0.0045, grows: 0.36, most: 0.016 },
  /** A strong river carries this much more than one tile of the map would, by the same measure. */
  wide: { grows: 0.27, most: 2.6 },
  /** Everyday slope of a river that counts for its speed, at least and at most. */
  slope: [6e-5, 0.02],
  /** Steep brooks fall from step to step, and each step takes speed away: no everyday river runs faster than this (tiles per second). */
  steady: 4.2,
  /** Puddles: what the ground still takes per second (height units), more in dry and sandy ground, and what the air takes. */
  soaks: 0.00016,
  dries: 0.00007,
  /** What is shallower than this dries four times as fast. */
  thin: 0.0007,
  /** A lake or a sea comes back to its level by this share per second. */
  calms: 0.02,
  /** Height units that the smallest waves of the sea lose per second whatever they do: a ring of ripples does not run around the world. */
  ebbs: 0.00016,
  /** Runs between two looks at the same tile: seeping, the picture of the flood, falling asleep. */
  looks: 5,
  /** Runs after which the list is put in order. */
  sorts: 40,
  /** Water below this depth is forgotten, and a surface this calm lies still. */
  dust: 0.00002,
  still: 0.00012,
  /** Steps of `world.flood` between two repaints of the ground below. */
  step: 40,
  /** From here on deeper water looks the same. */
  dark: 170,
  /** Runs between two arrivals of what comes down the slopes. */
  arrives: 4,
  /** Height by which a lake has to sink at once for its water to come down the valley. */
  outburst: 0.0008,
  /** Places at the coast are asked for the surge every so many runs. */
  coast: 10,
} as const;

/** Whoever asks where high water comes from looks this far: up the river, around the cloud of the player and to the coast (tiles), and back in time (ticks). */
export const ORIGIN = {
  far: 90, cloud: 3, coast: 9, surge: 0.0006, memory: 500,
  /** The slopes beside the river that are looked at, every so many tiles up the river; the share of lost woods, and the fullness of the ground, from which a flood is put down to them. */
  stride: 6,
  sides: [[-9, 0], [9, 0], [0, -9], [0, 9], [-6, -6], [6, 6]],
  bare: 0.2,
  full: 0.72,
} as const;

/** What moving water does to bodies, houses, ways and fire. */
export const SPATE = {
  /** Depth (steps of `world.flood`) from which water puts out fire and soaks the ground. */
  soaks: 24,
  /** Speed factor of somebody who wades, by depth of the water in metres. */
  wade: [[0, 1], [0.3, 0.75], [0.8, 0.45], [1.6, 0.16], [2.2, 0.1]],
  /** A river in spate is no ford: depth above the usual (steps) from which on it is as hard to cross as this. */
  ford: { from: 45, pace: 0.09 },
  /** A bridge stands above the water up to this depth (steps). */
  bridge: 190,
  /** Depth (metres) × speed (tiles per second) that takes the legs away from a body of mass 1, and the depth that lifts it even in still water. */
  footing: 2.2,
  floats: 1.75,
  /** Heavier bodies hold longer, by this power of their mass; and on this share of it they find their feet again. */
  heavy: 0.45,
  regains: 0.6,
  /** Share of the current that a body goes along with, and strength lost per second in rough water a metre deep (more in deeper water), per tile per second, after so many seconds. */
  drags: 0.9,
  batters: 0.02,
  breath: 1.2,
  /** A wall of water: metres × (tiles per second)² from which the first blow hurts, and strength lost for each one beyond. Rivers in spate hardly get there, great waves do. */
  felt: 42,
  blow: 0.015,
  /** Tiles around in which somebody in the water sees dry land. */
  bank: 9,
  /** Harm to a house per second: for each metre of depth in still water, and for each metre × (tiles per second)²; and what stone takes of it. */
  still: 0.022,
  rush: 0.012,
  stone: 0.4,
  /** Still water leaves a house this share of its health. */
  leaves: 0.55,
  /** Metres × (tiles per second)² from which a bridge breaks, a road and a path are washed away; and the chance per look that it happens. */
  breaks: { bridge: 42, road: 40, path: 14 },
  chance: 0.12,
  /** Loose planks from a house that the water has taken. */
  planks: 4,
} as const;

/** Water that moves the ground: beds and banks, silt, and dams of loose earth. */
export const BANKS = {
  /** Ticks between two runs, side of the piece of land that one of them works on, and how many such pieces it looks at to find a wild one. */
  every: 40,
  reach: 14,
  /** Metres × (tiles per second)² from which earth is carried away, height units per run for each such unit beyond, and the most. */
  bites: 26,
  gnaws: 0.000012,
  most: 0.0007,
  /** A bed is never dug deeper below its banks than this, and a bank never lower than this above the bed. */
  deep: 0.022,
  /** How well ground withstands: rock hardly gives way. */
  rock: 0.08,
  /** Water slower than this (tiles per second) drops what it carries: height units per run at most. */
  slow: 0.9,
  silt: 0.00025,
  /** Changes after which rivers are worked out anew when all is over. */
  recount: 240,
} as const;

/** Loose earth in a bed. */
export const DAMS = {
  every: 4,
  /** Height above the old bed (height units) from which a heap holds water back. */
  least: 0.0022,
  /** The everyday water that gathers behind it: height units per tick for each unit of `world.flow`. */
  feeds: 1.1e-6,
  most: 0.0032,
  /** Once water runs over it: height units per run that are cut away for each metre × tile per second, and the most. */
  cuts: 0.0011,
  cap: 0.0045,
  /** The breach takes this share of it from the heap to both sides. */
  sides: 0.45,
  /** It has burst when so much of its height is gone within so many ticks. */
  burst: 0.55,
  /** After this many ticks it is part of the land, and what stands behind it a lake. */
  settles: 2400,
} as const;
