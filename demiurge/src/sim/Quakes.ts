import {
  BANDS, BUILDING, BUILDINGS, FISSURE, isRampart, LOOSE, QUAKE, secondsToTicks, STAGE, TICKS_PER_SECOND, TICKS_PER_YEAR, yearsToTicks,
} from '../engine/config';
import type { System } from '../engine/Scheduler';
import type { Sim } from '../engine/Sim';
import { hash01 } from '../engine/Rng';
import { rockslide } from '../physics/Remains';
import { STAND, type Building } from '../world/Building';
import { DX, DY, landHeight } from '../world/World';
import { STATE } from './Creatures';
import { Fissures } from './Fissures';
import { DREAD, type Heat } from './Heat';
import { EARTH } from './Landslide';
import { Toll } from './Toll';
import { isTall, setTree, uproot } from './Trees';

export interface Quake {
  readonly id: number;
  readonly x: number;
  readonly y: number;
  /** As people would measure it, and the tiles it is felt over. */
  readonly magnitude: number;
  readonly reach: number;
  /** Force at the epicenter. */
  readonly force: number;
  /** Tiles per tick of its waves, and the ticks at which they set out. */
  readonly pace: number;
  readonly waves: ReadonlyArray<{ readonly at: number; readonly share: number }>;
  readonly natural: boolean;
  age: number;
  readonly toll: Toll;
  /** Buildings of each city when it began, and how many of them have come down: houses, then walls. */
  readonly stood: Map<number, [houses: number, walls: number]>;
  readonly fallen: Map<number, [houses: number, walls: number]>;
  /** Fires that have broken out in each city. */
  readonly fires: Map<number, number>;
}

/** Stones and beams around a house that was hit. */
export interface Rubble {
  readonly x: number;
  readonly y: number;
  readonly wide: number;
  readonly seed: number;
  readonly born: number;
}

const HEARTHS = new Set<number>([BUILDING.hearth, BUILDING.house, BUILDING.hall, BUILDING.smithy]);
const mix = ([low, high]: readonly [number, number], t: number): number => low + (high - low) * t;

export const magnitudeOf = (size: number): number => QUAKE.magnitude.base + QUAKE.magnitude.perSize * size;
export const reachOf = (size: number): number => QUAKE.reach.base + QUAKE.reach.perSize * size;

/** Earthquakes: waves that run outward and shake everything they pass, and the cracks they leave. */
export class Quakes implements System {
  readonly id = 'quakes';
  readonly every = 1;
  /** Under way. */
  readonly list: Quake[] = [];
  readonly fissures = new Fissures();
  readonly rubble: Rubble[] = [];
  private nextId = 1;

  init(): void {
    this.list.length = this.rubble.length = 0;
    this.fissures.clear();
    this.nextId = 1;
  }

  /** `size` = that of the brush, 1..20; `pace` is the speed of the game: the waves take the same real time at any speed. */
  strike(s: Sim, x: number, y: number, size: number, pace = 1, natural = false): Quake {
    const reach = reachOf(size);
    const force = mix(QUAKE.force, (size - 1) / 19);
    const tilesPerTick = QUAKE.speed / TICKS_PER_SECOND / pace;
    const stood: Quake['stood'] = new Map();
    for (const b of s.buildings.list) {
      if (b.stand !== STAND.whole || Math.hypot(b.x - x, b.y - y) > reach + 40) continue;
      const count = stood.get(b.city) ?? [0, 0];
      count[isRampart(b.type) ? 1 : 0]++;
      stood.set(b.city, count);
    }
    const quake: Quake = {
      id: this.nextId++, x, y, magnitude: magnitudeOf(size), reach, force, pace: tilesPerTick, natural, age: 0, toll: new Toll(), stood, fallen: new Map(), fires: new Map(),
      waves: [{ at: 0, share: 1 }, ...QUAKE.after.map(([seconds, share]) => ({ at: Math.round(secondsToTicks(seconds) * pace), share }))],
    };
    this.list.push(quake);
    const deep = s.world.isDeep(Math.max(0, s.world.at(x, y)));
    if (!deep) this.fissures.crack(s, x, y, reach, force, (FISSURE.speed / QUAKE.speed) * tilesPerTick);
    this.rockfall(s, quake);
    s.effects.sway(x, y, reach);
    s.effects.scatterBirds(x, y, reach * 1.2);
    return quake;
  }

  /** What a wave still does so far from the epicenter. */
  static forceAt = (quake: Quake, d: number): number => (d >= quake.reach ? 0 : quake.force * (1 - d / quake.reach) ** QUAKE.fade);

