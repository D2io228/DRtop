import { DEAD_WALK, FAMINE, ORIGIN_OF_PLAGUE, PLAGUE_KINDS, QUARANTINE, SICKNESS, SLOW_TICK, THINK_EVERY, TICKS_PER_SEASON, TICKS_PER_YEAR, UNDEAD, yearsToTicks, type PlagueKind, TOWN } from '../engine/config';
import type { System } from '../engine/Scheduler';
import type { Sim } from '../engine/Sim';
import type { City } from '../civ/City';
import { STATE, type Cause } from '../sim/Creatures';
import { infect, spread } from './Contagion';
import { illOf, suffers, tollOf } from './Illness';
import { makePlague, type OriginKey, type Plague } from './Plague';
import { review } from './Quarantine';
import { raise } from './Risen';
import { relief } from '../science/Fields';

const LOOKS_AT_GATES = Math.max(1, Math.round((QUARANTINE.every * TICKS_PER_YEAR) / SLOW_TICK));

/** Sicknesses and the restless dead: who has them, where they go, and how they end. */
export class Plagues implements System {
  readonly id = 'plagues';
  readonly every = 1;
  /** By number; 0 is never used. */
  readonly all: Array<Plague | null> = [null];
  /** Handles of all who are ill, and of the dead who walk. */
  sick: number[] = [];
  risen: number[] = [];
  /** Bodies that will get up again, and when. */
  private graves: Array<{ readonly body: number; readonly at: number; readonly plague: number }> = [];
  /** Cities with the dead at their doors, by the last look. */
  private readonly haunted = new Set<number>();
  /** Sicknesses that are not over. */
  private open: Plague[] = [];

  init(): void {
    this.all.length = 1;
    this.sick = [];
    this.risen = [];
    this.graves = [];
    this.open = [];
    this.haunted.clear();
  }

  get(id: number): Plague | null {
    return this.all[id] ?? null;
  }

  /** Is there a sickness in the world at the moment, or anybody who should lie still? */
  get rages(): boolean {
    return this.open.length > 0;
  }

  /** Do the dead walk on the land of a city? */
  prowled(city: number): boolean {
    return this.haunted.has(city);
  }

  tick(s: Sim): void {
    if (this.open.length > 0) {
      const { pool } = s.animals;
      for (let n = 0; n < this.sick.length; n++) {
        const i = pool.resolve(this.sick[n]);
        if (i >= 0 && pool.ill[i] !== 0 && pool.state[i] !== STATE.dead && (s.tick + i) % THINK_EVERY === 0) this.suffer(s, i);
      }
      if (this.graves.length > 0) this.wake(s);
    }
    if (s.tick % SLOW_TICK === 0) this.look(s);
    if (s.tick % TICKS_PER_SEASON === 0) this.brood(s);
  }

  /** A new sickness. `patient` = slot of the first one who has it, or -1. */
  begin(s: Sim, kind: PlagueKind, x: number, y: number, home: City | null, why: OriginKey, patient: number): Plague {
    const plague = makePlague(this.all, PLAGUE_KINDS.indexOf(kind), s.tick, x, y, home, why, patient < 0 ? 0 : s.folk.of(s, patient).id, s.world.params.seed.value);
    this.all.push(plague);
    this.open.push(plague);
    if (patient >= 0) infect(s, patient, plague, 0);
    s.events.emit('plague.begun', 3, { plague: plague.id, kind: plague.kind, name: plague.name, city: plague.city, town: plague.place, why, person: plague.patient, first: s.folk.get(plague.patient)?.name ?? '' }, x, y);
    return plague;
  }

