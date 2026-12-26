import { ENVOY, FOODS, JOB, RAID, secondsToTicks, STEP, THINK_EVERY, TICKS_PER_SECOND, TICKS_PER_YEAR, yearsToTicks, type ErrandKey } from '../engine/config';
import type { System } from '../engine/Scheduler';
import type { Sim } from '../engine/Sim';
import { appetite, store, take, type City } from '../civ/City';
import type { Kingdom } from '../civ/Kingdoms';
import { travelTo, WAY } from '../civ/Walk';
import { STATE } from '../sim/Creatures';
import { MATURITY, WALK } from '../sim/Kinds';
import { leave } from '../sim/Shelter';
import { rulerOf } from './Rulers';
import { honorBody } from '../folk/Deeds';

/** Errands that take a good tongue. */
const SWORN = new Set<ErrandKey>(['trade', 'alliance', 'vassal', 'union', 'peace']);

/** Stages of an errand. */
export const COURT = { out: 0, waits: 1, speaks: 2, home: 3 } as const;

/** Somebody who carries word, or goods, from one throne to another. */
export interface Errand {
  readonly id: number;
  readonly from: number;
  readonly to: number;
  readonly fromName: string;
  readonly toName: string;
  readonly kind: ErrandKey;
  readonly envoy: number;
  readonly until: number;
  stage: number;
  /** Tick at which waiting or speaking ends. */
  wait: number;
  /** The answer; null = not heard yet. */
  yes: boolean | null;
}

const AUDIENCE = secondsToTicks(ENVOY.audience);
const PATIENCE = yearsToTicks(ENVOY.waits);

/** The way words travel between kingdoms: on foot. */
export class Envoys implements System {
  readonly id = 'envoys';
  readonly every = 20;
  readonly list: Errand[] = [];
  private readonly byId: Array<Errand | null> = [null];

  init(): void {
    this.list.length = 0;
    this.byId.length = 1;
  }

  get(id: number): Errand | null {
    return this.byId[id] ?? null;
  }

  /** The errand a kingdom has somebody on, or null. Those who have yet to speak come before those who are on their way home. */
  of(kingdom: number): Errand | null {
    let last: Errand | null = null;
    for (const errand of this.list) {
      if (errand.from !== kingdom) continue;
      if (errand.stage !== COURT.home) return errand;
      last = errand;
    }
    return last;
  }

  /** Is somebody of theirs still on the way to a throne? Until then nobody else is sent. */
  busy(kingdom: number): boolean {
    const errand = this.of(kingdom);
    return errand !== null && errand.stage !== COURT.home;
  }

  /** Tiles from throne to throne; Infinity = nobody can walk there. */
  way(s: Sim, a: Kingdom, b: Kingdom): number {
    const [from, to] = [s.cities.get(a.capital), s.cities.get(b.capital)];
    return from && to ? s.routes.between(s, from, to) : Infinity;
  }

  /** Forgets errands whose envoy is dead or lost. */
  tick(s: Sim): void {
    const { pool } = s.animals;
    for (let n = this.list.length - 1; n >= 0; n--) {
      const errand = this.list[n];
      const i = pool.resolve(errand.envoy);
      if (i >= 0 && pool.state[i] !== STATE.dead && pool.errand[i] === errand.id) continue;
      this.close(errand);
    }
  }

  private close(errand: Errand): void {
    this.byId[errand.id] = null;
    this.list.splice(this.list.indexOf(errand), 1);
  }

  /** Somebody from the capital sets out. Returns whether anybody could. */
  send(s: Sim, k: Kingdom, to: Kingdom, kind: ErrandKey, goods: { good: number; amount: number } | null): boolean {
    const { pool } = s.animals;
    const seat = s.cities.get(k.capital);
    const i = seat ? messenger(s, seat) : -1;
    const way = this.way(s, k, to);
    if (!seat || i < 0 || way === Infinity || this.busy(k.id)) return false;
    const errand: Errand = {
      id: this.byId.length, from: k.id, to: to.id, fromName: k.name, toName: to.name, kind, envoy: pool.handle(i), until: s.tick + yearsToTicks(ENVOY.giveUp), stage: COURT.out, wait: 0, yes: null,
    };
    this.byId.push(errand);
    this.list.push(errand);
    leave(s, i);
    pool.errand[i] = errand.id;
    pool.step[i] = STEP.none;
    pool.strokes[i] = pool.tries[i] = 0;
    pool.load[i] = goods ? take(seat, goods.good, goods.amount) : 0;
    if (goods) pool.carry[i] = goods.good;
    const years = (way * 2 * TICKS_PER_SECOND) / (WALK[pool.species[i]] * ENVOY.haste) / TICKS_PER_YEAR;
    let need = years * appetite(seat.race) * RAID.ration - pool.rations[i];
    for (let g = 0; g < FOODS && need > 0; g++) {
      const got = take(seat, g, need);
      pool.rations[i] += got;
      need -= got;
    }
    s.events.emit('envoy.sent', 0, { from: k.id, to: to.id, kind }, pool.x[i], pool.y[i]);
    return true;
  }