  tick(s: Sim): void {
    for (let k = this.list.length - 1; k >= 0; k--) {
      const quake = this.list[k];
      this.advance(s, quake);
      const last = quake.waves[quake.waves.length - 1].at + quake.reach / quake.pace;
      if (quake.age < Math.max(last, QUAKE.frightSeconds * TICKS_PER_SECOND)) continue;
      this.list.splice(k, 1);
      this.report(s, quake);
    }
    if (this.fissures.list.length > 0) this.fissures.tick(s, this.tollAt);
    if (s.tick % TICKS_PER_SECOND === 0) while (this.rubble.length > 0 && s.tick - this.rubble[0].born > yearsToTicks(QUAKE.rubbleYears)) this.rubble.shift();
    if (s.tick % TICKS_PER_YEAR === 0) this.nature(s);
  }

  /** The quake that opened the ground here; a crack outlives nobody it has caught. */
  private readonly tollAt = (x: number, y: number): Toll => {
    let best: Quake | null = null;
    for (const quake of this.list) if (!best || Math.hypot(quake.x - x, quake.y - y) < Math.hypot(best.x - x, best.y - y)) best = quake;
    return best?.toll ?? new Toll();
  };

  private advance(s: Sim, quake: Quake): void {
    const { effects } = s;
    const { x, y, reach, pace, force } = quake;
    const age = quake.age++;
    for (const { at, share } of quake.waves) {
      if (age < at) continue;
      const near = (age - at) * pace;
      if (near > reach) continue;
      if (age === at) {
        effects.sound('quake', x, y, (0.5 + force * 0.6) * (0.45 + 0.55 * share), 1.15 - force * 0.25);
        effects.shake(mix(QUAKE.trauma, Math.min(1, force)) * Math.sqrt(share), x, y);
      }
      const every = Math.max(1, Math.round(QUAKE.trembleEvery * TICKS_PER_SECOND));
      if ((age - at) % every === 0) {
        // The screen shakes as long as the wave is under it.
        const angle = s.rng.range(0, Math.PI * 2);
        const strength = Quakes.forceAt(quake, near) * share;
        effects.shake(0.3 * strength, x + Math.cos(angle) * near, y + Math.sin(angle) * near);
        if (strength > 0.1) effects.sound('rumble', x + Math.cos(angle) * near, y + Math.sin(angle) * near, 0.5 + strength * 0.7, 0.8);
      }
      this.ground(s, quake, near, share);
      this.houses(s, quake, near, share);
      this.bodies(s, quake, near, share);
    }
  }

  /** Dust and falling trees along the wave. */
  private ground(s: Sim, quake: Quake, near: number, share: number): void {
    const { world, rng, effects } = s;
    const force = Quakes.forceAt(quake, near) * share;
    if (force < 0.03) return;
    const n = Math.ceil(2 * Math.PI * (near + 0.5) * quake.pace);
    for (let k = 0; k < n; k++) {
      const a = rng.range(0, Math.PI * 2);
      const r = near + rng.float() * quake.pace;
      const x = quake.x + Math.cos(a) * r;
      const y = quake.y + Math.sin(a) * r;
      const i = world.at(x, y);
      if (i < 0) continue;
      const roll = rng.float();
      if (world.isDeep(i)) {
        if (roll < QUAKE.dust * force) effects.burst('droplets', x, y, 1);
        continue;
      }
      if (world.treeStage[i] !== STAGE.none && isTall(world, i)) {
        if (roll < QUAKE.fell * force) this.topple(s, i, Math.cos(a) < 0 ? -1 : 1);
        else if (roll < (QUAKE.fell + QUAKE.leaves) * force * 2) effects.burst('leaves', x, y, 1, 1);
      } else if (roll < QUAKE.dust * force * 2) effects.burst('dust', x, y, 0.8 + force);
    }
  }

  /** A tree falls away from the epicenter, and most trunks stay where they lie. */
  private topple(s: Sim, i: number, side: number): void {
    const { world, rng } = s;
    const species = world.treeSpecies[i];
    if (!uproot(s, i, i % world.w, (i / world.w) | 0, side, 'quake') && rng.float() < QUAKE.trunks) setTree(world, i, species, STAGE.log);
  }

  private houses(s: Sim, quake: Quake, near: number, share: number): void {
    const { list } = s.buildings;
    for (let k = list.length - 1; k >= 0; k--) {
      const b = list[k];
      if (b === undefined) continue;
      const d = Math.hypot(b.x + b.w / 2 - quake.x, b.y + b.h / 2 - quake.y);
      if (d < near || d >= near + quake.pace) continue;
      const force = Quakes.forceAt(quake, d) * share;
      if (force > 0.02) this.shake(s, quake, b, force);
    }
  }

