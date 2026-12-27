/** Day and night (step 5.2). The hour belongs to the picture: a year of 30 seconds has no room for days of its own. */

export const DAY = {
  /** Seconds of real time from one midnight to the next, at any speed of the game. */
  seconds: 24,
  /** Hour (0..1, 0 = midnight) at which a new world wakes up. */
  begins: 0.3,
  /** Shares of a day in spring and autumn. The night lies around midnight; the rest is daylight. */
  dawn: 0.1,
  night: 0.18,
  dusk: 0.12,
  /** The night is this much longer in midwinter, and shorter in midsummer. */
  tilt: 0.05,
  /** Share of the year at which the sun stands highest. */
  midsummer: 0.375,
  /** How fast the light may follow the season, per second: at 25x a year would pass within one evening. */
  follow: 0.22,
} as const;

/**
 * The light over the course of a day: place, color the picture is multiplied by, light laid over it.
 * Places: 0..1 dusk, 1..2 night, 2..3 dawn, 3..4 day. The last row meets the first one.
 */
export const DAYLIGHT: ReadonlyArray<readonly [at: number, by: string, plus: string]> = [
  [0, '#fff1dc', '#000000'],
  [0.3, '#ffd2a8', '#0a0400'],
  [0.55, '#e2a0a0', '#0b0508'],
  [0.8, '#9284b4', '#05050d'],
  [1, '#6780bc', '#02050e'],
  [1.25, '#627cb8', '#020510'],
  [1.75, '#627cb8', '#020510'],
  [2, '#6d83bc', '#03060e'],
  [2.3, '#a08fbc', '#08070f'],
  [2.6, '#f0b2b8', '#10070a'],
  [2.85, '#ffdccb', '#080303'],
  [3, '#fff3e4', '#000000'],
  [3.18, '#ffffff', '#000000'],
  [3.8, '#ffffff', '#000000'],
  [4, '#fff1dc', '#000000'],
];

/** What the season adds to it in midsummer and in midwinter, at every hour. */
export const SEASON_LIGHT = { summer: '#fffcf4', winter: '#f6faff' } as const;

/**
 * When lamps burn, by kind; places as in `DAYLIGHT`. Every lamp has moments of its own between the two
 * numbers: it goes on at dusk, then most go out in the night, and those that stay (a share) at dawn.
 */
export const LAMP_HOURS = {
  pane: { on: [0.22, 0.95], off: [1.35, 1.98], stay: 0.4, out: [2.12, 2.55] },
  door: { on: [0.18, 0.85], off: [1.1, 1.75], stay: 0.25, out: [2.1, 2.45] },
  lamp: { on: [0.12, 0.5], off: [1.6, 1.98], stay: 0.85, out: [2.3, 2.7] },
  torch: { on: [0.05, 0.42], off: [1.9, 2], stay: 1, out: [2.3, 2.75] },
  forge: { on: [0.02, 0.3], off: [1.15, 1.6], stay: 0.2, out: [2.4, 2.8] },
  fire: { on: [0.02, 0.2], off: [1.9, 2], stay: 1, out: [2.5, 2.9] },
} as const;

export const LAMPS = {
  /** A lamp gains and loses its light in three steps, over this share of a dusk. */
  fade: 0.09,
  /** Buildings are looked at once in this many frames. */
  turns: 6,
  /** Tiles beyond its picture that a lamp can reach. */
  reach: 7,
  /** Milliseconds per frame for painting lamps, and the shortest time between two pictures of one chunk. */
  budgetMs: 1.2,
  holesMs: 4,
  againMs: 190,
  /** Share of wall pieces with a torch in times of peace. */
  walls: 0.22,
  /** Tiles that light reaches over water, and how strongly it shows there. */
  mirror: 6,
  mirrored: 0.62,
  /** Rings of light on the ground, and around the lamps. */
  bands: 7,
  haloBands: 12,
  /** Chunk pictures kept per tier. */
  cache: 72,
} as const;

/** Light of each kind of lamp: how far it reaches over the ground (tiles), how much it brightens it, and how far and how strongly the air around it glows. */
export const LAMP_LIGHT = {
  pane: { reach: 2.3, ground: 0.62, halo: 0.8, air: 0.3 },
  door: { reach: 2.6, ground: 0.8, halo: 0.7, air: 0.26 },
  lamp: { reach: 2, ground: 0.6, halo: 0.75, air: 0.34 },
  torch: { reach: 2.7, ground: 0.6, halo: 1.1, air: 0.36 },
  forge: { reach: 3.6, ground: 1, halo: 1.5, air: 0.46 },
  fire: { reach: 5, ground: 1.1, halo: 1.8, air: 0.42 },
} as const;

/** Colors of light: behind the windows of every race, of open flames, and of a forge. */
export const LAMP_COLORS = { races: ['#ffb450', '#e6dc78', '#ff9a42', '#ff7434'], torch: '#ffa040', forge: '#ff7a2c', fire: '#ff9438' } as const;

/** From high above a town is a cluster of sparks in a haze of its own light, and the more of them, the brighter. */
export const TOWN_GLOW = {
  /** Opacity of the spark of a building with one lit lamp, and what each further one adds. */
  spark: 0.62,
  more: 0.14,
  /** Tiles that the haze of a building reaches, and its strength in the air and on the ground. */
  haze: 5.5,
  air: 0.07,
  ground: 0.09,
} as const;

/** Moonlight on water. */
export const MOON = {
  /** Half its width as a share of the view, and how far it wanders from east to west in a night. */
  width: 0.12,
  way: 0.5,
  /** Average distance between candidates in CSS pixels, their life in seconds, and their opacity. */
  spacing: 17,
  life: 1.7,
  alpha: 0.55,
  /** Share of candidates in the middle of the path that glitter. */
  dense: 0.62,
} as const;

/** Fireflies over warm meadows, glades and swamps. */
export const FIREFLIES = {
  count: 90,
  zoom: 9,
  /** Places tried per second, for a view full of them. */
  tries: 160,
  /** Degrees Celsius it takes, with the season. */
  warmth: 14,
  grass: 110,
  life: [6, 14],
  speed: 0.55,
  height: [0.3, 1.5],
  /** Seconds between two flashes, and the share of that time it glows. */
  pulse: [1.6, 3.4],
  lit: 0.42,
} as const;
