/** What hangs on the walls of an armory, by number of the age: shares of the ranks, and what it does to a blow. */
export interface Armory {
  /** Share of an army that rides, as far as there are horses; the hedge of spears and pikes among those on foot. */
  readonly riders: number;
  readonly pikes: number;
  /** Share of the shooters who carry a gun instead of a bow. */
  readonly guns: number;
  /** What a shot from a bow or a crossbow is worth, and what of a blow comes through the armor of a soldier. */
  readonly bows: number;
  readonly armor: number;
}

export const ARMORY: readonly Armory[] = [
  { riders: 0, pikes: 0, guns: 0, bows: 0.85, armor: 1 },
  { riders: 0, pikes: 0.04, guns: 0, bows: 0.88, armor: 0.99 },
  { riders: 0, pikes: 0.08, guns: 0, bows: 0.92, armor: 0.98 },
  { riders: 0.08, pikes: 0.1, guns: 0, bows: 0.95, armor: 0.96 },
  { riders: 0.14, pikes: 0.2, guns: 0, bows: 1, armor: 0.92 },
  { riders: 0.14, pikes: 0.32, guns: 0, bows: 1.05, armor: 0.88 },
  { riders: 0.24, pikes: 0.18, guns: 0, bows: 1.15, armor: 0.85 },
  { riders: 0.26, pikes: 0.26, guns: 0, bows: 1.35, armor: 0.8 },
  { riders: 0.18, pikes: 0.42, guns: 0.6, bows: 1.2, armor: 0.88 },
];

/** Riders, pikes and guns in a fight. */
export const WEAPONS = {
  /** A rider who has room comes in at a run: seconds since the last blow, what that blow is worth, and against a hedge of pikes; what a pike does to a rider. */
  charge: { rest: 3.5, force: 2.1, hedge: 0.7, stopped: 1.8 },
  /** Riders overtake those who walk: compared with somebody on foot. */
  pace: 1.35,
  /** A gun: tiles, harm compared with an arrow, seconds to load it, how often it misses more than a bow; shots in the bag; wetness of the air from which powder does not burn; heart that a volley takes. */
  gun: { range: 7.5, force: 2.6, every: 5.2, astray: 1.25, shots: 14, wet: 0.25, frightens: 0.35 },
  /** What an arsenal adds: people it can arm more, and shots in every bag. */
  arsenal: { levy: 0.2, shots: 1.6 },
} as const;

/** Castles and fortresses: what of a stone or a ram a wall in their shelter still feels, arrows from their top; tiles to a foreign town from which a border is guarded, and how good a neighbor has to be to need no guard; what is left of a way for the carts of an army that sets out from one. */
export const KEEP = { soft: 0.7, range: 11, force: 1.3, high: 3.4, border: 46, trusts: 15, supply: 0.6 } as const;
