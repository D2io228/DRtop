/**
 * What people build. Order is part of the save format: only append.
 * `wood`, `stone` = materials; `work` = strokes of the hammer; `beds` = people who live there;
 * `food`, `goods` = room in storage; `staff` = people who can work there; `era` = age from which
 * people know how to build it; `later` = materials in the skilled and grand look, if they differ.
 */
interface BuildingDef {
  key: string;
  w: number;
  h: number;
  health: number;
  wood: number;
  stone: number;
  work: number;
  beds?: number;
  food?: number;
  goods?: number;
  staff?: number;
  era?: number;
  later?: { wood: number; stone: number };
}

export const BUILDINGS = [
  { key: 'hearth', w: 2, h: 2, health: 0.6, wood: 0, stone: 0, work: 6, beds: 4, food: 40, goods: 30 },
  { key: 'house', w: 2, h: 2, health: 1, wood: 8, stone: 0, work: 14, beds: 5 },
  { key: 'hall', w: 3, h: 3, health: 3, wood: 22, stone: 0, work: 40, beds: 4, food: 120, goods: 80 },
  { key: 'farm', w: 2, h: 2, health: 1, wood: 6, stone: 0, work: 12, food: 30, staff: 2 },
  { key: 'lumber', w: 2, h: 2, health: 1, wood: 6, stone: 0, work: 12, goods: 60, staff: 3 },
  { key: 'quarry', w: 2, h: 2, health: 1.2, wood: 10, stone: 0, work: 16, staff: 3 },
  { key: 'mine', w: 2, h: 2, health: 1.6, wood: 14, stone: 6, work: 24, staff: 3, era: 1 },
  { key: 'store', w: 3, h: 2, health: 1.6, wood: 14, stone: 0, work: 22, food: 240, goods: 180 },
  { key: 'smithy', w: 2, h: 2, health: 1.4, wood: 10, stone: 8, work: 24, staff: 2 },
  { key: 'barracks', w: 3, h: 2, health: 2, wood: 16, stone: 10, work: 30, beds: 4, staff: 8, era: 2 },
  { key: 'temple', w: 3, h: 3, health: 2.6, wood: 18, stone: 16, work: 44, staff: 6, era: 1 },
  { key: 'market', w: 3, h: 2, health: 1.2, wood: 14, stone: 0, work: 18, goods: 80, staff: 3, era: 1 },
  { key: 'dock', w: 2, h: 2, health: 1.2, wood: 8, stone: 0, work: 14, food: 30, staff: 3 },
  { key: 'wall', w: 1, h: 1, health: 2.4, wood: 2, stone: 0, work: 3, era: 2, later: { wood: 0, stone: 2 } },
  { key: 'gate', w: 1, h: 1, health: 2.8, wood: 4, stone: 0, work: 5, era: 2, later: { wood: 1, stone: 3 } },
  { key: 'tower', w: 1, h: 1, health: 3.6, wood: 6, stone: 0, work: 7, era: 2, later: { wood: 1, stone: 5 } },
] as const satisfies readonly BuildingDef[];
export type BuildingKey = (typeof BUILDINGS)[number]['key'];
export const BUILDING = Object.fromEntries(BUILDINGS.map((b, i) => [b.key, i])) as Record<BuildingKey, number>;
/** The same with every field present. */
export const BUILDING_DEFS: ReadonlyArray<Required<Omit<BuildingDef, 'later'>> & Pick<BuildingDef, 'later'>> = BUILDINGS.map((b) => ({ beds: 0, food: 0, goods: 0, staff: 0, era: 0, ...b }));
/** Pieces of a city wall: one tile each, joined to their neighbors. */
export const isRampart = (type: number): boolean => type >= BUILDING.wall;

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
  /** Pieces of a wall: a palisade, then stone. */
  palisade: 0.85,
  rampart: 0.04,
  /** Damage of one burning tile per second to a building of health 1. */
  fire: 0.05,
  /** Damage of a meteor at its center, and how it fades toward the rim. */
  blast: 6,
  /** Years a ruin lies there before grass covers it. */
  ruinYears: 2,
  /** Share of the health below which smoke and holes show. */
  worn: 0.65,
  /** Share of the health an empty building loses per year, and what a stroke of repair brings back. */
  decay: 0.12,
  repair: 0.04,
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
