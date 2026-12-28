/** Ice on lakes, rivers and the sea (docs/PHYSICS.md). Thickness 0..255; times in ticks. */
export const ICE = {
  /** Whoever stands around on it, or swims and has no way, looks for the shore every so many checks (four ticks each). */
  asks: 6,
  /** Centimeters of ice in one step of the thickness. */
  cm: 0.4,
  /** Every tile is looked at once in so many runs. */
  slices: 12,
  every: 6,
  /**
   * Water freezes when the air is colder than this (°C): lakes, rivers, shallows, the sea and the deep sea. The larger
   * and the wilder the water, the more warmth comes up from below.
   */
  freezes: { lake: 0, river: -1.5, shallows: -5, ocean: -12, deep: -17 },
  /** Stefan's law: the square of the thickness grows by this much per degree of frost and tick, so that thick ice grows slowly. */
  grows: 12,
  /** Thickness lost per degree above freezing and tick. */
  melts: 0.32,
  /** Waves of height 1 grind away this much per tick, and keep thinner ice than this from closing. */
  ground: 0.5,
  closes: 40,
  /** A river this strong (tiles per second) loses this much of its frost. */
  current: 0.6,
  /** Thickness that carries people and animals, that is seen from above as closed, and at which it looks whole. */
  bears: 84,
  seen: 34,
  whole: 110,
  /** What is left of the pace of a boat in ice that bears. */
  boats: 0.22,
  /** Ice that was at least this thick breaks up with a crack when it gets thinner than `bears`, and sends out a floe per so many tiles, as long as no more than `most` drift about (in the largest world). */
  breaks: { from: 96, floes: 20, most: 150, every: 40 },
  /** Whoever breaks in loses strength so many times faster than in other water. */
  bitter: 1.7,
} as const;
