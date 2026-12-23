import { CHUNK, CROSSING, ECOLOGY, FIRST_RACE, KIND_COUNT } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { STATE } from './Creatures';
import { DEFS } from './Kinds';
import { HUNTS, IS_PREDATOR } from './Senses';

/** Smell of prey fades by this much per chunk. */
const FADE = 0.82;
/** Below this difference no direction is better than another. */
const FAINT = 0.05;
/** The animals that hunt, and the place of each species among them. */
const HUNTERS: number[] = [];
for (let k = 0; k < FIRST_RACE; k++) if (IS_PREDATOR[k] === 1) HUNTERS.push(k);
const PLACE = Int8Array.from({ length: KIND_COUNT }, (_, k) => HUNTERS.indexOf(k));

/** A direction of length 1 and the distance of the place; 0 = it is right here. Reused by the next call. */
export interface Way {
  x: number;
  y: number;
  far: number;
}

/**
 * Where the food is, by chunk. Every hunter smells only what it eats, and only on its own land:
 * a herd on the other side of a strait would lure it to a shore where it starves.
 */
export class Scent {
  /** The landmass most of a chunk belongs to. */
  land = new Int32Array(0);
  private cols = 0;
  private rows = 0;
  /** Per hunting species and chunk: meat that stands there, and the smell that has spread from it. */
  private meat = new Float32Array(0);
  private smell = new Float32Array(0);
  private rivals = new Float32Array(0);
  /** Per hunting species and landmass: meat per hunter. */
  private bounty = new Float32Array(0);
  private mouths = new Float32Array(0);
  private readonly way: Way = { x: 0, y: 0, far: 0 };

  resize(cols: number, rows: number): void {
    this.cols = cols;
    this.rows = rows;
    const n = cols * rows;
    this.land = new Int32Array(n);
    this.rivals = new Float32Array(n);
    this.meat = new Float32Array(n * HUNTERS.length);
    this.smell = new Float32Array(n * HUNTERS.length);
  }

  /** Once a second: who stands where. */
  census({ world, animals }: Sim): void {
    const { count, alive, state, species, x, y } = animals.pool;
    const { meat, rivals, land, cols } = this;
    const n = land.length;
    meat.fill(0);
    rivals.fill(0);
    for (let i = 0; i < count; i++) {
      const kind = species[i];
      if (alive[i] === 0 || kind >= FIRST_RACE || state[i] === STATE.dead) continue;
      const c = ((y[i] / CHUNK) | 0) * cols + ((x[i] / CHUNK) | 0);
      if (world.landmass[world.at(x[i], y[i])] !== land[c]) continue;
      if (PLACE[kind] >= 0) rivals[c] += ECOLOGY.weight[kind];
      else for (let h = 0; h < HUNTERS.length; h++) if (HUNTS[HUNTERS[h] * KIND_COUNT + kind] === 1) meat[h * n + c] += DEFS[kind].meat;
    }
    for (let h = 0; h < HUNTERS.length; h++) this.spread(h * n);
    this.divide(world.landmassTiles.length + 1);
  }

  /** The smell spreads a little with every census; crowded places are less inviting. */
  private spread(at: number): void {
    const { meat, smell, rivals, land, cols, rows } = this;
    for (let cy = 0; cy < rows; cy++) {
      for (let cx = 0; cx < cols; cx++) {
        const c = cy * cols + cx;
        const home = land[c];
        let best = meat[at + c] / (1 + rivals[c]);
        if (cx > 0 && land[c - 1] === home) best = Math.max(best, smell[at + c - 1] * FADE);
        if (cx < cols - 1 && land[c + 1] === home) best = Math.max(best, smell[at + c + 1] * FADE);
        if (cy > 0 && land[c - cols] === home) best = Math.max(best, smell[at + c - cols] * FADE);
        if (cy < rows - 1 && land[c + cols] === home) best = Math.max(best, smell[at + c + cols] * FADE);
        smell[at + c] = home === 0 ? 0 : best;
      }
    }
  }

