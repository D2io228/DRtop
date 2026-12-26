/** What the people of a city think of their crown, in points from 0 to 100. */
export const LOYALTY = {
  /** What a new city starts with, and what one starts with that was handed over in a treaty. */
  start: 62,
  taken: 44,
  /** Points it can change in a year, on its way to where the reasons lead. */
  pace: 14,
  /** Old habit, and the pride of the city where the throne stands. */
  habit: 48,
  seat: 26,
  /** Tiles from the capital that nobody minds, points for each tile more, and at most. */
  distance: [25, -0.2, -26],
  /** Points for each point of a ruler's hand at home, for each year on the throne and at most, and for an empty throne. */
  rule: 1.7,
  reign: [0.8, 12],
  vacant: -14,
  /** Hunger; well-filled stores; people without a bed, by share; soldiers in the streets, by share of the people. */
  famine: -32,
  larder: 8,
  homeless: -24,
  guard: [120, 12],
  /** For each point of weariness of war. */
  weary: -0.3,
  /** Ruled by another people, and for each point their peoples dislike each other. */
  foreign: -8,
  kin: 0.5,
  /** Taken by the sword: points, and years until that is forgotten. */
  conquered: [-24, 8],
  /** For each city beyond so many, and at most. */
  sprawl: [4, -4, -24],
  /** What a god adds to it. */
  blessing: 14,
  curse: -22,
} as const;

/** What people do when they have had enough. */
export const UNREST = {
  /** Below this people gather on the plaza and shout; below that a city may break away; cities that would go along. */
  murmur: 40,
  rises: 24,
  follows: 38,
  /** Below this the people of the capital throw their ruler out. */
  coup: 26,
  /** Chance of it per season, and grown people it takes. */
  chance: 0.24,
  least: 6,
  /** Loyalty of cities that have a new crown, and points a new ruler starts with after a revolt. */
  fresh: 70,
  relief: 24,
  /** Every season a crowd gathers: seconds it stays, share of the people at most, how much they want to, tiles around the hearth. */
  crowd: { lasts: 7, share: 0.7, wish: 0.78, ring: [2.2, 4.4] },
  /** Two who want the same crown: points against a fight, for each point one claim is weaker, for each point of missing stability below a limit, for pride and temper of the one who was passed over; and how many are heard. */
  rival: { peace: -18, gap: -0.6, stable: 58, unrest: 1, pride: 26, war: 26, heard: 8 },
} as const;
