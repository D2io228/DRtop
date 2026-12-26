import { CREED, VALUES, WAYS, type ValueKey, type Way } from '../engine/config';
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
  /** The culture it has grown out of; 0 = it is as old as the world. */
  readonly parent: number;
  /** Tick and place of its beginning, the settlement it began in, and the weightiest reason. */
  readonly born: number;
  readonly x: number;
  readonly y: number;
  place: string;
  readonly why: string;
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