  /** One thought on the way. */
  walk(s: Sim, i: number, home: City | null): void {
    const { pool } = s.animals;
    const errand = this.get(pool.errand[i]);
    if (!errand || !home) return this.end(s, i, errand);
    pool.state[i] = STATE.wander;
    const host = s.kingdoms.get(errand.to);
    const court = host ? s.cities.get(host.capital) : null;
    const own = s.kingdoms.get(errand.from);
    if (errand.stage !== COURT.home && (!host || !court || !own || s.tick > errand.until)) errand.stage = COURT.home;
    if (errand.stage === COURT.home || !court || !host || !own) return this.back(s, i, errand, home);
    if (errand.stage === COURT.out) {
      const way = travelTo(s, i, court, court.x, court.y + 0.6, ENVOY.court, ENVOY.haste);
      if (way === WAY.blocked) errand.stage = COURT.home;
      if (way !== WAY.there) return;
      errand.stage = COURT.waits;
      errand.wait = s.tick + PATIENCE;
      return;
    }
    if (errand.stage === COURT.waits) {
      if (rulerOf(s, host) >= 0) {
        errand.stage = COURT.speaks;
        errand.wait = s.tick + AUDIENCE;
      } else if (s.tick > errand.wait) errand.stage = COURT.home;
      return;
    }
    if ((s.tick / THINK_EVERY) % 3 < 1) s.effects.burst('talk', pool.x[i], pool.y[i], 1, 1.1);
    if (s.tick < errand.wait) return;
    const amount = pool.load[i];
    errand.yes = s.diplomacy.hear(s, own, host, errand.kind, amount);
    errand.stage = COURT.home;
    if (errand.yes && SWORN.has(errand.kind)) honorBody(s, i, 'pact', host.name);
    if (amount > 0) store(court, pool.carry[i], amount);
    pool.load[i] = 0;
    pool.tries[i] = 0;
  }

  private back(s: Sim, i: number, errand: Errand, home: City): void {
    if (travelTo(s, i, home, home.x, home.y + 0.6, 3, ENVOY.haste) === WAY.going) return;
    const { pool } = s.animals;
    // Whatever could not be delivered goes back into the stores.
    if (pool.load[i] > 0) store(home, pool.carry[i], pool.load[i]);
    this.end(s, i, errand);
  }

  /** The envoy goes back to being anybody. */
  private end(s: Sim, i: number, errand: Errand | null): void {
    const { pool } = s.animals;
    pool.errand[i] = 0;
    pool.load[i] = 0;
    pool.step[i] = STEP.none;
    if (errand) this.close(errand);
  }
}

/** Somebody who can be spared and stands near the plaza: traders and scholars know the roads. */
function messenger(s: Sim, seat: City): number {
  const { pool } = s.animals;
  let best = -1;
  let least = Infinity;
  for (const i of seat.members) {
    if (pool.alive[i] === 0 || pool.state[i] > STATE.indoors || pool.age[i] < MATURITY[pool.species[i]] || pool.age[i] > pool.life[i] * 0.85) continue;
    if (pool.job[i] === JOB.ruler || pool.raid[i] !== 0 || pool.army[i] !== 0 || pool.errand[i] !== 0 || pool.health[i] < 0.7 || pool.hunger[i] > 0.6 || pool.load[i] > 0) continue;
    const learned = pool.job[i] === JOB.trader || pool.job[i] === JOB.scholar ? 20 : 0;
    const d = Math.hypot(pool.x[i] - seat.x, pool.y[i] - seat.y) - learned;
    if (d >= least) continue;
    least = d;
    best = i;
  }
  return best;
}
