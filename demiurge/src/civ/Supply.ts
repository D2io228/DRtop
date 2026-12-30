import { BIOMES, BUILDING, BUILDING_DEFS, BUILDINGS, CANALS, CITY, COMMERCE, CRAFT, DEMAND, DROUGHT, ERAS, FAMINE, GOALS, GOOD, HARBOR, HARVEST, HORSES, INDUSTRY, JOB, KEEP_OF, KNOWLEDGE, LOOKS_OF_BUILDINGS, LORE, LORE_OF_BUILDING, RAW, RECIPE_LIST, RESOURCES, SHORE, SOLDIER, SOURCE_OF, TRADE, WAYS } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { shoreAt } from '../sea/Piers';
import { passable } from '../sim/Ground';
import { STAND, type Building } from '../world/Building';
import type { World } from '../world/World';
import { bountyOf } from './Fields';
import { foodOf, goodsOf, hungerOf, isFood, radiusOf, take, wayOf, type City } from './City';
import { knob } from '../politics/State';
import { boon } from '../science/Fields';

/** Kinds of deposits by number of the resource: iron, copper, gold, gems. */
const METAL = [false, true, true, false, false];
/** Tiles around the plaza searched for deposits: miners walk far. */
const PROSPECT = 34;
/** Farther than any shore, in tiles squared. */
const INLAND = 1e5;

const ROCKY = Float32Array.from(BIOMES, ({ key }) => (key === 'mountains' || key === 'peaks' ? 1.2 : key === 'hills' || key === 'crater' || key === 'basalt' ? 0.9 : 0));

export const isMetal = (resource: number): boolean => METAL[resource];

/** How many standing buildings of a kind a city has; sites count with `planned`. */
export function countOf(c: City, type: number, planned = false): number {
  let n = 0;
  for (const b of c.buildings) if (b.type === type && (planned || b.stand === STAND.whole)) n++;
  return n;
}

const FIELD_OF = BUILDINGS.map(({ key }) => LORE[LORE_OF_BUILDING[key] ?? 'building']);

/** The field of knowledge a kind of building belongs to. */
export const fieldOf = (type: number): number => FIELD_OF[type];

/** Do the people know how to build this? */
export const knows = (c: City, type: number): boolean => c.ages[fieldOf(type)] >= eraFor(c.race, type);

/** The age in which a people learns to build it. */
export const eraFor = (race: number, type: number): number => Math.max(0, BUILDING_DEFS[type].era - (type === BUILDING.barracks ? WAYS[race].drill : 0));

/** Extra work that good tools allow in this city, as a share. */
export const craftOf = (c: City): number => INDUSTRY.tools * ERAS[c.ages[LORE.metal]].craft * c.equipped * boon(c.ages, 'mathematics');

/** Extra force of its weapons. */
export const forceOf = (c: City): number => INDUSTRY.weapons * ERAS[c.ages[LORE.metal]].craft * c.armed;

/** What a field gives compared with the first ones ever sown. */
export const harvestOf = (c: City): number => ERAS[c.ages[LORE.farming]].harvest * boon(c.ages, 'astronomy') * wayOf(c).farming * knob(c, 'harvest');

/** The style of the walls it would build now; -1 = none yet. Masons are ahead of their time. */
export function wallLook(c: City): number {
  const { wall } = ERAS[c.ages[LORE.war]];
  return wall < 0 ? wall : Math.min(LOOKS_OF_BUILDINGS - 1, wall + wayOf(c).masonry);
}

/** Metal seen in the hands of its people: those without good tools use what their grandparents left. */
export const metalOf = (c: City): number => (c.equipped >= KNOWLEDGE.shows ? c.ages[LORE.metal] : Math.max(0, c.ages[LORE.metal] - 1));

/** Buildings of a kind that suit the number of people and their knowledge, before other conditions. */
export function demandOf(c: City, kind: Exclude<keyof typeof DEMAND, 'altar'> | 'barracks'): number {
  const { from, each } = kind === 'barracks' ? wayOf(c).barracks : kind === 'temple' && c.faith !== 0 ? DEMAND.altar : DEMAND[kind];
  const people = c.members.length * (kind === 'quarry' || kind === 'mine' || kind === 'smithy' ? wayOf(c).earth : 1);
  return people < from || !knows(c, BUILDING[kind]) ? 0 : 1 + Math.floor((people - from) / each);
}

