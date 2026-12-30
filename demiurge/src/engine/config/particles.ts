import type { RampId } from './palette';

/** Color on a ramp: step 0 (dark) … 4 (light). */
type Shade = readonly [RampId, 0 | 1 | 2 | 3 | 4];
type Range = readonly [min: number, max: number];

export type ParticleShape = 'pixel' | 'puff' | 'streak' | 'ring' | 'heart' | 'zzz' | 'star' | 'talk' | 'anger' | 'leaf';

/** Speeds in tiles/s, sizes in native pixels, times in seconds. */
export interface ParticleDef {
  shape: ParticleShape;
  /** Colors from birth to death; several tracks give single particles their own color. */
  tracks: ReadonlyArray<readonly Shade[]>;
  alpha: Range;
  size: Range;
  life: Range;
  /** Pull toward the ground; negative values rise. */
  gravity: number;
  /** How fast the particle takes on the speed of the air, and how much of the wind it feels. */
  drag: number;
  wind: number;
  /** Speed kept when it hits the ground; 0 = stays where it lands. */
  bounce: number;
  /** Strength of the swirling side motion. */
  wobble: number;
  /** Drawn as light. */
  glow: boolean;
  flicker: boolean;
}

const base = {
  shape: 'pixel', alpha: [1, 1], gravity: 0, drag: 1, wind: 0, bounce: 0, wobble: 0, glow: false, flicker: false,
} as const;

