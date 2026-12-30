/** War at sea: ways over the water, landings, and fights between ships. */
export const NAVY = {
  /** The sea roads of the world: ticks between two pieces of work on them, and seconds a finished map of them is good for. */
  lanes: {
    every: 20,
    lasts: 24,
    /** Farthest city across the water in tiles of the voyage, and voyage up to which its people are known by hearsay. */
    reach: 420,
    hearsay: 260,
  },
  /** Where an army goes ashore. */
  beach: {
    /** Farthest from the city in tiles, and what a walk from there may be. */
    reach: 46,
    walk: 90,
    /** Tiles beyond the last houses that are too near, and those that are nearer than anybody likes. */
    least: 7,
    likes: 16,
    /** Tiles from the open water to dry ground. */
    wade: 3,
    /** Share of the ground around it that must be free, and points for each thing that speaks against a place: a step under the walls, thickets and houses, steep ground. */
    free: 0.45,
    costs: { near: 2.5, narrow: 24, steep: 22 },
    /** Tiles between two boats that land side by side, and tiles around the middle of the beach where they look for a place. */
    apart: 5,
    wide: 22,
    /** Tiles from the water at which the banner is planted while the ranks form. */
    inland: 8,
  },
  /** A tile over the sea compared with one on foot; points for the fear of deep water when a war is weighed, and tiles it counts for when an army chooses its target. */
  tile: 0.4,
  dread: -5,
  detour: 40,
  /** Share by which two shores quarrel less over the water between them when it is as wide as it can be. */
  strait: 0.6,

  /** People of an army one transport takes, most transports of one crossing, and how many attackers a ruler wants for each defender. */
  load: 26,
  most: 3,
  odds: 1.5,
  /** Share of the time at sea for which the army needs bread from home. */
  bread: 0.35,
  /** Years after which an army goes with the boats there are, if there are at least so many attackers for each defender. */
  patience: 2.5,
  least: 0.9,
  /** Years without a word from the ruler after which nobody works on a fleet any more. */
  forgets: 0.8,
  /** Hands a harbor calls to the slip while a ship for the war is wanted, besides its fishers. */
  wrights: 3,
  /** Seconds in which everybody has to be on board, ticks between two who climb over the side, seconds a landing may take, and those in which the ranks form on the beach. */
  boards: 55,
  steps: 5,
  /** Seconds from the first one on board for which a fleet waits in port until a storm is over. */
  storms: 90,
  lands: 40,
  forms: 14,
  /** Hands that stay with every boat on a foreign beach. */
  watch: 2,
  /** Years after which an army that has lost its boats looks again whether it is still needed in the city it holds. */
  garrison: 1,
  /** Seconds after which somebody without a boat stops waiting on a foreign shore, tiles they look around for shelter, and people who begin a town of their own there. */
  strands: 40,
  shelter: 130,
  /** Nearest towns whose roads they ask for. */
  asks: 5,
  colony: 6,

  /** Warships. */
  ships: {
    /** Iron it takes besides the wood: ore, or weapons, or tools. */
    iron: 4,
    /** Ships of one harbor in war time, and people from which a city mans another one. */
    each: 1,
    people: 55,
    most: 3,
    /** Largest share of the grown people of a city that goes to sea for it. */
    crew: 0.3,
    /** Seconds the hands have to come on board, seconds of one voyage, and of rest after it. */
    calls: 34,
    trip: [70, 110],
    rests: 16,
    /** Tiles of way the bag of a hand is packed for. */
    packs: 90,
    /** Tiles from the harbor that are patrolled, and how far a warlike captain goes to look for prey. */
    patrol: 34,
    prowl: 190,
    /** Share of the voyages that go to the harbors of the enemy, for a ruler without a temper. */
    hunts: 0.4,
    /** Tiles from which another ship is seen, and beyond which a chase is given up. */
    sight: 17,
    loses: 26,
  },
  /** What each kind of boat is worth as prey, by number of BOATS: fisher, trader, warship, transport. More counts like fewer tiles. */
  prey: [0, 3, 5, 9],

  /** Fights between ships. */
  fight: {
    /** Tiles an arrow flies from a deck, seconds between two arrows of one hand, and force compared with an arrow of a soldier. */
    range: 7.5,
    reload: 2.6,
    arrow: 1.15,
    /** Guns on a warship from this age on: tiles, seconds between two shots of one ship, what an iron ball does to a hull, and how often it finds somebody. */
    guns: { era: 4, range: 11, every: 3.2, harm: 0.11, finds: 0.35 },
    /** Height of a deck, and tiles by which a shot misses, for each tile of the way. */
    deck: 0.9,
    astray: 0.13,
    /** Share of the arrows on a deck that find somebody, what the others do to the hull, and the share of them that burn, from this age on. */
    finds: 0.42,
    prick: 0.012,
    fire: 0.035,
    era: 1,
    /** Harm of a ram at full speed in health of a fishing boat, what it costs the one who rams, least speed for it, and seconds until the next one. */
    ram: 1.15,
    dents: 0.16,
    speed: 1.1,
    again: 5,
    /** Tiles by which a ram moves the other ship. */
    push: 0.55,
  },
  /** A battle at sea is over after so many seconds without a blow; fights within this many tiles are one; with so many ships lost it is a great one. */
  battle: { quiet: 11, near: 30, great: 3 },
  /** Losses (people, and each ship counts as so many) from which it is notable, and historic. */
  losses: { ship: 5, notable: 9, historic: 38 },
  /** Points of score for sinking a ship, as a share of a battle won. */
  score: { fisher: 0.12, trader: 0.25, warship: 0.5, transport: 0.6 },
} as const;

/** War at sea on the screen. */
export const NAVY_LOOK = {
  /** The line from a fleet to the beach it makes for: CSS pixels of a dash and of the gap, its width, pixels per second it runs, and how solid it is. */
  dash: 6,
  gap: 5,
  width: 2,
  runs: 9,
  solid: 0.85,
  /** CSS pixels of a dot of the anchor on the beach. */
  anchor: 2,
} as const;

/** Peoples on both sides of a sea (`wartest … sea`): lands of so many tiles count, with so many bands of each people. */
export const SEA_TEST = {
  seeds: 6,
  years: 80,
  land: 1000,
  bands: 3,
  near: 12,
  step: 24,
  /** Tiles between two spots that are compared when the nearest shores are looked for. */
  grain: 9,
} as const;