/** What a city would like to have in store of a good: a reserve, and what its builders are waiting for. */
/** Room in the stables of a town. */
export const stallsOf = (c: City): number => countOf(c, BUILDING.stable) * HORSES.stalls;

export function goalOf(c: City, good: number): number {
  if (good === GOOD.horses) return Math.min(stallsOf(c), c.members.length * HORSES.keep);
  if (good !== GOOD.stone && good !== GOOD.wood) return keepOf(c, good);
  return Math.min(c.goodsRoom * GOALS.building, keepOf(c, good) + c.due[good]);
}

/** The reserve alone. Gold is never enough, but nobody waits for it. */
export function keepOf(c: City, good: number): number {
  const people = c.members.length;
  const { earth, arms } = wayOf(c);
  switch (good) {
    case GOOD.wood:
      return Math.min(c.goodsRoom * 0.5, GOALS.wood.base + people * GOALS.wood.perHead);
    case GOOD.stone:
      return people * earth < DEMAND.quarry.from ? 0 : Math.min(c.goodsRoom * 0.3, GOALS.stone.base + people * GOALS.stone.perHead * earth);
    case GOOD.ore:
      return countOf(c, BUILDING.smithy, true) * GOALS.ore * earth;
    case GOOD.tools:
      return people < GOALS.craft ? 0 : c.hands * GOALS.tools * earth;
    case GOOD.weapons:
      return people < GOALS.craft ? 0 : c.hands * GOALS.weapons * arms;
    default:
      return craftGoal(c, good);
  }
}

/** Finished goods are wanted everywhere, raw ones only where somebody works them. */
function craftGoal(c: City, good: number): number {
  const { [good]: perHead } = KEEP_OF;
  if (perHead === 0 || c.members.length < CRAFT.wantsFrom) return 0;
  if (RAW[good] === 1 && !RECIPE_LIST.some(({ takes, at }) => takes.some(([g]) => g === good) && countOf(c, at) > 0)) return 0;
  return c.members.length * perHead;
}

/** What can leave the city. All food counts together. */
export function spareOf(c: City, good: number): number {
  if (isFood(good)) {
    const over = foodOf(c) - hungerOf(c) * CITY.reserve * COMMERCE.spare;
    return Math.max(0, Math.min(over, c.stock[good] * 0.7));
  }
  if (good === GOOD.gold) return c.stock[good];
  return Math.max(0, c.stock[good] - goalOf(c, good) * COMMERCE.spare);
}

/** What the city would buy. */
export function lackOf(c: City, good: number): number {
  if (isFood(good)) {
    const room = c.foodRoom - foodOf(c);
    return Math.max(0, Math.min(room, hungerOf(c) * CITY.reserve * 0.7 - foodOf(c)));
  }
  return Math.max(0, Math.min(c.goodsRoom - goodsOf(c), goalOf(c, good) - c.stock[good]));
}

/** Why a good is missing. The order goes from what must come first to what only takes time. */
export type Reason = 'era' | 'young' | 'vein' | 'planned' | 'site' | 'input' | 'hands' | 'soon';

function craftReason(c: City, good: number): Reason {
  const { [good]: one } = SOURCE_OF;
  if (!one) return 'soon';
  if (!knows(c, one.at)) return 'era';
  if (countOf(c, one.at) === 0) return countOf(c, one.at, true) > 0 ? 'site' : c.members.length < demandFrom(one.at) ? 'young' : 'planned';
  if (one.takes.some(([g, n]) => c.stock[g] < n)) return 'input';
  return c.jobs[one.job] > 0 ? 'soon' : 'hands';
}

/** People from which a town wants a workshop of this kind. */
export const demandFrom = (type: number): number => (DEMAND as Record<string, { from: number }>)[BUILDING_DEFS[type].key]?.from ?? 0;

