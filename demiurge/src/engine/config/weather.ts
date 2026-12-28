/** Fronts, rain, thunder and fallen snow (Phase 5). Lengths in tiles, times in ticks, unless something else is said. */
export const WEATHER = {
  /** The weather moves on every so many ticks. */
  every: 4,
  /** Tiles per cell of the maps of clouds and rain. */
  cell: 4,
  /** Side of the map for which lengths and paces are meant. Both grow with its square root. */
  side: 384,
  /** Tiles per tick at which the air travels, in calm and in a full storm; and how soon it follows the wind. */
  pace: [1.05, 1.8],
  turn: 0.014,
  /** Fronts that are under way at once, at most: on small, middle and large worlds. */
  most: [1, 2, 3],
  /** Fronts born per year on a small world and on a large one, and what each season makes of it. */
  births: [1.5, 2.4],
  season: [1, 1.35, 1.15, 0.95],
  /** Half the length of a front as a share of the map, and half its depth in tiles; a storm is shorter and deeper. */
  length: [0.34, 0.54],
  depth: [50, 68],
  storm: { length: 0.62, depth: 1.25 },
  /** How far its arms trail behind its middle, as a share of its length. */
  bow: [0.16, 0.42],
  /** Share of the depth over which clouds thicken at the head and thin out at the tail. */
  lead: 0.6,
  trail: 0.8,
  /** Size of the showers in it, and how much they differ. */
  shower: 21,
  uneven: 2.3,
  /** How thick the clouds are in the middle, and how much of that the edges lack. */
  thick: 1.5,
  thin: 0.42,
  /** Ticks until a front has grown, a called one, and until a dying one is gone. */
  grow: 70,
  called: 30,
  /** Of so many called ones the one comes whose clouds are thickest over the place. */
  tries: 8,
  fade: 80,
  /** Water it loses per run over land that is rained on, and takes up over the sea; below `dry` it dies. */
  loss: 0.017,
  refill: 0.007,
  dry: 0.16,
  /** Moisture of the land at which nearly nothing reaches the ground, and at which all of it does. */
  thirst: [0.1, 0.32],
  desert: 0.05,
  /** More rain where the air has to rise (per unit of land height), within these limits. */
  lift: 7,
  slope: [0.45, 1.8],
  /** Chance that a summer front is a thunderstorm, by season, where the land below is this warm; and that hardly any rain falls from it. */
  thunder: [0.45, 0.85, 0.3, 0],
  warm: 8,
  drought: 0.55,
  virga: 0.05,
} as const;

/** What the rain of a front does to the land. The player's cloud pours harder (`RAIN`). */
export const SHOWER = {
  /** Added to the wet layer per visit, and the most it brings there. Every tile is visited once in `visits` runs. */
  wetting: 46,
  most: 150,
  visits: 4,
  /** Rain that counts as such, and as heavy rain. */
  least: 0.06,
  heavy: 0.62,
} as const;

/** Snow that has fallen from a front lies on top of what the season brings. */
export const DRIFTS = {
  /** It snows where the air is colder than this under the clouds; two degrees above it is only sleet. */
  below: 1,
  sleet: 1.6,
  /** Degrees by which a front cools the air below it, and one that was called to bring snow. */
  chill: 1,
  called: 40,
  /** Added per visit in full snowfall, and lost: by itself, per degree above freezing, and in the rain. */
  fall: 95,
  settle: 4,
  melt: 11,
  /** Deep snow does not vanish in a moment, however warm it is. */
  thaw: 34,
  washed: 40,
  /** Share of its pace a walker loses in the deepest snow; ways are kept half free. */
  slow: 0.2,
} as const;

/** Bolts of the thunderstorms that cross the land. */
export const THUNDER = {
  every: 4,
  /** Chance per run for a bolt out of the rain, and for a dry one that sets the land on fire, for a storm on the reference map. */
  wet: 0.16,
  dry: 0.31,
  /** Light and sound of a bolt, against one that a god throws: there are many of them. */
  force: 0.4,
  /** Hardest rain in which a bolt still counts as dry. */
  rain: 0.14,
  /** Places it looks at before it takes the highest, and how far around each; how much towers, trees, lone trees, roofs and chance count. */
  samples: 10,
  around: 3,
  tower: 0.9,
  roof: 0.4,
  tree: 0.35,
  alone: 0.35,
  height: 0.9,
  prominence: 14,
  chance: 0.5,
} as const;

/** The clouds of a fair day. They exist only for the eye. */
export const FAIR = {
  /** Mean distance between two places where a cloud can be, and the margin around the map in which they come and go. */
  spacing: 50,
  margin: 56,
  /** Tiles per second with a calm and with a strong wind. */
  drift: [3.2, 8.5],
  /** Share of the places that carry a cloud over the driest and the wettest land, and by season. */
  cover: [0.05, 0.8],
  sea: 0.55,
  season: [1.05, 0.8, 1.1, 1.2],
  /** How far the shadow lies from the cloud, to the south-east, and how soft it is. */
  shadowX: 5,
  shadowY: 8,
  soft: 3,
  /** Seconds a cloud takes to form or to dissolve. */
  formS: 2.5,
} as const;

