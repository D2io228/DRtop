/** Quarries, mines and smithies: strokes of half a second, goods per load. */
export const INDUSTRY = {
  quarry: {
    strokes: 6,
    stone: 6,
    /** Share of a full load on soft ground without any rock, and tiles around that count. */
    poor: 0.4,
    reach: 3,
  },
  mine: {
    /** Seconds underground per load, goods of one shift, and what it takes from a deposit (0..255). */
    seconds: 4,
    ore: 6,
    gold: 3,
    gems: 5,
    cost: 2,
    /** Tiles around the entrance in which the veins are worked. */
    reach: 5,
  },
  /** One piece of work of a smith: strokes, what goes in, what comes out. Metal lasts longer than stone. */
  smith: { strokes: 8, wood: 1, ore: 3, stone: 4, fromOre: 6, fromStone: 3 },
  /** Tools and weapons a grown person wears out per year. */
  wear: { tools: 0.3, weapons: 0.12 },
  /** Extra work of people with good tools, extra force of good weapons. */
  tools: 0.4,
  weapons: 0.8,
  /** Fishers with a pier and nets: share of a catch they get on top, and how far they cast (tiles). */
  pier: 0.5,
  cast: 3,
} as const;

/** What a city likes to have in store, per head. */
export const GOALS = {
  wood: { base: 12, perHead: 0.8 },
  stone: { base: 10, perHead: 0.35 },
  /** Share of the room that wood, or stone, may take while something is being built. */
  building: 0.5,
  ore: 10,
  tools: 0.6,
  weapons: 0.3,
  /** People from which a settlement asks for tools and weapons; traders bring the first ones. */
  craft: 10,
  /** Smiths go on until there are this many times as many: the rest is for other cities. */
  export: 2,
} as const;

/** People from which a settlement wants a building, and how many more bring another one. */
export const DEMAND = {
  quarry: { from: 14, each: 70 },
  smithy: { from: 20, each: 80 },
  mine: { from: 24, each: 60 },
  dock: { from: 13, each: 90 },
  market: { from: 26, each: 160 },
  temple: { from: 30, each: 120 },
  mill: { from: 26, each: 90 },
  bakery: { from: 34, each: 90 },
  sawmill: { from: 30, each: 110 },
  pasture: { from: 24, each: 80 },
  weaver: { from: 32, each: 90 },
  pottery: { from: 22, each: 90 },
  vineyard: { from: 44, each: 110 },
  tannery: { from: 38, each: 120 },
  bank: { from: 70, each: 400 },
  well: { from: 12, each: 45 },
  granary: { from: 36, each: 90 },
  warehouse: { from: 52, each: 110 },
  tavern: { from: 28, each: 90 },
  shop: { from: 40, each: 50 },
  bath: { from: 60, each: 150 },
  hospital: { from: 66, each: 160 },
  theatre: { from: 84, each: 260 },
  sewer: { from: 80, each: 90 },
  aqueduct: { from: 90, each: 300 },
  reservoir: { from: 30, each: 999 },
  manufactory: { from: 70, each: 160 },
  stable: { from: 26, each: 110 },
  inn: { from: 22, each: 130 },
  castle: { from: 34, each: 999 },
  arsenal: { from: 28, each: 999 },
  fortress: { from: 16, each: 999 },
  post: { from: 14, each: 999 },
  wainwright: { from: 30, each: 160 },
  shipyard: { from: 44, each: 300 },
  lighthouse: { from: 50, each: 500 },
  school: { from: 30, each: 80 },
  library: { from: 44, each: 600 },
  academy: { from: 58, each: 900 },
  university: { from: 80, each: 1400 },
  press: { from: 60, each: 1200 },
  shrine: { from: 10, each: 90 },
  monastery: { from: 32, each: 260 },
  /** A city of one faith wants a temple earlier. */
  altar: { from: 20, each: 90 },
} as const;

/** Long ways over land. */
export const ROUTES = {
  /** Farthest steps from a city, and years until the way is looked for anew. */
  reach: 170,
  years: 8,
  /** From this ratio between way and distance on people walk from mark to mark, this many tiles apart. */
  detour: 1.3,
  stride: 24,
  /** For armies: cost of a step on open ground, and the most a tile of the way may cost on average. */
  step: 12,
  slow: 20,
} as const;

/** Traders walk from market to market. */
export const COMMERCE = {
  /** Farthest market in tiles, and the least and largest load. */
  reach: 110,
  least: 5,
  bag: 26,
  /** Food a trader takes along, as a share of what the way will cost. */
  ration: 1.4,
  /** Worth of one unit of each good, in the order of GOODS; one piece of gold is worth `coin`. */
  price: [1, 1.2, 1, 0.8, 1.2, 1, 1.5, 2.5, 4, 5, 6, 1.1, 1.5, 7, 1.6, 3.2, 0.7, 2.4, 1, 3, 1.6, 3.4, 26, 14],
  /** A store above its goal by this share can sell; the worth a tile of the way costs. */
  spare: 1.25,
  perTile: 0.12,
  /** Hungry cities come first. */
  mercy: 3,
  /** Seconds at the stall of the other city. */
  bargain: 3,
} as const;

/** Hunger of a whole city: average need from which it is called a famine, and the people it takes. */
export const FAMINE = { from: 0.72, people: 6, over: 0.45 } as const;