export function reasonOf(world: World, c: City, good: number): Reason {
  if (SOURCE_OF[good]) return craftReason(c, good);
  const source = good === GOOD.stone ? BUILDING.quarry : good === GOOD.ore || good === GOOD.gold ? BUILDING.mine : BUILDING.smithy;
  if (good === GOOD.wood) return c.jobs[JOB.woodcutter] > 0 ? 'soon' : 'hands';
  if (!knows(c, source)) return 'era';
  if (source === BUILDING.mine && (good === GOOD.ore ? c.ore : c.gold) < 0 && !c.buildings.some((b) => b.type === source && digs(world, b, good))) return 'vein';
  if (countOf(c, source) === 0) return countOf(c, source, true) > 0 ? 'site' : c.members.length * wayOf(c).earth < DEMAND[source === BUILDING.quarry ? 'quarry' : source === BUILDING.mine ? 'mine' : 'smithy'].from ? 'young' : 'planned';
  if (source === BUILDING.smithy && c.stock[GOOD.ore] < INDUSTRY.smith.ore && c.stock[GOOD.stone] < INDUSTRY.smith.stone) return 'input';
  return c.jobs[source === BUILDING.smithy ? JOB.smith : JOB.miner] > 0 ? 'soon' : 'hands';
}

/** How rocky the ground around a tile is, 0..1: what a quarry lives on. */
export function rockiness(world: World, x: number, y: number): number {
  const { reach } = INDUSTRY.quarry;
  let rock = 0;
  let all = 0;
  for (let ty = y - reach; ty <= y + reach; ty++) {
    for (let tx = x - reach; tx <= x + reach; tx++) {
      if (!world.inside(tx, ty)) continue;
      all++;
      rock += ROCKY[world.biome[ty * world.w + tx]];
    }
  }
  return all === 0 ? 0 : Math.min(1, rock / all);
}

/** Stone of one load, as a share of the best. */
export const quarryYield = (world: World, b: Building): number =>
  INDUSTRY.quarry.poor + (1 - INDUSTRY.quarry.poor) * rockiness(world, b.x + 1, b.y + 1);

/** Does a mine reach a vein of ore, or of gold? */
function digs(world: World, b: Building, good: number): boolean {
  veinsOf(world, b, veins);
  return veins.some((left, kind) => kind > 0 && left > 0 && isMetal(kind) === (good === GOOD.ore));
}
const veins = new Float32Array(RESOURCES.length);

/** Is there any use for what a vein holds? */
export const wantsVein = (c: City, kind: number): boolean =>
  isMetal(kind) ? c.stock[GOOD.ore] < Math.max(GOALS.ore, goalOf(c, GOOD.ore)) * 1.4 : c.stock[GOOD.gold] < c.goodsRoom * wayOf(c).gold;

/** A tile near a mine with something the city can use, or -1. Metal and gold take turns by chance. */
export function veinNear(s: Sim, c: City, b: Building): number {
  const { world, rng } = s;
  const { reach } = INDUSTRY.mine;
  let found = -1;
  let seen = 0;
  for (let y = b.y - reach; y < b.y + b.h + reach; y++) {
    for (let x = b.x - reach; x < b.x + b.w + reach; x++) {
      if (!world.inside(x, y)) continue;
      const kind = world.resource[y * world.w + x];
      if (kind === 0 || !wantsVein(c, kind)) continue;
      // Each of them is as likely as the others.
      if (rng.float() * ++seen < 1) found = y * world.w + x;
    }
  }
  return found;
}

/** What is left in reach of a mine, by resource. */
export function veinsOf(world: World, b: Building, out: Float32Array): void {
  const { reach } = INDUSTRY.mine;
  out.fill(0);
  for (let y = b.y - reach; y < b.y + b.h + reach; y++) {
    for (let x = b.x - reach; x < b.x + b.w + reach; x++) {
      if (world.inside(x, y)) out[world.resource[y * world.w + x]] += world.resourceAmount[y * world.w + x];
    }
  }
}

/** Is there a mine, standing or planned, that already works this tile? */
function worked(world: World, c: City, tile: number): boolean {
  const x = tile % world.w;
  const y = (tile / world.w) | 0;
  const { reach } = INDUSTRY.mine;
  return c.buildings.some((b) => b.type === BUILDING.mine && Math.abs(b.x + 0.5 - x) <= reach + 1 && Math.abs(b.y + 0.5 - y) <= reach + 1);
}

/** What people expect of their fields in the air of a place, compared with mild land: they plan for the years to come, and see a drought. `watered` = share of them by a canal. */
export function climateAt(s: Sim, tile: number, watered = 0): number {
  const { world } = s;
  return Math.max(HARVEST.least, bountyOf(world.temperature[tile] + s.climes.ahead(s)) * (1 - s.planet.veil.dim) * (1 - (DROUGHT.crops * world.dry[tile] * (1 - CANALS.saves * watered)) / 255));
}

