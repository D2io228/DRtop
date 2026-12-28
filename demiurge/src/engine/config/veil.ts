/** What a great star does beyond its crater: glare, a shock wave, and dust that hides the sun for years. */
export const VEIL = {
  /** Radius of a crater from which on dust reaches the upper air, and with which it is as bad as it gets. */
  from: 7,
  full: 14,
  /** Degrees that the worst takes from every place, years it lasts: least and most; and the coldest that several stars make. */
  degrees: 9,
  years: [2, 6],
  most: 12,
  /** Share of the sunlight that one degree of such cold takes along, and the most of it. */
  dims: 0.075,
  darkest: 0.72,
  /** From this share on it is told. */
  told: 0.12,
  /** What is left of red, green and blue in the light of the day below the thickest dust. */
  tint: [0.72, 0.6, 0.5],
} as const;

export const SHOCK = {
  /** How far it is felt, in radii of the crater; tiles per second; how fast it weakens with the way. */
  reach: 8,
  pace: 34,
  fades: 1.5,
  /** Trunks feel it as a gust of this force; houses lose this share of their health; what stands on two or four legs is thrown and hurt. */
  gust: 3,
  harm: 0.9,
  throws: 9,
  hurts: 0.3,
  /** Puffs of dust per tick along its front. */
  puffs: 16,
  /** Weaker than this it is only heard. */
  least: 0.07,
} as const;

export const GLARE = {
  /** How far it sets things on fire, in radii of the crater, chance at the edge of the crater, and flames at most. */
  reach: 6,
  chance: 0.5,
  most: 130,
  /** Hills between the star and a place give shade: height units above the line of sight. */
  shade: 0.05,
  /** How much of a turn one fire covers (parts of the circle). */
  fires: 8,
} as const;
