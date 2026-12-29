import { BUILDING_DEFS, CITY, isPerson, isRampart, SIGNATURE, STAGE, STEP, THINK_EVERY, TICKS_PER_SEASON, yearsToTicks } from '../engine/config';
import type { System } from '../engine/Scheduler';
import type { Sim } from '../engine/Sim';
import { NONE, STATE } from '../sim/Creatures';
import { MATURITY } from '../sim/Kinds';
import { leave } from '../sim/Shelter';
import { clearTree } from '../sim/Trees';
import { STAND, type Building } from '../world/Building';
import { tend } from '../town/Amenities';
import { weighSite } from '../town/Sites';
import { newCity, rankFor, type City } from './City';
import { birth } from './Births';
import { house } from './Households';
import { beckon, court, reunite } from '../folk/Couples';
import { mingle } from '../folk/Ties';
import { assign } from './Jobs';
import { cityName } from './Naming';
import { wander } from '../mind/Moves';
import { recall } from '../mind/Recall';
import { plan, renew } from './Planner';
import { spotFlames } from './Quench';
import { exodus, GONE } from './Exodus';
import { climateAt, famine, hardshipOf, prospect, wear } from './Supply';
import type { Trek } from './Treks';
import { fortify } from './Walls';
import { dropWork } from './Work';

const GHOST = yearsToTicks(CITY.ghostYears);
/** Things a camp can keep before anything is built. */
const PILE = 16;

/** All settlements: who belongs to them, what they own, what they decide. */
export class Cities implements System {
  readonly id = 'cities';
  readonly every = 1;
  /** Living settlements, oldest first. */
  readonly list: City[] = [];
  /** By number; 0 is never used. */
  private readonly byId: Array<City | null> = [null];

  init(s: Sim): void {
    this.list.length = 0;
    this.byId.length = 1;
    s.buildings.onLost = (sim, b) => this.lost(sim, b);
  }

  tick(s: Sim): void {
    if (s.tick % CITY.census === 0) this.census(s);
    if (s.tick % THINK_EVERY === 0) for (const c of this.list) spotFlames(s, c);
    for (let k = this.list.length - 1; k >= 0; k--) {
      const c = this.list[k];
      if ((s.tick + c.id * 7) % CITY.decide === 0) this.decide(s, c);
    }
  }

  get(id: number): City | null {
    return this.byId[id] ?? null;
  }

  /** Numbers given so far, and one more. */
  get size(): number {
    return this.byId.length;
  }

  /** Color of the clothes in a settlement; 0 = undyed. */
  colorOf(id: number): number {
    return this.byId[id]?.color ?? 0;
  }

  nearest(race: number, x: number, y: number, reach: number): City | null {
    let best: City | null = null;
    let least = reach * reach;
    for (const c of this.list) {
      const d = (c.x - x) ** 2 + (c.y - y) ** 2;
      if (d >= least || (race >= 0 && c.race !== race)) continue;
      best = c;
      least = d;
    }
    return best;
  }

  tooClose(x: number, y: number, apart: number): boolean {
    return this.nearest(-1, x, y, apart) !== null;
  }

  /** The first fire of a new settlement. Settlers stay loyal, and so does who settles on the land of their own kind. */
  found(s: Sim, race: number, x: number, y: number, trek: Trek | null = null, customs = trek?.culture ?? 0): City {
    const id = this.byId.length;
    const culture = s.cultures.get(customs) ?? s.cultures.at(s, race, x, y);
    const c = newCity(id, race, cityName(s, culture, this.list), x, y, s.tick);
    c.site = weighSite(s.world, race, x, y, s) ?? [];
    s.cultures.adopt(s, c, culture);
    this.byId.push(c);
    this.list.push(c);
    c.foodRoom = c.goodsRoom = PILE;
    c.climate = climateAt(s, s.world.at(x, y));
    const host = this.get(s.world.owner[s.world.at(x, y)]);
    const realm = s.kingdoms.get(trek?.realm ?? (host?.race === race ? host.realm : 0));
    if (realm) s.kingdoms.join(s, c, realm);
    else s.kingdoms.found(s, c);
    s.territory.refresh();
    for (let ty = Math.floor(y) - 1; ty <= y; ty++) {
      for (let tx = Math.floor(x) - 1; tx <= x; tx++) if (s.world.treeStage[ty * s.world.w + tx] === STAGE.sapling) clearTree(s.world, ty * s.world.w + tx);
    }
    plan(s, c);
    s.effects.sound(SIGNATURE[race], x, y);
    s.events.emit('city.founded', 2, { city: id, race, name: c.name, from: trek?.from ?? '', fromId: trek?.home ?? 0, realm: realm?.name ?? '', realmId: realm?.id ?? 0 }, x, y);
    return c;
  }

  join(s: Sim, i: number, c: City): void {
    const { pool } = s.animals;
    // Whoever is at sea comes back to their old harbor first.
    if (pool.boat[i] === 0) leave(s, i);
    dropWork(s, i);
    pool.city[i] = c.id;
    pool.home[i] = 0;
    pool.group[i] = 0;
    c.members.push(i);
    if (pool.age[i] >= MATURITY[pool.species[i]]) {
      c.adults++;
      c.hands++;
    }
    c.emptySince = 0;
  }

  /** From one city to another; they walk there on their own feet. */
  move(s: Sim, i: number, to: City): void {
    const from = this.get(s.animals.pool.city[i]);
    if (from === to) return;
    const at = from ? from.members.indexOf(i) : -1;
    if (from && at >= 0) from.members.splice(at, 1);
    this.join(s, i, to);
  }

