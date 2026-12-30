/** The atlas of the past: who held which land in which year. */
export const ATLAS = {
  /** Sides of a plate in cells; every cell stands for the tile in its middle. */
  side: 160,
  /** Looks of the Chronicle between two plates, and plates it holds. Then every second one of the older half goes, as with the counts. */
  every: 2,
  most: 360,
  /** Things that happened shown below the map, and their least weight. */
  told: 5,
  weight: 2,
  /** Groups in the list below the map. */
  named: 8,
  /** Years back with which the card of a kingdom compares its land. */
  back: 10,
  /** Share of the color of a group over the paper, on land and at sea; how much darker a border is. */
  veil: 0.82,
  deep: 0.35,
  /** Meters above the sea from which land is drawn as mountains. */
  high: 1700,
  /** People from which a town has a big dot. */
  city: 60,
} as const;
