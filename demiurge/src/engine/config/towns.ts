import { BUILDING_DEFS, type BuildingKey } from './buildings';

/** Parts of a town. Part of the save format: only append. */
export const QUARTERS = ['plaza', 'noble', 'merchant', 'craft', 'harbor', 'temple', 'guard', 'poor', 'fields'] as const;
export type QuarterKey = (typeof QUARTERS)[number];
export const QUARTER = Object.fromEntries(QUARTERS.map((key, n) => [key, n])) as Record<QuarterKey, number>;

const PLACES: Partial<Record<BuildingKey, QuarterKey>> = {
  hearth: 'plaza', hall: 'plaza', well: 'plaza', palace: 'noble', manor: 'noble', theatre: 'noble', bath: 'noble', house: 'poor', farm: 'fields', pasture: 'fields', vineyard: 'fields',
  market: 'merchant', shop: 'merchant', bank: 'merchant', tavern: 'merchant', inn: 'merchant', post: 'merchant', warehouse: 'merchant', store: 'merchant', granary: 'fields', dock: 'harbor', temple: 'temple', hospital: 'temple',
  barracks: 'guard', arsenal: 'guard', castle: 'noble', fortress: 'fields', lumber: 'craft', sewer: 'poor', aqueduct: 'fields', reservoir: 'fields', stable: 'fields', school: 'craft', library: 'noble', press: 'craft', academy: 'noble', university: 'noble', shrine: 'temple', monastery: 'fields', cathedral: 'temple', court: 'noble', treasury: 'noble', governor: 'noble', shipyard: 'harbor', lighthouse: 'harbor',
};
/** Where a kind of building belongs. */
export const QUARTER_OF: Uint8Array = Uint8Array.from(BUILDING_DEFS, ({ key }) => QUARTER[PLACES[key as BuildingKey] ?? 'craft']);

/** How much buildings of one quarter want to stand together, how far that reaches in tiles, and what keeps its distance: smoke, stench and swords. */
export const TASTE = {
  reach: 9,
  own: 0.75,
  most: 3.2,
  shuns: { noble: { craft: 0.9, poor: 0.45, guard: 0.3 }, merchant: { fields: 0.3 }, craft: { noble: 0.6, temple: 0.4 }, temple: { craft: 0.4 }, poor: { noble: 0.5 } } as Partial<Record<QuarterKey, Partial<Record<QuarterKey, number>>>>,
  /** Whoever can pay lives near the plaza, on the higher ground; the poor live at the edge. Points per tile of way, and per unit of height. */
  away: { noble: -0.2, merchant: -0.12, poor: 0.34, craft: 0.12 } as Partial<Record<QuarterKey, number>>,
  high: { noble: 22, temple: 10, poor: -8 } as Partial<Record<QuarterKey, number>>,
  /** Wealth compared with the usual from which a family builds in the noble quarter, and below which among the poor. */
  rich: 2,
  poor: 0.6,
} as const;

/** What public buildings do: clean streets and water, care for the sick, joy, and pride in the town. Each for so many people. */
export interface Amenity {
  readonly serves: number;
  readonly clean?: number;
  readonly care?: number;
  readonly joy?: number;
  readonly pride?: number;
}
export const AMENITIES: Partial<Record<BuildingKey, Amenity>> = {
  well: { serves: 45, clean: 0.4 },
  bath: { serves: 120, clean: 0.25, joy: 0.25 },
  sewer: { serves: 90, clean: 0.35 },
  aqueduct: { serves: 260, clean: 0.45 },
  hospital: { serves: 140, care: 0.8 },
  temple: { serves: 120, care: 0.15, joy: 0.1 },
  tavern: { serves: 80, joy: 0.5 },
  inn: { serves: 90, joy: 0.18 },
  theatre: { serves: 220, joy: 0.4, pride: 0.5 },
  shrine: { serves: 40, joy: 0.06 },
  monastery: { serves: 90, care: 0.45, pride: 0.1 },
  cathedral: { serves: 420, joy: 0.12, pride: 0.6 },
  library: { serves: 300, pride: 0.12 },
  academy: { serves: 400, pride: 0.2 },
  university: { serves: 700, pride: 0.45 },
  market: { serves: 160, joy: 0.1 },
  palace: { serves: 600, pride: 0.8 },
  manor: { serves: 200, pride: 0.1 },
};
export const AMENITY_OF: ReadonlyArray<Amenity | null> = BUILDING_DEFS.map(({ key }) => AMENITIES[key as BuildingKey] ?? null);

export const TOWN = {
  /** Without any of this: small places are clean by themselves, crowded ones are not. Dirt per 100 people. */
  dirt: 0.55,
  /** How clean a place usually is; how much more or less catching a sickness is above and below that; share of deaths good care prevents. */
  usual: 0.75,
  shield: 0.9,
  heal: 0.5,
  /** Points of loyalty for joy and pride, at best; what bad air costs. */
  joy: 7,
  pride: 7,
  filth: -8,
  /** Joy that is left of a feast for a year. */
  feast: 0.12,
  /** People from which the holy city of a faith, or a capital that kneels, builds the greatest of all temples. */
  cathedral: 60,
  /** How much joy adds to the feeling of belonging. */
  cheer: 0.16,
  /** What a shop makes of the money people spend on comforts: more is sold, and a part is for its owner. */
  shop: { sells: 0.35, margin: 0.18, serves: 45 },
  /** A family builds a manor when it owns this many times its price; a palace needs so many people in the kingdom. */
  manor: 1.6,
  manors: 60,
  palace: 110,
  /** People in the kingdom from which it needs a court and a treasury; tiles from the capital and people from which a town gets a governor. */
  rule: { court: 90, treasury: 60, governor: { far: 22, people: 26 } },
  /** People who live in a manor and a palace feel it: added to what somebody has. */
  grand: 0.15,
  /** Share of an evening crowd that meets at the tavern. */
  taproom: 3,
} as const;

/** Why people settle at a place: how much each of eleven reasons can give or take. */
export const SITES = {
  soil: 0.8,
  water: 0.2,
  wood: 0.18,
  ore: 0.08,
  home: 0.3,
  /** Level ground around; high water nearby; a hill, a bend of the river or the sea at the back; ways and mouths; neighbors of the same people. */
  relief: 0.06,
  flood: -0.22,
  guard: 0.05,
  ways: 0.07,
  kin: 0.05,
  custom: 0.05,
  base: -0.19,
  /** Tiles: how near a neighbor is a help. */
  near: [14, 40],
} as const;
export type SiteKey = 'soil' | 'air' | 'water' | 'wood' | 'ore' | 'home' | 'relief' | 'flood' | 'guard' | 'ways' | 'kin' | 'custom';
