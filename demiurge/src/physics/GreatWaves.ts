import { FLOOD, GREAT_WAVE, TICKS_PER_SECOND, TICKS_PER_YEAR, WATER } from '../engine/config';
import { hash01 } from '../engine/Rng';
import type { System } from '../engine/Scheduler';
import type { Sim } from '../engine/Sim';
import type { Cause } from '../sim/Creatures';
import { DX, DY, type World } from '../world/World';

/** What can heave up the sea. */
export const WAVE_CAUSES = ['quake', 'star', 'slide', 'god'] as const;
export type WaveCause = (typeof WAVE_CAUSES)[number];

export interface GreatWave {
  readonly id: number;
  readonly x: number;
  readonly y: number;
  /** Tick of the jolt, and share of the largest wave there is. */
  readonly born: number;
  readonly force: number;
  readonly cause: WaveCause;
  /** What it has cost, and how hard it has hit each town. */
  readonly toll: { houses: number; people: number; killed: number; boats: number };
  readonly hits: Map<number, number>;
  /** The first town it has come over, 0 = none yet. */
  landed: number;
}

const mix = ([low, high]: readonly [number, number], t: number): number => low + (high - low) * t;
/** Share of the largest wave for a size of the brush, 1..20. */
export const waveForce = (size: number): number => (size - 1) / 19;
/** Height of the lifted water in height units, and half the length of the place, in tiles. */
export const waveHeight = (force: number): number => mix(GREAT_WAVE.height, force);
export const waveLength = (force: number): number => mix(GREAT_WAVE.long, force);

/**
 * Great waves. The bottom of the sea jolts and lifts the water above it; the rest is done by the water itself
 * (`Waters`): the wave runs out, slows down over shallow ground, rises and runs up the land. This system only
 * starts them, remembers what set them off, and counts what they take.
 */
export class GreatWaves implements System {
  readonly id = 'greatWaves';
  readonly every = 10;
  /** Under way, oldest first. */
  readonly list: GreatWave[] = [];
  private count = 0;

  init(s: Sim): void {
    this.list.length = 0;
    this.count = 0;
    s.events.on('building.lost', ({ data, x, y }) => {
      if (this.list.length === 0 || x === undefined || y === undefined || (data?.cause !== 'flood' && data?.cause !== 'wave')) return;
      this.charge(this.at(s, x, y), Number(data?.city), 'houses', 3);
    });
    s.events.on('boat.lost', ({ x, y }) => {
      if (this.list.length > 0 && x !== undefined && y !== undefined) this.charge(this.at(s, x, y), 0, 'boats', 0);
    });
  }

  tick(s: Sim): void {
    if (s.tick % TICKS_PER_YEAR < this.every) this.nature(s);
    for (let k = this.list.length - 1; k >= 0; k--) {
      const wave = this.list[k];
      const age = (s.tick - wave.born) / TICKS_PER_SECOND;
      const [least, most] = GREAT_WAVE.seconds;
      if (age < least || (age < most && s.floods.list.some(({ source, crested }) => source === 'wave' && !crested))) continue;
      this.list.splice(k, 1);
      this.end(s, wave);
    }
  }

  /** Heaves up the sea or a lake at a place, along a line that runs at `angle`. Null where there is not enough water. */
  rise(s: Sim, x: number, y: number, force: number, cause: WaveCause, angle: number): GreatWave | null {
    const { world } = s;
    const at = world.at(x, y);
    if (at < 0 || !world.isDeep(at) || this.list.length >= GREAT_WAVE.most) return null;
    this.jolt(s, x, y, force, angle);
    s.effects.shake(0.25 + 0.5 * force, x, y);
    s.effects.sound('greatWave', x, y, 0.6 + force * 0.7, 1.1 - force * 0.3);
    return this.note(s, x, y, force, cause);
  }

  /** A wave that something else has made: from now on it answers for what the sea does to the coast. */
  note(s: Sim, x: number, y: number, force: number, cause: WaveCause): GreatWave {
    const wave: GreatWave = { id: ++this.count, x, y, born: s.tick, force, cause, toll: { houses: 0, people: 0, killed: 0, boats: 0 }, hits: new Map(), landed: 0 };
    this.list.push(wave);
    s.events.emit('wave.rose', 1, { cause, force }, x, y);
    return wave;
  }

