import type { Reason } from './Opinions';

/** Points smaller than this are not remembered. */
const LEAST = 0.05;

/**
 * Everything a decision was weighed by, kept with what came of it: "border 30|ambition 20", the weightiest first.
 * A short text, so that an event, a wedding and a saved game can carry it forever.
 */
export function because(reasons: ReadonlyArray<Reason>): string {
  return reasons
    .filter(({ points }) => Math.abs(points) >= LEAST)
    .sort((a, b) => Math.abs(b.points) - Math.abs(a.points))
    .map(({ key, points }) => `${key} ${Math.round(points * 10) / 10}`)
    .join('|');
}

/** The same, ready to be read again. */
export function reasonsIn<K extends string>(text: string): Array<Reason<K>> {
  if (text === '') return [];
  return text.split('|').map((part) => {
    const gap = part.lastIndexOf(' ');
    return { key: part.slice(0, gap) as K, points: Number(part.slice(gap + 1)) };
  });
}
