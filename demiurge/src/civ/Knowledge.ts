import { readingOf } from '../culture/Schools';
import { ERAS, JOB, KNOB, KNOWLEDGE, LEARNING, LESSON, LESSONS, LORE, RACES, TICKS_PER_SEASON } from '../engine/config';
import type { System } from '../engine/Scheduler';
import type { Sim } from '../engine/Sim';
import { swayOf } from '../realm/Rulers';
import type { Kingdom } from './Kingdoms';
import { honorBody } from '../folk/Deeds';
import { levelOf } from '../folk/Skill';
import { lift, spread } from '../science/Fields';
import { STATE } from '../sim/Creatures';

/** Share of a year's sum that a season keeps: the sum of the last year, about. */
const FADE = 0.75;

/** How quickly the people of a kingdom learn, led by the ruler they have and by what their culture thinks of books. */
export const witOf = (k: Kingdom): number => KNOWLEDGE.wit[RACES[k.race].key] * (1 + swayOf(k, 'wit')) * (k.cities.find(({ id }) => id === k.capital)?.way.wit ?? 1) * (k.ages[LORE.philosophy] < LEARNING.era ? 1 : readingOf(k));

/** What living together teaches in a year. */
export const fromPeople = (k: Kingdom): number => Math.sqrt(k.people) * KNOWLEDGE.perHead * witOf(k);

/** What a kingdom sees and hears from the others it knows in a year. */
export function fromContact(s: Sim, k: Kingdom): number {
  let sum = 0;
  for (const id of k.met) {
    const o = s.kingdoms.get(id);
    if (o) sum += KNOWLEDGE.known + Math.max(0, o.era - k.era) * KNOWLEDGE.ahead;
  }
  return sum * witOf(k);
}

/** What a gift of the gods teaches; 0 = there is nothing left to give. */
export const giftFor = ({ era }: Kingdom): number => (era + 1 < ERAS.length ? Math.ceil((ERAS[era + 1].knowledge - ERAS[era].knowledge) * KNOWLEDGE.gift) : 0);

/** Two kingdoms have come to know each other. */
export function meet(a: Kingdom | null, b: Kingdom | null): void {
  if (!a || !b || a === b || a.met.has(b.id)) return;
  a.met.add(b.id);
  b.met.add(a.id);
}

/** A kingdom learns something. What becomes of it is a matter of those who think about it (`Science`). */
export function learn(s: Sim, k: Kingdom, lesson: number, amount: number): void {
  // What a state does for its schools shows in everything people learn by themselves.
  const won = lesson === LESSON.gift ? amount : amount * (s.states.of(k.id)?.knobs[KNOB.learn] ?? 1);
  k.learned[lesson] += won;
  k.knowledge += won;
  spread(k, lesson, won);
}

/** The scholar who knows most, or -1. */
function brightest(s: Sim, k: Kingdom): number {
  const { pool } = s.animals;
  let best = -1;
  for (const c of k.cities) for (const i of c.members) if (pool.job[i] === JOB.scholar && pool.state[i] !== STATE.dead && pool.city[i] === c.id && (best < 0 || levelOf(s, i, JOB.scholar) > levelOf(s, best, JOB.scholar))) best = i;
  return best;
}

/** Teaches a kingdom everything up to an age at once. */
export function raise(s: Sim, k: Kingdom, era: number): void {
  lift(k.ages, k.fields, era);
  if (era > k.era) enter(s, k, era);
}

/** The first day of a new age. */
export function enter(s: Sim, k: Kingdom, era: number): void {
  k.era = era;
  k.knowledge = Math.max(k.knowledge, ERAS[era].knowledge);
  for (const c of k.cities) c.era = era;
  const seat = s.cities.get(k.capital);
  const first = s.kingdoms.list.every((o) => o === k || o.era < era) ? 1 : 0;
  s.events.emit('era.reached', 3, { kingdom: k.id, name: k.name, era, first }, seat?.x, seat?.y);
  const mind = brightest(s, k);
  if (mind >= 0) honorBody(s, mind, 'age', ERAS[era].key);
  if (seat) s.effects.sound('dawn', seat.x, seat.y);
  for (const c of k.cities) s.effects.burst('insight', c.x, c.y, 2, 0.6);
}

/** Every season a kingdom adds up what it has learned. */
export class Knowledge implements System {
  readonly id = 'knowledge';
  readonly every = TICKS_PER_SEASON;

  init(): void {}

  tick(s: Sim): void {
    for (const k of s.kingdoms.list) {
      if (k.people === 0) continue;
      learn(s, k, LESSON.people, fromPeople(k) / 4);
      learn(s, k, LESSON.contact, fromContact(s, k) / 4);
      for (let n = 0; n < LESSONS.length; n++) {
        k.yearly[n] = k.yearly[n] * FADE + k.learned[n];
        k.learned[n] = 0;
      }
    }
  }
}