  /** Half a second with a fever. */
  private suffer(s: Sim, i: number): void {
    const { pool } = s.animals;
    const plague = this.get(pool.ill[i]);
    const p = s.folk.of(s, i);
    const ill = illOf(p);
    if (!plague || !ill) {
      pool.ill[i] = 0;
      return;
    }
    if (s.tick >= ill.from) {
      const home = s.cities.get(pool.city[i]);
      const care = home ? (1 - home.care * TOWN.heal) * relief(home.ages) : 1;
      pool.health[i] -= care * (tollOf(s, i, plague, ill) / 100) * (THINK_EVERY / Math.max(THINK_EVERY, ill.until - ill.from));
      if (pool.health[i] <= 0) return s.animals.kill(s, i, plague.kind === 0 ? 'plague' : 'undead');
      if (s.tick >= ill.until) {
        ill.end = s.tick;
        pool.ill[i] = 0;
        plague.well++;
        s.effects.burst('insight', pool.x[i], pool.y[i], 0.3, 1.1);
        return;
      }
      if (pool.inside[i] === 0 && s.rng.float() < SICKNESS.cough) {
        s.effects.burst('miasma', pool.x[i], pool.y[i], 0.5, 0.9);
        s.effects.sound('cough', pool.x[i], pool.y[i], 0.5, s.rng.range(0.85, 1.2));
      }
    }
    spread(s, i, plague);
  }

  /** Somebody who was ill has died, of whatever it was. */
  fell(s: Sim, i: number, cause: Cause): void {
    const { pool } = s.animals;
    const p = s.folk.of(s, i);
    const ill = illOf(p);
    const plague = this.get(pool.ill[i]);
    pool.ill[i] = 0;
    if (!plague || !ill) return;
    ill.end = s.tick;
    if (cause !== 'plague' && cause !== 'undead') return;
    plague.dead++;
    const { [i]: city } = pool.city;
    for (const town of plague.towns) if (town.city === city) town.dead++;
    if (plague.kind === 1) this.bury(s, i, plague, true);
  }

  /** One of the dead has been laid to rest, by a blow, by fire or by time. */
  laid(s: Sim, i: number, cause: Cause): void {
    const { pool } = s.animals;
    const plague = this.get(pool.ill[i]);
    if (plague) {
      plague.walking--;
      if (cause !== 'age' && cause !== 'erased') plague.felled++;
    }
    const after = s.folk.get(pool.who[i])?.after;
    if (after && after.until < 0) after.until = s.tick;
    s.effects.burst('bones', pool.x[i], pool.y[i], 1, 0.4);
    s.effects.sound('crumble', pool.x[i], pool.y[i], 0.5, s.rng.range(0.9, 1.1));
  }

  /** This body will not stay where it is. */
  bury(s: Sim, i: number, plague: Plague, counted = false): void {
    const body = s.animals.pool.handle(i);
    if (this.graves.some((grave) => grave.body === body)) return;
    if (!counted && s.folk.of(s, i).ills.at(-1)?.plague !== plague.id) plague.dead++;
    if (s.rng.float() < DEAD_WALK.wakes) this.graves.push({ body, at: s.tick + yearsToTicks(s.rng.range(DEAD_WALK.rises[0], DEAD_WALK.rises[1])), plague: plague.id });
  }

  private wake(s: Sim): void {
    const { pool } = s.animals;
    for (let n = this.graves.length - 1; n >= 0; n--) {
      const { body, at, plague: id } = this.graves[n];
      if (s.tick < at) continue;
      this.graves.splice(n, 1);
      const i = pool.resolve(body);
      const plague = this.get(id);
      if (i >= 0 && plague && pool.state[i] === STATE.dead) raise(s, plague, i, 0, 0, 0);
    }
  }

  /** The dead of a battle lie where they fell. Mostly. */
  haunt(s: Sim, x: number, y: number, fallen: number, place: string): void {
    const { field } = DEAD_WALK;
    if (fallen < field.dead || this.open.length > 0 || s.rng.float() >= field.chance) return;
    const { pool } = s.animals;
    const bodies: number[] = [];
    for (let i = 0; i < pool.count; i++) {
      if (pool.alive[i] === 1 && pool.state[i] === STATE.dead && pool.who[i] !== 0 && pool.species[i] !== UNDEAD && Math.hypot(pool.x[i] - x, pool.y[i] - y) < 14 && s.rng.float() < field.share) bodies.push(i);
    }
    if (bodies.length < 6) return;
    const plague = this.begin(s, 'undeath', x, y, s.cities.list.find((c) => c.name === place) ?? null, 'field', -1);
    for (const i of bodies) this.bury(s, i, plague, true);
  }