/** What one farmer of the city brings in per year, for planning. */
export const reapOf = (c: City): number => TRADE.yields.farmer * harvestOf(c) * c.climate;

/** Share of the fields of a town that drink from its canals. */
export function wateredShare({ world }: Sim, c: City): number {
  let [n, all] = [0, 0];
  for (const b of c.buildings) for (const i of b.land) {
    all++;
    n += world.watered[i];
  }
  return all === 0 ? 0 : n / all;
}

/** Once per season the people look around on their land: the climate, ore, gold, and a place for a pier. */
export function prospect(s: Sim, c: City): void {
  const { world } = s;
  const center = world.at(c.x, c.y);
  const land = world.landmass[center];
  c.climate = climateAt(s, center, wateredShare(s, c));
  const cx = Math.floor(c.x);
  const cy = Math.floor(c.y);
  let ore = Infinity;
  let gold = Infinity;
  let shore = Infinity;
  const reach = (radiusOf(c) + HARBOR.beyond) ** 2;
  c.ore = c.gold = c.shore = -1;
  for (let y = cy - PROSPECT; y <= cy + PROSPECT; y++) {
    for (let x = cx - PROSPECT; x <= cx + PROSPECT; x++) {
      if (!world.inside(x, y)) continue;
      const i = y * world.w + x;
      if (world.owner[i] !== c.id || world.landmass[i] !== land) continue;
      const d = (x - c.x) ** 2 + (y - c.y) ** 2;
      const kind = world.resource[i];
      if (kind !== 0 && !worked(world, c, i)) {
        if (isMetal(kind) && d < ore) {
          ore = d;
          c.ore = i;
        } else if (!isMetal(kind) && d < gold) {
          gold = d;
          c.gold = i;
        }
      }
      if (d >= shore || d >= reach || !passable(world, i, false)) continue;
      // A harbor for boats is worth a long walk; a place for a rod is better than nothing.
      const use = shoreAt(s, c, i);
      if (use === 0 || (use === 1 && d + INLAND >= shore)) continue;
      // A bay out of the wind is worth a longer way: on an open coast every storm tears at the piles.
      const cost = use === 2 ? (Math.sqrt(d) + s.seas.exposureAt(x + 0.5, y + 0.5) * SHORE.exposed) ** 2 : d + INLAND;
      if (cost >= shore) continue;
      shore = cost;
      c.shore = i;
    }
  }
}

/** A season wears out tools and weapons; how well people are equipped follows with some delay. */
export function wear(c: City): void {
  const { tools, weapons } = INDUSTRY.wear;
  c.equipped += (share(c, GOOD.tools, tools) - c.equipped) * 0.5;
  c.armed += (share(c, GOOD.weapons, weapons) - c.armed) * 0.5;
  c.drill *= 1 - SOLDIER.forget;
}

function share(c: City, good: number, perYear: number): number {
  const need = (c.hands * perYear) / 4;
  return need === 0 ? 0 : take(c, good, need) / need;
}

export type Hardship = 'cold' | 'heat' | 'drought' | 'flood' | 'veil' | '';

/** What the sky has to do with the empty stores of a city. */
export function hardshipOf(s: Sim, c: City): Hardship {
  const i = s.world.at(c.x, c.y);
  if (s.floods.list.some(({ tiles }) => tiles.some((k) => s.world.owner[k] === c.id))) return 'flood';
  if (s.planet.veil.dim > 0.2) return 'veil';
  if (s.world.dry[i] > 90) return 'drought';
  const mean = s.world.temperature[i] + s.climes.ahead(s);
  return c.climate > 0.7 ? '' : mean < 8 ? 'cold' : mean > 27 ? 'heat' : '';
}

/** Is the whole city hungry? Returns 1 when a famine begins, -1 when it is over. */
export function famine(s: Sim, c: City): number {
  if (c.members.length < FAMINE.people) {
    c.famine = false;
    return 0;
  }
  let hunger = 0;
  for (const i of c.members) hunger += s.animals.pool.hunger[i];
  hunger /= c.members.length;
  if (!c.famine && hunger > FAMINE.from && foodOf(c) < 1) {
    c.famine = true;
    c.starving = s.tick;
    return 1;
  }
  if (c.famine && hunger < FAMINE.over) {
    c.famine = false;
    return -1;
  }
  return 0;
}
