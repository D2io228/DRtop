import { BIOMES, BUILDING, BUILDING_DEFS, CITY, INDUSTRY, QUARTER_OF, ROAD, STAGE, STRUCTURE, TRADE, WATER, WATCH } from '../engine/config';
import { hash01 } from '../engine/Rng';
import type { Sim } from '../engine/Sim';
import { HIGH_TIDE } from '../planet/Hydrosphere';
import { pierPlot } from '../sea/Piers';
import { passable, unsafe } from '../sim/Ground';
import { suits } from '../town/Quarters';
import type { Building } from '../world/Building';
import type { World } from '../world/World';
import { radiusOf, type City } from './City';
import { reserved, within, type Ring } from './Ring';
import { countOf, rockiness } from './Supply';
import { invites } from './Traffic';

/** Tiles beyond the last houses where some buildings go. */
const OUTSKIRTS = Uint8Array.from(BUILDING_DEFS, ({ key }) => (key === 'farm' || key === 'lumber' ? 6 : key === 'quarry' ? 11 : key === 'pasture' || key === 'vineyard' ? 5 : key === 'tannery' || key === 'mill' || key === 'aqueduct' || key === 'granary' || key === 'stable' ? 2 : 0));
/** What it is worth to live behind the city wall, in tiles of way. */
const SAFE = 4;
/** Places compared for one building. */
const TRIES = 110;
const SOWABLE = Uint8Array.from(BIOMES, (b) => (b.grass > 0.2 || b.key === 'soil' ? 1 : 0));

/** Everything next to the plot must stay free, so that people can walk around every house. */
function hasGap(world: World, x: number, y: number, w: number, h: number): boolean {
  for (let ty = y - 1; ty <= y + h; ty++) {
    for (let tx = x - 1; tx <= x + w; tx++) {
      if (!world.inside(tx, ty)) return false;
      if (world.building[ty * world.w + tx] !== 0) return false;
    }
  }
  return true;
}

function count(world: World, x: number, y: number, reach: number, test: (i: number) => boolean): number {
  let n = 0;
  for (let ty = y - reach; ty <= y + reach; ty++) {
    for (let tx = x - reach; tx <= x + reach; tx++) if (world.inside(tx, ty) && test(ty * world.w + tx)) n++;
  }
  return n;
}

/** Can this tile become a field? */
const arable = (world: World, i: number): boolean =>
  SOWABLE[world.biome[i]] === 1 && world.water[i] === WATER.none && world.building[i] === 0 && world.field[i] === 0 && world.road[i] === ROAD.none && !unsafe(world, i) && world.height[i] >= HIGH_TIDE && passable(world, i, false);

/** How worn `n` tiles from (x, y) to the east are, all together. */
function worn(world: World, x: number, y: number, n: number): number {
  let sum = 0;
  for (let k = 0; k < n; k++) if (world.inside(x + k, y)) sum += invites(world, y * world.w + x + k);
  return sum;
}

/** How much a building likes a place; the plaza is where the paths meet. */
function appeal(s: Sim, city: City, type: number, quarter: number, x: number, y: number): number {
  const { world } = s;
  const { w, h } = BUILDING_DEFS[type];
  const cx = x + w / 2;
  const cy = y + h / 2;
  const away = Math.hypot(cx - city.x, cy - city.y);
  const taste = hash01(x, y, 1013) * 1.6;
  // Doors open onto the ways people walk, and nobody builds on top of them.
  const front = worn(world, x + (w >> 1), y + h, 1);
  const blocks = worn(world, x, y, w) + worn(world, x, y + h - 1, w);
  const ways = Math.min(3, front) * 0.6 - blocks * 0.8;
  const trees = count(world, x, y, 1, (i) => world.treeStage[i] !== STAGE.none) * 0.25;
  switch (type) {
    case BUILDING.hall:
      // The front of the hall looks onto the plaza.
      return taste * 0.3 + ways * 0.5 - Math.abs(cx - city.x) * 0.8 - Math.abs(y + h - (city.y - CITY.plaza)) - trees;
    case BUILDING.farm: {
      const land = count(world, x, y, 4, (i) => arable(world, i) && world.treeStage[i] === STAGE.none);
      if (land < 24) return -Infinity;
      return taste + ways * 0.5 + land * 0.05 + world.fertilityAt(y * world.w + x) * 9 - away * 0.35;
    }
    case BUILDING.lumber:
      return taste + Math.min(14, count(world, x, y, 5, (i) => world.treeStage[i] !== STAGE.none)) * 0.5 - away * 0.4 - trees;
    case BUILDING.quarry:
      return taste + ways * 0.5 + rockiness(world, x, y) * 16 - away * 0.4 - trees;
    case BUILDING.mine:
      return taste - away * 0.5 - trees;
    default: {
      // Close to the plaza and to the neighbors, but not all in one line.
      const kin = Math.min(5, count(world, x, y, 4, (i) => world.building[i] !== 0));
      const safe = city.ring && within(city.ring, cx, cy) ? SAFE : 0;
      return taste + ways + kin * 0.16 + safe - away * 0.55 - trees + suits(world, city, quarter, cx, cy, away);
    }
  }
}

