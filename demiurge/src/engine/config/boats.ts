/** What people sail in. Saved by number: only append. */
export interface BoatDef {
  readonly key: string;
  /** Length and width of the hull in tiles. */
  readonly long: number;
  readonly wide: number;
  /** Tiles per second in a light wind from the side, how fast it gathers way, and turns (radians per second). */
  readonly speed: number;
  readonly pull: number;
  readonly turn: number;
  /** How much of its speed it owes to the wind, 0..1: the rest are oars. */
  readonly sail: number;
  /** Hands it cannot leave without, and those there is a bench for; people it can carry besides them. */
  readonly crew: readonly [least: number, most: number];
  readonly room: number;
  /** Goods it can carry. */
  readonly hold: number;
  /** Blows it can take, against 1 for a fishing boat. */
  readonly strong: number;
  /** Height of waves from the side that it can take before water comes over the rail, 1 = the sea of an ordinary storm. */
  readonly waves: number;
  /** Wood it is made of, strokes of a hammer until it floats, and the age its people must have reached. */
  readonly wood: number;
  readonly work: number;
  readonly era: number;
}

export const BOATS = [
  { key: 'fisher', long: 2.6, wide: 1, speed: 2.3, pull: 1.6, turn: 1.9, sail: 0.4, crew: [1, 2], room: 0, hold: 72, strong: 1, waves: 0.5, wood: 14, work: 34, era: 0 },
  { key: 'trader', long: 4, wide: 1.7, speed: 2.7, pull: 1, turn: 1.2, sail: 0.7, crew: [2, 4], room: 2, hold: 120, strong: 2, waves: 0.75, wood: 34, work: 70, era: 1 },
  { key: 'warship', long: 5, wide: 1.4, speed: 3.5, pull: 1.5, turn: 1.4, sail: 0.35, crew: [6, 12], room: 0, hold: 40, strong: 3, waves: 0.66, wood: 46, work: 90, era: 1 },
  { key: 'transport', long: 4.8, wide: 2, speed: 2.3, pull: 0.8, turn: 1, sail: 0.6, crew: [2, 4], room: 24, hold: 60, strong: 2.5, waves: 0.85, wood: 44, work: 80, era: 1 },
] as const satisfies readonly BoatDef[];
export type BoatKey = (typeof BOATS)[number]['key'];
export const BOAT = Object.fromEntries(BOATS.map(({ key }, k) => [key, k])) as Record<BoatKey, number>;
export const BOAT_DEFS: readonly BoatDef[] = BOATS;

/** How boats behave, whatever they are for. */
export const SAILING = {
  /** Most boats of a world, people that find a place in one of them, and marks of a planned way. */
  most: 384,
  seats: 28,
  marks: 48,
  /** Tiles per side of a cell of the sea map, and cells of water from which a harbor is worth its name. */
  cell: 2,
  least: 220,
  /** Cells of the sea map worked on per tick, for a new map and for a new way; ways kept ready. */
  survey: 4500,
  search: 3600,
  ways: 40,
  /** Extra cost of a cell right at the shore, and one farther out: nobody likes to scrape along rocks. */
  shy: [0, 4, 1],
  /** How much a full wind adds from behind, and takes from ahead. */
  wind: 0.4,
  /** Tiles from a mark at which the next one counts, and from the goal at which it is reached. */
  close: 1.3,
  there: 0.22,
  /** Tiles before the berth over which it loses its way. */
  brake: 3.2,
  /** Seconds without getting anywhere before it looks for another way, and tries before it gives up. */
  stuck: 5,
  tries: 4,
  /** Boats keep this many tiles apart (added to half of both lengths), and how strongly. */
  apart: 0.5,
  push: 0.9,
  /** Seconds a crew waits for the last hand, for the slide into the water, for going down. */
  wait: 9,
  launch: 2.4,
  sinks: 5,
  /** Years until a boat without an owner falls apart. */
  rots: 3,
  /** Tiles a crew without a harbor looks for a beach. */
  beach: 40,
  /** Seconds after which it is known who has drowned. */
  toll: 26,
} as const;