export const PARTICLES = {
  fire: { ...base, tracks: [[['ember', 4], ['ember', 3], ['ember', 2], ['lava', 2], ['lava', 1]]], alpha: [0.95, 0.1], size: [2.4, 1], life: [0.35, 0.75], gravity: -2.2, drag: 1.6, wind: 0.35, wobble: 0.8, glow: true, flicker: true },
  smoke: { ...base, shape: 'puff', tracks: [[['ash', 2], ['ash', 3], ['ash', 4], ['rock', 1]], [['ash', 3], ['rock', 1], ['rock', 2], ['rock', 3]]], alpha: [0.6, 0.04], size: [3, 9], life: [1.8, 3.4], gravity: -0.5, drag: 1.1, wind: 1, wobble: 0.6 },
  hearthSmoke: { ...base, shape: 'puff', tracks: [[['cloud', 3], ['cloud', 2], ['ash', 4]], [['ash', 4], ['cloud', 2]]], alpha: [0.55, 0.02], size: [1.6, 5], life: [1.6, 2.8], gravity: -0.35, drag: 1.1, wind: 0.9, wobble: 0.5 },
  ember: { ...base, tracks: [[['ember', 4], ['ember', 3], ['ember', 2], ['lava', 2], ['lava', 0]]], size: [1, 1], life: [1, 2.4], gravity: -0.6, drag: 0.8, wind: 1.5, wobble: 1.6, glow: true, flicker: true },
  spark: { ...base, tracks: [[['ember', 4], ['ember', 4], ['ember', 2], ['lava', 1]]], size: [1.4, 1], life: [0.35, 0.8], gravity: 22, drag: 0.6, bounce: 0.4, glow: true },
  debris: { ...base, tracks: [[['rock', 1]], [['rock', 2]], [['soil', 1]]], size: [2, 1], life: [1, 2], gravity: 30, drag: 0.4, bounce: 0.4 },
  dust: { ...base, shape: 'puff', tracks: [[['soil', 4], ['beach', 3]], [['beach', 2], ['beach', 3]]], alpha: [0.6, 0], size: [2, 4.5], life: [0.45, 0.9], gravity: -0.4, drag: 4, wind: 0.5 },
  poof: { ...base, shape: 'puff', tracks: [[['wool', 4], ['wool', 3]], [['wool', 3], ['cloud', 4]]], alpha: [0.95, 0.1], size: [3.4, 1.5], life: [0.35, 0.6], gravity: -1, drag: 5 },
  droplet: { ...base, tracks: [[['foam', 3], ['foam', 2]], [['shallow', 3], ['foam', 1]]], alpha: [1, 0.7], size: [1.6, 1], life: [0.35, 0.8], gravity: 24, drag: 0.4 },
  ring: { ...base, shape: 'ring', tracks: [[['foam', 3], ['foam', 2], ['shallow', 3]]], alpha: [0.9, 0], size: [2, 11], life: [0.6, 0.7] },
  rain: { ...base, shape: 'streak', tracks: [[['foam', 2]], [['shallow', 4]]], alpha: [0.6, 0.6], size: [1, 1], life: [0.5, 0.5], gravity: 0, drag: 0 },
  drip: { ...base, tracks: [[['foam', 3], ['foam', 2]]], alpha: [0.8, 0.2], size: [1, 1], life: [0.12, 0.25] },
  leaf: { ...base, tracks: [[['oakLeaf', 3], ['oakLeaf', 2]], [['birchLeaf', 3], ['birchLeaf', 2]], [['pineLeaf', 3], ['pineLeaf', 2]], [['gold', 2], ['gold', 1]]], alpha: [1, 0.4], size: [1.2, 1], life: [1.1, 2.2], gravity: 2.2, drag: 2.4, wind: 1.3, wobble: 1.5 },
  fur: { ...base, tracks: [[['bone', 3], ['bone', 2]], [['furFawn', 3], ['furFawn', 2]]], alpha: [1, 0.2], size: [1, 1], life: [0.5, 1], gravity: 2, drag: 3, wind: 0.6, wobble: 0.6 },
  breath: { ...base, shape: 'puff', tracks: [[['snow', 4], ['foam', 4], ['cloud', 4]]], alpha: [0.6, 0], size: [1, 2.4], life: [0.5, 1], gravity: -0.3, drag: 2, wind: 0.7, wobble: 0.3 },
  steam: { ...base, shape: 'puff', tracks: [[['foam', 4], ['foam', 3], ['cloud', 4]]], alpha: [0.55, 0], size: [2, 5], life: [0.7, 1.3], gravity: -1.6, drag: 1.5, wind: 0.8, wobble: 0.6 },
  sparkle: { ...base, shape: 'star', tracks: [[['gold', 4], ['gold', 3], ['gold', 2]], [['success', 4], ['success', 3]], [['wool', 4], ['gold', 4]]], alpha: [1, 0.1], size: [1, 1], life: [0.4, 0.9], gravity: -0.8, drag: 2, glow: true, flicker: true },
  heart: { ...base, shape: 'heart', tracks: [[['blossom', 3], ['blossom', 2]]], alpha: [1, 0.2], size: [1, 1], life: [1.1, 1.4], gravity: -0.7, drag: 2, wobble: 0.3 },
  zzz: { ...base, shape: 'zzz', tracks: [[['foam', 3], ['foam', 2]]], alpha: [0.9, 0], size: [1, 1], life: [1.6, 2], gravity: -0.45, drag: 2, wind: 0.2, wobble: 0.3 },
  sand: { ...base, tracks: [[['beach', 3]], [['beach', 1]], [['desert', 2]]], alpha: [1, 0.4], size: [1.3, 1], life: [0.4, 0.9], gravity: 16, drag: 1 },
  clod: { ...base, tracks: [[['soil', 1]], [['soil', 3]], [['grassland', 1]]], alpha: [1, 0.5], size: [1.6, 1], life: [0.4, 0.9], gravity: 18, drag: 0.8, bounce: 0.2 },
  chip: { ...base, tracks: [[['timber', 4], ['timber', 3]], [['timber', 3], ['timber', 2]], [['bark', 3]]], alpha: [1, 0.6], size: [1, 1], life: [0.35, 0.8], gravity: 20, drag: 0.8, bounce: 0.25 },
  straw: { ...base, tracks: [[['thatch', 4], ['thatch', 3]], [['thatch', 3], ['thatch', 2]]], alpha: [1, 0.5], size: [1, 1], life: [0.4, 0.9], gravity: 9, drag: 2, wind: 0.8, wobble: 0.6 },
  anger: { ...base, shape: 'anger', tracks: [[['danger', 3], ['danger', 2]]], alpha: [1, 0.2], size: [1, 1], life: [0.9, 1.3], gravity: -0.25, drag: 3 },
  talk: { ...base, shape: 'talk', tracks: [[['wool', 4], ['wool', 3]]], alpha: [1, 0.2], size: [1, 1], life: [0.9, 1.3], gravity: -0.25, drag: 3 },
  snow: { ...base, tracks: [[['snow', 4]], [['snow', 2]]], alpha: [1, 0.3], size: [1.4, 1], life: [0.5, 1.1], gravity: 7, drag: 1.6, wind: 0.5 },
  mote: { ...base, shape: 'star', tracks: [[['gold', 4], ['gold', 3], ['gold', 2]], [['wool', 4], ['gold', 4], ['gold', 3]]], alpha: [1, 0], size: [1, 1], life: [1.6, 3], gravity: -0.35, drag: 1.2, wind: 0.12, wobble: 0.5, glow: true, flicker: true },
  petal: { ...base, tracks: [[['blossom', 4], ['blossom', 3]], [['blossom', 3], ['blossom', 2]], [['birchLeaf', 4], ['birchLeaf', 3]]], alpha: [1, 0.1], size: [1.5, 1], life: [1.8, 3.2], gravity: -0.25, drag: 1.2, wind: 0.3, wobble: 1.3 },
  miasma: { ...base, shape: 'puff', tracks: [[['skinSick', 3], ['swampLeaf', 2], ['swamp', 1]], [['skinSick', 2], ['swamp', 1], ['swamp', 0]]], alpha: [0.5, 0], size: [1.2, 3], life: [0.7, 1.4], gravity: -0.25, drag: 1.6, wind: 0.25, wobble: 0.7 },
  splinter: { ...base, tracks: [[['bone', 4], ['bone', 3]], [['bone', 3], ['bone', 1]]], alpha: [1, 0.6], size: [1, 1], life: [0.5, 1.2], gravity: 18, drag: 0.8, bounce: 0.3 },
  gloom: { ...base, shape: 'puff', tracks: [[['gems', 1], ['voidMist', 2], ['voidMist', 1]], [['voidMist', 2], ['gems', 0], ['voidMist', 0]]], alpha: [0.55, 0], size: [2, 5], life: [1.6, 2.8], gravity: -0.3, drag: 1.3, wind: 0.25, wobble: 0.9 },
  flame: { ...base, tracks: [[['ember', 4], ['ember', 4], ['ember', 3], ['lava', 2], ['ash', 1]], [['ember', 4], ['ember', 3], ['ember', 2], ['lava', 1], ['ash', 0]]], alpha: [1, 0.15], size: [1.6, 5.5], life: [0.26, 0.5], gravity: 34, drag: 0.25, wobble: 0.5, glow: true, flicker: true },
  coin: { ...base, tracks: [[['gold', 4], ['gold', 3], ['gold', 4], ['gold', 2]]], size: [1.5, 1.5], life: [0.6, 1.3], gravity: 20, drag: 0.4, bounce: 0.45, glow: true, flicker: true },
  litter: { ...base, shape: 'leaf', tracks: [[['roofRed', 3], ['roofRed', 2]], [['bronze', 3], ['bronze', 2]], [['gold', 3], ['gold', 2]], [['hideRed', 3], ['hideRed', 2]]], alpha: [1, 0.3], size: [1, 1], life: [2.6, 4.6], gravity: 0.95, drag: 2.2, wind: 0.8, wobble: 1.4 },
  blossom: { ...base, shape: 'leaf', tracks: [[['blossom', 4], ['blossom', 4], ['blossom', 3]], [['blossom', 3], ['blossom', 3], ['blossom', 2]]], alpha: [1, 0.2], size: [1, 1], life: [2.8, 4.8], gravity: 0.7, drag: 2.2, wind: 0.9, wobble: 1.6 },
  powder: { ...base, shape: 'puff', tracks: [[['snow', 4], ['snow', 3]], [['snow', 4], ['snow', 4]]], alpha: [0.85, 0], size: [1.5, 4], life: [0.7, 1.5], gravity: 0.8, drag: 1.8, wind: 1, wobble: 0.4 },
  magma: { ...base, tracks: [[['ember', 4], ['ember', 3], ['ember', 2], ['lava', 3], ['lava', 1]], [['ember', 3], ['ember', 2], ['lava', 3], ['lava', 2], ['lava', 0]], [['ember', 2], ['lava', 3], ['lava', 2], ['lava', 1], ['ash', 1]]], alpha: [1, 0.7], size: [2.4, 1.2], life: [0.7, 1.5], gravity: 24, drag: 0.15, glow: true },
  vapor: { ...base, shape: 'puff', tracks: [[['snow', 4], ['foam', 4], ['cloud', 4], ['cloud', 3]], [['foam', 4], ['cloud', 4], ['cloud', 3]]], alpha: [0.72, 0], size: [3, 11], life: [1.4, 3], gravity: -1.1, drag: 1.1, wind: 0.8, wobble: 0.6 },
  fume: { ...base, shape: 'puff', tracks: [[['ash', 4], ['rock', 2], ['rock', 3], ['cloud', 3]], [['rock', 1], ['rock', 2], ['cloud', 3], ['cloud', 4]]], alpha: [0.6, 0.02], size: [3, 10], life: [3, 5.5], gravity: -0.4, drag: 0.9, wind: 0.9, wobble: 0.5 },
  scale: { ...base, tracks: [[['hideRed', 3], ['hideRed', 2]], [['steel', 4], ['steel', 2]]], alpha: [1, 0.4], size: [1.4, 1], life: [0.5, 1.1], gravity: 14, drag: 1, bounce: 0.2 },
  plank: { ...base, tracks: [[['timber', 3], ['timber', 2]], [['plank', 3], ['plank', 2]], [['bark', 2], ['bark', 1]]], alpha: [1, 0.5], size: [2.2, 1.4], life: [0.7, 1.5], gravity: 16, drag: 0.8, bounce: 0.2 },
  hail: { ...base, tracks: [[['snow', 4], ['foam', 4], ['snow', 3]], [['snow', 4], ['snow', 4]]], size: [1.5, 1], life: [0.5, 1], gravity: 26, drag: 0.1, bounce: 0.42 },
  silver: { ...base, tracks: [[['scaleBlue', 4], ['foam', 3], ['scaleBlue', 3]], [['foam', 4], ['scaleBlue', 4]]], size: [1.4, 1], life: [0.45, 0.8], gravity: 17, drag: 0.5, flicker: true },
} as const satisfies Record<string, ParticleDef>;
export type ParticleId = keyof typeof PARTICLES;

