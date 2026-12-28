import { isRampart, LOOSE, STAGE, THING } from '../engine/config';
import { hash01 } from '../engine/Rng';
import type { Sim } from '../engine/Sim';
import { wound } from '../dragon/Wounds';
import { STATE } from '../sim/Creatures';
import { MASS } from '../sim/Kinds';
import { clearTree, uproot } from '../sim/Trees';
import { STAND } from '../world/Building';
import type { World } from '../world/World';
import { thud } from './Breaking';
import { KIND, LIE, type Loose } from './Loose';
import { soaks } from './Swimming';

/** Above this height a body passes over roofs, and over the crowns of trees. */
const ROOF = 1.5;
const CROWN = 1.7;
/** Farthest reach of any body: neighbors are looked for within it. */
const WIDEST = 0.95;

/** Is there a trunk on this tile that this body would run into? Always the same answer for the same two. */
function trunkAhead(world: World, p: Loose, i: number, tile: number): boolean {
  const stage = world.treeStage[tile];
  if (stage !== STAGE.mature && stage !== STAGE.old && stage !== STAGE.snag) return false;
  return hash01(tile, i + p.generation[i] * 64, 947) < LOOSE.trees.meets + p.radius[i] * LOOSE.trees.wide;
}

/** Is something on this tile strong enough to hold a body that leans on it? */
export const leans = (world: World, p: Loose, i: number, tile: number): boolean => world.solid[tile] !== 0 || trunkAhead(world, p, i, tile);

/** Runs into what stands on the next tile. Returns true if it cannot go there, and turns it back. */
export function blocked(s: Sim, p: Loose, i: number, before: number, tile: number): boolean {
  const { world } = s;
  const { vx, vy, z } = p;
  const speed = Math.sqrt(vx[i] * vx[i] + vy[i] * vy[i]);
  if (world.solid[tile] !== 0 && z[i] < ROOF && world.solid[before] === 0) {
    const b = world.buildings[world.building[tile]];
    if (b) {
      batter(s, b.id, p.mass[i] * speed);
      if (b.stand === STAND.ruin) {
        slow(p, i, 0.45);
        return false;
      }
    }
    return bounce(s, p, i, before, tile, speed);
  }
  if (z[i] > CROWN || world.treeStage[tile] === STAGE.none) return false;
  const force = p.mass[i] * speed;
  const stage = world.treeStage[tile];
  const { trees } = LOOSE;
  if (stage === STAGE.sapling || stage === STAGE.charred) {
    if (force > trees.young) {
      s.effects.burst('leaves', p.x[i], p.y[i], 0.8, 0.3);
      clearTree(world, tile);
      slow(p, i, 0.9);
    }
    return false;
  }
  if (!trunkAhead(world, p, i, tile)) return false;
  if (force > (stage === STAGE.old ? trees.old : trees.grown)) {
    uproot(s, tile, (tile % world.w) + 0.5, ((tile / world.w) | 0) + 0.5, vx[i] < 0 ? -1 : 1, 'boulder');
    slow(p, i, trees.cost);
    return false;
  }
  if (force > 4) s.effects.burst('leaves', (tile % world.w) + 0.5, ((tile / world.w) | 0) + 0.5, Math.min(1.5, force / 30), 1.4);
  return bounce(s, p, i, before, tile, speed);
}

const slow = (p: Loose, i: number, share: number): void => {
  p.vx[i] *= share;
  p.vy[i] *= share;
};

/** Back from an edge between two tiles. */
function bounce(s: Sim, p: Loose, i: number, before: number, tile: number, speed: number): boolean {
  const { w } = s.world;
  const back = -KIND.bounce[p.kind[i]] * (speed > 0.8 ? 1 : 0);
  if (before % w !== tile % w) p.vx[i] *= back;
  if (((before / w) | 0) !== ((tile / w) | 0)) p.vy[i] *= back;
  if (speed > 1.6) thud(s, p, i, speed * 0.7);
  return true;
}

