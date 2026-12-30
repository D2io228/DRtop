import { CAPTIVE, GOOD, TICKS_PER_YEAR } from '../engine/config';
import type { System } from '../engine/Scheduler';
import type { Sim } from '../engine/Sim';
import { foodOf, hungerOf, radiusOf, store, take, type City } from '../civ/City';
import type { Kingdom } from '../civ/Kingdoms';
import { travelTo, WAY } from '../civ/Walk';
import { honor } from '../folk/Deeds';
import type { Person } from '../folk/Person';
import { recall } from '../mind/Recall';
import { rulerOf, swayOf } from '../realm/Rulers';
import { STATE } from '../sim/Creatures';
import { go, stay } from '../sim/Travel';
import type { Army } from './Army';
import type { Battle } from './Battles';

/** Somebody who had to lay down their weapon. */
export interface Captive {
  readonly id: number;
  /** Handle and record of the person, the crown they fought for, and the one that holds them. */
  readonly handle: number;
  readonly person: number;
  readonly from: number;
  readonly by: number;
  /** The town they are kept in, and the coins it takes to go free. */
  readonly town: number;
  readonly price: number;
  readonly since: number;
}

export type FreedKey = 'ransom' | 'exchange' | 'peace' | 'escape' | 'town' | 'forgotten';

const LOOK_YEARS = CAPTIVE.every / TICKS_PER_YEAR;

/** Those who are led away after a battle, work in the town of the winner, and wait for coins, an exchange, or peace. */
export class Captives implements System {
  readonly id = 'captives';
  readonly every = CAPTIVE.every;
  readonly list: Captive[] = [];
  readonly count: Record<'taken' | FreedKey, number> = { taken: 0, ransom: 0, exchange: 0, peace: 0, escape: 0, town: 0, forgotten: 0 };
  private last = 0;

  init(): void {
    this.list.length = 0;
    this.last = 0;
    for (const key of Object.keys(this.count) as Array<keyof typeof this.count>) this.count[key] = 0;
  }

  of(s: Sim, i: number): Captive | null {
    const handle = s.animals.pool.handle(i);
    return this.list.find((one) => one.handle === handle) ?? null;
  }

  held(town: number): number {
    let n = 0;
    for (const one of this.list) if (one.town === town) n++;
    return n;
  }

  /** An army runs. Whoever has an enemy at their heels may be taken alive. */
  take(s: Sim, army: Army, battle: Battle): void {
    const { pool } = s.animals;
    const foes = battle.sides[0].concat(battle.sides[1]).flatMap((id) => {
      const other = s.armies.get(id);
      return other && other.id !== army.id && s.wars.between(other.kingdom, army.kingdom) ? [other] : [];
    });
    let taken = 0;
    for (const by of foes) {
      const town = s.cities.get(by.base);
      if (!town || town.realm !== by.kingdom || taken >= CAPTIVE.most) continue;
      for (let i = 0; i < pool.count; i++) {
        if (pool.army[i] !== army.id || pool.alive[i] === 0 || pool.state[i] === STATE.dead || pool.captive[i] !== 0 || pool.hero[i] !== 0) continue;
        if (Math.hypot(pool.x[i] - by.midX, pool.y[i] - by.midY) > CAPTIVE.near + Math.sqrt(by.people) || s.rng.float() >= CAPTIVE.chance) continue;
        // Crowned heads have the best horses.
        const k = s.kingdoms.get(army.kingdom);
        if (!k || rulerOf(s, k) === i) continue;
        this.lead(s, i, k, by.kingdom, town);
        if (++taken >= CAPTIVE.most) break;
      }
      if (taken > 0) {
        s.events.emit('captives.taken', 1, { n: taken, from: army.name, fromId: army.kingdom, to: by.name, toId: by.kingdom, city: town.id, name: town.name, place: battle.place }, battle.x, battle.y);
        army.people -= taken;
        return;
      }
    }
  }

  private lead(s: Sim, i: number, k: Kingdom, by: number, town: City): void {
    const { pool } = s.animals;
    s.armies.dismiss(s, i);
    const p = s.folk.of(s, i);
    pool.captive[i] = 1;
    pool.tries[i] = 0;
    this.list.push({ id: ++this.last, handle: pool.handle(i), person: p.id, from: k.id, by, town: town.id, price: this.priceOf(s, p), since: s.tick });
    this.count.taken++;
    recall(s, p, 'captive', town.name);
  }

  private priceOf(s: Sim, p: Person): number {
    const clan = s.clans.of(p.line);
    return CAPTIVE.price + p.renown * CAPTIVE.renown + (clan && clan.head === p.id ? CAPTIVE.chief : 0);
  }

  /** One thought: with the others to the town of the winner, and there to work. */
  walk(s: Sim, i: number): void {
    const { pool } = s.animals;
    const one = this.of(s, i);
    const town = one && s.cities.get(one.town);
    if (!one || !town) return this.untie(s, i);
    const far = Math.hypot(pool.x[i] - town.x, pool.y[i] - town.y);
    const side = ((one.id % 7) - 3) * 0.9;
    if (far > radiusOf(town) + 3) {
      if (travelTo(s, i, town, town.x + side, town.y + radiusOf(town) * 0.6, 2.5, 0.8) === WAY.blocked) stay(s, i);
      return;
    }
    // From the stones to the plaza and back.
    if (s.rng.float() < 0.25) go(s, i, town.x + side + s.rng.range(-3, 3), town.y + radiusOf(town) * s.rng.range(0.3, 0.8), pool.pace[i] || 0.6, 0);
    else {
      stay(s, i);
      if (s.rng.float() < 0.2) s.effects.sound('pick', pool.x[i], pool.y[i], 0.4);
    }
  }

