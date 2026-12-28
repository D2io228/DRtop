import { BIOME, SEA, SLOPES, STAGE, TICKS_PER_SECOND, TICKS_PER_YEAR, VOLCANO, yearsToTicks } from '../engine/config';
import type { System } from '../engine/Scheduler';
import type { Sim } from '../engine/Sim';
import { STAND } from '../world/Building';
import { lakeName } from '../world/Names';
import type { World } from '../world/World';
import { shapeCone, type Cone } from './Cone';
import { Eruption } from './Eruption';
import { Toll } from './Toll';
import { clearTree, isTall, uproot } from './Trees';

/** What a volcano is doing. */
export const MOOD_OF_FIRE = { rising: 0, erupting: 1, asleep: 2, stirring: 3 } as const;

/** A mountain with a fire in it. It stays on the map, with its name, for as long as the world lasts. */
export interface Volcano {
  readonly id: number;
  /** Without "Mount". */
  readonly name: string;
  readonly x: number;
  readonly y: number;
  /** Radius of the cone in tiles, and of its crater. */
  readonly radius: number;
  readonly crater: number;
  /** 0..1 between the smallest and the largest. */
  readonly size: number;
  mood: number;
  /** Tick of its birth, of the last change of mood, and of the next awakening. */
  readonly born: number;
  since: number;
  wakes: number;
  eruptions: number;
  /** Tick of the end of the last eruption, or -1. */
  quiet: number;
  /** Name of the island it has made, or ''. */
  island: string;
  /** People killed and houses ruined in all its eruptions. */
  dead: number;
  ruined: number;
}

/** A cone that is still coming out of the ground. */
interface Growth extends Cone {
  readonly volcano: Volcano;
  age: number;
  /** Rivers still run as if nothing had happened. */
  wet: boolean;
  readonly span: number;
  /** What stood where the ground has heaved up. */
  readonly toll: Toll;
}

/** Tiles an island may have at most, to be news. */
const ISLAND = 2600;

/** Volcanoes, from the first crack to the long sleep and the next awakening. */
export class Volcanoes implements System {
  readonly id = 'volcanoes';
  readonly every = 1;
  readonly list: Volcano[] = [];
  readonly eruptions: Eruption[] = [];
  private readonly growing: Growth[] = [];
  private nextId = 1;

  init(s: Sim): void {
    this.list.length = this.eruptions.length = this.growing.length = 0;
    this.nextId = 1;
    s.lava.tollOf = (id) => this.eruptions.find(({ volcano }) => volcano.id === id)?.toll ?? null;
  }

  get(id: number): Volcano | null {
    return this.list.find((v) => v.id === id) ?? null;
  }

  /** The volcano whose slopes a place lies on, or null. */
  at(x: number, y: number): Volcano | null {
    let best: Volcano | null = null;
    let nearest = Infinity;
    for (const v of this.list) {
      const d = Math.hypot(v.x - x, v.y - y) / (v.radius * VOLCANO.realm);
      if (d > 1 || d >= nearest) continue;
      nearest = d;
      best = v;
    }
    return best;
  }

  /** Is there room for a new cone? A sleeping one can be woken instead. */
  possible(world: World, x: number, y: number, radius: number): boolean {
    const old = this.at(x, y);
    if (old) return old.mood === MOOD_OF_FIRE.asleep || old.mood === MOOD_OF_FIRE.stirring;
    const rim = radius * 0.6 + VOLCANO.margin;
    if (x < rim || y < rim || x > world.w - rim || y > world.h - rim) return false;
    return this.list.every((v) => Math.hypot(v.x - x, v.y - y) > (v.radius + radius) * VOLCANO.apart);
  }

  /** Raises a new volcano, or wakes the one that sleeps here. `pace` is the speed of the game. */
  call(s: Sim, x: number, y: number, radius: number, pace = 1): Volcano | null {
    if (!this.possible(s.world, x, y, radius)) return null;
    const old = this.at(x, y);
    if (old) {
      this.wake(s, old, 1);
      return old;
    }
    const { base, perSize } = VOLCANO.radius;
    const volcano: Volcano = {
      id: this.nextId++, name: lakeName(s.rng), x, y, radius, crater: Math.max(1.3, radius * VOLCANO.crater),
      size: Math.min(1, Math.max(0, (radius - base) / (perSize * 20))), mood: MOOD_OF_FIRE.rising, born: s.tick, since: s.tick, wakes: 0, eruptions: 0, quiet: -1, island: '', dead: 0, ruined: 0,
    };
    this.list.push(volcano);
    this.growing.push({ volcano, age: 0, wet: true, toll: new Toll(), span: Math.max(4, Math.round(VOLCANO.rise * TICKS_PER_SECOND * pace)), ...shapeCone(s.world, s.rng, x, y, radius, volcano.crater, volcano.size) });
    const { effects } = s;
    effects.sound('eruption', x, y, 0.8, 0.75);
    effects.shake(0.5, x, y);
    effects.scatterBirds(x, y, radius * 4);
    return volcano;
  }