/** A house, or a wall, takes a blow of mass × speed. */
function batter(s: Sim, id: number, force: number): void {
  const b = s.world.buildings[id];
  const { least, share, wall } = LOOSE.wreck;
  if (!b || b.stand === STAND.ruin || force < least) return;
  const { effects } = s;
  const [x, y] = [b.x + b.w / 2, b.y + b.h / 2];
  effects.burst('debris', x, y, Math.min(2, force / 60), 0.6);
  effects.sound('crumble', x, y, Math.min(1.2, 0.3 + force / 160), 0.95);
  effects.shake(Math.min(0.35, force / 900), x, y);
  s.buildings.damage(s, b, force * share * (isRampart(b.type) ? wall : 1), 'struck');
}

/** Comes down on a roof: through it, or off it to the nearest side. Returns true if it is on its way again. */
export function crash(s: Sim, p: Loose, i: number, tile: number, hit: number): boolean {
  const { world } = s;
  const b = world.buildings[world.building[tile]];
  if (!b || world.solid[tile] === 0) return false;
  batter(s, b.id, p.mass[i] * hit);
  if (b.stand === STAND.ruin) {
    slow(p, i, 0.5);
    return false;
  }
  if (hit > 2.5) thud(s, p, i, hit * 0.6);
  if (p.alive[i] === 0) return true;
  const { x, y, vx, vy } = p;
  const dx = x[i] - (b.x + b.w / 2);
  const dy = y[i] - (b.y + b.h / 2) + 0.2;
  const out = b.w / 2 - Math.abs(dx) < b.h / 2 - Math.abs(dy) ? 0 : 1;
  vx[i] = vx[i] * 0.5 + (out === 0 ? (dx < 0 ? -2.6 : 2.6) : 0);
  vy[i] = vy[i] * 0.5 + (out === 1 ? (dy < 0 ? -2.6 : 2.6) : 0);
  p.z[i] = 0.7;
  p.vz[i] = 3;
  p.state[i] = LIE.air;
  return true;
}

/** Everybody in the way: light things shove, heavy ones crush. `speed` counts the fall as well. */
export function strike(s: Sim, p: Loose, i: number, speed: number): void {
  const { harm } = LOOSE;
  if (speed < harm.from || p.z[i] > 1.1) return;
  const { animals, effects, bodies } = s;
  const { pool, hash } = animals;
  const { vx, vy } = p;
  const mass = p.mass[i];
  const [px, py] = [p.x[i], p.y[i]];
  const reach = p.radius[i] + 0.22;
  const x1 = hash.highX(px, reach);
  const y1 = hash.highY(py, reach);
  for (let cy = hash.low(py, reach); cy <= y1; cy++) {
    const row = cy * hash.cols;
    const end = hash.start[row + x1 + 1];
    for (let k = hash.start[row + hash.low(px, reach)]; k < end; k++) {
      const j = hash.items[k];
      if (pool.alive[j] === 0 || pool.state[j] >= STATE.airborne || pool.state[j] === STATE.indoors || pool.boat[j] !== 0) continue;
      const dx = pool.x[j] - px;
      const dy = pool.y[j] - py;
      if (dx * dx + dy * dy > reach * reach) continue;
      const theirs = MASS[pool.species[j]];
      const share = mass / (mass + theirs);
      const give = share * harm.give;
      const far = Math.max(0.15, Math.hypot(dx, dy));
      if (mass >= harm.light) animals.hurt(s, j, Math.min(harm.most, (harm.share * mass * speed) / theirs), 'crushed');
      if (pool.alive[j] === 0) continue;
      // Out of the way, mostly to the side they stand on.
      bodies.launch(s, j, vx[i] * give + (dx / far) * speed * give * 0.5, vy[i] * give + (dy / far) * speed * give * 0.5, Math.min(7, 1.5 + speed * share * 0.4));
      if (mass >= harm.light) effects.sound('hit', px, py, Math.min(1, 0.3 + (mass * speed) / 60), 0.8);
      slow(p, i, Math.max(0.35, 1 - (theirs / (mass + theirs)) * harm.give));
    }
  }
  if (mass < 5 || speed < 7 || s.dragons.list.length === 0) return;
  const dragon = s.dragons.near(px, py, p.radius[i] + 1.1, true);
  if (dragon && dragon.z < 1.5 && s.tick - dragon.hurtAt > 10) wound(s, dragon, mass * speed * 0.0011, -1);
}

