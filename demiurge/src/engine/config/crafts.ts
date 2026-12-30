import { BUILDING, type BuildingKey } from './buildings';
import { GOOD, GOODS, JOB, JOBS, type GoodKey, type JobKey } from './civ';

type Amounts = Partial<Record<GoodKey, number>>;
/**
 * One piece of work of a craft. `takes` = what is fetched from the stores, `makes` = what is carried back, the first of them on
 * the shoulder; `season` = share of the yield from spring to winter; `shore` = done at the water's edge, not at the workshop.
 */
interface RecipeDef {
  readonly key: string;
  readonly job: JobKey;
  readonly at: BuildingKey;
  readonly strokes: number;
  readonly takes?: Amounts;
  readonly makes: Amounts;
  readonly season?: readonly [number, number, number, number];
  readonly shore?: true;
}

export const RECIPES = [
  { key: 'flour', job: 'miller', at: 'mill', strokes: 5, takes: { grain: 22 }, makes: { flour: 22 } },
  { key: 'bread', job: 'baker', at: 'bakery', strokes: 6, takes: { flour: 18, wood: 0.8 }, makes: { bread: 27 } },
  { key: 'boards', job: 'carpenter', at: 'sawmill', strokes: 6, takes: { wood: 7 }, makes: { boards: 12 } },
  { key: 'furniture', job: 'carpenter', at: 'sawmill', strokes: 9, takes: { boards: 4 }, makes: { furniture: 1.8 } },
  { key: 'wool', job: 'shepherd', at: 'pasture', strokes: 8, makes: { wool: 5, meat: 2.5, hides: 0.8 }, season: [1.4, 1.1, 1, 0.5] },
  { key: 'cloth', job: 'weaver', at: 'weaver', strokes: 8, takes: { wool: 5 }, makes: { cloth: 4.5 } },
  { key: 'clay', job: 'potter', at: 'pottery', strokes: 5, makes: { clay: 7 }, shore: true },
  { key: 'pottery', job: 'potter', at: 'pottery', strokes: 7, takes: { clay: 5, wood: 0.8 }, makes: { pottery: 4.5 } },
  { key: 'grapes', job: 'vintner', at: 'vineyard', strokes: 7, makes: { grapes: 12 }, season: [0, 0.5, 1.6, 0] },
  { key: 'wine', job: 'vintner', at: 'vineyard', strokes: 7, takes: { grapes: 8 }, makes: { wine: 6 } },
  { key: 'broadcloth', job: 'weaver', at: 'manufactory', strokes: 8, takes: { wool: 9 }, makes: { cloth: 11 } },
  { key: 'wares', job: 'potter', at: 'manufactory', strokes: 8, takes: { clay: 9, wood: 1.5 }, makes: { pottery: 13 } },
  { key: 'chairs', job: 'carpenter', at: 'manufactory', strokes: 8, takes: { boards: 8 }, makes: { furniture: 5 } },
  { key: 'carts', job: 'carpenter', at: 'wainwright', strokes: 10, takes: { boards: 8 }, makes: { carts: 2 } },
  { key: 'leather', job: 'tanner', at: 'tannery', strokes: 8, takes: { hides: 4, wood: 0.5 }, makes: { leather: 3.4 } },
] as const satisfies readonly RecipeDef[];
export type RecipeKey = (typeof RECIPES)[number]['key'];

/** The same with numbers of goods, jobs and buildings, for everything that runs often. */
export interface Recipe {
  readonly key: RecipeKey;
  readonly job: number;
  readonly at: number;
  readonly strokes: number;
  readonly takes: ReadonlyArray<readonly [number, number]>;
  readonly makes: ReadonlyArray<readonly [number, number]>;
  readonly season: readonly number[] | null;
  readonly shore: boolean;
}
const amounts = (of: Amounts = {}): Array<readonly [number, number]> => Object.entries(of).map(([key, n]) => [GOOD[key as GoodKey], n] as const);
export const RECIPE_LIST: readonly Recipe[] = (RECIPES as readonly RecipeDef[]).map(({ key, job, at, strokes, takes, makes, season, shore }) => ({
  key: key as RecipeKey, job: JOB[job], at: BUILDING[at], strokes, takes: amounts(takes), makes: amounts(makes), season: season ?? null, shore: shore === true,
}));
/** Recipes of a trade, by number of the job; and those that make a good. */
export const RECIPES_OF: ReadonlyArray<readonly Recipe[]> = JOBS.map((_, job) => RECIPE_LIST.filter((one) => one.job === job));
export const SOURCE_OF: ReadonlyArray<Recipe | null> = GOODS.map((_, good) => RECIPE_LIST.find(({ makes }) => makes[0][0] === good) ?? null);
/** Trades that work by recipe, and the buildings they work in. */
export const ARTISANS: readonly number[] = [...new Set(RECIPE_LIST.map(({ job }) => job))];
export const WORKSHOPS: readonly number[] = [...new Set(RECIPE_LIST.map(({ at }) => at))];

/** What a town likes to keep, per head: finished goods everywhere, raw ones only where somebody works them. */
export const KEEPS: Partial<Record<GoodKey, number>> = {
  flour: 0.8, boards: 0.35, furniture: 0.12, wool: 0.35, cloth: 0.4, clay: 0.3, pottery: 0.3, grapes: 0.4, wine: 0.3, hides: 0.2, leather: 0.22, carts: 0.08,
};
export const KEEP_OF: Float32Array = Float32Array.from(GOODS, ({ key }) => KEEPS[key as GoodKey] ?? 0);
/** Goods that are only of use to a workshop. */
export const RAW: Uint8Array = Uint8Array.from(GOODS, ({ key }) => (['flour', 'boards', 'wool', 'clay', 'grapes', 'hides'].includes(key) ? 1 : 0));

export const CRAFT = {
  /** How much more a town wants a wainwright once it has horses. */
  wheels: 0.6,
  /** Years of food a town must have before grain goes to the mill, and people from which it wants finished goods. */
  millFrom: 0.25,
  wantsFrom: 18,
  /** Share of a full reserve of food a town must have before it puts up a workshop. */
  fed: 0.6,
  /** Hides that come with one unit of meat from the hunt. */
  hides: 0.22,
  /** Climate from which vines grow. */
  vines: 0.75,
} as const;
