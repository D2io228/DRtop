/** The climate of the whole world, and what comes of it: ice ages, heat, droughts and floods (Phase 5). */

export const CLIME = {
  /** The slider of the world's temperature: °C, and how fast the air follows it, in °C per year. */
  slider: { most: 10, perYear: 12 },
  /** The land follows the air slowly, in °C per year; it takes steps of so many degrees, and this many ticks for one step over the map. */
  land: { perYear: 2.5, step: 0.3, ticks: 30 },
  /** Degrees by brush size, and how many years they last, coming and going included. */
  iceAge: { base: -3.5, perSize: -0.5, years: 12 },
  heatwave: { base: 3, perSize: 0.35, years: 2 },
  /** Share of its time in which each of them comes, and goes. */
  shape: { slider: [0.25, 0.25], iceAge: [0.14, 0.28], heatwave: [0.15, 0.3], ash: [0.1, 0.6] },
  /** Dryness that heat alone brings: nothing up to `from` degrees above the usual, all of it `span` degrees later, on ground this damp or less. */
  heat: { from: 2.5, span: 9, most: 0.75, damp: 0.85 },
  /** Trees outside their range by more than this many degrees die: chance per year. */
  trees: { slack: 1.5, dies: 0.45 },
} as const;

export const DROUGHT = {
  /** How often one begins by itself, per year and reference area; only where the mean lies in this range and the ground is not too wet. */
  perYear: 0.9,
  warmth: [9, 40],
  damp: 0.72,
  radius: [22, 44],
  years: [0.8, 1.7],
  strength: [0.6, 1],
  /** Share of its time in which it comes, and goes. */
  ramp: 0.2,
  /** Ticks for one pass over the map, how fast the ground follows, and how much rain helps at once. */
  pass: 40,
  follows: 0.28,
  rained: 0.55,
  /** What complete dryness takes from the moisture of the ground, from the growth of crops, and of grass. */
  moisture: 0.4,
  crops: 0.85,
  grass: 0.7,
} as const;

export const FLOOD = {
  /** Chance per spring and reference area that a river leaves its bed, and how much more likely it is while the world thaws. */
  perSpring: 0.45,
  thaw: 3,
  /** The same per year, while a front pours heavy rain on a strong river. */
  perYear: 2.4,
  /** Tiles looked at for a strong river, and the least flow, in rivers. */
  samples: 60,
  flow: 2.2,
  /** How far along the river it reaches, how far from its bed, and how high above it (height units). */
  along: 24,
  wide: 5,
  crest: [0.006, 0.014],
  /** Ticks in which the water comes, stays, and runs off. */
  rise: 45,
  stay: 55,
  fall: 90,
  /** Fewer tiles are not worth a flood. */
  least: 24,
  /** Damage to a house, share of the food that rots in a flooded store, and what the mud gives back to the soil. */
  damage: 0.22,
  spoils: 0.3,
  silt: 0.12,
  /** Depth (0..255) from which a tile counts as under water, and how fast people wade there. */
  wet: 70,
  wade: 0.55,
} as const;

/** When a whole city gives up its land. */
export const EXODUS = {
  /** Years of famine, and harvests (compared with mild land) below which nobody hopes any longer. */
  years: 0.9,
  harvest: 0.42,
  /** Tiles to a city that can take them in, and how much better it must be off. */
  reach: 170,
  better: 1.5,
} as const;