/** Two bodies against each other. What the one loses the other one gets; a sleeping one that is hardly touched stays where it is. */
export function meet(s: Sim, p: Loose, i: number): void {
  const { x, y, z, radius } = p;
  const reach = radius[i] + WIDEST;
  const x1 = p.col(x[i] + reach);
  const y1 = p.row(y[i] + reach);
  for (let cy = p.row(y[i] - reach); cy <= y1; cy++) {
    for (let cx = p.col(x[i] - reach); cx <= x1; cx++) {
      for (let j = p.first(cx, cy); j >= 0; ) {
        const after = p.next[j];
        // Two that are both awake meet once per tick.
        if (j !== i && (p.turn[j] < 0 || j > i)) {
          const dx = x[j] - x[i];
          const dy = y[j] - y[i];
          const near = (radius[i] + radius[j]) * 0.9;
          const d2 = dx * dx + dy * dy;
          if (d2 < near * near && Math.abs(z[j] - z[i]) < 0.8 && p.state[j] < LIE.sink) touch(s, p, i, j, dx, dy, d2, near);
          if (p.alive[i] === 0) return;
        }
        j = after;
      }
    }
  }
}

function touch(s: Sim, p: Loose, i: number, j: number, dx: number, dy: number, d2: number, near: number): void {
  const { x, y, vx, vy, mass } = p;
  const d = Math.sqrt(d2);
  const nx = d > 0.02 ? dx / d : i & 1 ? 1 : -1;
  const ny = d > 0.02 ? dy / d : 0;
  const speed = (vx[i] - vx[j]) * nx + (vy[i] - vy[j]) * ny;
  const asleep = p.turn[j] < 0;
  // What is stuck in a river gives way only to a real blow.
  const wakes = LOOSE.knock.wakes * (asleep && p.bed[j] >= 0 ? 12 : 1);
  const heavier = mass[i] / (mass[i] + mass[j]);
  if (asleep && speed * heavier < wakes) {
    if (speed > 0) {
      vx[i] -= nx * speed;
      vy[i] -= ny * speed;
    }
    shift(s, p, i, -nx * (near - d) * 0.5, -ny * (near - d) * 0.5);
    return;
  }
  if (asleep) p.wake(j);
  shift(s, p, i, -nx * (near - d) * 0.5 * (1 - heavier), -ny * (near - d) * 0.5 * (1 - heavier));
  shift(s, p, j, nx * (near - d) * 0.5 * heavier, ny * (near - d) * 0.5 * heavier);
  if (speed <= 0) return;
  const blow = ((1 + LOOSE.knock.bounce) * speed) / (1 / mass[i] + 1 / mass[j]);
  vx[i] -= (blow / mass[i]) * nx;
  vy[i] -= (blow / mass[i]) * ny;
  vx[j] += (blow / mass[j]) * nx;
  vy[j] += (blow / mass[j]) * ny;
  if (speed < 1.2) return;
  const stone = p.kind[i] === THING.boulder && p.kind[j] === THING.boulder;
  s.effects.sound(stone ? 'thud' : 'knock', x[i], y[i], Math.min(1, 0.15 + (blow * speed) / 60), stone ? 1.2 : 1.1);
  // The lighter one takes the blow.
  const weak = mass[i] < mass[j] ? i : j;
  const kind = p.kind[weak];
  if (KIND.breaks[kind] > 0 && blow / mass[weak] > KIND.breaks[kind]) thud(s, p, weak, blow / mass[weak]);
}

/** Out of each other, but never into a wall. */
function shift({ world }: Sim, p: Loose, i: number, dx: number, dy: number): void {
  const nx = p.x[i] + dx;
  const ny = p.y[i] + dy;
  const tile = world.at(nx, ny);
  if (tile < 0) return;
  if (tile !== p.tile[i] && (world.solid[tile] !== 0 || (p.state[i] === LIE.afloat ? p.bed[i] < 0 && !soaks(world, p, i, tile) : world.isDeep(tile)))) return;
  p.x[i] = nx;
  p.y[i] = ny;
  p.tile[i] = tile;
}
