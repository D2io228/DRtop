import { BIOME, DRAGON, STAGE } from '../engine/config';
import { hash01 } from '../engine/Rng';
import type { Sim } from '../engine/Sim';
import { radiusOf } from '../civ/City';
import { wipeTraces } from '../civ/Traffic';
import { EARTH } from '../sim/Landslide';
import { clearTree, setTree } from '../sim/Trees';
import type { World } from '../world/World';
import { isAlive, type Dragon } from './Dragon';

const { lair } = DRAGON;
/** What a place is worth as a lair because of its ground. */
const GROUND: Partial<Record<number, number>> = { [BIOME.mountains]: 0.6, [BIOME.peaks]: 0.4, [BIOME.hills]: 0.3, [BIOME.crater]: 0.3, [BIOME.basalt]: 0.3, [BIOME.desert]: 0.1 };

/** Is the ground dry all around? */
function dry(world: World, x: number, y: number): boolean {
  for (let k = 0; k < 9; k++) {
    const r = k === 0 ? 0 : lair.radius * 0.9;
    const i = world.at(x + Math.cos(k * 0.785) * r, y + Math.sin(k * 0.785) * r);
    if (i < 0 || world.water[i] !== 0) return false;
  }
  return true;
}

/** The best place for a lair around a point: high, rocky, and far from people. The same point always gives the same answer. */
export function lairNear(s: Sim, x: number, y: number): { x: number; y: number } | null {
  const { world } = s;
  const seed = Math.round(x) * 31 + Math.round(y) * 977;
  let best: { x: number; y: number } | null = null;
  let most = -Infinity;
  for (let k = 0; k < lair.looks; k++) {
    // Close places are looked at more closely; the last looks go all over the world.
    const anywhere: boolean = best === null && k > lair.looks * 0.8;
    const r = lair.search * hash01(k, seed, 1201);
    const a = hash01(k, seed, 1213) * Math.PI * 2;
    const px: number = Math.floor(anywhere ? hash01(k, seed, 1217) * world.w : x + Math.cos(a) * r) + 0.5;
    const py: number = Math.floor(anywhere ? hash01(k, seed, 1223) * world.h : y + Math.sin(a) * r) + 0.5;
    if (px < lair.edge || py < lair.edge || px > world.w - lair.edge || py > world.h - lair.edge || !dry(world, px, py)) continue;
    let near = Infinity;
    for (const c of s.cities.list) near = Math.min(near, Math.hypot(c.x - px, c.y - py) - radiusOf(c));
    for (const d of s.dragons.list) near = Math.min(near, Math.hypot(d.lairX - px, d.lairY - py));
    const i = world.at(px, py);
    const crowded = Math.max(0, 1 - near / lair.away) * 3;
    const points = world.height[i] + (GROUND[world.biome[i]] ?? 0) - (Math.hypot(px - x, py - y) / lair.search) * lair.far - crowded;
    if (points <= most) continue;
    most = points;
    best = { x: px, y: py };
  }
  return best;
}

/** The dragon makes itself at home: the ground is torn up into a bowl of burnt rock, open toward the south. */
export function carve(s: Sim, d: Dragon): void {
  const { world, land, effects } = s;
  const { lairX: x, lairY: y } = d;
  const { radius, rim } = lair;
  s.buildings.blast(s, x, y, radius, radius * 1.4);
  const reach = Math.ceil(radius * 1.5);
  for (let ty = Math.floor(y) - reach; ty <= y + reach; ty++) {
    for (let tx = Math.floor(x) - reach; tx <= x + reach; tx++) {
      if (!world.inside(tx, ty)) continue;
      const [dx, dy] = [tx + 0.5 - x, ty + 0.5 - y];
      const rough = (hash01(tx, ty, 1229) - 0.5) * 0.24;
      const far = Math.hypot(dx, dy) / radius + rough;
      const i = ty * world.w + tx;
      if (far > 1.35 || world.isDeep(i)) continue;
      if (world.treeStage[i] !== 0) clearTree(world, i);
      wipeTraces(s, i);
      world.grass[i] = 0;
      world.scorch[i] = Math.max(world.scorch[i], Math.round(210 - far * 90 + rough * 200));
      land.paint(i, BIOME.crater);
      const open = dy > 0 && Math.abs(dx) < radius * 0.42;
      if (!open && far > 0.72) land.shape(i, world.height[i] + rim * Math.sin(((far - 0.72) / 0.63) * Math.PI) * (0.7 + Math.abs(rough) * 4), EARTH.rock);
      world.touch(i);
    }
  }
  for (let k = 0; k < 10; k++) effects.burst('debris', x + Math.cos(k * 0.63) * radius * 0.8, y + Math.sin(k * 0.63) * radius * 0.8, 1, 0.2, Math.cos(k * 0.63) * 4, Math.sin(k * 0.63) * 4);
  effects.burst('dustRing', x, y, 1.4);
  effects.shake(0.35, x, y);
  effects.sound('rumble', x, y, 1.1, 0.8);
  s.animals.paths.forget();
}