/** What hurts a boat, as a share of the health of a fishing boat. */
export const BOAT_HARM = {
  bolt: 0.7,
  /** Lost per second in flames; chance per second that the crew puts them out; that a fire on the quay leaps over. */
  burn: 0.055,
  douse: 0.1,
  leap: 0.12,
  /** A falling star within its blast, at the edge of the crater. */
  blast: 2.4,
  breath: 0.02,
  /** Waves this high keep boats at home, and so do thunderclouds or a blizzard this thick; what the sea of the worst storm takes per second, and a tornado. */
  rough: 0.42,
  storm: 0.02,
  whirl: 0.9,
  /** Health won back per year at a quay, and wood for a whole new hull. */
  mend: 0.8,
  /** Below this a hull looks battered; below the other one it goes home at once. */
  worn: 0.6,
  retreat: 0.45,
} as const;

/** A dock and its boats. */
export const HARBOR = {
  /** Most fishing boats of one dock, people of the city per boat, and hands of the trade that a boat needs. */
  boats: 3,
  people: 15,
  perBoat: 2,
  /** Wood that stays in store when a keel is laid, and seconds between two looks at the harbor. */
  spare: 6,
  every: 5,
  /** Tiles between two docks of a city, at least. */
  apart: 8,
  /** Tiles from the head of a pier to open water, at most. */
  gate: 7,
  /** Tiles from the plaza within which a place for a pier is looked for beyond the last houses. */
  beyond: 3,
  /** Share of a boat finished with one stroke of the hammer comes from its `work`; strokes at a time. */
  strokes: 6,
} as const;

/** How boats fish. */
export const FISHING = {
  /** Tiles sailed at most to a shoal (as the boat goes), and tiles around the dock left to those with a rod. */
  reach: 80,
  near: 6,
  /** Places compared before setting out. */
  looks: 120,
  /** Tiles around the boat the net covers, seconds per haul, share of the fish it brings up, and what it leaves. */
  net: 2,
  haul: 3.4,
  share: 0.3,
  leaves: 26,
  /** Fish of the layer (0..255 per tile) that make one piece of food. */
  perFood: 52,
  /** The least a haul must bring to go on here, and seconds at sea after which everybody wants to go home. */
  poor: 3.2,
  trip: 46,
  /** Food each hand takes along for the evening. */
  supper: 1,
  /** Tiles drifted between two hauls. */
  drift: 1.1,
  /** Pieces one hand carries from the quay to the store. */
  basket: 8,
  /** Food a hand on a boat brings home per year, for planning. */
  yields: 17,
  /** Share of its food a town with boats takes from the sea, if there are benches enough. */
  diet: 0.6,
  /** One hand in this many people goes to sea when there is nothing more urgent. */
  each: 8,
} as const;

/** How boats are drawn. */
export const BOAT_LOOK = {
  /** Height of the waves in native pixels, and how often they come (per second). */
  bob: 1.1,
  wave: 0.42,
  /** Strokes of a flapping sail per second. */
  flap: 5,
  /** Marks of foam behind a boat: how many are kept in all and drawn at once, tiles between two, seconds they last, tiles they spread per second. */
  marks: 8000,
  crowd: 3000,
  every: 0.17,
  lasts: 2.9,
  widens: 0.3,
  /** Least speed (tiles per second) that leaves a wake. */
  from: 0.35,
  /** Opacity of the reflection and of the shadow of the hull. */
  mirror: 0.3,
  /** The lantern at the mast by night: tiles its light reaches, and how strong it is. */
  lantern: 1.5,
  shine: 0.34,
  /** Gulls that follow a boat with fish on board, and their circle in tiles. */
  gulls: 3,
  circle: 1.7,
  /** Seconds between two cries. */
  cry: 6,
  /** Milliseconds per frame for pictures of boats that have not been seen before. */
  bake: 2,
  /** From this zoom on a hull can be picked by its outline. */
  reachPx: 14,
} as const;