/** How the sky is drawn. */
export const SKY_LOOK = {
  /** Clouds are seen from above only when far away: gone at the first zoom, all there at the second. */
  gone: 6,
  full: 3.4,
  fair: 0.58,
  deck: 0.55,
  /** Darkness of the shadow of a fair cloud, below a front, and below a thunderstorm. */
  shadow: 0.3,
  shadowColor: '#172150',
  gloom: 0.4,
  gloomStorm: 0.55,
  gloomColor: '#1b2338',
  /** By night the shadows of clouds lose this share of their strength, and the gloom below fronts half as much. */
  moonless: 0.7,
  /** How strongly the flicker inside a thundercloud lights the land below it at night. */
  sheetFalls: 0.22,
  /** The clouds of a front are painted anew this often, a little per frame. */
  deckMs: 420,
  sliceMs: 0.9,
  /** Distance between its tufts, and their radii in thin and in thick clouds. */
  tuft: 6.5,
  tuftSize: [3.5, 9.5],
  /** Summer lightning inside the clouds: flashes per second and storm, how long one lasts, and its radius in tiles. */
  sheet: 1.3,
  sheetMs: 420,
  sheetRadius: 30,
  /** Length of a bolt from far away, in tiles. */
  bolt: 40,
  /** Lightning lights up the ground below by this share of the gloom. */
  flicker: 0.6,
} as const;

/**
 * Falling rain and snow: a baked pattern that scrolls below a mask of cells, never single drops.
 * Sizes in native pixels, speeds in native pixels per second.
 */
export const DOWNPOUR = {
  /** It fades in between these zooms, while the clouds above fade out. */
  from: 3.8,
  full: 5.6,
  /** Side of the pattern, and of a cell that shows a piece of it. */
  tile: 128,
  cell: 32,
  /** Steps between a few drops and all of them. Every step adds drops to the ones before. */
  levels: 7,
  /** Farther drops first; the near ones only show from this zoom on. */
  rain: [
    { count: 330, long: [3, 6], speed: 215, alpha: 0.46, from: 0 },
    { count: 190, long: [6, 10], speed: 310, alpha: 0.66, from: 7 },
  ],
  snow: [
    { count: 170, size: 1, speed: 17, sway: 5, alpha: 0.75, from: 0 },
    { count: 95, size: 1, speed: 25, sway: 8, alpha: 0.95, from: 0 },
    { count: 34, size: 2, speed: 34, sway: 11, alpha: 0.95, from: 7 },
  ],
  /** Sideways pixels per pixel of fall in the strongest wind, and steps between upright and that. */
  slant: 0.7,
  slants: 5,
  /** So many more steps in a great storm, and how soon the slant follows the wind (per second). */
  steeper: 2,
  follow: 1.2,
  /** Snow is carried along by a full storm this fast. */
  drift: 34,
  /** Share of it that is left for calm eyes. */
  calm: 0.5,
  /** Splashes: distance between two places in CSS pixels, share that is alive at once in heavy rain, and how long one lasts. */
  splashEvery: 40,
  splashShare: 0.55,
  splashMs: 260,
  ringMs: 620,
  splashFrom: 7.5,
} as const;

/** Banks of fog at dawn, in the valleys and along the waters of humid lands. */
export const FOG = {
  /** It rises, is thick, thins out and is gone at these places of the day (as in DAYLIGHT: 1..2 night, 2..3 dawn, 3..4 day). */
  hours: [1.55, 2.15, 2.8, 3.2],
  /** Land counts as a valley from so much to so much below the mean height of what is around it (in cells of the weather). */
  around: 3,
  valley: [0.012, 0.045],
  /** Fog along rivers reaches this many tiles. */
  bank: 7,
  /** Moisture from which it forms and at which there is plenty; the air it needs in °C, and how soon it ends beyond. */
  moisture: [0.3, 0.52],
  air: [-7, 23],
  soft: 6,
  /** Mean distance between two banks in tiles, and pixels per tile of their pictures. */
  spacing: 6,
  grain: 4,
  variants: 6,
  /** How far they creep to and fro (tiles), how long that takes (seconds), and how much wind and rain leave of them. */
  creep: 3,
  creepS: 26,
  wind: 0.45,
  alpha: 0.78,
  /** From far away the whole map has one picture of fog; between these zooms the banks take over. */
  far: 0.62,
  zooms: [3.4, 5],
  sliceMs: 0.8,
  fadeS: 1.2,
} as const;

/**
 * `yeartest`: ticks between two looks at every so many-th tile; the rain that counts. Then what a year must be:
 * so much whiter in winter (share of the land) and warmer in summer (°C), so many fronts a year that travel
 * so far (share of the map), and so much of the map wet in every season.
 */
export const YEAR_TEST = { seeds: 2, years: 20, every: 25, step: 101, drop: 0.08, whiter: 0.12, warmer: 9, fronts: 1.5, travel: 0.6, wet: 0.01 } as const;

/** Words for how strong something is: shares of the most there can be. */
export const FORCE = { rain: [0.3, 0.62], wind: [0.25, 0.45, 0.72], cloud: 0.2 } as const;
