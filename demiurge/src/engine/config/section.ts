/** The cut through the world. Sizes in its own pixels, each of which the panel shows as a square of `pixel` CSS pixels. */
export const SECTION = {
  pixel: 2,
  high: 116,
  /** Milliseconds between two pictures: while the view moves, and while only the magma does. */
  movingMs: 60,
  restMs: 220,
  /** Fewest tiles of the world it shows. */
  least: 24,
  /** Row of the sea, rows of the highest peak above it and of the deepest floor below it. */
  sea: 38,
  up: 32,
  down: 17,
  /** How much low land is raised in the picture: 1 = as it is. */
  lift: 0.72,
  /** Thickness of the crust below the deepest sea, below a coast, and below the highest peaks: mountains have roots. */
  crust: [11, 38, 58],
  /** Tiles to each side whose height counts for the thickness. */
  even: 14,
  /** Rows of soil, of the rock that comes to the surface (least, more), and of each older bed below it. */
  soil: 2,
  top: [7, 6],
  bed: 5,
  beds: 20,
  /** Rows by which beds are folded, in quiet land and where plates press together. */
  fold: [3, 11],
  /** Tiles from one fold to the next. */
  wave: 21,
  /** Tilt of a slab of ocean floor that sinks into the mantle, and its thickness. */
  slab: [0.8, 4],
  /** Chamber below a volcano: rows below the ground, and its size. */
  chamber: { deep: 19, wide: [5, 15], high: [3, 4] },
  /** Metres of a depth of n rows: scale × n ^ power. */
  meters: { scale: 38, power: 1.55 },
  /** Rounds of the mantle per second. */
  flow: 0.05,
} as const;
