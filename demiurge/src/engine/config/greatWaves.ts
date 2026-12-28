/** Great waves: a jolt at sea that lifts and drops the water above it, and what comes of it (docs/PHYSICS.md, section 6). */
export const GREAT_WAVE = {
  /** Height units by which the surface is lifted in the middle, and half the length of the place where it is, in tiles, from the smallest to the largest. */
  height: [0.06, 0.15],
  long: [10, 28],
  /** Width of that place as a share of its length: waves run out to both sides of a long rift. */
  slim: 0.55,
  /** Beside what is lifted the sea is drawn down by this share: that side sees it leave before it comes. */
  drawn: 0.55,
  /** Tiles per second its front runs at most, and tiles beyond it that count as its work. */
  pace: 11,
  around: 6,
  /** Seconds after which it is over at the earliest and at the latest, and most waves at a time. */
  seconds: [14, 45],
  most: 4,
  /** A quake at sea makes one from this size of the brush on. */
  quake: 4,
  /** By force of the impact, a falling star makes one as if it were this share of the largest. */
  star: 0.8,
  /** Slides whose waves reach other shores, as a share of the largest wave. */
  slide: 0.08,
  /** Years between two quakes at sea on their own, sizes of them (1..20), years of rest at the beginning, and how far from land they are, in tiles. */
  natural: { years: 34, size: [6, 17], quietYears: 6, tries: 30, off: [12, 70] },
  /** Height above which the front is drawn with white water, height units per size of its crest, and depth of the water that is left where the bed of the sea shows. */
  white: 0.005,
  wall: 0.011,
  bare: 0.004,
} as const;