  /** One building: cracks, or worse. Much of a city always stays on its feet. */
  private shake(s: Sim, quake: Quake, b: Building, force: number): void {
    const { rng, effects } = s;
    const wall = isRampart(b.type) ? 1 : 0;
    const brittle = wall === 1 ? QUAKE.rampart : QUAKE.brittle[b.look];
    let harm = force * mix(QUAKE.damage, rng.float()) * brittle;
    if (harm >= b.health) {
      const all = quake.stood.get(b.city)?.[wall] ?? 1;
      const fallen = quake.fallen.get(b.city) ?? [0, 0];
      // A lone hut may fall; of a town, never more than a part.
      if (all > 2 && fallen[wall] + 1 > all * QUAKE.ruined) harm = Math.max(0, b.health - rng.range(QUAKE.spared[0], QUAKE.spared[1]));
      else {
        fallen[wall]++;
        quake.fallen.set(b.city, fallen);
      }
    }
    if (harm <= 0) return;
    const [x, y] = [b.x + b.w / 2, b.y + b.h / 2];
    const { inside } = b;
    quake.toll.damage(s, b, harm * BUILDINGS[b.type].health, 'quake');
    const down = b.stand === STAND.ruin;
    if (harm > 0.12) {
      effects.burst('debris', x, y, wall === 1 ? 0.4 : 0.9, 1);
      if (rng.float() < 0.4) effects.sound('crumble', x, y, 0.8, 0.8);
    }
    if (harm > 0.25) {
      for (let k = down ? 2 : 1; k > 0 && wall === 0; k--) this.scatter(s, b);
      if (wall === 1 && rng.float() < 0.4) this.scatter(s, b);
      if (HEARTHS.has(b.type) && rng.float() < QUAKE.hearthFire * Math.min(1, harm)) this.kindle(s, quake, b);
    }
    if (down) this.crush(s, quake, b, inside);
  }

  /** Embers spill out of a hearth. Of a whole street of them only a few start a fire, or nothing would be left of the town. */
  private kindle(s: Sim, quake: Quake, b: Building): void {
    const lit = quake.fires.get(b.city) ?? 0;
    if (lit >= Math.max(1, Math.round((quake.stood.get(b.city)?.[0] ?? 1) / QUAKE.housesPerFire))) return;
    if (s.fire.ignite(s, b.y * s.world.w + b.x + s.rng.int(0, b.w - 1))) quake.fires.set(b.city, lit + 1);
  }

  /** Rubble around a house; it lies there until somebody has cleared it away. */
  private scatter(s: Sim, b: Building): void {
    if (this.rubble.length >= QUAKE.rubble) this.rubble.shift();
    this.rubble.push({ x: b.x + b.w / 2 + s.rng.range(-0.4, 0.4), y: b.y + b.h + s.rng.range(-0.25, 0.3), wide: b.w, seed: s.rng.int(0, 1 << 16), born: s.tick });
  }

  /** Those who were in the house, and those who stood beside it. */
  private crush(s: Sim, quake: Quake, b: Building, inside: number): void {
    const { pool } = s.animals;
    const [x, y] = [b.x + b.w / 2, b.y + b.h / 2];
    const reach = QUAKE.crushReach + b.w / 2 - 1;
    for (let i = 0; i < pool.count; i++) {
      if (pool.alive[i] === 0 || pool.state[i] === STATE.dead || pool.state[i] === STATE.held) continue;
      if (Math.abs(pool.x[i] - x) > reach || Math.abs(pool.y[i] - y) > reach) continue;
      const harm = mix(QUAKE.crush, s.rng.float()) * (inside > 0 ? 1 : 0.8);
      quake.toll.hurt(s, i, harm, 'quake');
    }
  }

  /** Nobody keeps their feet when the wave runs under them. */
  private bodies(s: Sim, quake: Quake, near: number, share: number): void {
    const { pool } = s.animals;
    const far = near + quake.pace;
    for (let i = 0; i < pool.count; i++) {
      if (pool.alive[i] === 0 || pool.state[i] >= STATE.swim) continue;
      const dx = pool.x[i] - quake.x;
      const dy = pool.y[i] - quake.y;
      const d2 = dx * dx + dy * dy;
      if (d2 < near * near || d2 >= far * far) continue;
      const d = Math.sqrt(d2);
      const force = Quakes.forceAt(quake, d) * share;
      if (force < QUAKE.stumble || pool.state[i] === STATE.indoors) continue;
      const away = 1.6 / Math.max(0.5, d);
      s.bodies.launch(s, i, dx * away + s.rng.range(-0.8, 0.8), dy * away + s.rng.range(-0.8, 0.8), QUAKE.toss * Math.min(1.4, force + 0.3));
    }
  }

