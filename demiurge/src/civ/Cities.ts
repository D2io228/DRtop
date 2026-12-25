import { BUILDING, BUILDING_DEFS, CITY, FATE, FIRST_RACE, isPerson, isRampart, RACES, SIGNATURE, STAGE, STEP, THINK_EVERY, TICKS_PER_SEASON, yearsToTicks } from '../engine/config';
import type { Rng } from '../engine/Rng';
import type { System } from '../engine/Scheduler';
import type { Sim } from '../engine/Sim';
import { FLAG, NONE, STATE } from '../sim/Creatures';
import { DEFS, MATURITY } from '../sim/Kinds';
import { leave } from '../sim/Shelter';
import { clearTree } from '../sim/Trees';
import { STAND, type Building } from '../world/Building';
import { newCity, rankFor, type City } from './City';
import { blockersOf } from './Growth';
import { assign } from './Jobs';
import { cityName } from './Naming';
import { plan, renew } from './Planner';
import { spotFlames } from './Quench';
import { famine, prospect, wear } from './Supply';
import type { Trek } from './Treks';
import { fortify } from './Walls';
import { dropWork } from './Work';

const GHOST = yearsToTicks(CITY.ghostYears);
/** Things a camp can keep before anything is built. */
const PILE = 16;

/** Skin from one parent, hair from the other, and now and then from a forgotten ancestor. */
function inherit(rng: Rng, race: number, a: number, b: number): number {
  const { skins, hairs } = RACES[race];
  const [one, two] = rng.chance(0.5) ? [a, b] : [b, a];
  const skin = rng.chance(CITY.ancestor) ? rng.int(0, skins.length - 1) : one % skins.length;
  const hair = rng.chance(CITY.ancestor) ? rng.int(0, hairs.length - 1) : Math.floor(two / skins.length) % hairs.length;
  return hair * skins.length + skin;
}

/** All settlements: who belongs to them, what they own, what they decide. */
export class Cities implements System {
  readonly id = 'cities';
  readonly every = 1;
  /** Living settlements, oldest first. */
  readonly list: City[] = [];
  /** By number; 0 is never used. */
  private readonly byId: Array<City | null> = [null];
  /** Beds taken per building, reused by every census. */
  private taken = new Uint8Array(0);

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
  found(s: Sim, race: number, x: number, y: number, trek: Trek | null = null): City {
    const id = this.byId.length;
    const c = newCity(id, race, cityName(s, race, this.list), x, y, s.tick);
    this.byId.push(c);
    this.list.push(c);
    c.foodRoom = c.goodsRoom = PILE;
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
    s.events.emit('city.founded', 2, { city: id, race, name: c.name, from: trek?.from ?? '' }, x, y);
    return c;
  }

  join(s: Sim, i: number, c: City): void {
    const { pool } = s.animals;
    leave(s, i);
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
    for (const c of this.list) this.house(s, c);
  }

  /** Gives everybody a bed: children stay with their mothers, the rest where there is room. */
  private house(s: Sim, c: City): void {
    const { pool } = s.animals;
    const { buildings } = s.world;
    if (this.taken.length < buildings.length) this.taken = new Uint8Array(buildings.length * 2);
    const { taken } = this;
    for (const b of c.buildings) taken[b.id] = 0;
    const roomy = (b: Building | null): b is Building =>
      b !== null && b.city === c.id && b.stand === STAND.whole && taken[b.id] < BUILDING_DEFS[b.type].beds;
    for (const i of c.members) {
      const b = buildings[pool.home[i]];
      if (roomy(b) && b.type !== BUILDING.hearth) taken[b.id]++;
      else pool.home[i] = 0;
    }
    for (const i of c.members) {
      if (pool.home[i] !== 0) continue;
      const mother = pool.resolve(pool.mother[i]);
      const hers = mother < 0 || pool.city[mother] !== c.id ? null : buildings[pool.home[mother]];
      let home = roomy(hers) ? hers : null;
      if (!home) for (const b of c.buildings) if (roomy(b) && b.type !== BUILDING.hearth && (!home || taken[b.id] > taken[home.id])) home = b;
      if (!home) break;
      pool.home[i] = home.id;
      taken[home.id]++;
    }
  }

