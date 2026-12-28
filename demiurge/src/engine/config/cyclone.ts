/** Great storms (docs/PHYSICS.md, section 4). Lengths in tiles, times in ticks, unless something else is said. */
export const CYCLONE = {
  /** So many at once. */
  most: 2,
  /** From the eye to the strongest wind, and how many of these lengths the clouds reach out: for the smallest and the largest. */
  radius: [9, 17],
  reach: 5,
  /** Share of the radius within which there is neither wind nor cloud. */
  eye: 0.42,
  /** The strongest wind a warm sea can feed (1 = a full gale), by size, and the least that is still called a great storm. */
  force: [1.35, 2],
  least: 0.55,
  /** Share of its strength it has when it is born, and until its clouds have grown. */
  newborn: 0.62,
  growing: 90,
  /** Temperature of the air over the sea that feeds nothing, and that feeds it best, in °C. */
  warmth: [17, 25],
  /** Ticks in which the difference to what the ground below feeds shrinks to a third: over warm sea, cold sea, and land. */
  gains: 170,
  cools: 420,
  starves: 260,
  /** Tiles per tick at which it goes, the share of that which the wind of the world decides, and how much its way bends, in radians per tick. */
  pace: 0.36,
  led: 0.34,
  bend: 0.0011,
  /** Turns of its arms per tick at full gale, how many arms there are, and how tightly they are wound. */
  turning: 0.016,
  arms: 2,
  wound: 3,
  /** It rains this much harder than from other clouds, and cools the air by so many degrees. */
  dense: 1.45,
  chill: 2.5,
  /** Bolts out of its clouds, against a thunderstorm of the same size. */
  bolts: 0.45,
  /**
   * One comes by itself in so many years on the reference map, if there is enough warm sea: at so many places
   * it looks for water that is warm enough. How likely each season is, over how many ticks a year that is, and how large it gets.
   */
  natural: { years: 8, every: 40, looks: 12, warm: 0.55, season: [0, 0.8, 1, 0], ticks: 270, size: [2, 15] },
  /** A called one is born at sea as far as this from its goal, the best of so many places. */
  coming: [45, 130],
  places: 40,
  /** Its harms are counted within this many radii. */
  harms: 4.2,
  /** Ticks between two marks of its way. */
  track: 14,
} as const;

/** How the name and the way of a great storm are drawn. */
export const CYCLONE_LOOK = {
  /** Gone from this zoom on, all there below the other. */
  zooms: [9, 6],
  nameSize: 13,
  /** How thick its clouds look from above, and how often they are painted anew. */
  deck: 0.8,
  deckMs: 90,
  /** Side of a mark of its way in CSS pixels. */
  mark: 3,
} as const;

/** Names of great storms, one after another. Order is part of the save format: only append. */
export const STORM_NAMES = [
  'Agatha', 'Bertram', 'Cassia', 'Drusus', 'Elvira', 'Fergus', 'Griselda', 'Hector', 'Isolde', 'Jasper', 'Kunigund', 'Lucius',
  'Morwenna', 'Nestor', 'Ophelia', 'Pontius', 'Quintina', 'Ragnar', 'Sabina', 'Tiberius', 'Ursula', 'Valerian', 'Winifred', 'Xanthe', 'Yorick', 'Zenobia',
] as const;