  private untie(s: Sim, i: number): void {
    s.animals.pool.captive[i] = 0;
    stay(s, i);
  }

  tick(s: Sim): void {
    const { pool } = s.animals;
    for (let n = this.list.length - 1; n >= 0; n--) {
      const one = this.list[n];
      const i = pool.resolve(one.handle);
      const town = s.cities.get(one.town);
      const [own, by] = [s.kingdoms.get(one.from), s.kingdoms.get(one.by)];
      if (i < 0 || pool.state[i] === STATE.dead) this.list.splice(n, 1);
      else if (!town || !by || town.realm !== one.by || town.held !== 0) this.free(s, one, 'town');
      else if (!own || !s.wars.between(one.from, one.by)) this.peace(s, one, i, town, by);
      else {
        this.feed(s, i, town);
        if (!this.buy(s, one, i, own, by)) this.slip(s, one, i);
      }
    }
    if (this.list.length > 1) this.exchange(s);
  }

  /** They get bread, if there is any, and break stones for it. */
  private feed(s: Sim, i: number, town: City): void {
    const { pool } = s.animals;
    if (Math.hypot(pool.x[i] - town.x, pool.y[i] - town.y) > radiusOf(town) + 5) {
      pool.hunger[i] = Math.min(pool.hunger[i], 0.6);
      return;
    }
    const need = (hungerOf(town) / Math.max(1, town.members.length)) * LOOK_YEARS;
    if (foodOf(town) > need * 4) {
      for (const good of [GOOD.grain, GOOD.fish, GOOD.berries, GOOD.meat]) if (take(town, good, need) >= need) break;
      pool.hunger[i] = Math.min(pool.hunger[i], 0.35);
    }
    store(town, GOOD.stone, LOOK_YEARS * 4);
  }

  /** The family pays, or the crown for those whose name is known. */
  private buy(s: Sim, one: Captive, i: number, own: Kingdom, by: Kingdom): boolean {
    // Nobody talks about coins in the first months.
    if (s.tick - one.since < TICKS_PER_YEAR / 2) return false;
    const p = s.folk.of(s, i);
    const f = s.families.of(p);
    const level = own.cities[0]?.level ?? 1;
    const price = one.price * level;
    const [chest, gets] = [s.states.of(own.id), s.states.of(by.id)];
    if (f && f.purse >= price * 1.5) f.purse -= price;
    else if (chest && one.price > CAPTIVE.price * 2 && chest.chest >= price * 2) chest.chest -= price;
    else return false;
    if (gets) gets.chest += price;
    s.events.emit('captive.ransomed', 1, { name: p.name, person: p.id, from: own.name, fromId: own.id, to: by.name, toId: by.id, price: Math.round(price) }, s.animals.pool.x[i], s.animals.pool.y[i]);
    this.free(s, one, 'ransom');
    return true;
  }

  /** A dark night, and home is not far. */
  private slip(s: Sim, one: Captive, i: number): void {
    const { pool } = s.animals;
    const home = s.cities.get(pool.city[i]);
    if (!home) return;
    const near = Math.max(0.1, 1 - Math.hypot(home.x - pool.x[i], home.y - pool.y[i]) / CAPTIVE.far);
    if (s.rng.float() >= CAPTIVE.escapes * near) return;
    honor(s, s.folk.of(s, i), 'escape', s.cities.get(one.town)?.name ?? '');
    this.free(s, one, 'escape');
  }

  /** Man for man, as long as both sides hold somebody. */
  private exchange(s: Sim): void {
    for (const one of this.list) {
      const other = this.list.find((o) => o.from === one.by && o.by === one.from);
      if (!other || s.tick - Math.max(one.since, other.since) < TICKS_PER_YEAR) continue;
      s.events.emit('captives.exchanged', 1, { from: s.kingdoms.get(one.from)?.name ?? '', fromId: one.from, to: s.kingdoms.get(one.by)?.name ?? '', toId: one.by, a: s.folk.get(one.person)?.name ?? '', b: s.folk.get(other.person)?.name ?? '' }, s.cities.get(one.town)?.x, s.cities.get(one.town)?.y);
      this.free(s, one, 'exchange');
      this.free(s, other, 'exchange');
      return;
    }
  }

  /** The war is over: those who are asked for go home. A hard ruler keeps the rest working for some years. */
  private peace(s: Sim, one: Captive, i: number, town: City, by: Kingdom): void {
    const years = (s.tick - one.since) / TICKS_PER_YEAR;
    if (years < CAPTIVE.years * Math.max(0, swayOf(by, 'war') - swayOf(by, 'trust')) * 0.5 && s.kingdoms.get(one.from)) return this.feed(s, i, town);
    this.free(s, one, s.kingdoms.get(one.from) ? 'peace' : 'forgotten');
  }

  free(s: Sim, one: Captive, why: FreedKey): void {
    this.list.splice(this.list.indexOf(one), 1);
    this.count[why]++;
    const i = s.animals.pool.resolve(one.handle);
    if (i < 0) return;
    this.untie(s, i);
    s.animals.pool.hunger[i] = Math.min(s.animals.pool.hunger[i], 0.3);
    s.animals.pool.rations[i] = Math.max(s.animals.pool.rations[i], 0.4);
    if (why !== 'escape') recall(s, s.folk.of(s, i), 'saved', s.cities.get(one.town)?.name ?? '');
  }
}
