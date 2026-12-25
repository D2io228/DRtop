/** What a god does to minds, thrones and whole kingdoms, and the heroes it sends. Years unless noted. */
export const FATES = {
  madness: {
    /** Radius of the circle in tiles: base + share of the brush size. */
    base: 1.5,
    perSize: 0.6,
    /** How long people rave, and how long a crowned head is not itself. */
    lasts: 0.8,
    reign: 6,
    /** Tiles from which the mad run at somebody. */
    chase: 9,
  },
  /** Loyalty while quarrels last, and what is lost at once. In the last years they grow weaker. */
  discord: { lasts: 7, loyalty: -30, shock: -14, wanes: 2.5 },
  /** Loyalty and spirit of the armies in points, what is won at once, and factors for the weight of a sword and the work of a day. */
  inspire: { lasts: 8, loyalty: 20, lift: 10, morale: 20, might: 1.2, toil: 1.25, wanes: 2 },
  hero: {
    /** Heroes one kingdom can have at the same time. */
    most: 3,
    age: 22,
    /** Share of a blow that hurts them, and how much harder they strike. */
    harm: 0.25,
    force: 2.6,
    /** Added to the skill of a general, and points of a claim to the throne. */
    lead: 0.35,
    claim: 26,
  },
  /** Seconds between two signs over the hearths of a kingdom a god has touched. */
  sign: 2.5,
} as const;
