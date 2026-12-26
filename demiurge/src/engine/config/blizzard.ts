/** A blizzard: lengths in tiles, times in seconds, unless something else is said. */
export const BLIZZARD = {
  /** So many at once. */
  most: 3,
  /** Half its size, for the smallest and the largest brush. */
  radius: [13, 40],
  life: [32, 48],
  /** Until it has grown. */
  rise: 5,
  /** Share of the pace of ordinary fronts at which it moves on: it takes its time. */
  pace: 0.09,
  /** Degrees by which it cools the air: enough for snow in a desert, though not for deep frost there. */
  chill: 34,
  /** It snows this much harder than it would below the same clouds of a front. */
  dense: 1.7,
  /** Health lost per second in the open at its worst, and degrees below freezing below its clouds at which it is that cold. */
  bite: 0.085,
  frost: 24,
  /** Share of the cold that reaches creatures at home in snow, those at home in cold woods, and whoever stands among trees or by a fire. */
  furred: 0.1,
  hardy: 0.45,
  lee: 0.5,
  /** Tiles around the fire of a settlement where it is no colder than that. */
  fire: 4,
  /** Share of the pace that is left to a walker in the middle of it. */
  slow: 0.42,
  /** Chance per second that snow this deep (0..1) breaks a crop. */
  crops: 0.12,
  buries: 0.5,
  /** Snowfall (0..1) from which on people stay behind closed doors, and how much they want to. */
  dread: 0.12,
  hide: 0.94,
} as const;

/** How a blizzard looks. */
export const WHITEOUT = {
  /** How much the driven snow hides at its worst, and the share of that which stays between two gusts. */
  veil: 0.62,
  lull: 0.45,
  /** The pattern of its gusts: side in tiles, blots along a side (coarse and fine), and tiles per second at which it is blown along. */
  tile: 128,
  blots: [5, 13],
  drift: 15,
  /** Driven snow: streaks in a pattern, their lengths, native pixels per second, and how strongly they show. Farther ones first. */
  streaks: [
    { count: 150, long: [4, 9], speed: 210, alpha: 0.55 },
    { count: 70, long: [8, 17], speed: 330, alpha: 0.85 },
  ],
  /** Directions a streak can have, and how much it falls while the wind carries it. */
  turns: 16,
  falls: 0.42,
  /** Snowfall (0..1) at which it begins to hide things. */
  from: 0.06,
  /** What is left of its pace for calm eyes. */
  calm: 0.35,
} as const;