export const PARTICLE_POOL = 6000;

/** What one burst throws out. `even` spreads the directions evenly, as in a ring. */
export interface BurstPart {
  type: ParticleId;
  count: number;
  speed: Range;
  up: Range;
  spread: number;
  even?: true;
}
const part = (type: ParticleId, count: number, speed: Range, up: Range, spread = 0.3): BurstPart => ({ type, count, speed, up, spread });
const evenly = (type: ParticleId, count: number, speed: number, up = 0): BurstPart => ({ type, count, speed: [speed * 0.9, speed * 1.1], up: [up, up * 1.4], spread: 0.1, even: true });

export const BURST_PARTS = {
  dust: [part('dust', 5, [0.3, 1.4], [0.2, 0.8])],
  debris: [part('debris', 9, [1, 5], [4, 10]), part('dust', 4, [0.4, 1.6], [0.2, 1])],
  splash: [part('droplet', 14, [0.6, 2.6], [3.5, 7.5], 0.2), part('ring', 1, [0, 0], [0, 0], 0)],
  sweat: [part('droplet', 3, [0.5, 1.3], [2.2, 3.6], 0.15)],
  droplets: [part('droplet', 4, [0.3, 1.2], [2, 4.5], 0.4)],
  leaves: [part('leaf', 6, [0.3, 1.6], [0.6, 2.6], 0.6)],
  fur: [part('fur', 6, [0.4, 1.6], [0.8, 2.4], 0.2)],
  steam: [part('steam', 2, [0.1, 0.5], [0.3, 1], 0.4)],
  breath: [part('breath', 2, [0.1, 0.4], [0.1, 0.3], 0.1)],
  sparkle: [part('sparkle', 8, [0.4, 1.8], [0.6, 2.6], 0.4)],
  heart: [part('heart', 1, [0.1, 0.4], [0.8, 1.3], 0.3)],
  sparks: [part('spark', 14, [1, 5], [3, 9], 0.15)],
  embers: [part('ember', 4, [0.2, 0.8], [1, 2.4], 0.3)],
  smoke: [part('smoke', 3, [0.1, 0.5], [0.3, 0.9], 0.4)],
  sand: [part('sand', 7, [0.4, 2], [1.4, 4.2], 0.6)],
  clods: [part('clod', 7, [0.5, 2.2], [2, 5], 0.6)],
  chips: [part('chip', 5, [0.5, 2.2], [1.6, 4], 0.15)],
  hammer: [part('dust', 2, [0.2, 0.7], [0.2, 0.7], 0.1), part('chip', 2, [0.4, 1.4], [1, 2.6], 0.1)],
  pick: [part('debris', 3, [0.6, 2.2], [1.4, 3.6], 0.1), part('spark', 2, [0.8, 2.6], [1, 3], 0.05)],
  forge: [part('spark', 5, [0.8, 2.8], [1.6, 4], 0.08)],
  clash: [part('spark', 3, [0.6, 2], [0.8, 2.4], 0.05)],
  insight: [part('sparkle', 7, [0.2, 0.9], [1.2, 2.6], 0.5)],
  gloom: [part('gloom', 5, [0.1, 0.6], [0.3, 1], 0.4)],
  miasma: [part('miasma', 4, [0.1, 0.6], [0.2, 0.7], 0.2)],
  bones: [part('splinter', 7, [0.5, 1.9], [1.4, 3.6], 0.3), part('dust', 5, [0.2, 1], [0.2, 0.8], 0.4)],
  petals: [part('petal', 9, [0.4, 1.8], [0.8, 2.4], 0.5)],
  straw: [part('straw', 6, [0.4, 1.6], [1, 2.8], 0.4)],
  talk: [part('talk', 1, [0, 0.05], [0.15, 0.25], 0.05)],
  anger: [part('anger', 1, [0, 0.05], [0.15, 0.25], 0.05)],
  snow: [part('snow', 7, [0.4, 1.8], [1, 3], 0.6)],
  poof: [part('poof', 10, [0.6, 2.2], [0.1, 1.6], 0.25)],
  zzz: [part('zzz', 1, [0.05, 0.15], [0.3, 0.5], 0.1)],
  ring: [part('ring', 1, [0, 0], [0, 0], 0)],
  raise: [evenly('dust', 14, 2.6, 0.3), part('dust', 8, [0.3, 1.6], [0.3, 1.2], 1), part('sparkle', 5, [0.4, 1.4], [1.4, 3], 0.9)],
  collapse: [part('debris', 12, [0.8, 3.2], [2, 7], 0.8), part('dust', 16, [0.5, 2.6], [0.2, 1.6], 1), part('smoke', 6, [0.2, 0.8], [0.4, 1.4], 0.8)],
  dustRing: [evenly('dust', 18, 4.5, 0.2)],
  dragonfire: [part('flame', 3, [0, 1.4], [-6.5, -4], 0.14), part('smoke', 0.4, [0.1, 0.8], [0.2, 0.8], 0.4)],
  gold: [part('coin', 14, [0.6, 2.4], [2.4, 5.5], 0.5), part('sparkle', 5, [0.3, 1.2], [0.6, 2], 0.6)],
  litter: [part('litter', 6, [0.3, 1.6], [0.6, 2.2], 0.6)],
  blossoms: [part('blossom', 8, [0.3, 1.5], [0.6, 2.2], 0.6)],
  powder: [part('powder', 4, [0.1, 0.5], [0, 0.4], 0.3)],
  boil: [part('vapor', 3, [0.2, 0.8], [0.8, 2.6], 0.5), part('steam', 2, [0.2, 0.8], [0.4, 1.4], 0.5)],
  scales: [part('scale', 4, [0.8, 2.4], [0.6, 2.6], 0.4), part('spark', 2, [0.8, 2.4], [0.6, 2], 0.3)],
  planks: [part('plank', 9, [0.6, 2.8], [1.6, 4.6], 0.5), part('chip', 6, [0.6, 2.6], [1.4, 4], 0.4)],
  spray: [part('vapor', 2, [0.1, 0.5], [0.4, 1.3], 0.4), part('droplet', 2, [0.3, 1], [0.8, 2], 0.3)],
  hail: [part('hail', 5, [0.2, 1.6], [2.4, 5], 1.3)],
  catch: [part('silver', 5, [0.2, 0.9], [1.6, 3], 0.3), part('droplet', 3, [0.3, 1], [1.4, 3], 0.3)],
  fireball: [part('fire', 46, [0.8, 7], [1, 8], 0.8), part('smoke', 16, [0.4, 3], [0.8, 4], 1), part('spark', 26, [3, 11], [5, 14], 0.4)],
  muzzle: [part('fire', 2, [0.4, 1.2], [0.1, 0.4], 0.1), part('spark', 3, [1.2, 3.2], [0.2, 1], 0.1), part('hearthSmoke', 5, [0.3, 1.1], [0.1, 0.5], 0.3)],
} as const satisfies Record<string, readonly BurstPart[]>;
export type BurstId = keyof typeof BURST_PARTS;

