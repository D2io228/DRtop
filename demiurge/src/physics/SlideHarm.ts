import { BUILDINGS, FALL, isPerson, SLIDE, STAGE, TICKS_PER_SECOND } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { STAND } from '../world/Building';
import { STATE } from '../sim/Creatures';
import { MASS, SWIMS } from '../sim/Kinds';
import { clearTree, isTall, setTree, uproot } from '../sim/Trees';
import { CARGO, type Clods } from './Clods';
import { isSnow, RUN_OF, STAGE_OF_SLIDE, type Slide } from './Slide';
import type { Slides } from './Slides';

/** Seconds between two looks at who stands in the way. */
const BEAT = 2 / TICKS_PER_SECOND;

/**
 * A clod (or, with `k` = -1, the ground of the scar itself) meets what stands on a tile. True if it
 * can go on: what is still standing afterwards holds it up.
 */
export function meet(s: Sim, slide: Slide, k: number, i: number, speed: number): boolean {
  const { world } = s;
  if (world.isDeep(i)) {
    if (k >= 0 && !world.isDeep(s.slopes.slides.clods.tile[k])) plunge(s, slide, k, speed);
    return true;
  }
  if (world.fire[i] !== 0) s.fire.extinguish(s, i);
  if (world.treeStage[i] !== STAGE.none) tear(s, slide, k, i, speed);
  if (world.building[i] !== 0 && !batter(s, slide, k, i, speed)) return false;
  if (world.road[i] !== 0) slide.roads++;
  if (world.crop[i] > 1) slide.fields++;
  return true;
}

/** Into deep water: the surface rises, and a wave runs out. */
function plunge(s: Sim, slide: Slide, k: number, speed: number): void {
  const { clods } = s.slopes.slides;
  slide.plunge += clods.volume[k] * speed;
  slide.splashX = clods.x[k];
  slide.splashY = clods.y[k];
  if ((clods.look[k] & 7) === 0) s.effects.burst('splash', clods.x[k], clods.y[k], 0.8);
}

/** Trees go down before it. Each of them takes a little of its speed, and some trunks ride along. */
function tear(s: Sim, slide: Slide, k: number, i: number, speed: number): void {
  const { world } = s;
  const { clods } = s.slopes.slides;
  if (!isTall(world, i)) {
    if (!isSnow(slide.kind) || speed > 5) clearTree(world, i);
    return;
  }
  if (k >= 0 && speed < SLIDE.uproots * (isSnow(slide.kind) ? 3 : 1)) return;
  const species = world.treeSpecies[i];
  uproot(s, i, i % world.w, (i / world.w) | 0, k >= 0 ? (clods.vx[k] < 0 ? -1 : 1) : slide.ux < 0 ? -1 : 1);
  slide.trees++;
  if (k < 0) return;
  clods.vx[k] *= 0.75;
  clods.vy[k] *= 0.75;
  if (clods.cargo[k] !== CARGO.none) return;
  clods.cargo[k] = CARGO.trunk;
  clods.wood[k] = species;
}

/** The mass runs against a house. True if nothing is left that could stop it. */
function batter(s: Sim, slide: Slide, k: number, i: number, speed: number): boolean {
  const { world, buildings, effects } = s;
  const id = world.building[i];
  const b = world.buildings[id];
  if (!b) return true;
  const { x, y } = b;
  if (k < 0) {
    // The ground goes away under it.
    slide.toll.damage(s, b, 1e3, 'slide');
    buildings.erase(s, id, true);
    return true;
  }
  const { clods } = s.slopes.slides;
  if (b.stand !== STAND.ruin) {
    slide.toll.damage(s, b, RUN_OF[slide.kind].smash * clods.volume[k] * speed, 'slide');
    if (s.rng.float() < 0.06) {
      effects.burst('debris', clods.x[k], clods.y[k], 0.6, 0.4);
      effects.sound('crumble', clods.x[k], clods.y[k], 0.6, 0.85);
    }
  }
  if (world.buildings[id] !== b) return true;
  if (b.stand !== STAND.ruin) return world.solid[i] === 0;
  // What is left of it goes under once enough lies on it.
  if (!isSnow(slide.kind) && s.slopes.slides.thick[i] > SLIDE.grips * 1.5) {
    buildings.erase(s, id, true);
    effects.burst('dust', x + BUILDINGS[b.type].w / 2, y + BUILDINGS[b.type].h / 2, 1.6);
  }
  return true;
}

