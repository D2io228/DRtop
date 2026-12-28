/** Earth that gives way (docs/PHYSICS.md, section 7): what holds a slope, what fails, and how it runs. */

/** What can come down. Part of the save format: only append. */
export const FALLS = ['earth', 'mud', 'rock', 'snow', 'lahar'] as const;
export type FallId = (typeof FALLS)[number];
export const FALL = Object.fromEntries(FALLS.map((id, i) => [id, i])) as Record<FallId, number>;

/** What set it off, and what became of the wood that once held the slope. Part of the save format: only append. */
export const SPARKS = ['rain', 'bare', 'frost', 'quake', 'blast', 'thunder', 'snowfall', 'thaw', 'ash', 'hand', 'steep'] as const;
export type SparkId = (typeof SPARKS)[number];
export const SPARK = Object.fromEntries(SPARKS.map((id, i) => [id, i])) as Record<SparkId, number>;
export const LOST_WOODS = ['none', 'burned', 'felled', 'died'] as const;
export type LostWoodId = (typeof LOST_WOODS)[number];
export const LOST_WOOD = Object.fromEntries(LOST_WOODS.map((id, i) => [id, i])) as Record<LostWoodId, number>;

/** Kinds of ground: what sticks together by itself, friction (tangent of the angle of rest), and how much of it the water takes away. */
export const GROUNDS = {
  sand: { stick: 0.03, rub: 0.62, float: 0.5 },
  soil: { stick: 0.1, rub: 0.7, float: 0.5 },
  rock: { stick: 0.12, rub: 0.85, float: 0.25 },
  ash: { stick: 0.02, rub: 0.6, float: 0.6 },
} as const;

export const SLOPES = {
  /** The system looks at a share of the steep tiles every so many ticks, at each of them about every `round` ticks. */
  every: 10,
  round: 100,
  /** Rows of the map searched for steep ground per run after the land has changed. */
  rows: 48,
  /** Tangent of a slope per height unit and tile on a map 512 tiles wide; it grows with the root of the width, as the slopes themselves get gentler. */
  grade: 8,
  side: 512,
  /** Ground steeper than this is watched, and snow lies loose from this steepness on. */
  steep: 0.3,
  snowy: 0.42,
  /** A slope of the first day has stood all wet years so far: it holds with this safety when the ground is by `wetter` (0..1) wetter than usual there, and a wooded one by `spare` better. */
  proven: 1.04,
  wetter: 0.06,
  spare: 0.2,
  /** Strength that roots give, living trees among nine tiles from which they give all of it, and years until the roots of dead trees have rotted. */
  roots: 0.13,
  wood: 4,
  rot: 3,
  /** Share of the roots that must be gone before a slope counts as bared, and how many years somebody remembers why. */
  bared: 0.35,
  remembered: 40,
  /** A slope that withstands more than it was made for makes up for this share of what it lacks per look: what has held once holds again. In `ripen` years it loses a hundredth of its strength, as rock turns to soil. */
  firmer: 0.2,
  ripen: 8,
  /** No slope is as sound everywhere: the weakest places lack so much of their strength, and which these are changes with the years. */
  flaw: 0.07,
  flawYears: 6,
  /** Frost that splits rock: works within so many degrees of freezing, and takes this much of what holds. */
  frost: { within: 4, takes: 0.14 },
  /** Ash (0..255) from which the ground is no longer what it was, and slopes of young volcanoes count as such for so many years. */
  ash: 70,
  /** How strongly a quake of full force pushes sideways, in shares of the weight. */
  shake: 0.55,
  /** Chance per look that ground with a safety of 0 gives way; proportionally less the closer it is to 1. A slope near its limit waits for its day. */
  gives: 0.35,
  /** The same for each tile a quake or a blow runs under, and the most slides they set off. */
  shaken: 0.12,
  quakeMost: 9,
  /** Pushes from the side, as shares of the weight: by a meteor, over so many times the reach of its blast; by a mountain that breaks open, over so many times its own size. */
  meteor: { push: 0.8, reach: 1.7 },
  eruption: { push: 0.6, reach: 2.2 },
  /** As many natural slides move at a time at most; ticks of rest after each one. */
  most: 4,
  rest: 90,
} as const;

