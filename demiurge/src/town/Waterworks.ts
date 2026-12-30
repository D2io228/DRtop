import { BUILDING, CANALS, DITCH, LORE, TICKS_PER_SEASON, TICKS_PER_YEAR, WATER } from '../engine/config';
import type { System } from '../engine/Scheduler';
import type { Sim } from '../engine/Sim';
import type { City } from '../civ/City';
import { middleX, middleY, finish } from '../civ/trades/trade';
import { WAY, walkTo } from '../civ/Walk';
import { passable } from '../sim/Ground';
import { clearTree, isTall, uproot } from '../sim/Trees';
import { face } from '../sim/Travel';
import { deriveBiome } from '../world/Biomes';
import { STAND } from '../world/Building';
import type { World } from '../world/World';
import { isFresh, planCanal, type Canal } from './Canals';

/** Numbers from here on in `spot` are tiles of a ditch, those below it of a dike, or buildings. */
export const DITCHES = 1 << 25;
const NONE: readonly Canal[] = [];

/** Tile of the ditch somebody digs, or -1. */
export const ditchPlaceOf = (s: Sim, i: number): number => (s.animals.pool.spot[i] >= DITCHES ? s.animals.pool.spot[i] - DITCHES : -1);

/**
 * What towns do with water. Dry fields get a canal from the next river, bogs a drain. Builders dig them tile by tile, the one
 * at the river last. A canal lives on its river: when that moves or runs dry the canal does too, and only a basin helps for a while.
 */
export class Waterworks implements System {
  readonly id = 'waterworks';
  readonly every = CANALS.every;
  readonly all: Canal[] = [];
  /** Towns that wanted a ditch and found no way for it. */
  readonly refused = new Set<number>();
  private readonly byCity = new Map<number, Canal[]>();

  init(): void {
    this.all.length = 0;
    this.byCity.clear();
    this.refused.clear();
  }

  of(city: number): readonly Canal[] {
    return this.byCity.get(city) ?? NONE;
  }

  /** The ditch of a town that is being dug, or null. */
  open(city: number): Canal | null {
    return this.of(city).find(({ opened }) => opened < 0) ?? null;
  }

  /** Has a canal of this town ever run dry? */
  failed(city: number): boolean {
    return this.of(city).some(({ failed }) => failed > 0);
  }

  tick(s: Sim): void {
    for (const c of s.cities.list) {
      const hour = s.tick + c.id * this.every;
      if (hour % TICKS_PER_SEASON >= this.every) continue;
      this.keep(s, c);
      if (hour % CANALS.plans < TICKS_PER_SEASON && c.members.length >= CANALS.people && c.ages[LORE.farming] >= CANALS.age && !c.famine) this.plan(s, c);
    }
    if (s.tick % TICKS_PER_SEASON < this.every) this.decay(s);
  }

  /** Makes a plan come true at once: used by tests. */
  add(canal: Canal): void {
    this.all.push(canal);
    const own = this.byCity.get(canal.city);
    if (own) own.push(canal);
    else this.byCity.set(canal.city, [canal]);
  }

  private plan(s: Sim, c: City): void {
    const canal = planCanal(s, c);
    if (canal) this.add(canal);
    this.refused[canal || this.open(c.id) ? 'delete' : 'add'](c.id);
  }

  /** Once a season: does the river still feed them, and is every tile still there? */
  private keep(s: Sim, c: City): void {
    const own = this.byCity.get(c.id);
    if (!own) return;
    const { world } = s;
    const basin = c.buildings.some((b) => b.type === BUILDING.reservoir && b.stand === STAND.whole);
    let fed = false;
    for (const canal of own) {
      if (canal.opened < 0) continue;
      const gap = canal.tiles.some((i) => world.ditch[i] === DITCH.none);
      if (gap) {
        // Something has torn it up: it has to be dug again there.
        canal.opened = -1;
        this.let(s, canal, false);
        continue;
      }
      const source = canal.kind === 'drain' || (isFresh(world, canal.source) && world.dry[canal.source] < CANALS.source);
      fed ||= source && canal.kind === 'canal';
      const runs = source || (basin && c.basin > 0);
      if (runs !== canal.runs) {
        const years = Math.round((s.tick - canal.since) / TICKS_PER_YEAR);
        if (!runs) canal.failed++;
        this.let(s, canal, runs);
        s.events.emit(runs ? 'canal.back' : 'canal.dry', 1, { city: c.id, name: c.name, why: isFresh(world, canal.source) ? 'drought' : 'moved', years }, c.x, c.y);
      } else if (runs) this.soak(s, canal);
    }
    if (basin) c.basin = Math.max(0, Math.min(1, c.basin + (fed ? CANALS.fills : -CANALS.drinks)));
  }

  /** Nobody clears the ditches of a town that is gone. */
  private decay(s: Sim): void {
    const { world } = s;
    for (let n = this.all.length - 1; n >= 0; n--) {
      const canal = this.all[n];
      if (s.cities.get(canal.city)) continue;
      if (canal.runs) this.let(s, canal, false);
      for (let k = canal.tiles.length - 1; k >= 0; k--) {
        const { [k]: i } = canal.tiles;
        if (world.ditch[i] !== DITCH.none && !s.rng.chance(CANALS.silts)) continue;
        this.set(world, i, DITCH.none);
        canal.tiles.splice(k, 1);
      }
      if (canal.tiles.length > 0) continue;
      this.all.splice(n, 1);
      this.byCity.delete(canal.city);
    }
  }

