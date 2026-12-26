/** Earthquakes, volcanoes and what runs out of them (section 5.5). */

export const QUAKE = {
  /** Magnitude and reach in tiles: base + perSize × brush size. */
  magnitude: { base: 4.4, perSize: 0.22 },
  reach: { base: 9, perSize: 1.75 },
  /** Force at the epicenter of the smallest and of the largest quake. */
  force: [0.42, 1.25],
  /** Tiles per second of the wave, and of the aftershocks: seconds after the first, share of its force. */
  speed: 13,
  after: [[2.6, 0.34], [5.2, 0.16]],
  /** How the force fades toward the rim. */
  fade: 1.35,
  trauma: [0.45, 1],
  /** Trembling of the screen between the shocks, times per second. */
  trembleEvery: 0.25,
  /** Shares of the tiles under the wave, at full force. */
  dust: 0.1,
  leaves: 0.16,
  fell: 0.13,
  /** Share of the fallen trees whose trunk stays on the ground. */
  trunks: 0.7,
  /** Force from which bodies are thrown off their feet, how high, and what the fall costs. */
  stumble: 0.3,
  toss: 3.4,
  /** Tiles from the epicenter, as a share of the reach, in which everybody runs; seconds it lasts. */
  fright: 0.8,
  frightSeconds: 7,
  /** Rockfalls in the mountains, at most, and how much breaks off. */
  rocks: 14,
  rockHeight: 0.022,
  /** Damage to a building at the epicenter at force 1, as a share of its health: [least, most] of the roll. */
  damage: [0.3, 1.25],
  /** What a building suffers from a quake, by look: huts give way, great houses are well built but stiff. */
  brittle: [0.85, 1.05, 0.9],
  rampart: 0.7,
  /** So much of a city may fall in one quake; what else should fall stands on with this share of its health. */
  ruined: 0.42,
  spared: [0.12, 0.34],
  /** Chance that a damaged hearth sets its house on fire, and one fire at most to so many houses. */
  hearthFire: 0.22,
  housesPerFire: 16,
  /** People in and beside a house that comes down, and how badly they are hurt. */
  crushReach: 1.9,
  crush: [0.35, 1.15],
  /** Years rubble lies around damaged houses, and how much there is of it at most. */
  rubbleYears: 6,
  rubble: 260,
  /** On average one in so many years, along the mountains, of these sizes. */
  natural: { years: 45, size: [3, 11], from: 0.42, tries: 60, quietYears: 12 },
  /** A quake is reported once its last wave has run out; below this nobody speaks of it. */
  notable: 1,
} as const;

export const FISSURE = {
  /** Cracks from the epicenter by force, and their length in tiles as a share of the reach. */
  count: [2, 6],
  length: [0.3, 0.72],
  /** Length of one piece in tiles, how far it may turn, and the chance of a branch. */
  step: 0.55,
  turn: 0.62,
  branch: 0.11,
  /** Half the width in tiles at the epicenter. */
  wide: [0.12, 0.44],
  /** Tiles per second at which a crack runs. */
  speed: 11,
  /** Force from which there is fire in the deep. */
  burning: 0.8,
  /** Damage to whoever falls in; to a house over it, as a share of its health, and what is always left of that. */
  fall: 0.55,
  tears: 0.35,
  leaves: 0.1,
  /** Years it stays as wide as it was, and then takes to close. */
  years: [2.5, 3.5],
  most: 40,
  /** Seconds the glow in the deep lasts. */
  glowSeconds: 50,
} as const;