  /** Ground that shakes frightens like fire: everybody runs from where it comes from. */
  scare(px: number, py: number, out: Heat): void {
    for (const quake of this.list) {
      if (quake.age > QUAKE.frightSeconds * TICKS_PER_SECOND) continue;
      const d = Math.hypot(quake.x - px, quake.y - py);
      if (d > quake.reach * QUAKE.fright || d > quake.age * quake.pace) continue;
      const at = 1.8 + (2 * d) / quake.reach;
      if (at >= out.fireAt) continue;
      out.fireAt = at;
      // As if it stood right behind them.
      const k = d < 0.01 ? 0 : at / d;
      out.fireX = px + (quake.x - px) * k;
      out.fireY = py + (quake.y - py) * k;
      out.dragon = DREAD.quake;
    }
  }

  /** Pieces break off the mountains and slide down. */
  private rockfall(s: Sim, quake: Quake): void {
    const { world, rng, land, effects } = s;
    rockslide(s, quake.x, quake.y, quake.reach * 0.8, Math.round(LOOSE.rocks.quake * quake.force), 'quake');
    const { w, height } = world;
    const n = Math.round(QUAKE.rocks * Math.min(1, quake.force));
    for (let k = 0; k < n * 8; k++) {
      const a = rng.range(0, Math.PI * 2);
      const r = Math.sqrt(rng.float()) * quake.reach * 0.8;
      const i = world.at(quake.x + Math.cos(a) * r, quake.y + Math.sin(a) * r);
      const x = i % w;
      const y = (i / w) | 0;
      if (i < 0 || x < 2 || y < 2 || x > w - 3 || y > world.h - 3 || landHeight(height[i]) < BANDS.mountains || world.building[i] !== 0) continue;
      // From here onto the lowest tile beside it.
      let low = i;
      for (let d = 0; d < 8; d++) {
        const j = i + DY[d] * w + DX[d];
        if (height[j] < height[low]) low = j;
      }
      if (low === i || world.building[low] !== 0 || world.isDeep(low)) continue;
      land.shape(i, height[i] - QUAKE.rockHeight * 0.6, EARTH.same);
      land.shape(low, height[low] + QUAKE.rockHeight, EARTH.same);
      effects.burst('debris', (low % w) + 0.5, ((low / w) | 0) + 0.5, 1.6, 0.8);
      effects.burst('dust', x + 0.5, y + 0.5, 1.5);
    }
  }

  /** The earth also moves by itself, along the mountains. Drawn from the year, so that a quiet world takes no chances from anybody. */
  private nature(s: Sim): void {
    const { years, size, from, tries, quietYears } = QUAKE.natural;
    const year = s.tick / TICKS_PER_YEAR;
    const seed = s.world.params.seed.value & 0xffff;
    if (year < quietYears || hash01(year, seed, 1153) >= 1 / years) return;
    const { world } = s;
    for (let k = 0; k < tries; k++) {
      const x = hash01(year * 64 + k, seed, 1163) * world.w;
      const y = hash01(year * 64 + k, seed, 1171) * world.h;
      const i = world.at(x, y);
      if (i < 0 || world.isDeep(i) || landHeight(world.height[i]) < from) continue;
      this.strike(s, x, y, mix(size, hash01(year, seed, 1181) ** 1.5), 1, true);
      return;
    }
  }

  /** The dust settles: people count who is missing. */
  private report(s: Sim, { x, y, magnitude, natural, toll }: Quake): void {
    const size = magnitude.toFixed(1);
    let hit = 0;
    for (const { city, name, dead, ruined } of toll.cities) {
      if (dead + ruined < QUAKE.notable) continue;
      hit++;
      const c = s.cities.get(city);
      s.events.emit('city.quaked', 2, { name, city, size, dead, ruined }, c?.x ?? x, c?.y ?? y);
    }
    const { worst } = toll;
    s.events.emit('quake.struck', natural || hit > 0 ? 2 : 1, {
      size, natural: natural ? 1 : 0, dead: toll.dead, beasts: toll.beasts, ruined: toll.ruined, hit, city: worst?.name ?? '', cityId: worst?.city ?? 0,
    }, x, y);
  }
}