/** How much nearer a tile would have to lie to be dead: these are singed. */
const SINGED = 0.86;

/** Is a tile that far away inside the waste? Its edge is ragged, and reaches out in tongues. */
function dead(d: Dragon, x: number, y: number, dx: number, dy: number): boolean {
  const a = Math.atan2(dy, dx);
  const reach = d.waste * (0.82 + 0.13 * Math.sin(a * 3 + d.id) + 0.09 * Math.sin(a * 7 + d.id * 2));
  return Math.hypot(dx, dy) + (hash01(x, y, 1231) - 0.5) * 3.2 < reach;
}

/** Once in a season: around a living dragon the land dies, around its bones it comes back to life. */
export function wither(s: Sim, d: Dragon): void {
  if (!d.settled) return;
  const { world, land } = s;
  const { from, grows, most, heals } = lair.waste;
  const alive = isAlive(d);
  const before = d.waste;
  d.waste = alive ? Math.min(most, Math.max(from, before + grows / 4)) : Math.max(0, before - heals / 4);
  if (d.waste === before) return;
  const reach = Math.ceil(Math.max(before, d.waste)) + 3;
  const [cx, cy] = [Math.floor(d.lairX), Math.floor(d.lairY)];
  for (let y = Math.max(0, cy - reach); y <= Math.min(world.h - 1, cy + reach); y++) {
    for (let x = Math.max(0, cx - reach); x <= Math.min(world.w - 1, cx + reach); x++) {
      const i = y * world.w + x;
      const old = world.biomeOverride[i];
      if (dead(d, x, y, x - cx, y - cy)) {
        // Houses, fields and roads hold out, and water does not burn.
        if (!alive || old === BIOME.ashland || old === BIOME.crater || world.water[i] !== 0 || world.building[i] !== 0 || world.field[i] !== 0 || world.road[i] !== 0) continue;
        if (world.treeStage[i] !== STAGE.none) setTree(world, i, world.treeSpecies[i], STAGE.charred);
        world.grass[i] = 0;
        world.scorch[i] = Math.max(world.scorch[i], 60 + Math.round(hash01(x, y, 1237) * 120));
        land.paint(i, BIOME.ashland);
        world.touch(i);
      } else if (alive && dead(d, x, y, (x - cx) * SINGED, (y - cy) * SINGED)) {
        // Just outside, the grass is only singed.
        world.grass[i] *= 0.4;
        if (world.water[i] === 0) world.scorch[i] = Math.max(world.scorch[i], 40 + Math.round(hash01(x, y, 1249) * 50));
        world.touch(i);
      } else if (!alive && old === BIOME.ashland && !claimed(s, d, x, y)) land.paint(i, 0);
    }
  }
}

/** Does another living dragon keep this tile dead? */
const claimed = (s: Sim, d: Dragon, x: number, y: number): boolean =>
  s.dragons.list.some((o) => o !== d && isAlive(o) && dead(o, x, y, x - Math.floor(o.lairX), y - Math.floor(o.lairY)));

/** Nothing is left of the dragon: the ground becomes what it was, and grass can cover the lair. */
export function mend(s: Sim, d: Dragon): void {
  if (!d.settled) return;
  const { world, land } = s;
  const reach = Math.ceil(Math.max(d.waste, lair.radius * 1.5)) + 3;
  const [cx, cy] = [Math.floor(d.lairX), Math.floor(d.lairY)];
  for (let y = Math.max(0, cy - reach); y <= Math.min(world.h - 1, cy + reach); y++) {
    for (let x = Math.max(0, cx - reach); x <= Math.min(world.w - 1, cx + reach); x++) {
      const i = y * world.w + x;
      const pit = world.biomeOverride[i] === BIOME.crater && Math.hypot(x - cx, y - cy) < lair.radius * 1.5;
      if ((pit || world.biomeOverride[i] === BIOME.ashland) && !claimed(s, d, x, y)) land.paint(i, 0);
    }
  }
}

/** Size of the hoard, 0 (nothing) … 5. */
export const hoardSize = (gold: number): number => lair.hoard.filter((least) => gold >= least).length;