  /** Every few seconds a city thinks about people, work and buildings. */
  private decide(s: Sim, c: City): void {
    if (c.members.length === 0) return this.fade(s, c);
    c.emptySince = 0;
    if (s.tick % TICKS_PER_SEASON < CITY.decide) {
      wear(c);
      this.account(c);
      prospect(s, c);
    }
    if (famine(s, c) > 0) s.events.emit('city.famine', 2, { city: c.id, name: c.name }, c.x, c.y);
    this.promote(s, c);
    assign(s, c);
    this.birth(s, c);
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

  /** At most one child per decision: mothers need a bed for it, food in store, and time. */
  private birth(s: Sim, c: City): void {
    const { rng, animals, ecology } = s;
    const { pool } = animals;
    const kind = c.race + FIRST_RACE;
    if (blockersOf(c) !== 0) return;
    const world = Math.max(0, (ecology.people - CITY.worldFrom) / (CITY.worldMost - CITY.worldFrom));
    if (rng.float() < world) return;
    let father = -1;
    let mother = -1;
    // Who comes first changes, so that not always the same ones have children.
    const from = rng.int(0, c.members.length - 1);
    for (let n = 0; n < c.members.length && (father < 0 || mother < 0); n++) {
      const i = c.members[(from + n) % c.members.length];
      if (pool.alive[i] === 0 || pool.species[i] !== kind || pool.age[i] < MATURITY[kind] || pool.hunger[i] > 0.75) continue;
      if ((pool.flags[i] & FLAG.female) === 0) father = i;
      else if (mother < 0 && s.tick >= pool.cooldown[i] && pool.age[i] < pool.life[i] * CITY.fertileUntil) mother = i;
    }
    if (father < 0 || mother < 0) return;
    const luck = FATE.births[s.auras.at(s.world, pool.x[mother], pool.y[mother])];
    if (luck < 1 && rng.float() > luck) return;
    pool.cooldown[mother] = s.tick + yearsToTicks((DEFS[kind].cooldown * rng.range(0.85, 1.2)) / luck);
    const handle = pool.handle(mother);
    const his = pool.handle(father);
    const looks = inherit(rng, c.race, pool.variant[mother], pool.variant[father]);
    const child = animals.spawn(s, kind, pool.x[mother], pool.y[mother]);
    if (child < 0) return;
    // Spawning may have replaced the arrays; the pool itself stays.
    pool.age[child] = 0;
    pool.hunger[child] = 0.1;
    pool.mother[child] = handle;
    pool.father[child] = his;
    pool.variant[child] = looks;
    pool.city[child] = c.id;
    pool.home[child] = pool.home[pool.resolve(handle)];
    c.members.push(child);
    c.births++;
    ecology.births[kind]++;
    s.effects.burst('heart', pool.x[child], pool.y[child], 1, 1);
    s.effects.sound('cradle', pool.x[child], pool.y[child]);
  }

  /** Nobody lives here any more: after a while the place is forgotten and falls to ruin. */
  private fade(s: Sim, c: City): void {
    if (c.emptySince === 0) c.emptySince = s.tick;
    if (s.tick - c.emptySince < GHOST) return;
    for (const b of s.buildings.list) if (b.city === c.id) b.city = 0;
    this.byId[c.id] = null;
    this.list.splice(this.list.indexOf(c), 1);
    s.territory.refresh();
    s.events.emit('city.abandoned', 2, { city: c.id, name: c.name }, c.x, c.y);
  }

  /** A house is gone: those inside get out with bruises, and nobody waits for it any longer. */
  private lost(s: Sim, b: Building): void {
    const { animals } = s;
    const { pool } = animals;
    if (!isRampart(b.type)) for (let i = 0; i < pool.count; i++) {
      if (pool.alive[i] === 0 || !isPerson(pool.species[i])) continue;
      if (pool.home[i] === b.id) pool.home[i] = 0;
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