/** Particles per second on one burning tile at full intensity, before the shared limit. */
export const FIRE_LOOK = {
  flames: 4.5,
  smoke: 2.6,
  embers: 0.5,
  /** Burning tiles on screen that still get the full rate. */
  fullTiles: 160,
  /** Lights drawn at most, and how far one shines (tiles). */
  lights: 130,
  lightRadius: 3.2,
  lightAlpha: 0.2,
} as const;

/** Particle density setting: factor on spawn counts. */
export const DENSITY = { low: 0.4, medium: 1, high: 1.8 } as const;
export type DensityId = keyof typeof DENSITY;

export const SHAKE = { pixels: 10, decay: 1.6, frequency: 17 } as const;
export const FLASH = { alpha: 0.25, holdMs: 33, fadeMs: 120, calm: 0.3 } as const;
export const PUNCH = 0.03;
export const LABELS = { max: 12, rise: 12, lifeMs: 1500, size: 15 } as const;

/** Trees and grass in the wind. */
export const SWAY = {
  /** Force with its gust from which a crown leans, from which it is bent as far as it goes, and how often it swings back (per second). */
  lean: 0.42,
  gale: 0.98,
  swing: 0.9,
  /** Seconds of the world per second from which single gusts begin to blur, and are gone; what is left is their mean. */
  rush: [4, 14],
  mean: 0.35,
  /** After a blast nearby. */
  shockMs: 1000,
  shockRate: 9,
  /** Frames of a falling trunk. */
  fallMs: 130,
  /** Share of grass tiles that show blades in a gust, and the gust they need. */
  blades: 0.42,
  bladesFrom: 0.42,
  /** Beyond this many visible tiles no single blade is drawn. */
  bladeTiles: 15000,
} as const;
