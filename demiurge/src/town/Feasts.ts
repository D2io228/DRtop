import { CUSTOM, FEAST, FEASTS, MANY, TICKS_PER_YEAR } from '../engine/config';
import type { System } from '../engine/Scheduler';
import type { Sim } from '../engine/Sim';
import { foodOf, hungerOf, isFood, type City } from '../civ/City';
import { recall } from '../mind/Recall';

const RESCUED = FEASTS.length - 1;

/** The day of the year on which a town holds its feast. */
export function feastDay(s: Sim, c: City): number {
  const choice = s.cultures.get(c.culture)?.customs[CUSTOM.feast] ?? 0;
  return FEAST.days[MANY[CUSTOM.feast][choice].key as keyof typeof FEAST.days];
}

/** Once a year nobody works: tables on the plaza, songs, and old quarrels that are forgotten until tomorrow. */
export class Feasts implements System {
  readonly id = 'feasts';
  readonly every = 12;

  init(): void {}

  tick(s: Sim): void {
    const today = s.tick % TICKS_PER_YEAR;
    for (const c of s.cities.list) {
      const kind = this.due(s, c, today);
      if (kind === c.feast) continue;
      c.feast = kind;
      if (kind >= 0) this.begin(s, c, kind);
    }
  }

  /** The feast that belongs to this hour, or -1. Nobody feasts with an empty larder or an enemy before the gate. */
  private due(s: Sim, c: City, today: number): number {
    const on = (day: number): boolean => (today - day + TICKS_PER_YEAR) % TICKS_PER_YEAR < FEAST.lasts;
    const kind = c.rescueDay >= 0 && on(c.rescueDay) ? RESCUED : on(feastDay(s, c)) ? (s.cultures.get(c.culture)?.customs[CUSTOM.feast] ?? -1) : -1;
    if (kind < 0 || c.members.length < FEAST.people || c.held !== 0 || c.famine || s.tick < c.alarm || s.sieges.of(c.id)) return -1;
    return c.feast >= 0 || foodOf(c) > hungerOf(c) * FEAST.stores ? kind : -1;
  }

  private begin(s: Sim, c: City, kind: number): void {
    const { pool } = s.animals;
    let left = c.members.length * FEAST.food;
    const all = Math.max(1, foodOf(c));
    const share = Math.min(1, left / all);
    for (let g = 0; g < c.stock.length && left > 0; g++) {
      if (!isFood(g)) continue;
      const eaten = c.stock[g] * share;
      c.stock[g] -= eaten;
      c.used[g] += eaten;
      left -= eaten;
    }
    const last = c.feasted;
    c.feasted = s.tick;
    c.feasts++;
    for (const i of c.members) {
      pool.lonely[i] = Math.max(0, pool.lonely[i] - FEAST.warmth);
      pool.hunger[i] = Math.max(0, pool.hunger[i] - FEAST.food);
    }
    // One of the children will tell of it when they are old.
    const child = c.members.find((i) => pool.age[i] > 5 && pool.age[i] < 12 && (i + s.tick) % 3 === 0);
    if (child !== undefined) recall(s, s.folk.of(s, child), 'feast', c.name, 0);
    s.effects.sound('songs', c.x, c.y, 0.4, 1.3);
    s.effects.burst('talk', c.x, c.y, 2.2, 1.4);
    // The first one, and every one after years without, is worth a word.
    if (s.tick - last > FEAST.news * TICKS_PER_YEAR || kind === RESCUED) s.events.emit('city.feast', 1, { city: c.id, name: c.name, feast: FEASTS[kind], n: c.feasts }, c.x, c.y);
  }
}
