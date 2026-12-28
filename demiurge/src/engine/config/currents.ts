/** Currents of the ocean, solved in cells of PLOT tiles: wind drives them, the turning of the world crowds them on western shores. */
export const CURRENTS = {
  /** Friction of the water, and how strongly the turning world pushes the great gyres to the west. */
  drag: 1,
  spin: 0.55,
  sweeps: 70,
  over: 1.5,
  /** Tiles per second per unit of the solution, and the most. */
  pace: 0.12,
  most: 1.5,
  /** Warmth that a current carries: passes, how much stays with the water per cell, and the largest difference in °C. */
  warm: 50,
  mix: 0.35,
  loses: 0.09,
  degrees: 6,
  /** How far it is felt inland: share that is left from one cell to the next, and cells. */
  inland: 0.72,
  cells: 6,
  /** Moisture per °C: warm water steams, cold water keeps the rain away from its coast. */
  damp: 0.014,
  /** Share by which it moves a hull and what floats. */
  carries: 0.8,
} as const;

/** Whirlpools: where currents pass each other in a narrow sea and the tide runs through. */
export const WHIRLPOOL = {
  every: 10,
  /** Most at a time, tiles between two, least shear of the currents (tiles per second between two cells) and least depth. */
  most: 3,
  apart: 48,
  shear: 0.34,
  depth: 0.045,
  /** From this strength on it is there: the tide has to run. */
  opens: 0.42,
  radius: [3, 6.5],
  /** Tiles per second at its rim, and share of it that goes inwards. */
  swirls: 2.6,
  pulls: 0.45,
  /** Damage per second to a boat at its eye. */
  breaks: 0.16,
} as const;