/** Snow on a slope: strength of a pack of depth 1, friction, and what the weather does to it. */
export const SNOWPACK = {
  stick: 0.24,
  rub: 0.34,
  /** Depth that counts: of the snow of the season at most this, of what a front has left this much more. */
  season: 0.9,
  fresh: 1.1,
  /** Thinner snow stays where it is. */
  least: 0.45,
  /** Melting snow lets go: the share of its strength that is gone when it is almost thawed. */
  thaw: 0.75,
  /** Chance per look at a safety of 0, as for the ground, and what a clap of thunder is worth as a push. */
  gives: 0.14,
  clap: 0.35,
  /** Tiles that a clap of thunder shakes. */
  heard: 7,
  /** Ticks of rest after each natural avalanche. */
  rest: 40,
  /** Height units of a pack of depth 1, for everything it does to the shape of the ground while it moves and lies. */
  high: 0.007,
  /** Snow swept off a slope comes back by this share per look in the cold. */
  returns: 0.05,
} as const;

/** How each kind breaks loose and runs. */
export interface Run {
  /** Tiles that break loose together: from, to; and how rare the large ones are. */
  readonly tiles: readonly [number, number];
  readonly rare: number;
  /** Depth of the scar in height units, for a small and for a large one. */
  readonly deep: readonly [number, number];
  /** Friction on dry ground, how thick a flow counts as 1, and how fast that runs at most down a slope of 45 degrees (tiles per second). */
  readonly rub: number;
  readonly thick: number;
  readonly speed: number;
  /** Pull of the ground in tiles per second squared. */
  readonly pull: number;
  /** How much of its own volume it can pick up on the way, and height units it tears off a tile. */
  readonly gain: number;
  readonly bite: number;
  /** Harm to a body per second in the full stream, and to a building of health 1 by one height unit at one tile per second. */
  readonly hurt: number;
  readonly smash: number;
}

export const RUNS: Record<FallId, Run> = {
  earth: { tiles: [9, 90], rare: 1.5, deep: [0.014, 0.034], rub: 0.12, thick: 0.018, speed: 23, pull: 15, gain: 0.45, bite: 0.004, hurt: 0.55, smash: 9 },
  mud: { tiles: [10, 120], rare: 1.4, deep: [0.012, 0.03], rub: 0.07, thick: 0.015, speed: 25, pull: 15, gain: 0.8, bite: 0.006, hurt: 0.5, smash: 9 },
  rock: { tiles: [5, 34], rare: 1.8, deep: [0.018, 0.042], rub: 0.17, thick: 0.02, speed: 30, pull: 22, gain: 0.1, bite: 0.002, hurt: 1.1, smash: 14 },
  snow: { tiles: [12, 130], rare: 1.3, deep: [1, 1], rub: 0.12, thick: 0.007, speed: 46, pull: 21, gain: 1.4, bite: 0.6, hurt: 0.5, smash: 20 },
  lahar: { tiles: [10, 70], rare: 1.2, deep: [0.01, 0.022], rub: 0.04, thick: 0.013, speed: 26, pull: 15, gain: 1.6, bite: 0.007, hurt: 0.7, smash: 9 },
};

