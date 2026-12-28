/** Highs and lows, and the masses of warm and cold air between them. Pressure is given in hPa. */
export const PRESSURE = {
  /** Ticks between two looks, and side of its cells in tiles. */
  every: 20,
  cell: 8,
  mean: 1013,
  /** How soon a barometer takes the pressure of today for granted, per look; hPa that count as rising, as a high and as a low. */
  forgets: 0.12,
  turns: 1.5,
  tells: [5, -5],
  /** hPa less per degree that the air is warmer than elsewhere, and share of the seasons that the sea goes along with. */
  degree: 0.62,
  sea: 0.35,
  /** Passes that spread it over the neighborhood. */
  even: 5,
  /** hPa missing in the middle of the clouds of each kind, and of a great storm. */
  low: { rain: 13, storm: 21, snow: 24, tempest: 27 },
  swirl: 64,
  /** Size of a low, as a share of the length of its front, and how far behind the clouds it lies (share of their depth). */
  wide: 0.8,
  behind: 0.5,
  high: {
    /** So many at once by size of the world, and births per year. */
    most: [1, 2, 3],
    births: [1.6, 2.4, 3.4],
    force: [9, 24],
    /** Half its size as a share of the side of the world, and years it stays. */
    radius: [0.16, 0.3],
    years: [0.2, 0.75],
    /** Share of the pace of the high air at which it drifts. */
    pace: 0.12,
    /** What a drought has above it. */
    drought: 22,
  },
  /** hPa above the mean from which on clouds dissolve, and at which none are left; share of the rain they lose then. */
  clears: [5, 20],
  dry: 0.85,
  /** Wind (1 = a full gale) per hPa and tile of slope on a medium world, the share of it that flows straight into a low, and the most of it. */
  wind: 1.15,
  into: 0.38,
  most: 0.42,
  /** Degrees that a front brings along at most, those a cold front adds, tiles that its air has come, share that arrives per look, and what stays of it. */
  mass: 7,
  bite: 3,
  fetch: 150,
  brings: 0.22,
  keeps: 0.965,
} as const;

/** What covers the ground makes its own air: degrees, at full cover. */
export const MICROCLIMATE = {
  /** Ticks between two counts of a row of cells. */
  every: 3,
  /** Woods are cooler in summer and milder in winter, bogs are cool, towns warm, deserts swing with the seasons. */
  woods: -2.2,
  shelter: 0.8,
  bog: -1.8,
  town: 3.2,
  desert: 2.6,
  /** Share by which woods add to the rain that falls on them. */
  rain: 0.16,
} as const;

/** Sand and dust that a hard wind lifts from bare dry ground. */
export const DUST = {
  every: 20,
  /** Wind from which on it is lifted, how much per look, and the share that stays in the air. */
  from: 0.5,
  lifts: 0.55,
  keeps: 0.93,
  /** Without wind it falls: share that stays then. */
  calm: 0.72,
  /** Tiles per second that it travels in a full gale. */
  pace: 5.5,
  /** How much rain washes out, and how much of the light it takes (degrees). */
  wash: 0.75,
  cool: 7,
  /** From here on it is a storm; cells of it worth a word, and cells below which it is over. */
  storm: 0.4,
  worth: 7,
  over: 2,
  /** Pace that is left in the thick of it, chance per look that a crop is smothered, and where people hide. */
  slow: 0.55,
  smothers: 0.05,
  dread: 0.45,
  hide: 0.9,
} as const;

/** Smoke of fires that have grown large. */
export const SMOG = {
  every: 10,
  /** Burning tiles from which on it counts, what one cell in full flames gives per look, and the most of that. */
  least: 24,
  gives: 1.5,
  most: 0.5,
  pace: 5,
  from: 0.4,
  keeps: 0.94,
  calm: 0.9,
  wash: 0.4,
  cool: 5,
  /** So thick that nobody stays, and ticks between two warnings. */
  dread: 0.34,
  silent: 300,
} as const;

/** Fog that lies for days: over still, damp land below clear skies, and where warm air meets cold water. */
export const MIST = {
  every: 40,
  /** Wind that lets nothing gather, and the air it needs in °C with how softly that ends. */
  wind: 0.34,
  air: [-7, 15],
  soft: 5,
  /** Damp ground (moisture) from which on it can gather, and where there is plenty. */
  damp: [0.42, 0.68],
  /** Water colder than its latitude by this much (degrees) has fog above it. */
  cold: [1.2, 3.5],
  /** hPa above the mean at which the nights are clear enough. */
  clear: [2, 14],
  comes: 0.12,
  goes: 0.25,
  /** Share of their pace that boats keep in the thickest, and what it takes of the dryness of wood. */
  boats: 0.6,
  /** Share from which on anybody would call it fog, and how much of the light it takes at its thickest: near and far. */
  shows: 0.12,
  look: [0.8, 0.5],
  damps: 0.5,
} as const;

/** Hail from warm thunderstorms: sizes in cm. */
export const HAIL = {
  every: 10,
  /** Share of the thunderstorms that carry any, at 14 and at 26 °C. */
  chance: [0.12, 0.6],
  warm: [12, 26],
  /** The least, the mean on top of it, and the most. */
  least: 0.6,
  mean: 1.7,
  most: 10,
  /** Half the width of its swath in tiles, and seconds that it falls. */
  width: [5, 12],
  seconds: [5, 12],
  /** Stones that count per second and tile, and the size from which on they break crops, roofs and bones. */
  stones: 0.035,
  crop: 0.9,
  roof: 3,
  bones: 4,
  harm: 0.05,
  bruise: 0.055,
  /** Worth a word: crops, roofs, or this size. */
  worth: { crops: 8, roofs: 3, size: 5 },
} as const;

/** Electric charge that builds up in a cloud: per second in the warmest and strongest updraft, the share a bolt takes, and the strikes it makes likely. */
export const CHARGE = { gains: 0.3, warm: [4, 26], cold: 0.25, bolt: 0.3, eager: 1.9 } as const;
