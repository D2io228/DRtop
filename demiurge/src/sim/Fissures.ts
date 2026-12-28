import { BUILDINGS, FISSURE, isRampart, ROAD, secondsToTicks, STAGE, TICKS_PER_SECOND, yearsToTicks } from '../engine/config';
import { wipeTraces } from '../civ/Traffic';
import type { Sim } from '../engine/Sim';
import { STAND } from '../world/Building';
import { STATE } from './Creatures';
import type { Toll } from './Toll';
import { clearTree, isTall, uproot } from './Trees';

/** A crack in the ground: a ragged line that runs away from the epicenter, and what branches off it. */
export interface Fissure {
  readonly id: number;
  /** Points of the line, half its width there, and how far the crack had to run to get there. */
  readonly xs: Float32Array;
  readonly ys: Float32Array;
  readonly wide: Float32Array;
  readonly far: Float32Array;
  /** Its tiles in the order in which they open, and how far away they are. */
  readonly tiles: Int32Array;
  readonly tileFar: Float32Array;
  opened: number;
  /** There is fire in the deep. */
  readonly burning: boolean;
  readonly born: number;
  /** Tiles per tick at which it runs. */
  readonly pace: number;
  /** Ticks at which it begins to close, and is gone. */
  readonly closes: number;
  readonly gone: number;
}

const mix = ([low, high]: readonly [number, number], t: number): number => low + (high - low) * t;

/** Everything that gapes. */
export class Fissures {
  readonly list: Fissure[] = [];
  private nextId = 1;

  clear(): void {
    this.list.length = 0;
    this.nextId = 1;
  }

  /** Cracks run out from an epicenter; `force` 0..1.25, `reach` in tiles. */
  crack(s: Sim, x: number, y: number, reach: number, force: number, tilesPerTick: number): void {
    const { rng } = s;
    const might = Math.min(1, force);
    const n = Math.round(mix(FISSURE.count, might));
    const turn = rng.range(0, Math.PI * 2);
    for (let k = 0; k < n; k++) {
      // Two long ones follow one line through the epicenter; the others fan out between them.
      const angle = turn + (k < 2 ? k * Math.PI : rng.range(0, Math.PI * 2)) + rng.range(-0.3, 0.3);
      const length = reach * mix(FISSURE.length, might) * (k < 2 ? 1 : rng.range(0.3, 0.75));
      this.run(s, x, y, angle, length, mix(FISSURE.wide, might) * (k < 2 ? 1 : 0.7), 0, tilesPerTick, force >= FISSURE.burning, k < 2 ? 2 : 1);
    }
  }

  private run(s: Sim, x0: number, y0: number, angle0: number, length: number, wide: number, start: number, pace: number, burning: boolean, branches: number): void {
    const { world, rng } = s;
    const [xs, ys, ws, ds]: [number[], number[], number[], number[]] = [[], [], [], []];
    const [tiles, tileFar]: [number[], number[]] = [[], []];
    const seen = new Set<number>();
    let [x, y, angle] = [x0, y0, angle0];
    for (let far = 0; far <= length; far += FISSURE.step) {
      const i = world.at(x, y);
      // Water closes over everything.
      if (i < 0 || world.isDeep(i)) break;
      const t = far / length;
      const w = wide * (1 - t) ** 0.7 * rng.range(0.7, 1.25);
      xs.push(x);
      ys.push(y);
      ws.push(w);
      ds.push(start + far);
      if (!seen.has(i)) {
        seen.add(i);
        tiles.push(i);
        tileFar.push(start + far);
      }
      if (branches > 0 && far > 1.5 && t < 0.8 && rng.float() < FISSURE.branch) {
        const side = rng.chance(0.5) ? 1 : -1;
        this.run(s, x, y, angle + side * rng.range(0.6, 1.2), (length - far) * rng.range(0.3, 0.6), w * 0.75, start + far, pace, burning, branches - 1);
      }
      angle += rng.range(-FISSURE.turn, FISSURE.turn);
      // It wanders, but it does not turn back.
      angle += (angle0 - angle) * 0.22;
      x += Math.cos(angle) * FISSURE.step;
      y += Math.sin(angle) * FISSURE.step;
    }
    if (xs.length < 3) return;
    if (this.list.length >= FISSURE.most) this.heal(s, 0);
    const closes = s.tick + yearsToTicks(FISSURE.years[0] * rng.range(0.7, 1.3));
    this.list.push({
      id: this.nextId++, xs: Float32Array.from(xs), ys: Float32Array.from(ys), wide: Float32Array.from(ws), far: Float32Array.from(ds), tiles: Int32Array.from(tiles), tileFar: Float32Array.from(tileFar),
      opened: 0, burning, born: s.tick, pace, closes, gone: closes + yearsToTicks(FISSURE.years[1] * rng.range(0.7, 1.3)),
    });
  }