  tick(s: Sim): void {
    for (let k = this.growing.length - 1; k >= 0; k--) if (this.grow(s, this.growing[k])) this.growing.splice(k, 1);
    for (let k = this.eruptions.length - 1; k >= 0; k--) {
      const eruption = this.eruptions[k];
      const [lasts, open] = [eruption.erupting, eruption.open];
      eruption.tick(s);
      if (lasts && !eruption.erupting) this.calm(s, eruption.volcano);
      if (open && !eruption.open) this.report(s, eruption);
      if (eruption.over) this.eruptions.splice(k, 1);
    }
    if (s.tick % TICKS_PER_SECOND !== 0) return;
    for (const v of this.list) {
      if (v.mood === MOOD_OF_FIRE.asleep && s.tick >= v.wakes - yearsToTicks(VOLCANO.stir)) {
        this.become(s, v, MOOD_OF_FIRE.stirring);
        s.events.emit('volcano.stirs', 1, { name: v.name, volcano: v.id }, v.x, v.y);
        s.effects.sound('rumble', v.x, v.y, 1.2, 0.7);
      } else if (v.mood === MOOD_OF_FIRE.stirring && s.tick >= v.wakes) this.wake(s, v, s.rng.range(VOLCANO.again[0], VOLCANO.again[1]));
    }
  }

  /** The land rises a little further. Returns true when the cone stands. */
  private grow(s: Sim, growth: Growth): boolean {
    const { world, land, effects, rng } = s;
    const { volcano, span, tiles, from, to, bare } = growth;
    const { x, y, radius } = volcano;
    const age = ++growth.age;
    if (age === 1) this.clear(s, growth);
    if (age % 4 === 0) effects.shake(0.16, x, y);
    // Dust and steam where the ground breaks open, most of it at the foot.
    for (let k = 0; k < 3; k++) {
      const a = rng.range(0, Math.PI * 2);
      const r = Math.sqrt(rng.range(0.1, 1.05)) * radius;
      const [px, py] = [x + Math.cos(a) * r, y + Math.sin(a) * r];
      const at = world.at(px, py);
      if (at < 0) continue;
      const wet = world.isDeep(at);
      effects.burst(wet ? 'boil' : k === 0 ? 'debris' : 'dust', px, py, wet ? 1.5 : 1.6);
      if (!wet && rng.float() < 0.5) effects.burst('smoke', px, py, 2);
    }
    // The summit begins to glow before it opens.
    if (age > span * 0.5) effects.burst('embers', x + rng.range(-1, 1), y + rng.range(-1, 1), 1 + (2 * age) / span);
    if (age % TICKS_PER_SECOND === 1) effects.sound('quake', x, y, 0.55, 1.1);
    if (age % VOLCANO.riseEvery !== 0 && age < span) return false;
    // The first slopes are enough to turn the rivers away.
    if (growth.wet && age > span * VOLCANO.turnsRivers) {
      growth.wet = false;
      land.recount();
    }
    const t = age / span;
    const ease = t * t * (3 - 2 * t);
    for (let k = 0; k < tiles.length; k++) {
      const i = tiles[k];
      const height = from[k] + (to[k] - from[k]) * ease;
      land.lay(i, height);
      // What comes up is hot: no snow stays on it.
      if (height < SEA || (bare[k] === 0 && from[k] >= SEA)) continue;
      world.scorch[i] = Math.max(world.scorch[i], 235);
      if (bare[k] !== 0 && t > VOLCANO.turnsRivers) land.paint(i, BIOME.basalt);
    }
    if (age < span) {
      land.refresh(s);
      return false;
    }
    for (let k = 0; k < tiles.length; k++) {
      if (bare[k] === 0) continue;
      const i = tiles[k];
      land.paint(i, BIOME.basalt);
      s.lava.basalt.stone(i, s.tick);
      world.grass[i] = 0;
    }
    land.refresh(s);
    land.recount();
    this.erupt(s, volcano, 1, growth.toll);
    return true;
  }

  /** Nothing stands on ground that heaves: trunks fall outward, walls come down. */
  private clear(s: Sim, { volcano, tiles, from, to, bare, toll }: Growth): void {
    const { world } = s;
    for (let k = 0; k < tiles.length; k++) {
      const i = tiles[k];
      const x = i % world.w;
      const y = (i / world.w) | 0;
      if (bare[k] === 0 && to[k] - from[k] < 0.05) continue;
      if (world.treeStage[i] !== STAGE.none) {
        if (isTall(world, i)) uproot(s, i, x, y, x + 0.5 < volcano.x ? -1 : 1, 'eruption');
        else clearTree(world, i);
      }
      const b = world.buildings[world.building[i]];
      if (b && b.stand !== STAND.ruin) toll.damage(s, b, 1e3, 'lava');
    }
  }

