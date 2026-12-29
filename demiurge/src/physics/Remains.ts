import { BANDS, SHIP_DEFS, BUILDING, BUILDINGS, GOODS, isRampart, LOOSE, STAGE, type SourceId, type ThingId } from '../engine/config';
import type { Sim } from '../engine/Sim';
import type { Ruin } from '../civ/Buildings';
import type { Building } from '../world/Building';
import { landHeight } from '../world/World';
import type { About } from './Things';

/** What force has done it, by the way a building ends. */
const BY_RUIN: Partial<Record<Ruin, SourceId>> = { blast: 'blast', land: 'slide', flood: 'flood', quake: 'quake', lava: 'eruption', storm: 'storm', struck: 'boulder', wave: 'flood' };
/** Fire leaves less, and what it leaves goes on burning for a while. */
const CHARRED = 0.35;

/** One in so many trunks that something has torn out stays, and lies across the side it fell to. */
export function trunk(s: Sim, tile: number, side: number, source: SourceId): boolean {
  const { world, rng, things } = s;
  const stage = world.treeStage[tile];
  if ((stage !== STAGE.mature && stage !== STAGE.old && stage !== STAGE.snag) || !rng.chance(LOOSE.logs) || !things.room(s)) return false;
  const x = (tile % world.w) + 0.5 + side * 0.4;
  const y = ((tile / world.w) | 0) + 0.6;
  return things.drop(s, 'log', Math.min(world.w - 1, Math.max(0.5, x)), y, 0.2, side * rng.range(0.4, 1.6), rng.range(-0.6, 0.6), 0, {
    size: stage === STAGE.old ? 1.15 : 1, look: world.treeSpecies[tile], source, angle: rng.range(-0.35, 0.35),
  }) >= 0;
}

/** Planks, straw and barrels out of a house that comes down, and crates with real goods out of a store. */
export function rubble(s: Sim, b: Building, cause: Ruin): void {
  if (isRampart(b.type) || cause === 'erased' || cause === 'time') return;
  const { rng, things } = s;
  const { ruin } = LOOSE;
  const left = cause === 'fire' ? CHARRED : 1;
  const about: About = { source: cause === 'fire' ? 'ruin' : BY_RUIN[cause] ?? 'ruin', from: s.cities.get(b.city)?.name ?? '' };
  const throws = (kind: ThingId, more?: About): void => {
    if (!things.room(s)) return;
    const a = rng.range(0, Math.PI * 2);
    const v = rng.range(ruin.fling[0], ruin.fling[1]);
    things.drop(s, kind, b.x + b.w / 2 + Math.cos(a) * b.w * 0.45, b.y + b.h / 2 + Math.sin(a) * b.h * 0.45 + 0.3, 0.5, Math.cos(a) * v, Math.sin(a) * v * 0.8, rng.range(2, 5), { ...about, ...more });
  };
  const tiles = b.w * b.h;
  const count = (n: number): number => Math.floor(n * left * rng.range(0.6, 1.2) + rng.float());
  if (BUILDINGS[b.type].wood > 0) for (let n = count(tiles * ruin.planks); n > 0; n--) throws('plank', { burning: cause === 'fire' && rng.chance(0.5) });
  if (b.look === 0 && cause !== 'fire') for (let n = count(tiles * ruin.thatch); n > 0; n--) throws('thatch');
  if (b.type === BUILDING.farm && cause !== 'fire') for (let n = count(1.4); n > 0; n--) throws('hay');
  salvage(s, b, cause, left, throws);
}

/** Part of what the town had in this house is still whole, in crates and barrels. It is taken out of its stock. */
function salvage(s: Sim, b: Building, cause: Ruin, left: number, throws: (kind: ThingId, more?: About) => void): void {
  const { rng } = s;
  const city = s.cities.get(b.city);
  const { crates, load, saved } = LOOSE.ruin;
  const holds = b.type === BUILDING.store || b.type === BUILDING.market ? 1 : b.type === BUILDING.hall || b.type === BUILDING.dock || b.type === BUILDING.smithy ? 0.5 : 0;
  if (holds === 0) return;
  let n = Math.round(crates * holds * left * rng.range(0.6, 1.2));
  while (city && n-- > 0) {
    const good = richest(city.stock, rng.int(0, 2));
    const amount = good < 0 ? 0 : Math.min(load * rng.range(0.6, 1.3), city.stock[good] * saved * 0.4);
    if (amount < 1) break;
    city.stock[good] -= amount;
    throws(vessel(good), { good, amount, burning: cause === 'fire' && rng.chance(0.3) });
  }
}

/** The good there is most of, or the second or third most. */
function richest(stock: Float32Array, rank: number): number {
  let best = -1;
  for (let g = 0; g < stock.length; g++) {
    let more = 0;
    for (let h = 0; h < stock.length; h++) if (stock[h] > stock[g] || (stock[h] === stock[g] && h < g)) more++;
    if (more === rank && stock[g] > 0) best = g;
  }
  return best;
}