export const VOLCANO = {
  /** Radius of the cone in tiles: base + perSize × brush size. */
  radius: { base: 5.5, perSize: 0.55 },
  /** Height of the summit above its foot, by radius, and how its flanks are bent. */
  height: { base: 0.13, perTile: 0.0215, highest: 0.94 },
  bend: 1.45,
  /** Below the sea the cone goes on at this slope. */
  skirt: 0.05,
  /** Radius of the crater as a share of the cone, and its depth. */
  crater: 0.2,
  bowl: 0.03,
  /** Gullies in the flanks, share of the height. */
  gullies: 0.13,
  /** Notches in the rim through which the lava leaves. */
  notches: [2, 4],
  notchDepth: 0.012,
  /** The rim stands so high above the flank. Furrows lead down from the notches: their depth, and half their width in tiles. */
  lip: 0.014,
  furrow: 0.026,
  furrowWide: 1.7,
  /** Ground lifted by more than this is buried under fresh rock. */
  buries: 0.022,
  /** No volcano so close to the rim of the world, and none in the reach of another one. */
  margin: 4,
  apart: 0.75,
  /** Seconds until it stands, and how often the land follows. */
  rise: 5,
  riseEvery: 7,
  /** Share of that time after which the rivers find a way around it and its rock is bare. */
  turnsRivers: 0.3,
  /** Seconds an eruption lasts, smallest and largest. */
  erupt: [34, 62],
  /** Seconds after the last pulse until its victims are counted. */
  cooldown: 24,
  /** Seconds between two pulses. */
  pulse: [2.2, 4.6],
  /** Lava of a whole eruption: height units × tiles, per tile of radius squared. */
  lava: 0.034,
  /** Bombs per pulse, their flight, and what they do. */
  bombs: [2, 7],
  bomb: { reach: [1.1, 2.9], up: [15, 24], fire: 0.75, blast: 1.6, harm: 0.75, hurt: 0.6 },
  trauma: [0.3, 0.62],
  /** Ash: a puff every so many ticks, its rise and drift (tiles per second), and its life in seconds. */
  puffEvery: 7,
  puff: { rise: 3.4, height: [8, 15], drift: [0.7, 2.6], life: [26, 40], size: [2, 6], most: 130 },
  /** Ash that falls out of one puff: tiles per step of the clock, and how thick it lies. */
  fall: { every: 4, tiles: 5, ash: 40, most: 135 },
  /** The whole world cools: degrees for the smallest and the largest, years, and how far at most. */
  cooling: [0.7, 2.6],
  coolYears: 7,
  coldest: 5,
  /** Fields under ash lose their crop with this chance. */
  smother: 0.12,
  /** Years a sleeping volcano rests until it wakes again: [least, most]. */
  sleep: [55, 170],
  /** Later eruptions are weaker than the first one: share of its lava. */
  again: [0.35, 0.8],
  /** Years for which it smokes before it wakes, and after it has gone to sleep. */
  stir: 2.5,
  smokes: 6,
  /** Tiles around the summit that belong to it, as a share of the cone. */
  realm: 1.15,
} as const;

export const LAVA = {
  /** Ticks between two looks at the same tile. */
  every: 2,
  /** Height of lava that stays where it is while it is hot, and once it is as thick as dough. */
  thin: 0.0022,
  thick: 0.021,
  /** Share of the difference in height that runs off in one look, and the most of a tile's lava. */
  flow: 0.5,
  most: 0.55,
  /** Heat lost per look: over ground, more at every open side, much more in water. */
  cool: 0.0019,
  edge: 0.0021,
  wet: 0.03,
  /** Below this heat a crust closes and nothing runs any more; below the last one nobody burns their feet. */
  crust: 0.34,
  safe: 0.1,
  /** Every bit of lava that falls into the sea fills this many times its own height: it bursts into glass and pillows. */
  swell: 6.5,
  /** Land made in the sea stands so high above it. */
  freeboard: 0.012,
  /** Looks between two times that the land follows what has cooled; and ticks until the rivers are worked out while it still runs. */
  settle: 12,
  recount: 900,
  /** Damage per second to whoever stands in it, and to a house of health 1. */
  burn: 1.5,
  crush: 0.5,
  /** Chance per look that it lights what stands beside it. */
  kindle: 0.05,
  /** Tiles at one time. */
  tiles: 4200,
  /** Years after which basalt begins to weather, and until it is all soil; how fertile that soil is. */
  weather: [9, 32],
  soil: 0.32,
} as const;

/** Pictures of all this. */
export const UPHEAVAL_LOOK = {
  /** The pattern on lava moves in steps, so many per second. */
  lavaFps: 11,
  /** Lights over lava: one per so many tiles squared, at most, reach in tiles and strength. */
  lightCell: 3,
  lights: 90,
  lightRadius: 4.4,
  lightAlpha: 0.26,
  /** Embers and smoke per second over one hot tile, and in all. */
  embers: 0.22,
  smoke: 0.12,
  mostSparks: 110,
  /** Particles of the fountain per second and tile of crater. */
  fountain: 170,
  /** Smallest zoom at which the name of a volcano is written over it. */
  nameZoom: 2.2,
  nameSize: 12,
  /** Light out of a burning crack, and rings of a quake. */
  deepAlpha: 0.2,
  ringAlpha: 0.5,
} as const;
