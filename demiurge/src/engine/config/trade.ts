import type { RampId } from './palette';

/** Standing trade routes: when they open and end, and what they bring. All years are years of the world. */
export const TRADE_ROUTE = {
  /** Journeys between two towns that make a habit of it, and years after which one of them is forgotten. */
  opens: { land: 2, sea: 2, forgets: 8 },
  /** Most routes of one town: so many, and one more per so many people. */
  most: { base: 2, per: 45, top: 6 },
  /** Years between two caravans that leave the same town on the same route, and between two ships. */
  every: { land: 0.9, sea: 0.7 },
  /** Years without a journey after which a route is given up; years it may be closed by a siege or a plague; robberies within so many years. */
  idle: 7,
  shut: 4,
  robbed: { times: 3, years: 5 },
  /** Years after which nobody asks any more why there is no route here: then it may open again at once. */
  rest: 2,
  /** Seconds between two looks at a route, and share of the last year in what a route is worth per year: journeys take years. */
  look: 2,
  weight: 0.2,
  /** A standing route also takes what nobody needs, but everybody likes to have: up to so many times the reserve of the other town, and more. */
  wares: { fill: 1.7, more: 6, food: 1.35 },
  /** Points of worth that a waiting partner adds to a journey: habits are strong. */
  habit: 9,
  /** The same for a town where somebody has been in the last years, before there is a route: people like to go where they are known. */
  known: 5,
  /** Years a route has to be old for its end to be written down, and to be remembered. */
  tale: [5, 12],
} as const;

/** Gold a journey on a standing route earns each of the two towns, beyond what is bartered. */
export const TRADE_GAIN = {
  base: 0.7,
  /** For every year the route is old, at most. */
  age: { each: 0.05, most: 1 },
  /** For every tile of the way, at most. */
  far: { each: 0.009, most: 1 },
  /** For every kind of goods beyond the first in the last years, at most. */
  goods: { each: 0.22, most: 0.9 },
  /** For a way that is paved or beaten all along; for a bond of friendship; for the risk of the sea. */
  roads: 0.6,
  pact: 0.35,
  sea: 0.4,
  /** Goods of this worth make a full journey; a poorer one earns less, down to this share. */
  full: 34,
  least: 0.35,
  /** Gold after which a town finds no more use for it: so much, and more per head. The nearer it comes, the less a route adds. */
  rich: { base: 8, perHead: 0.32 },
} as const;

/** What travels along with the goods. */
export const TRADE_BRINGS = {
  /** Points of opinion between two kingdoms: per route, per year of its age up to so many, and at most for all of them. */
  opinion: { route: 1.5, year: 0.25, years: 14, most: 10 },
  /** Knowledge per journey between two kingdoms, and for every age the other one is ahead. */
  lesson: 0.35,
  ahead: 0.5,
  /** People a believer talks to on the market of the other town, and how much weaker their words are than a sermon. */
  listeners: 2,
  whisper: 0.55,
} as const;

/** People and animals who travel together. */
export const CARAVAN = {
  /** Share of the load that robbers leave lying on the road. */
  spilled: 0.2,
  /** Travellers and pack animals together, at least and at most; at most so many travellers. */
  size: [2, 5],
  hands: 3,
  /** People from which a town can send hands along. */
  town: 24,
  /** What one animal carries, as a share of the bag of a trader. */
  beast: 0.6,
  /** Tiles around the market from which hands are called, seconds they are waited for, and seconds it takes to load. */
  calls: 20,
  waits: 9,
  loads: 5,
  /** Tiles between two in the row; tiles between two marks of the trail, and how many are kept. */
  gap: 1.2,
  step: 0.25,
  marks: 40,
  /** Tiles behind the leader at which the others are waited for, and at which nobody waits any more. */
  trails: 5,
  lost: 24,
  /** Tiles from which a band of raiders falls upon a caravan, and an army of the enemy. */
  seen: 9,
  army: 8,
  /** Their speed, as a share of a walk. */
  pace: 0.95,
  /** Milliseconds of game time in which its animals appear and vanish. */
  fades: 700,
  /** Lanterns at both ends of the train by night: tiles their light reaches, and how strong it is. */
  lantern: 1.3,
  shine: 0.34,
} as const;

/** Merchants at sea. */
export const VOYAGE = {
  /** Farthest port in tiles as the ship goes: beyond it people would grow old on board. And the worth a tile of the way costs: less than on foot. */
  reach: 210,
  perTile: 0.06,
  /** What a ship makes of its speed on a whole trip, with calms and headwinds, and years of bread it takes along beyond that. */
  slow: 0.55,
  spare: 1,
  /** On the same land a ship is only of use if the way over the water is so much shorter. */
  detour: 0.75,
  /** Least worth of a trip for which a ship is built, and for which one sails. */
  build: 14,
  least: 6,
  /** Trade ships of one town: one, and one more per so many people, at most. */
  ships: { per: 70, most: 3 },
  /** Seconds between two looks at the harbors, and at the prices of other ports. */
  every: 6,
  /** Goods that go on board per half second, and seconds of haggling. */
  crane: 7,
  haggle: 3,
  /** Seconds a crew that is too small waits for others. */
  waits: 26,
  /** Seconds between two trips of a ship. */
  rests: 9,
  /** Tiles before a harbor at which warships of an enemy close it. */
  blockade: 14,
} as const;

/** The map of trade: lines along the ways, and what is written on them. */
export const TRADE_MAP = {
  /** Width of a line in CSS pixels for the poorest and the richest route, and the worth per year of the latter. */
  width: [3, 9],
  rich: 90,
  /** Colors of the goods, in the order of GOODS: farther apart than those of the goods themselves, for thin lines on dark land. */
  colors: ['thatch', 'danger', 'scaleBlue', 'blossom', 'timber', 'marble', 'ironOre', 'gold', 'copperOre', 'gems'] satisfies RampId[],
  /** Darts that run along: length, gap (CSS pixels), and pixels per second of real time; share of the width between the two lanes and the middle. */
  dash: [5, 11],
  pace: 15,
  lane: 0.27,
  /** Tiles by which routes on the same road part, and pixels around a line within which a click counts. */
  bend: 0.45,
  click: 9,
  /** Milliseconds in which a line appears and vanishes, and in which the whole map does. */
  fades: 600,
  opens: 220,
  /** How dark the paper is: under foreign land, wild land and the sea. */
  paper: { owned: 0.5, wild: 0.62, deep: 0.38 },
  /** Where on the line a number may stand, the best place first, as shares of the way. */
  places: [0.5, 0.38, 0.62, 0.28, 0.72],
  /** Size of the numbers and of a dot of the small signs; pixels a line needs for a number; zoom at which caravans and ships speak for themselves. */
  text: 12,
  dot: 1.4,
  room: 70,
  signs: 11,
  /** Routes listed in the legend. */
  rows: 5,
} as const;