  /** Lets the water in, or finds it gone. */
  private let(s: Sim, canal: Canal, runs: boolean): void {
    const { world } = s;
    canal.runs = runs;
    canal.since = s.tick;
    const state = !runs ? DITCH.dug : canal.kind === 'drain' ? DITCH.drain : DITCH.full;
    for (const i of canal.tiles) if (world.ditch[i] !== DITCH.none) this.set(world, i, state);
    if (canal.kind === 'canal') this.water(s, canal.city);
    if (runs) this.soak(s, canal);
  }

  private set(world: World, i: number, state: number): void {
    if (world.ditch[i] === state) return;
    world.ditch[i] = state;
    world.touch(i);
  }

  /** Which fields drink from the canals of a town. */
  private water({ world }: Sim, city: number): void {
    const own = this.of(city).filter(({ kind }) => kind === 'canal');
    for (const { tiles } of own) this.around(world, tiles, CANALS.waters, (i) => void (world.watered[i] = 0));
    for (const { tiles, runs } of own) if (runs) this.around(world, tiles, CANALS.waters, (i) => void (world.watered[i] = 1));
  }

  /** A season of a ditch at work. */
  private soak({ world }: Sim, canal: Canal): void {
    let serves = 0;
    if (canal.kind === 'canal') this.around(world, canal.tiles, CANALS.waters, (i) => void (serves += world.field[i] !== 0 ? 1 : 0));
    else {
      ({ serves } = canal);
      this.around(world, canal.tiles, CANALS.drains, (i) => {
        if (world.water[i] !== WATER.none || (world.moisture[i] <= CANALS.dry && world.bog[i] === 0)) return;
        world.bog[i] = Math.max(0, world.bog[i] - CANALS.dries * 255);
        world.moisture[i] = Math.max(Math.min(CANALS.dry, world.moisture[i]), world.moisture[i] - CANALS.dries);
        // Beds of reed turn into meadows.
        if (world.building[i] === 0 && world.field[i] === 0) deriveBiome(world, i);
      });
    }
    canal.serves = serves;
  }

  private around({ w, h }: World, tiles: readonly number[], reach: number, each: (i: number) => void): void {
    const seen = new Set<number>();
    for (const i of tiles) {
      const [x, y] = [i % w, (i / w) | 0];
      for (let ny = Math.max(0, y - reach); ny <= Math.min(h - 1, y + reach); ny++) {
        for (let nx = Math.max(0, x - reach); nx <= Math.min(w - 1, x + reach); nx++) {
          const j = ny * w + nx;
          if (seen.has(j)) continue;
          seen.add(j);
          each(j);
        }
      }
    }
  }

  /** Somebody looks for the next tile: from the far end to the river, whose bank is opened last. */
  begin(s: Sim, i: number, c: City): boolean {
    const canal = this.open(c.id);
    if (!canal) return false;
    const { world, animals: { pool } } = s;
    const land = world.landmass[world.at(pool.x[i], pool.y[i])];
    let left = 0;
    let best = -1;
    let least = Infinity;
    for (let k = canal.tiles.length - 1; k >= 0 && left < CANALS.choice; k--) {
      const { [k]: tile } = canal.tiles;
      if (world.ditch[tile] !== DITCH.none) continue;
      if (k === 0 && left > 0) break;
      if (world.water[tile] !== WATER.none || world.building[tile] !== 0 || world.landmass[tile] !== land || !passable(world, tile, false)) {
        this.drop(canal);
        return false;
      }
      left++;
      const far = Math.hypot(middleX(s, tile) - pool.x[i], middleY(s, tile) - pool.y[i]) + ((tile * 31 + i * 17) >>> 0) % CANALS.choice;
      if (far < least) [least, best] = [far, tile];
    }
    if (left === 0) this.finish(s, c, canal);
    if (best < 0) return false;
    pool.spot[i] = DITCHES + best;
    return true;
  }

  /** The way is blocked: they give it up, and what is dug falls in or serves the next plan. */
  private drop(canal: Canal): void {
    this.all.splice(this.all.indexOf(canal), 1);
    const own = this.byCity.get(canal.city);
    own?.splice(own.indexOf(canal), 1);
    this.all.push({ ...canal, city: 0, tiles: [...canal.tiles] });
  }

  private finish(s: Sim, c: City, canal: Canal): void {
    canal.opened = s.tick;
    this.let(s, canal, true);
    s.effects.sound('bells', c.x, c.y, 0.5, 1);
    s.events.emit('canal.opened', 1, { city: c.id, name: c.name, kind: canal.kind, n: canal.tiles.length, fields: canal.serves }, c.x, c.y);
  }

  /** Another spadeful out of the ditch. */
  dig(s: Sim, i: number, c: City, tile: number): void {
    const { world, effects, animals: { pool } } = s;
    const canal = this.open(c.id);
    if (!canal || !canal.tiles.includes(tile) || world.ditch[tile] !== DITCH.none) return finish(s, i);
    const [x, y] = [middleX(s, tile), middleY(s, tile)];
    const way = walkTo(s, i, x, y, 1.1);
    if (way === WAY.blocked) {
      this.drop(canal);
      return finish(s, i);
    }
    if (way === WAY.going) return;
    face(s, i, x);
    effects.burst('dust', x, y, 0.5);
    effects.sound('dig', x, y, 0.5, s.rng.range(0.92, 1.08));
    if (++pool.strokes[i] < CANALS.strokes) return;
    pool.strokes[i] = 0;
    if (isTall(world, tile)) uproot(s, tile, x, y, pool.x[i] > x ? -1 : 1);
    clearTree(world, tile);
    this.set(world, tile, DITCH.dug);
    finish(s, i);
  }
}