  /** How far a crack has run, in tiles, and how wide it still gapes, 0..1. */
  static front = (f: Fissure, tick: number): number => (tick - f.born) * f.pace;
  static gape = (f: Fissure, tick: number): number => (tick <= f.closes ? 1 : Math.max(0, 1 - (tick - f.closes) / (f.gone - f.closes)));
  /** 0..1: the glow in the deep, which cools down soon. */
  static glow = (f: Fissure, tick: number): number => (f.burning ? Math.max(0, 1 - (tick - f.born) / secondsToTicks(FISSURE.glowSeconds)) : 0);

  tick(s: Sim, toll: (x: number, y: number) => Toll): void {
    const { list } = this;
    for (let k = list.length - 1; k >= 0; k--) {
      const f = list[k];
      const front = Fissures.front(f, s.tick);
      while (f.opened < f.tiles.length && f.tileFar[f.opened] <= front) this.open(s, f.tiles[f.opened++], toll);
      if (s.tick % TICKS_PER_SECOND !== 0 || s.tick <= f.closes) continue;
      if (s.tick >= f.gone) this.heal(s, k);
    }
  }

  /** The ground tears under one tile. */
  private open(s: Sim, i: number, toll: (x: number, y: number) => Toll): void {
    const { world, effects, rng } = s;
    if (world.isDeep(i) || world.lava[i] !== 0) return;
    const tx = i % world.w;
    const ty = (i / world.w) | 0;
    const [x, y] = [tx + 0.5, ty + 0.5];
    world.rift[i] = 255;
    if (world.road[i] !== ROAD.none) wipeTraces(s, i);
    if (world.treeStage[i] !== STAGE.none) {
      if (isTall(world, i)) uproot(s, i, tx, ty, rng.chance(0.5) ? 1 : -1, 'quake');
      else clearTree(world, i);
    }
    world.grass[i] >>= 1;
    world.touchGrass(i);
    effects.burst('clods', x, y, 1);
    effects.burst('dust', x, y, 0.8);
    if (rng.float() < 0.2) effects.sound('crack', x, y, 0.8);
    const count = toll(x, y);
    const b = world.buildings[world.building[i]];
    // It tears a house apart, but does not bring it down.
    if (b && b.stand !== STAND.ruin && !isRampart(b.type) && b.health > FISSURE.leaves) count.damage(s, b, Math.min(FISSURE.tears, b.health - FISSURE.leaves) * BUILDINGS[b.type].health, 'quake');
    const { pool, hash } = s.animals;
    const cx1 = hash.highX(x, 1);
    const cy1 = hash.highY(y, 1);
    for (let cy = hash.low(y, 1); cy <= cy1; cy++) {
      const row = cy * hash.cols;
      const end = hash.start[row + cx1 + 1];
      for (let k = hash.start[row + hash.low(x, 1)]; k < end; k++) {
        const j = hash.items[k];
        if (pool.alive[j] === 0 || pool.state[j] >= STATE.airborne || world.at(pool.x[j], pool.y[j]) !== i) continue;
        // It opened right under their feet.
        effects.sound('hurt', x, y, 0.8);
        count.hurt(s, j, FISSURE.fall * rng.range(0.6, 1.4), 'quake');
        if (pool.alive[j] !== 0) s.bodies.launch(s, j, 0, 0, 2.5);
      }
    }
  }

  /** The last of a crack is full of earth, and grass comes back. */
  private heal(s: Sim, k: number): void {
    const [f] = this.list.splice(k, 1);
    for (const i of f.tiles) {
      // Another crack may still gape here.
      if (this.list.some((other) => other.tiles.includes(i))) continue;
      s.world.rift[i] = 0;
      s.world.touchGrass(i);
    }
  }
}
