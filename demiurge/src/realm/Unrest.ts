import { CITY, secondsToTicks, TICKS_PER_SEASON, UNREST } from '../engine/config';
import { hash01 } from '../engine/Rng';
import type { System } from '../engine/Scheduler';
import { leansTo } from '../mind/Temper';
import type { Sim } from '../engine/Sim';
import type { City } from '../civ/City';
import type { Kingdom } from '../civ/Kingdoms';
import { settleLoyalty, weighLoyalty } from './Loyalty';
import { rulerOf } from './Rulers';
import { depose, rebel } from './Secession';

const TURN = Math.round(TICKS_PER_SEASON / CITY.census);
const LASTS = secondsToTicks(UNREST.crowd.lasts);

/** What people think of those who rule them, and what they do about it. */
export class Unrest implements System {
  readonly id = 'unrest';
  readonly every = CITY.census;

  init(): void {}

  tick(s: Sim): void {
    const { list } = s.kingdoms;
    for (const k of list) for (const c of k.cities) settleLoyalty(s, k, c, this.every);
    const beat = Math.floor(s.tick / this.every);
    for (let n = list.length - 1; n >= 0; n--) if (list[n].proclaimed && (beat + list[n].id * 3) % TURN === 0) this.season(s, list[n]);
    for (const c of s.cities.list) if (this.gathers(s, c) && (s.tick % TICKS_PER_SEASON) - this.every < this.startOf(c)) this.shout(s, c);
  }

  /** Once a season a city that has had enough may do something about it: one of them at a time. */
  private season(s: Sim, k: Kingdom): void {
    const seat = s.cities.get(k.capital);
    if (!seat) return;
    if (seat.loyalty < UNREST.coup && seat.held === 0 && seat.adults >= UNREST.least && rulerOf(s, k) >= 0 && s.rng.float() < UNREST.chance) return depose(s, k, seat);
    let worst: City | null = null;
    for (const c of k.cities) {
      if (c === seat || c.held !== 0 || c.loyalty >= UNREST.rises || c.adults < UNREST.least || s.sieges.of(c.id)) continue;
      if (!worst || c.loyalty < worst.loyalty) worst = c;
    }
    if (worst && s.rng.float() < UNREST.chance) rebel(s, k, worst);
  }

  /** Every city has its own day in the season on which people gather. */
  private startOf(c: City): number {
    return Math.floor((hash01(c.id, 17, 4099) * (TICKS_PER_SEASON - LASTS)) / CITY.census) * CITY.census;
  }

  /** Is there a crowd on the plaza of a city now? */
  gathers(s: Sim, c: City): boolean {
    if (c.loyalty >= UNREST.murmur || c.members.length < UNREST.least || s.sieges.of(c.id)) return false;
    const at = s.tick % TICKS_PER_SEASON;
    const from = this.startOf(c);
    return at >= from && at < from + LASTS;
  }

  /** Does somebody go there? The angrier the city, the more do. */
  joins(s: Sim, i: number, c: City): boolean {
    if (c.loyalty >= UNREST.murmur || !this.gathers(s, c)) return false;
    return hash01(i, Math.floor(s.tick / TICKS_PER_SEASON), 4111) < Math.min(1, 0.35 + (1 - c.loyalty / UNREST.murmur)) * UNREST.crowd.share * (1 + leansTo(s.folk.of(s, i), 'courage') - leansTo(s.folk.of(s, i), 'loyalty'));
  }

  private shout(s: Sim, c: City): void {
    const k = s.kingdoms.get(c.realm);
    if (!k) return;
    const [worst] = weighLoyalty(s, k, c).sort((a, b) => a.points - b.points);
    s.effects.sound('spurn', c.x, c.y, 0.6, 0.8);
    s.events.emit('city.murmurs', 1, { city: c.id, name: c.name, why: worst.key, kingdom: k.id }, c.x, c.y);
  }
}
