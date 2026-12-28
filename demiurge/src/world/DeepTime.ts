import type { City } from '../civ/City';
import { yearOf } from '../engine/Calendar';
import { AGES, SEA } from '../engine/config';
import { Noise } from '../engine/Noise';
import type { Rng } from '../engine/Rng';
import type { Sim } from '../engine/Sim';
import { Drift, type Past } from './Drift';
import { Wear } from './Wear';
import type { World } from './World';

const BINS = 512;

/**
 * Ages of the earth. Plates carry their land over the world, ranges rise where they meet and seas open where they
 * part, volcanoes make islands, and rivers take it all down again. The water of the sea stays the same all the time:
 * when its floor changes its shape, the coast moves.
 */
export class DeepTime {
  /** Years that have gone by, for the picture of it. */
  years = 0;
  /** Counts the pictures. */
  version = 0;
  /** The land as it is now. */
  height: Float32Array;

  constructor(readonly past: Past) {
    this.height = past.height;
  }

  *run(world: World, rng: Rng): Generator<number> {
    const { past } = this;
    const { w, h } = world;
    const drift = new Drift(past, w, h, rng);
    const wear = new Wear(w, h);
    const edge = this.rim(w, h, rng);
    const water = volumeOf(past.height, SEA);
    for (let beat = 0; beat < past.beats; beat++) {
      const share = beat / past.beats;
      for (const _ of drift.step()) yield share;
      yield share;
      for (const _ of wear.step(drift.height, drift.rock)) yield share;
      for (let i = 0; i < edge.length; i++) if (drift.height[i] > edge[i]) drift.height[i] += (edge[i] - drift.height[i]) * 0.4;
      this.fill(drift.height, water);
      this.height = drift.height;
      this.years = Math.round((past.years * (beat + 1)) / past.beats);
      this.version++;
      yield (beat + 1) / past.beats;
    }
    world.height.set(drift.height);
    world.rock.set(drift.rock);
    past.map = drift.map;
  }

  /** Highest that the land may be near the edge of the world, which ends in the sea, along a line that winds like a coast. */
  private rim(w: number, h: number, rng: Rng): Float32Array {
    const most = new Float32Array(w * h).fill(1);
    const noise = new Noise(rng);
    const wide = (AGES.rim * w) / 256;
    for (let i = 0; i < most.length; i++) {
      const [x, y] = [i % w, (i / w) | 0];
      const d = Math.min(x, y, w - 1 - x, h - 1 - y);
      if (d >= wide * 2.2) continue;
      const near = d / wide - 0.4 - 1.5 * noise.fbm((x * 256) / w / 24, (y * 256) / w / 24, 4);
      if (near < 1) most[i] = SEA - 0.015 - 0.12 * (1 - Math.max(0, near));
    }
    return most;
  }

  /** As much water as at the beginning: finds how high it stands now, and calls that the sea. */
  private fill(height: Float32Array, water: number): void {
    let low = 0.05;
    let high = 0.9;
    const share = new Float64Array(BINS);
    for (let i = 0; i < height.length; i++) share[Math.min(BINS - 1, (height[i] * BINS) | 0)]++;
    for (let k = 0; k < 22; k++) {
      const middle = (low + high) / 2;
      let sum = 0;
      for (let b = 0; b < middle * BINS && b < BINS; b++) sum += Math.max(0, middle - (b + 0.5) / BINS) * share[b];
      if (sum > water) high = middle;
      else low = middle;
    }
    const by = SEA - (low + high) / 2;
    let sum = 0;
    let land = 0;
    for (let i = 0; i < height.length; i++) {
      height[i] = Math.max(0.02, Math.min(0.98, height[i] + by));
      if (height[i] < SEA) continue;
      sum += height[i] - SEA;
      land++;
    }
    // Land that stands high all over sinks under its own weight, and does not stay a table above the sea.
    const press = 1 - Math.min(0.06, Math.max(0, sum / Math.max(1, land) - AGES.calm) * 0.6);
    if (press < 1) for (let i = 0; i < height.length; i++) if (height[i] > SEA) height[i] = SEA + (height[i] - SEA) * press;
  }
}

/** What a world hands on to the age that begins now. */
export function pastOf(s: Sim, span: number): Past {
  const { world, planet: { crust }, cities, ecology } = s;
  const { years, beats } = AGES.spans[span];
  const rock = new Uint8Array(world.size);
  for (let i = 0; i < rock.length; i++) rock[i] = crust.rockAt(world, i);
  let greatest: City | null = null;
  for (const c of cities.list) if (!greatest || c.members.length > greatest.members.length) greatest = c;
  return {
    until: yearOf(s.tick) - 1 + years, years, beats, height: world.height.slice(), rock, map: crust.map,
    cities: cities.list.length, people: ecology.people, greatest: greatest?.name ?? '',
  };
}

/** Water that stands in all basins of the sea, in height units times tiles. */
export function volumeOf(height: Float32Array, level: number): number {
  let sum = 0;
  for (let i = 0; i < height.length; i++) if (height[i] < level) sum += level - height[i];
  return sum;
}