export const SLIDE = {
  /** Clods in motion at once, everywhere; how many a tile of the scar breaks into. */
  clods: 2600,
  perTile: [5, 12],
  /** Seconds in which cracks open above before anything moves, and in which all of the scar has let go, from its foot up. */
  crack: 1.3,
  release: 1.1,
  /** Slower than this (tiles per second) for so many ticks, and a clod lies still; none runs longer than so many seconds. */
  still: 0.45,
  stillTicks: 7,
  longest: 40,
  /** Water in the ground makes the sole slippery: share of the friction that is left when it is soaked. */
  soaked: 0.55,
  /** Thickness counted in the friction of the stream: least and most, in units of `thick`. */
  layers: [0.5, 3],
  /** How hard thick places push outward, against the pull of the slope. */
  spread: 0.55,
  /** Deep water brakes and swallows it. */
  drag: 5,
  /** Ground picks up a mass only where it moves at least this fast, and while the ground is not flat. */
  bites: 2.5,
  loose: 0.1,
  /** Ticks between two times that the land follows. */
  settle: 12,
  /** Speed that uproots a tree and that carries bodies off; share of the trunks that lie in the debris later. */
  uproots: 1.2,
  sweeps: 1,
  trunks: 0.22,
  /** Every so many trunks and boulders become loose bodies of their own. */
  logs: 0.3,
  boulders: 0.09,
  /** Height units on a tile from which a body goes under. */
  grips: 0.0035,
  /** Tiles around the front from which everybody runs, and how far ahead (seconds) they see it coming. */
  fright: 7,
  ahead: 1.2,
  /** A wave in the sea or in a lake: tiles of radius and height units per root of the volume and tile per second. */
  wave: { radius: 2.2, height: 0.006, every: 8 },
  /** A bed counts as dammed from this height of debris on a river. */
  dam: 0.008,
  /** Tiles of a road or of fields that must lie under it before people speak of it, and volume times speed that makes a wave worth a word. */
  blocks: 3,
  waves: 1.5,
  /** Slides remembered with their causes. */
  records: 160,
  /** Camera shake of a large one, and seconds between two rumbles. */
  trauma: 0.5,
  rumble: 0.7,
} as const;

/** Those who went under. */
export const BURIAL = {
  /** Seconds that the air lasts, and in snow. */
  air: [16, 34],
  snow: [10, 22],
  /** Chance per second to get out alone, lying shallow; and what every digger adds. */
  alone: 0.035,
  digger: 0.16,
  /** Tiles from which people run to dig, how close they must be, and the most who dig for one. */
  call: 16,
  near: 1.5,
  most: 5,
  haste: 1.6,
  wish: 1.96,
  /** Health lost under the ground until somebody is out. */
  toll: 0.2,
} as const;

/** What a slide leaves behind. */
export const SCAR = {
  /** Years until the first and the last bare patch of a scar and of the fan at its foot has grown over. */
  years: [4, 15],
  fan: [2, 7],
  /** Mud makes good soil later. */
  soil: 0.18,
  /** Looks per year at every tile of the list. */
  looks: 4,
} as const;

/** The power that lets a slope go. */
export const LOOSEN = {
  /** Tiles around the hand for each step of the size. */
  radius: [2.5, 9],
  /** Slopes steeper than this let something go when a god asks. */
  steep: 0.16,
  /** Fewer such tiles than this are not worth it. */
  least: 4,
  /** Seconds ahead that the preview looks. */
  seconds: 14,
} as const;

/** How slides look. */
export const SLIDE_LOOK = {
  /** Native pixels of a clod at the smallest and the largest. */
  clod: [1, 4],
  /** Seconds in which a clod that lies still sinks into the ground. */
  sinks: 1.4,
  /** Puffs of dust or powder at once; new ones per second for a clod in full motion; seconds they live; how far they grow, in tiles. */
  puffs: 420,
  rate: { dust: 0.55, powder: 1.5 },
  life: { dust: [1.1, 2.4], powder: [1.8, 4.2] },
  size: { dust: [0.4, 1.5], powder: [0.7, 2.9] },
  /** Tiles per second that a cloud rises, and the share of the speed of the mass it keeps. */
  rise: { dust: 0.5, powder: 0.75 },
  follow: 0.62,
  /** Glints in the settling powder, per tile and second. */
  glints: 0.9,
} as const;
