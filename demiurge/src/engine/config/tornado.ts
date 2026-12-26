/** A tornado: speeds in tiles per second, lengths in tiles, times in seconds. */
export const TORNADO = {
  /** Radius where it touches the ground, for the smallest and the largest brush. */
  radius: [0.9, 2.9],
  life: [30, 46],
  /** By itself one touches down in so many years of thunderstorms (on the reference map), below clouds this thick, over land; its size as a share of the largest. */
  natural: { years: 5, thunder: 0.55, size: [0, 0.4], samples: 12, every: 20 },
  rise: 3,
  fade: 4,
  pace: 3.4,
  /** How fast its way bends at most, how much that changes, how soon it goes straight again, and how much it follows the wind. */
  bend: 0.7,
  whim: 7,
  steady: 0.8,
  drift: 0.35,
  /** It turns back this far from the edge of the world. */
  margin: 12,
  /** Everybody this many radii from its middle is lifted, up to so many at once. */
  grip: 1.4,
  /** From this many radii on it drags everybody toward it, so fast. */
  suction: 3,
  drag: 1.9,
  riders: 48,
  /** Chance per second to lift somebody who weighs as much as a human. */
  lift: 9,
  /** On the way up: speed of the climb and around the middle, highest height, and the time until they are flung out. */
  climb: 5.5,
  spin: 12,
  top: 6.5,
  hold: [0.7, 3],
  fling: [6, 11],
  /** What a second under it does to a house of health 1; walls take a share of that. */
  wreck: 1.7,
  wall: 0.12,
  /** Chance per second to tear out a tree, and what is left of the grass. */
  uproot: 5,
  grass: 0.72,
  /** Chance per second that it carries a burning tile's fire on, and how far. */
  sparks: 0.5,
  throws: 7,
  /** Creatures run from it at this distance, plus so many radii. */
  dread: 5,
  dreadPerRadius: 2,
} as const;

/** How it is drawn: height in tiles, width at the top in radii, turns per second, pieces that circle in it. */
export const FUNNEL = {
  height: 12,
  mouth: 3.4,
  waist: 0.55,
  turns: 1.7,
  sway: 0.5,
  pieces: 46,
  dust: 46,
} as const;