/** What a clod carried stays where it comes to rest: a trunk in the mud, a boulder at the foot of the wall. */
export function layLoose(s: Sim, clods: Clods, k: number): void {
  const { world, rng, things } = s;
  const cargo = clods.cargo[k];
  if (cargo === CARGO.none) return;
  const [x, y, i] = [clods.x[k], clods.y[k], clods.tile[k]];
  if (cargo === CARGO.boulder) {
    things.drop(s, 'boulder', x, y, 0.2, clods.vx[k] * 2, clods.vy[k] * 2, 1);
    return;
  }
  // On water it floats; on land most of them lie where they are and rot.
  if ((world.isDeep(i) || rng.float() < SLIDE.logs) && things.drop(s, 'log', x, y, 0.2, clods.vx[k], clods.vy[k], 0) >= 0) return;
  if (!world.isDeep(i) && world.water[i] === 0 && world.treeStage[i] === STAGE.none && world.building[i] === 0 && rng.float() < SLIDE.trunks * 3) setTree(world, i, clods.wood[k], STAGE.log);
}

/** Whoever stands in the stream is carried off, and goes under where it slows down. */
export function sweep(s: Sim, slides: Slides): void {
  const { world, bodies } = s;
  const { pool } = s.animals;
  const { thick, clods, list } = slides;
  for (let i = 0; i < pool.count; i++) {
    if (pool.alive[i] === 0) continue;
    const doing = pool.state[i];
    if (doing === STATE.dead || doing === STATE.held || doing === STATE.indoors || doing === STATE.buried || pool.z[i] > 0.9 || pool.boat[i] !== 0) continue;
    const kind = pool.species[i];
    if (SWIMS[kind] === 1) continue;
    const tile = world.at(pool.x[i], pool.y[i]);
    if (tile < 0 || thick[tile] < SLIDE.grips * 0.4) continue;
    const k = clodAt(clods, tile);
    if (k < 0) continue;
    const slide = list[clods.of[k]];
    if (slide.stage !== STAGE_OF_SLIDE.runs) continue;
    const run = RUN_OF[slide.kind];
    const speed = Math.hypot(clods.vx[k], clods.vy[k]);
    const weight = 1 / (0.75 + MASS[kind] * 0.18);
    const deep = Math.min(1.6, thick[tile] / run.thick);
    if (speed < SLIDE.sweeps) {
      if (thick[tile] > SLIDE.grips && doing !== STATE.airborne) s.slopes.burials.bury(s, i, slide, deep);
      continue;
    }
    slide.toll.hurt(s, i, run.hurt * BEAT * (0.35 + 0.65 * Math.min(1, speed / 7)) * deep * weight * (isPerson(kind) ? 1 : 0.9), 'buried');
    if (pool.alive[i] === 0 || pool.state[i] === STATE.dead) continue;
    if (doing === STATE.airborne) {
      // It rides on top, tumbling, as fast as the mass itself.
      pool.vx[i] += (clods.vx[k] - pool.vx[i]) * 0.5;
      pool.vy[i] += (clods.vy[k] - pool.vy[i]) * 0.5;
    } else bodies.launch(s, i, clods.vx[k] * 0.95, clods.vy[k] * 0.95, (slide.kind === FALL.rock ? 5 : 2.6) * weight);
  }
}

/** A clod of the stream on a tile. */
function clodAt({ tile, count }: Clods, i: number): number {
  for (let k = 0; k < count; k++) if (tile[k] === i) return k;
  return -1;
}