  /** The bottom springs up on one side of a rift and sinks on the other, and the surface does the same. */
  private jolt({ world, waters }: Sim, x: number, y: number, force: number, angle: number): void {
    const { slim, drawn } = GREAT_WAVE;
    const height = waveHeight(force);
    const long = waveLength(force);
    const wide = long * slim;
    const [cx, cy] = [Math.cos(angle), Math.sin(angle)];
    const reach = Math.ceil(long * 1.5);
    const y1 = Math.min(world.h - 1, Math.floor(y + reach));
    const x1 = Math.min(world.w - 1, Math.floor(x + reach));
    for (let ty = Math.max(0, Math.floor(y - reach)); ty <= y1; ty++) {
      for (let tx = Math.max(0, Math.floor(x - reach)); tx <= x1; tx++) {
        const i = ty * world.w + tx;
        if (world.water[i] !== WATER.ocean && world.water[i] !== WATER.lake) continue;
        const dx = tx + 0.5 - x;
        const dy = ty + 0.5 - y;
        const along = (dx * cx + dy * cy) / long;
        const across = (dy * cx - dx * cy) / wide;
        const ends = Math.exp(-2.2 * along * along);
        const lift = height * ends * (Math.exp(-1.6 * (across - 0.35) ** 2) - drawn * Math.exp(-1.6 * (across + 1.35) ** 2));
        // No sea is drawn down below its bottom.
        if (Math.abs(lift) > height * 0.02) waters.flow.lift(i, Math.max(lift, (world.height[i] - world.level[i]) * 0.8 - waters.flow.depth[i]));
      }
    }
  }

  /** The wave whose front has come to a place already, or null; of several the closest one. */
  over(s: Sim, x: number, y: number): GreatWave | null {
    let best: GreatWave | null = null;
    let near = Infinity;
    for (const wave of this.list) {
      const d = Math.hypot(x - wave.x, y - wave.y);
      const reach = waveLength(wave.force) * 1.3 + (GREAT_WAVE.pace * (s.tick - wave.born)) / TICKS_PER_SECOND + GREAT_WAVE.around;
      if (d >= reach || d >= near) continue;
      near = d;
      best = wave;
    }
    return best;
  }

  /** The same, if the sea is at work there. */
  private at(s: Sim, x: number, y: number): GreatWave | null {
    const i = s.world.at(x, y);
    if (i < 0) return null;
    const wet = s.world.water[i] === WATER.ocean || s.floods.at(s.world, i)?.source === 'wave' || (s.world.flood[i] >= FLOOD.wet && s.waters.sourceOf(s, i) === 'wave');
    return wet ? this.over(s, x, y) : null;
  }

  /** Somebody drowned. */
  mourn(s: Sim, x: number, y: number, cause: Cause, person: boolean, city: number): void {
    if (cause !== 'drowned' && cause !== 'fall') return;
    const wave = this.at(s, x, y) ?? (cause === 'drowned' ? this.over(s, x, y) : null);
    if (!wave) return;
    wave.toll.killed++;
    if (person) this.charge(wave, city, 'people', 1);
  }

  private charge(wave: GreatWave | null, city: number, what: 'houses' | 'people' | 'boats', weight: number): void {
    if (!wave) return;
    wave.toll[what]++;
    if (city > 0) wave.hits.set(city, (wave.hits.get(city) ?? 0) + weight);
  }

  private end(s: Sim, { cause, toll, hits, x, y, force }: GreatWave): void {
    const worst = [...hits].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 0;
    const city = s.cities.get(worst);
    const harm = toll.houses + toll.people + toll.boats;
    // Small ones that harmed nobody are nobody's story.
    if (harm === 0 && force < 0.3) return;
    s.events.emit('wave.over', harm > 0 ? 2 : 1, { cause, name: city?.name ?? '', city: city?.id ?? 0, ...toll }, city?.x ?? x, city?.y ?? y);
  }

  /** The bottom of the sea breaks by itself now and then, not too far from land. Drawn from the year, like the quakes of the mountains. */
  private nature(s: Sim): void {
    const { years, size, quietYears, tries, off } = GREAT_WAVE.natural;
    const { world } = s;
    const year = Math.floor(s.tick / TICKS_PER_YEAR);
    const seed = world.params.seed.value & 0xffff;
    if (year < quietYears || hash01(year, seed, 3301) >= 1 / years) return;
    for (let k = 0; k < tries; k++) {
      const x = hash01(year * 64 + k, seed, 3307) * world.w;
      const y = hash01(year * 64 + k, seed, 3313) * world.h;
      const far = toLand(world, x, y, off[1]);
      if (far < off[0] || far > off[1]) continue;
      s.quakes.strike(s, x, y, mix(size, hash01(year, seed, 3319) ** 1.4), 1, true);
      return;
    }
  }
}

/** Tiles to the next land in one of eight directions; 0 on land, Infinity if there is none within `most`. */
function toLand(world: World, x: number, y: number, most: number): number {
  if (!world.isDeep(Math.max(0, world.at(x, y)))) return 0;
  for (let far = 3; far <= most; far += 3) {
    for (let d = 0; d < 8; d++) {
      const long = (d & 1) === 0 ? 1 : Math.SQRT1_2;
      const i = world.at(x + DX[d] * far * long, y + DY[d] * far * long);
      if (i >= 0 && world.water[i] === WATER.none) return far;
    }
  }
  return Infinity;
}