  /** Shares the prey of every land among all who hunt there. */
  private divide(lands: number): void {
    if (this.mouths.length !== lands) {
      this.mouths = new Float32Array(lands);
      this.bounty = new Float32Array(lands * HUNTERS.length);
    }
    const { land, meat, rivals, bounty, mouths } = this;
    const n = land.length;
    mouths.fill(1);
    bounty.fill(0);
    for (let c = 0; c < n; c++) {
      if (land[c] <= 0 || land[c] >= lands) continue;
      mouths[land[c]] += rivals[c];
      for (let h = 0; h < HUNTERS.length; h++) bounty[h * lands + land[c]] += meat[h * n + c];
    }
    for (let k = 0; k < bounty.length; k++) bounty[k] /= mouths[k % lands];
  }

  /** Which way a hunter without a trail should go. */
  trail(s: Sim, x: number, y: number, kind: number): Way {
    const at = PLACE[kind] * this.land.length;
    return this.uphill(s, x, y, s.world.landmass[s.world.at(x, y)], (c) => this.smell[at + c]);
  }

  /** Is there clearly more for each hunter on another land? */
  better(kind: number, home: number, land: number): boolean {
    const at = PLACE[kind] * this.mouths.length;
    return this.bounty[at + land] > this.bounty[at + home] * CROSSING.better + FAINT;
  }

  /** A chunk with prey on a richer land, or -1 while there is enough at home. */
  abroad({ world }: Sim, x: number, y: number, kind: number): number {
    const { land, bounty, smell, cols } = this;
    const home = world.landmass[world.at(x, y)];
    const lands = PLACE[kind] * this.mouths.length;
    if (home <= 0 || bounty[lands + home] > CROSSING.scarce) return -1;
    const at = PLACE[kind] * land.length;
    let best = -1;
    let most = FAINT;
    for (let c = 0; c < land.length; c++) {
      if (land[c] <= 0 || land[c] === home || !this.better(kind, home, land[c])) continue;
      const cx = ((c % cols) + 0.5) * CHUNK;
      const cy = (((c / cols) | 0) + 0.5) * CHUNK;
      // The middle of a chunk of land may be a pond.
      if (world.landmass[world.at(cx, cy)] !== land[c]) continue;
      const pull = smell[at + c] / (1 + Math.hypot(cx - x, cy - y) / (CHUNK * 4));
      if (pull <= most) continue;
      most = pull;
      best = c;
    }
    return best;
  }

  /** The best of the chunks around that belong to the land `home`; 0 stands for the water. */
  uphill(s: Sim, x: number, y: number, home: number, value: (chunk: number) => number): Way {
    const { way, land, cols, rows } = this;
    const cx = (x / CHUNK) | 0;
    const cy = (y / CHUNK) | 0;
    const here = cy * cols + cx;
    let best = (home === 0 || land[here] === home ? value(here) : 0) + FAINT;
    way.x = way.y = 0;
    for (let ny = Math.max(0, cy - 1); ny <= Math.min(rows - 1, cy + 1); ny++) {
      for (let nx = Math.max(0, cx - 1); nx <= Math.min(cols - 1, cx + 1); nx++) {
        const c = ny * cols + nx;
        if (home !== 0 && land[c] !== home) continue;
        const v = value(c);
        if (v <= best) continue;
        best = v;
        way.x = (nx + 0.5) * CHUNK - x;
        way.y = (ny + 0.5) * CHUNK - y;
      }
    }
    const d = Math.hypot(way.x, way.y);
    way.far = d;
    if (d > 0) {
      way.x /= d;
      way.y /= d;
    } else {
      // The best place is here: look around in it.
      const angle = s.rng.range(0, Math.PI * 2);
      way.x = Math.cos(angle);
      way.y = Math.sin(angle);
    }
    return way;
  }
}
