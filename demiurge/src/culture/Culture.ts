import { CREED, CUSTOMS_OF, LAWS, LAW_LEANS, VALUES, WAYS, type ValueKey, type Way } from '../engine/config';
import { hash01 } from '../engine/Rng';
import type { Tongue } from '../engine/strings/names';

/** What people of one origin have in common: a language, and what they care about. */
export interface Culture {
  readonly id: number;
  /** Counted from 0. */
  readonly race: number;
  readonly name: string;
  readonly tongue: Tongue;
  /** The sounds that set it apart from its parent. */
  readonly shifts: ReadonlyArray<readonly [string, string]>;
  /** By number of VALUES, 0..100. */
  readonly values: Float32Array;
  /** Who follows a ruler: number of LAWS. */
  readonly law: number;
  /** The culture it has grown out of; 0 = it is as old as the world. */
  readonly parent: number;
  /** Tick and place of its beginning, the settlement it began in, and the weightiest reason. */
  readonly born: number;
  readonly x: number;
  readonly y: number;
  place: string;
  readonly why: string;
  /** What drove its first city away from the old one, in points per year (`because`). */
  readonly because: string;
  /** How they do what everybody does: choice by topic of CUSTOMS, since when, the culture they learned it from (0 = nobody), and what all of it changes (MANNERS). */
  readonly customs: Uint8Array;
  readonly since: Int32Array;
  readonly whence: Uint16Array;
  readonly manners: Float32Array;
  /** The second people it comes from, 0 = there is only one. */
  readonly second: number;
  /** Tick of the last time it broke in two. */
  broke: number;
  /** People and cities, from the last look. */
  people: number;
  cities: number;
  /** Number of the city where most of them live: what everybody else drifts away from; 0 = they have none. */
  heart: number;
  /** Tick at which nobody lived by it any more, or -1. */
  lost: number;
}

const VALUE = Object.fromEntries(VALUES.map((key, n) => [key, n])) as Record<ValueKey, number>;

/** How much more than others a culture cares about something, -1..1. */
export const leanOf = (culture: Culture | null, value: ValueKey): number => (culture ? (culture.values[VALUE[value]] - 50) / 50 : 0);

/** The law of succession people of a race come up with who care about these things. */
export function lawFor(race: number, values: Float32Array, seed: number): number {
  const odds = [...CUSTOMS_OF[race]];
  for (const [n, value] of VALUES.entries()) {
    const lean = Math.max(0, (values[n] - 50) / 50);
    for (const law of LAW_LEANS[value] ?? []) odds[LAWS.indexOf(law)] += lean * 3;
  }
  let left = hash01(seed, race, 53) * odds.reduce((sum, n) => sum + n, 0);
  return Math.max(0, odds.findIndex((n) => (left -= n) < 0));
}

/** Its values, the dearest first. */
export const creedOf = ({ values }: Culture): ValueKey[] => [...VALUES].sort((a, b) => values[VALUE[b]] - values[VALUE[a]]);

/** The way of life of its race, as this culture lives it. */
export function wayOfLife(race: number, culture: Culture | null): Way {
  const way = WAYS[race];
  if (!culture) return way;
  const [martial, mercantile, scholarly, expansionist, isolationist] = (['martial', 'mercantile', 'scholarly', 'expansionist', 'isolationist'] as const).map((value) => leanOf(culture, value));
  return {
    ...way,
    guards: way.guards * (1 + martial * CREED.martial.guards),
    arms: way.arms * (1 + martial * CREED.martial.arms),
    barracks: { from: Math.round(way.barracks.from * (1 + martial * CREED.martial.barracks)), each: Math.round(way.barracks.each * (1 + martial * CREED.martial.barracks)) },
    trading: way.trading * (1 + mercantile * CREED.mercantile.trading),
    gold: Math.min(0.6, way.gold * (1 + mercantile * CREED.mercantile.gold)),
    crowd: 1 + expansionist * CREED.expansionist.crowd,
    rest: 1 + expansionist * CREED.expansionist.years,
    wit: 1 + scholarly * CREED.scholarly.wit,
    study: 1 + scholarly * CREED.scholarly.scholars,
    strangers: Math.max(0.4, 1 + isolationist * CREED.isolationist.strangers),
  };
}
