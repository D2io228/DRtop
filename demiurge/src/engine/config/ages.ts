/** Deep time: ages of the earth go by in seconds. */
export const AGES = {
  /** Years that can be passed at once, and beats of the plates in them. The longer the leap, the calmer the plates. */
  spans: [
    { years: 1000, beats: 5 },
    { years: 10_000, beats: 14 },
    { years: 100_000, beats: 34 },
    { years: 1_000_000, beats: 72 },
  ],
  /** Tiles that the fastest plate moves in one beat, on a world 256 tiles wide, and years of lifting and sinking in it. */
  stride: 2,
  beatYears: 170,
  /** How much of the lifting and of the sinking at seams an age keeps: most of it is taken back before the next beat. */
  rises: 0.7,
  sinks: 0.12,
  /** Most a plate turns in one beat, in radians, and how soon one turns back whose land would leave the world. */
  turn: 0.14,
  home: { from: 0.3, back: 0.35 },
  /** Tiles by which the edges of plates wind. */
  winding: 24,
  /** Height of new ocean floor where plates part, of old floor, and how fast it sinks from one to the other. */
  floor: { young: 0.24, old: 0.1, sinks: 0.06 },
  /** Share of the way down to the floor that every tile of a rent goes. */
  stretch: 0.12,
  /** Land lower than this (height units below the sea) dives below; what is higher piles up, with this share of its height. */
  dives: 0.07,
  piles: 0.45,
  /** Height from which a range is too heavy for its roots, share of the excess that flows out to all sides in a beat, and how far, in tiles. */
  heavy: 0.66,
  flows: 0.22,
  apart: 7,
  /** Mean height of the land above the sea that its roots can carry. */
  calm: 0.11,
  /** Volcanoes: chance per beat of one where ocean floor dives, hot spots that the plates pass over, beats between two of theirs. */
  arcs: 0.55,
  spots: 2,
  rest: 4,
  cone: { radius: [3, 6], high: [0.1, 0.24] },
  /** Rivers: share of the way down to the next tile that a beat takes from the smallest brook. It grows with the root of the water. */
  cut: 0.034,
  /** Rounding of slopes per beat, share of a lake that fills with silt, and of the silt that stays on low land. */
  creep: 0.07,
  fills: 0.3,
  stays: 0.05,
  /** Height above the sea up to which land counts as low, most of silt there per beat, and how high a delta gets. */
  low: 0.05,
  layer: 0.003,
  delta: 0.006,
  /** How deep silt stays below the sea where all around is deep, and most of it per beat on one tile. */
  shoal: 0.015,
  lands: 0.02,
  /** Wear after which older rock lies open, and silt that covers what was there. */
  opens: 0.035,
  covers: 0.012,
  /** Height above the sea up to which waves take a tile that stands alone in them, and how deep they leave it. */
  waves: { reach: 0.09, leaves: 0.02 },
  /** Tiles from the edge of the world where land sinks below the sea. */
  rim: 14,
  /** Milliseconds between two pictures of it. */
  pictureMs: 60,
} as const;