/** The best of many places for a new building of a city, or null. */
export function findPlot(s: Sim, city: City, type: number, quarter = QUARTER_OF[type]): { x: number; y: number } | null {
  const { world, rng } = s;
  const { w, h } = BUILDING_DEFS[type];
  // A pier begins at the shore the people have found.
  if (type === BUILDING.dock) return city.shore < 0 ? null : pierPlot(s, city.shore);
  // A mine is dug where the vein is, everything else stands around the plaza.
  const vein = type === BUILDING.mine ? (city.ore >= 0 && (city.gold < 0 || countOf(city, type, true) % 2 === 0) ? city.ore : city.gold) : -1;
  if (type === BUILDING.mine && vein < 0) return null;
  const midX = vein < 0 ? city.x : (vein % world.w) + 0.5;
  const midY = vein < 0 ? city.y : ((vein / world.w) | 0) + 0.5;
  const inner = vein < 0 ? CITY.plaza + Math.max(w, h) / 2 : 0;
  const grown = CITY.plaza + Math.max(w, h) / 2 + 2 + Math.sqrt(city.buildings.length) * 2.1;
  const outer = vein < 0 ? Math.min(radiusOf(city), grown + OUTSKIRTS[type]) : INDUSTRY.mine.reach;
  const land = world.landmass[world.at(city.x, city.y)];
  let best: { x: number; y: number } | null = null;
  let most = -Infinity;
  for (let n = 0; n < TRIES; n++) {
    const angle = rng.range(0, Math.PI * 2);
    const away = inner + (outer - inner) * Math.sqrt(rng.float());
    const x = Math.round(midX + Math.cos(angle) * away - w / 2);
    const y = Math.round(midY + Math.sin(angle) * away - h / 2);
    if (vein >= 0 && Math.hypot(x + w / 2 - city.x, y + h / 2 - city.y) < grown * 0.6) continue;
    if (!s.buildings.fits(world, type, x, y) || world.landmass[y * world.w + x] !== land || !hasGap(world, x, y, w, h)) continue;
    if (city.ring && inTheWay(city.ring, x, y, w, h)) continue;
    const height = world.height[y * world.w + x];
    const low = height < HIGH_TIDE || (city.high && type !== BUILDING.farm && height < city.high.mark);
    const worth = appeal(s, city, type, quarter, x, y) - (low ? WATCH.low : 0);
    if (worth <= most) continue;
    most = worth;
    best = { x, y };
  }
  return best;
}

/** Would a house, or its doorstep, stand where the city wall runs? */
function inTheWay(ring: Ring, x: number, y: number, w: number, h: number): boolean {
  for (let ty = y; ty <= y + h; ty++) for (let tx = x; tx < x + w; tx++) if (reserved(ring, tx, ty)) return true;
  return false;
}

/** Claims tiles around a farm, the most fertile and nearest first, so that a field follows the land. */
export function layField(s: Sim, city: City, farm: Building): void {
  const { world } = s;
  const wanted = TRADE.farm.tiles * BUILDING_DEFS[farm.type].staff;
  const cx = farm.x + farm.w / 2;
  const cy = farm.y + farm.h / 2;
  const height = world.height[farm.door];
  const seen = new Set<number>();
  const edge: Array<{ i: number; cost: number }> = [];
  const visit = (x: number, y: number): void => {
    const i = world.at(x, y);
    if (i < 0 || seen.has(i)) return;
    seen.add(i);
    if (!arable(world, i) || i === farm.door || (city.ring && reserved(city.ring, x, y)) || Math.hypot(x + 0.5 - city.x, y + 0.5 - city.y) < CITY.plaza + 1) return;
    if (Math.abs(world.height[i] - height) > STRUCTURE.slope * 1.6 || s.buildings.isDoor(world, i)) return;
    const wild = world.treeStage[i] === STAGE.none ? 0 : 1.6;
    edge.push({ i, cost: Math.hypot(x + 0.5 - cx, y + 0.5 - cy) + hash01(x, y, 1021) * 1.3 - world.fertilityAt(i) * 3 + wild });
  };
  for (let x = farm.x - 1; x <= farm.x + farm.w; x++) {
    visit(x, farm.y - 1);
    visit(x, farm.y + farm.h);
  }
  for (let y = farm.y; y < farm.y + farm.h; y++) {
    visit(farm.x - 1, y);
    visit(farm.x + farm.w, y);
  }
  while (farm.land.length < wanted && edge.length > 0) {
    let k = 0;
    for (let n = 1; n < edge.length; n++) if (edge[n].cost < edge[k].cost) k = n;
    const { i } = edge[k];
    edge[k] = edge[edge.length - 1];
    edge.pop();
    world.field[i] = farm.id;
    farm.land.push(i);
    const x = i % world.w;
    const y = (i / world.w) | 0;
    visit(x + 1, y);
    visit(x - 1, y);
    visit(x, y + 1);
    visit(x, y - 1);
  }
}
