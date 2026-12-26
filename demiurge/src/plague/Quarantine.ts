import { BUILDING, QUARANTINE, SICKNESS, TICKS_PER_YEAR } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { foodOf, hungerOf, type City } from '../civ/City';
import { latch } from '../civ/Gates';
import { leanOf } from '../culture/Culture';
import { because } from '../realm/Because';
import { sumOf, type Reason } from '../realm/Opinions';
import { swayOf } from '../realm/Rulers';

/** What speaks for locking out strangers, and against it. */
export type LockKey = 'near' | 'before' | 'here' | 'isolationist' | 'mercantile' | 'ruler' | 'hungry';

/** The sick city that frightens another one most, and how much (0..1); null = none is close enough. */
export function dreaded(s: Sim, c: City): { city: City; fear: number } | null {
  let best: City | null = null;
  let fear = 0;
  for (const o of s.cities.list) {
    if (o === c || o.sick < SICKNESS.known) continue;
    const near = 1 - Math.hypot(o.x - c.x, o.y - c.y) / QUARANTINE.far;
    if (near <= fear) continue;
    fear = near;
    best = o;
  }
  return best && { city: best, fear: Math.sqrt(fear) };
}

/** Itemized: does a city shut its gates to strangers? */
export function weighLock(s: Sim, c: City): Array<Reason<LockKey>> {
  const list: Array<Reason<LockKey>> = [];
  const add = (key: LockKey, points: number): void => {
    if (Math.abs(points) >= 0.5) list.push({ key, points });
  };
  const threat = dreaded(s, c);
  if (!threat) return list;
  add('near', QUARANTINE.near * threat.fear);
  if (s.plagues.all.some((plague) => plague !== null && plague.over >= 0 && plague.towns.some(({ city }) => city === c.id))) add('before', QUARANTINE.before);
  if (c.sick >= SICKNESS.known) add('here', QUARANTINE.here);
  const customs = s.cultures.get(c.culture);
  add('isolationist', Math.max(0, leanOf(customs, 'isolationist')) * QUARANTINE.isolationist);
  add('mercantile', Math.max(0, leanOf(customs, 'mercantile')) * QUARANTINE.mercantile);
  const k = s.kingdoms.get(c.realm);
  if (k) add('ruler', swayOf(k, 'trust') * QUARANTINE.trust + swayOf(k, 'war') * QUARANTINE.war + swayOf(k, 'trade') * QUARANTINE.trade);
  if (foodOf(c) < hungerOf(c) * 0.25) add('hungry', QUARANTINE.hungry);
  return list;
}

/** The gates are closed, or opened again; people of the city itself still come and go. */
export function lock(s: Sim, c: City, locked: boolean): void {
  if (c.locked !== 0 === locked) return;
  const years = c.locked === 0 ? 0 : (s.tick - c.locked) / TICKS_PER_YEAR;
  c.locked = locked ? s.tick : 0;
  for (const b of c.walls) if (b.type === BUILDING.gate) latch(s, b, locked);
  s.effects.sound('latch', c.x, c.y, 0.8, locked ? 1 : 1.25);
  const threat = locked ? dreaded(s, c) : null;
  const why = locked ? because(weighLock(s, c)) : '';
  const plague = s.plagues.get(threat?.city.plague ?? 0);
  s.events.emit(locked ? 'city.locked' : 'city.unlocked', 1, { city: c.id, name: c.name, plague: plague?.name ?? '', plagueId: plague?.id ?? 0, from: threat?.city.name ?? '', fromId: threat?.city.id ?? 0, years, because: why }, c.x, c.y);
}

/** Looks at the reasons anew. A new wall gets its gates closed too. */
export function review(s: Sim, c: City): void {
  const sum = c.members.length === 0 ? 0 : sumOf(weighLock(s, c));
  if (c.locked === 0) return sum >= QUARANTINE.from ? lock(s, c, true) : undefined;
  if (sum < QUARANTINE.until) return lock(s, c, false);
  for (const b of c.walls) if (b.type === BUILDING.gate) latch(s, b, true);
}

/** Does nobody travel between two cities, because one of them lets nobody in or is known to be sick? */
export const shunned = (c: City, o: City): boolean => c.locked !== 0 || o.locked !== 0 || o.sick >= SICKNESS.known;

/** Is somebody who comes from elsewhere turned away at the gates of a city? */
export const turnedAway = (s: Sim, i: number, o: City): boolean => o.locked !== 0 && s.animals.pool.city[i] !== o.id && Math.hypot(s.animals.pool.x[i] - o.x, s.animals.pool.y[i] - o.y) < QUARANTINE.halt;
