import { GOOD } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { foodOf, type City } from '../civ/City';
import type { Culture } from '../culture/Culture';

/** Coins that everything in reach of the families and the town is worth, for each head. */
export const wealthOf = (c: City): number => (c.members.length === 0 ? 0 : (c.wealth + c.coffer + c.stock[GOOD.gold]) / c.members.length);
/** People on a hundred tiles of land. */
export const densityOf = (c: City): number => (c.tiles === 0 ? 0 : (c.members.length * 100) / c.tiles);
/** Seasons for which the stores would last. */
export const larderOf = (c: City): number => (c.famine ? 0 : c.members.length === 0 ? 0 : foodOf(c) / c.members.length);
/** Level of all fields of knowledge on average. */
export const loreOf = (c: City): number => c.ages.reduce((sum, level) => sum + level, 0) / c.ages.length;

/** The oldest language a culture has grown out of, and how many steps lie between: daughters speak dialects, granddaughters another language. */
export function tongueOf(s: Sim, culture: Culture): { root: Culture; steps: number } {
  let [root, steps] = [culture, 0];
  for (let mother = s.cultures.get(root.parent); mother && steps < 12; mother = s.cultures.get(root.parent)) {
    root = mother;
    steps++;
  }
  return { root, steps };
}

/** Number of the house that wears the crown over a town, or 0. */
export function houseOver(s: Sim, c: City): number {
  const k = s.kingdoms.get(c.realm);
  return k?.ruler ? (s.folk.get(k.ruler.person)?.house ?? 0) : 0;
}