  /** Counts people, beds and stores of all cities in one pass over the world. */
  private census(s: Sim): void {
    const { pool } = s.animals;
    const { buildings } = s.world;
    for (const c of this.list) {
      c.members.length = c.buildings.length = c.walls.length = 0;
      c.adults = c.hands = c.helpers = c.beds = 0;
      c.foodRoom = c.goodsRoom = PILE;
    }
    for (const b of s.buildings.list) {
      b.inside = 0;
      const c = this.get(b.city);
      if (!c) continue;
      if (isRampart(b.type)) {
        c.walls.push(b);
        continue;
      }
      c.buildings.push(b);
      if (b.stand !== STAND.whole) continue;
      const def = BUILDING_DEFS[b.type];
      c.beds += def.beds;
      c.foodRoom += def.food;
      c.goodsRoom += def.goods;
    }
    const { count, alive, species, state, city, inside, age } = pool;
    for (let i = 0; i < count; i++) {
      if (alive[i] === 0 || !isPerson(species[i]) || state[i] === STATE.dead) continue;
      const b = inside[i] === 0 ? null : buildings[inside[i]];
      if (b) b.inside++;
      if (city[i] === 0) continue;
      const c = this.get(city[i]);
      if (!c) {
        city[i] = 0;
        continue;
      }
      c.members.push(i);
      const grown = age[i] / MATURITY[species[i]];
      if (grown >= 1) c.adults++;
      if (grown >= CITY.worksFrom) c.hands++;
      else if (grown >= CITY.helpsFrom) c.helpers++;
    }
    for (const c of this.list) house(s, c);
  }

  /** Every few seconds a city thinks about people, work and buildings. */
  private decide(s: Sim, c: City): void {
    if (c.members.length === 0) return this.fade(s, c);
    if (c.emptySince !== 0) c.emptySince = c.starving = 0;
    if (s.tick % TICKS_PER_SEASON < CITY.decide) {
      wear(c);
      this.account(c);
      prospect(s, c);
    }
    if (famine(s, c) > 0) s.events.emit('city.famine', 2, { city: c.id, name: c.name, why: hardshipOf(s, c) }, c.x, c.y);
    tend(s, c);
    if (exodus(s, c, hardshipOf(s, c))) return;
    this.promote(s, c);
    assign(s, c);
    mingle(s, c);
    reunite(s, c);
    court(s, c);
    beckon(s, c);
    wander(s, c);
    birth(s, c);
    // Nobody builds while stones are falling.
    if (s.sieges.of(c.id)) return;
    plan(s, c);
    renew(s, c);
    // Whoever holds the city has the keys, and the guards.
    if (c.held !== 0) return;
    fortify(s, c);
    s.treks.consider(s, c);
    s.raids.consider(s, c);
  }

  /** Once per season the books are closed. */
  private account(c: City): void {
    const goods = c.stock.length;
    const at = (c.seasons++ % 4) * goods * 2;
    for (let g = 0; g < goods; g++) {
      c.won[g] = Math.max(0, c.won[g] + c.winning[g] - c.past[at + g]);
      c.used[g] = Math.max(0, c.used[g] + c.using[g] - c.past[at + goods + g]);
      c.past[at + g] = c.winning[g];
      c.past[at + goods + g] = c.using[g];
      c.winning[g] = c.using[g] = 0;
    }
  }

  private promote(s: Sim, c: City): void {
    const rank = rankFor(c.members.length, c.rank);
    if (rank === c.rank) return;
    const grown = rank > c.rank;
    c.rank = rank;
    if (!grown) return;
    s.effects.sound(SIGNATURE[c.race], c.x, c.y);
    s.events.emit('city.grown', rank > 1 ? 2 : 1, { city: c.id, rank, name: c.name }, c.x, c.y);
  }

  /** Nobody lives here any more: after a while the place is forgotten and falls to ruin. */
  private fade(s: Sim, c: City): void {
    if (c.emptySince === 0) c.emptySince = s.tick;
    if (s.tick - c.emptySince < GHOST) return;
    for (const b of s.buildings.list) if (b.city === c.id) b.city = 0;
    this.byId[c.id] = null;
    this.list.splice(this.list.indexOf(c), 1);
    s.territory.refresh();
    // Everybody has already heard of a city whose people have left together.
    if (c.starving !== GONE) s.events.emit('city.abandoned', 2, { city: c.id, name: c.name }, c.x, c.y);
  }

  /** A house is gone: those inside get out with bruises, and nobody waits for it any longer. */
  private lost(s: Sim, b: Building): void {
    const { animals } = s;
    const { pool } = animals;
    if (!isRampart(b.type)) for (let i = 0; i < pool.count; i++) {
      if (pool.alive[i] === 0 || !isPerson(pool.species[i])) continue;
      if (pool.home[i] === b.id) {
        pool.home[i] = 0;
        recall(s, s.folk.of(s, i), 'homeless', this.get(b.city)?.name ?? '');
      }
      if (pool.work[i] === b.id) pool.work[i] = 0;
      if (pool.inside[i] !== b.id) continue;
      leave(s, i);
      pool.step[i] = STEP.none;
      animals.hurt(s, i, 0.35, 'fall');
    }
    b.inside = 0;
    const c = this.get(b.city);
    const kin = isRampart(b.type) ? c?.walls : c?.buildings;
    const k = kin ? kin.indexOf(b) : NONE;
    if (k >= 0) kin?.splice(k, 1);
  }
}
