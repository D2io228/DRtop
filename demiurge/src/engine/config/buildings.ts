/** What people build. Order is part of the save format: only append. */
export const BUILDINGS = [
  { key: 'hearth', w: 2, h: 2, health: 0.6 },
  { key: 'house', w: 2, h: 2, health: 1 },
  { key: 'hall', w: 3, h: 3, health: 3 },
  { key: 'farm', w: 2, h: 2, health: 1 },
  { key: 'lumber', w: 2, h: 2, health: 1 },
  { key: 'quarry', w: 2, h: 2, health: 1.2 },
  { key: 'mine', w: 2, h: 2, health: 1.6 },
  { key: 'store', w: 3, h: 2, health: 1.6 },
  { key: 'smithy', w: 2, h: 2, health: 1.4 },
  { key: 'barracks', w: 3, h: 2, health: 2 },
  { key: 'temple', w: 3, h: 3, health: 2.6 },
  { key: 'market', w: 3, h: 2, health: 1.2 },
  { key: 'dock', w: 2, h: 2, health: 1.2 },
] as const;
export type BuildingKey = (typeof BUILDINGS)[number]['key'];
export const BUILDING = Object.fromEntries(BUILDINGS.map((b, i) => [b.key, i])) as Record<BuildingKey, number>;

/** Looks a building can have: simple, skilled, grand. */
export const LOOKS_OF_BUILDINGS = 3;

export const STRUCTURE = {
  every: 5,
  /** Share of the work after which the walls rise, and the roof. */
  phases: [0.15, 0.6],
  /** Highest difference in height under one building. */
  slope: 0.05,
  /** The same while the land below is being changed: beyond this it breaks. */
  breaks: 0.09,
  /** How well each look burns, 0..1, by race: human, elf, dwarf, orc. */
  burns: [[0.95, 0.75, 0.4], [0.8, 0.75, 0.5], [0.35, 0.2, 0.12], [1, 0.9, 0.7]],
  /** Damage of one burning tile per second to a building of health 1. */
  fire: 0.05,
  /** Damage of a meteor at its center, and how it fades toward the rim. */
  blast: 6,
  /** Years a ruin lies there before grass covers it. */
  ruinYears: 2,
  /** Share of the health below which smoke and holes show. */
  worn: 0.65,
} as const;

/** Smoke of hearths and chimneys, puffs per second, and the light of a camp fire in tiles. */
export const SMOKE = {
  hearth: 2.2,
  hearthGlow: 3.4,
  chimney: 2.4,
  /** Damaged houses smolder. */
  hurt: 1.6,
  hurtBelow: 0.65,
} as const;
