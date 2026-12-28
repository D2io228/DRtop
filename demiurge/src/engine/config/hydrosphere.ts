/** The one amount of water a world has, and where it is. Depths and thicknesses are height units; 0.01 = 2.2 m. */
export const HYDROSPHERE = {
  /** Runs until every tile has been counted once: a bit more than twice a year. */
  every: 4,
  parts: 64,
  /** Water in ground that is soaked through, under the snow of the season, and in an aquifer that is full. */
  soil: 0.0007,
  snow: 0.0008,
  aquifer: 0.014,
  /** Warm water takes more room: share of the depth per °C. */
  swells: 0.0007,
  /** The sea moves in steps of this size, at most this far in a year; smaller differences wait. */
  step: 0.0009,
  perYear: 0.0022,
  /** Of the water that new land pushes away the floor of the deep sea makes room for this share: it gives way under the load. */
  yields: 0.6,
  deep: 0.07,
  /** Without this share of sea on the map there is no level to speak of. */
  sea: 0.06,
  /** Change that is news. */
  news: 0.0045,
  /** Earth put into the sea (height units × tiles) within a moment that heaves a wave, and how high and wide it gets. */
  heave: { from: 0.12, high: 0.011, most: 0.07, radius: [3, 14] },
} as const;

/** High water comes twice between two midnights of the sky; the highest ones come around the equinoxes. */
export const TIDE = {
  ticks: 220,
  height: 0.0027,
  /** Share of it that is left in the middle of summer and of winter. */
  neap: 0.35,
  /** Bays funnel it: up to this much more in the innermost corner. */
  bay: 0.5,
} as const;

/** Ground water in cells of PLOT tiles: 0 = the wells are dry, 0.5 = what is usual at the place, 1 = it stands at the surface. */
export const AQUIFER = {
  /** One of so many parts of the cells per run. */
  every: 10,
  parts: 15,
  usual: 0.5,
  /** What it takes in per year when the ground above is soaked through, loses in full drought and per °C above the usual. */
  drinks: 0.5,
  /** Soaked ground that every year has anyway: as the world begins, more in wet land; and years in which a place gets used to another climate. */
  normal: [0.05, 0.2],
  learns: 9,
  thirst: 0.17,
  heat: 0.009,
  /** Share per year by which it returns to the usual, and by which neighbors even out through open rock. */
  back: 0.3,
  even: 0.3,
  /** What a stream gets when the wells are dry, and what each full unit adds: 1 in all at the usual level. */
  feeds: [0.45, 1.1],
  /** Moisture of the land between dry and full wells. */
  damp: 0.24,
  /** Mean change since the last count from which the rivers are looked for anew, and the least years between. */
  recount: 0.035,
  years: 2,
  /** Wells: what a full or an empty aquifer adds to or takes from the harm of a drought. */
  wells: 0.5,
} as const;

/** Ice that does not melt in summer, in cells of `cell` tiles. */
export const GLACIER = {
  cell: 4,
  every: 5,
  parts: 40,
  /** It grows where the mean of the year lies below this (°C), towards so much per degree, within these years; at most this thick. */
  line: -8,
  perDegree: 0.011,
  grows: 9,
  most: 0.12,
  /** What melts in a year: always, and per degree above the line. */
  melts: [0.0012, 0.0014],
  /** How it creeps: grows with the cube of its thickness and with the slope of its surface; share of a step it may level per run. */
  creep: 900,
  share: 0.16,
  /** Rock it scours away per year and unit of ice that passes, in the softest rock, and how much of it lies as moraine at its end. */
  /** Ice (height units × tiles) that breaks off as one mountain, and how large it is compared with a floe. */
  berg: 0.6,
  bergs: [1.8, 2.8],
  /** A picture of the ice has 255 steps: so many per height unit. */
  shows: 2600,
  /** Of these 255, from which on nothing grows on it. */
  bares: 60,
  scours: 0.018,
  moraine: 0.7,
  /** Ice from this thickness on crushes what stands, and carries. */
  heavy: 0.006,
  /** It reaches the sea and breaks: tiles from its end into open water where bergs drift, and how often one calves, per year. */
  calves: 3,
} as const;