/** Fish, meat and berries are kept in barrels, everything else in crates. */
export const vessel = (good: number): ThingId => (['fish', 'meat', 'berries'].includes(GOODS[good].key) ? 'barrel' : 'crate');

/** A boat goes to pieces: planks, and what it carried. */
export function flotsam(s: Sim, b: number): void {
  const { rng, things } = s;
  const { fleet } = s.boats;
  const def = SHIP_DEFS[fleet.model[b]];
  const { planks, load, piece, most } = LOOSE.boat;
  const about: About = { source: 'wreck', from: s.cities.get(fleet.city[b])?.name ?? '', burning: false };
  const [x, y] = [fleet.x[b], fleet.y[b]];
  const throws = (kind: ThingId, more?: About): void => {
    const a = rng.range(0, Math.PI * 2);
    things.drop(s, kind, x + Math.cos(a) * def.long * 0.35, y + Math.sin(a) * 0.5, 0.2, Math.cos(a) * rng.range(0.6, 2), Math.sin(a) * rng.range(0.6, 2), rng.range(1, 3), { ...about, ...more });
  };
  for (let n = Math.round(def.long * planks * rng.range(0.7, 1.3)); n > 0; n--) if (things.room(s)) throws('plank', { burning: fleet.burning[b] !== 0 });
  if (rng.chance(0.5)) throws('barrel');
  const good = fleet.good[b];
  let left = good < 0 ? 0 : fleet.load[b] * load;
  for (let n = 0; n < most && left >= 1; n++) {
    const amount = Math.min(left, n === most - 1 ? left : piece * rng.range(0.7, 1.2));
    left -= amount;
    throws(vessel(good), { good, amount });
  }
}

/** The cart of a caravan is broken open: a wheel, a crate, and what fell out in the hurry. */
export function spill(s: Sim, x: number, y: number, from: string, good: number, amount: number): void {
  const { rng, things } = s;
  const [vx, vy] = [rng.range(-3, 3), rng.range(-2, 2)];
  things.drop(s, 'wheel', x, y, 0.3, vx, vy, 2, { source: 'caravan', from, angle: Math.atan2(vy, vx) + Math.PI / 2 });
  if (good >= 0 && amount >= 1) things.drop(s, vessel(good), x + 0.4, y + 0.2, 0.3, -vx * 0.4, vy * 0.4, 2, { source: 'caravan', from, good, amount });
}

/** Boulders come loose where the rock is steep. Returns how many. */
export function rockslide(s: Sim, x: number, y: number, radius: number, most: number, source: SourceId): number {
  const { world, rng, things } = s;
  const { w, height } = world;
  let n = 0;
  for (let k = 0; k < most * 7 && n < most; k++) {
    const a = rng.range(0, Math.PI * 2);
    const r = Math.sqrt(rng.float()) * radius;
    const i = world.at(x + Math.cos(a) * r, y + Math.sin(a) * r);
    const [tx, ty] = [i % w, (i / w) | 0];
    if (i < 0 || tx < 2 || ty < 2 || tx > w - 3 || ty > world.h - 3 || world.solid[i] !== 0 || landHeight(height[i]) < BANDS.hills) continue;
    const gx = (height[i + 1] - height[i - 1]) / 2;
    const gy = (height[i + w] - height[i - w]) / 2;
    const steep = Math.hypot(gx, gy);
    if (steep < LOOSE.rocks.steep) continue;
    const size = LOOSE.boulder[rng.float() < 0.55 ? 0 : rng.float() < 0.7 ? 1 : 2];
    if (things.drop(s, 'boulder', tx + 0.5, ty + 0.5, 0.3, (-gx / steep) * 2, (-gy / steep) * 2, 2, { size, source }) < 0) break;
    s.effects.burst('dust', tx + 0.5, ty + 0.5, 1);
    n++;
  }
  if (n > 0) s.effects.sound('crumble', x, y, 0.9, 0.8);
  return n;
}

/** Rock thrown out of a crater. */
export function ejecta(s: Sim, x: number, y: number, radius: number): void {
  const { rng, things, world } = s;
  if (world.isDeep(Math.max(0, world.at(x, y)))) return;
  for (let n = Math.round(radius * LOOSE.rocks.meteor * rng.range(0.7, 1.2)); n > 0; n--) {
    const a = rng.range(0, Math.PI * 2);
    const v = rng.range(4, 7 + radius * 0.8);
    const size = LOOSE.boulder[rng.float() < 0.6 ? 0 : rng.float() < 0.75 ? 1 : 2];
    things.drop(s, 'boulder', x + Math.cos(a) * radius * 0.7, y + Math.sin(a) * radius * 0.7, 0.4, Math.cos(a) * v, Math.sin(a) * v, rng.range(6, 12), { size, source: 'blast', look: 0 });
  }
}