  /** Counts the sick, tells cities what is at their doors, and closes the books on what is over. */
  private look(s: Sim): void {
    const { pool } = s.animals;
    const { list } = s.cities;
    if (this.open.length === 0) return;
    for (const plague of this.open) plague.sick = 0;
    for (const c of list) c.sick = 0;
    this.sick = this.sick.filter((handle) => {
      const i = pool.resolve(handle);
      if (i < 0 || pool.ill[i] === 0 || pool.state[i] === STATE.dead) return false;
      const plague = this.get(pool.ill[i]);
      if (plague) plague.sick++;
      const c = s.cities.get(pool.city[i]);
      if (c && suffers(pool, i, s.tick)) {
        c.sick++;
        c.plague = pool.ill[i];
      }
      return true;
    });
    this.risen = this.risen.filter((handle) => {
      const i = pool.resolve(handle);
      return i >= 0 && pool.state[i] !== STATE.dead;
    });
    this.haunted.clear();
    for (const handle of this.risen) {
      const i = pool.resolve(handle);
      const { [s.world.at(pool.x[i], pool.y[i])]: city = 0 } = s.world.owner;
      if (city !== 0) this.haunted.add(city);
    }
    for (const city of this.haunted) {
      const c = s.cities.get(city);
      if (c) c.alarm = Math.max(c.alarm, s.tick + TICKS_PER_YEAR);
    }
    if (Math.floor(s.tick / SLOW_TICK) % LOOKS_AT_GATES === 0) for (const c of list) review(s, c);
    for (const plague of this.open) this.settle(s, plague);
    this.open = this.open.filter(({ over }) => over < 0);
    if (this.open.length === 0) for (const c of list) this.recover(s, c);
  }

  private recover(s: Sim, c: City): void {
    c.sick = c.plague = 0;
    review(s, c);
  }

  /** Is it over? */
  private settle(s: Sim, plague: Plague): void {
    if (plague.sick > 0 || plague.walking > 0 || s.tick - plague.since < TICKS_PER_SEASON || this.graves.some((grave) => grave.plague === plague.id)) return;
    plague.over = s.tick;
    s.effects.sound('relief', plague.x, plague.y);
    const { id, kind, name, dead, well, towns, risen, felled, x, y } = plague;
    s.events.emit('plague.over', Math.max(dead, risen) >= 12 ? 3 : 2, { plague: id, kind, name, dead, well, towns: towns.length, risen, felled, years: (s.tick - plague.since) / TICKS_PER_YEAR }, x, y);
  }

  /** Too many people, too few beds, hunger, war: sooner or later one of them wakes up with a cough. */
  private brood(s: Sim): void {
    if (this.open.length > 0) return;
    const { chance, people, power, least, rest, first } = ORIGIN_OF_PLAGUE;
    const last = this.all.at(-1);
    if (last && s.tick - last.over < rest * TICKS_PER_YEAR) return;
    for (const c of s.cities.list) {
      const n = c.members.length;
      if (n < least) continue;
      const { why, weight } = this.squalor(s, c);
      if (s.rng.float() >= (chance / 4) * (n / people) ** power * weight) continue;
      const grown = c.members.filter((i) => s.animals.pool.inside[i] === 0);
      if (grown.length < first) continue;
      const plague = this.begin(s, 'fever', c.x, c.y, c, why, grown[s.rng.int(0, grown.length - 1)]);
      for (let k = 1; k < first; k++) infect(s, grown[s.rng.int(0, grown.length - 1)], plague, plague.patient);
      return;
    }
  }

  /** What makes a city sick, and how much. */
  private squalor(s: Sim, c: City): { why: OriginKey; weight: number } {
    const { crowd, famine, war, beasts } = ORIGIN_OF_PLAGUE;
    if (c.famine && c.members.length >= FAMINE.people) return { why: 'famine', weight: famine };
    if (c.beds < c.members.length * 0.9) return { why: 'crowd', weight: crowd };
    if (s.diplomacy.wars(c.realm) > 0) return { why: 'war', weight: war };
    return { why: 'beasts', weight: beasts };
  }
}