  /** Fire breaks out of a volcano that was thought to be dead. */
  private wake(s: Sim, volcano: Volcano, share: number): void {
    this.erupt(s, volcano, share);
    s.events.emit('volcano.woke', 3, { name: volcano.name, volcano: volcano.id, years: volcano.quiet < 0 ? 0 : Math.round((s.tick - volcano.quiet) / TICKS_PER_YEAR) }, volcano.x, volcano.y);
  }

  private erupt(s: Sim, volcano: Volcano, share: number, toll = new Toll()): void {
    const { x, y, size } = volcano;
    if (volcano.eruptions === 0) {
      const center = s.world.at(x, y);
      if (isIsland(s.world, center)) volcano.island = lakeName(s.rng);
      s.events.emit('volcano.born', 3, { name: volcano.name, volcano: volcano.id, island: volcano.island }, x, y);
      if (volcano.island !== '') s.events.emit('island.formed', 3, { name: volcano.island, mount: volcano.name, volcano: volcano.id }, x, y);
    }
    volcano.eruptions++;
    this.become(s, volcano, MOOD_OF_FIRE.erupting);
    this.eruptions.push(new Eruption(volcano, s, share, toll));
    s.slopes.shock(s, x, y, volcano.radius * SLOPES.eruption.reach, SLOPES.eruption.push * share);
    // Ash in the high air dims the sun of the whole world, but never for good.
    let cold = 0;
    for (const { cause, degrees } of s.climes.list) if (cause === 'ash') cold -= degrees;
    const degrees = Math.min(VOLCANO.coldest - cold, (VOLCANO.cooling[0] + (VOLCANO.cooling[1] - VOLCANO.cooling[0]) * size) * share);
    if (degrees > 0.05) s.climes.push(s, 'ash', -degrees, yearsToTicks(VOLCANO.coolYears));
  }

  /** The fire sinks back. */
  private calm(s: Sim, volcano: Volcano): void {
    this.become(s, volcano, MOOD_OF_FIRE.asleep);
    volcano.quiet = s.tick;
    volcano.wakes = s.tick + yearsToTicks(s.rng.range(VOLCANO.sleep[0], VOLCANO.sleep[1]));
  }

  /** The lava has stopped: what it has cost is known. */
  private report(s: Sim, { volcano, toll }: Eruption): void {
    volcano.dead += toll.dead;
    volcano.ruined += toll.ruined;
    const { name, id, x, y } = volcano;
    for (const loss of toll.cities) {
      if (loss.dead + loss.ruined === 0) continue;
      const city = s.cities.get(loss.city);
      s.events.emit('city.scorched', 2, { name: loss.name, city: loss.city, mount: name, volcano: id, dead: loss.dead, ruined: loss.ruined }, city?.x ?? x, city?.y ?? y);
    }
    s.events.emit('volcano.ended', 2, { name, volcano: id, dead: toll.dead, beasts: toll.beasts, ruined: toll.ruined, hit: toll.cities.length }, x, y);
  }

  private become(s: Sim, volcano: Volcano, mood: number): void {
    volcano.mood = mood;
    volcano.since = s.tick;
  }

  /** 0..1: how much smoke comes out of a volcano that does not erupt. */
  smokeOf(s: Sim, v: Volcano): number {
    if (v.mood === MOOD_OF_FIRE.stirring) return 0.4 + 0.6 * Math.min(1, (s.tick - v.since) / Math.max(1, v.wakes - v.since));
    if (v.mood !== MOOD_OF_FIRE.asleep || v.quiet < 0) return 0;
    return 0.8 * Math.max(0, 1 - (s.tick - v.quiet) / yearsToTicks(VOLCANO.smokes));
  }

  /** Is a cone still coming out of the ground? */
  get rising(): boolean {
    return this.growing.length > 0;
  }

  /** Is lava still on its way anywhere? */
  get hot(): boolean {
    return this.eruptions.length > 0 || this.growing.length > 0;
  }
}

/** Is the land around a tile small, and surrounded by water? */
export function isIsland(world: World, start: number): boolean {
  if (start < 0 || world.isDeep(start)) return false;
  const seen = new Set([start]);
  for (const i of seen) {
    if (seen.size > ISLAND) return false;
    const x = i % world.w;
    for (const j of [x > 0 ? i - 1 : -1, x < world.w - 1 ? i + 1 : -1, i - world.w, i + world.w]) {
      if (j >= 0 && j < world.size && !world.isDeep(j)) seen.add(j);
    }
  }
  return true;
}
