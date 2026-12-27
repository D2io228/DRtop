/** The world of forces (docs/PHYSICS.md): what its parts share. Each of them has its own file of numbers. */
export const FORCES = {
  /** Metres that one height unit of water stands for when a depth is told to the player. */
  meters: 220,
  /** Steps of `world.flood` (0..255) per height unit of water: 255 is over the head of a man. */
  flood: 35000,
} as const;
