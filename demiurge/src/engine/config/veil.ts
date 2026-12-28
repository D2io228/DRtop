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

/** The map of all perils: chances within a hundred years. */
export const HAZARDS = {
  /** A seam: at rest, and what full tension adds. */
  quake: [0.15, 0.75],
  /** At the crater of a volcano, and how far its ash reaches, in radii of the mountain. */
  volcano: 0.85,
  ash: 5,
  fire: 1.1,
  river: 0.75,
  /** Height above the sea that a great wave reaches, tiles inland, and chance on a quiet and on a wild coast. */
  wave: 0.02,
  coast: [0.25, 1.2],
  /** A slope counts from this safety down. */
  slide: 1.6,
} as const;

/** How firm the ground is, by its material. */
export const FIRM = {
  ground: { rock: 1, forest: 0.58, grass: 0.6, soil: 0.52, sand: 0.45, snow: 0.65, water: 0 },
  wet: 0.45,
  roots: 0.12,
  /** Frozen ground is firm, and the water in it is stone. */
  frost: { below: -4, adds: 0.12, wet: 0.2 },
  packed: 0.12,
  /** Harm of a quake to houses on the softest and on the firmest ground. */
  quake: [1.3, 0.75],
} as const;
