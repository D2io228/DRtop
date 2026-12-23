import { BUILDING_DEFS, CITY, GOOD, JOB, TRADE } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { MATURITY } from '../sim/Kinds';
import { STAND } from '../world/Building';
import { foodOf, hungerOf, radiusOf, type City } from './City';
import { findGame } from './trades/hunter';
import { findShore } from './trades/fisher';
import { dropWork } from './Work';

const { yields } = TRADE;

/** How many of each trade a city needs, the most urgent first. */
function want(s: Sim, c: City): void {
  const { wanted } = c;
  wanted.fill(0);
  let hands = c.adults;
  const hire = (job: number, n: number): number => {
    const got = Math.max(0, Math.min(hands, Math.ceil(n)));
    wanted[job] += got;
    hands -= got;
    return got;
  };
  const people = c.members.length;
  const hunger = Math.max(1, hungerOf(c));
  const years = foodOf(c) / hunger;
  let sites = 0;
  let lacking = 0;
  let fields = 0;
  for (const b of c.buildings) {
    const def = BUILDING_DEFS[b.type];
    if (b.stand === STAND.site) {
      sites++;
      lacking += Math.max(0, def.wood - b.wood);
    } else if (b.health < TRADE.mend.below) sites++;
    if (b.stand === STAND.whole && b.land.length > 0) fields += def.staff;
  }
  // Empty stores need more than what is eaten; full ones let hands do something else.
  const need = hunger * (years < CITY.reserve * 0.35 ? 1.7 : years < CITY.reserve ? 1.25 : years < CITY.reserve * 2 ? 0.85 : 0.35);
  const starving = years < CITY.birthFood * 0.5;
  const build = (): void => {
    if (sites > 0) hire(JOB.builder, Math.min(1 + people / 12, sites * 3));
    if (lacking > c.stock[GOOD.wood] || c.stock[GOOD.wood] < c.goodsRoom * 0.3) hire(JOB.woodcutter, 1 + people / 14);
  };
  // Nobody eats boards: hungry cities feed themselves first, the others keep at least one hand for it.
  let food = need - hire(JOB.farmer, Math.min(fields, starving ? need / yields.farmer : 1)) * yields.farmer;
  if (wanted[JOB.farmer] === 0) food -= hire(JOB.gatherer, 1) * yields.gatherer;
  if (!starving || hands > c.adults * 0.6) build();
  food -= hire(JOB.farmer, Math.min(fields - wanted[JOB.farmer], Math.max(0, food / yields.farmer))) * yields.farmer;
  const land = s.world.landmass[s.world.at(c.x, c.y)];
  if (food > 0 && findShore(s, c.x, c.y, radiusOf(c), land) >= 0) food -= hire(JOB.fisher, Math.min(1 + people / 12, food / yields.fisher)) * yields.fisher;
  if (food > 0 && c.members.length > 0 && findGame(s, c.members[0], c.x, c.y, radiusOf(c)) >= 0) {
    food -= hire(JOB.hunter, Math.min(1 + people / 14, food / yields.hunter)) * yields.hunter;
  }
  if (food > 0) hire(JOB.gatherer, food / yields.gatherer);
  if (wanted[JOB.builder] + wanted[JOB.woodcutter] === 0) build();
  if (sites > 0) hire(JOB.builder, people / 12);
  if (c.stock[GOOD.wood] < c.goodsRoom * 0.6) hire(JOB.woodcutter, people / 10);
  hire(JOB.gatherer, hands * (years < CITY.birthFood ? 1 : 0.5));
}

const left = new Int16Array(32);

/** Hands out trades. Whoever has one that is still needed keeps it; the work in hand is finished first. */
export function assign(s: Sim, c: City): void {
  want(s, c);
  const { pool } = s.animals;
  const { jobs, wanted, members } = c;
  jobs.fill(0);
  left.fill(0);
  for (let j = 0; j < wanted.length; j++) left[j] = wanted[j];
  for (const b of c.buildings) b.people = 0;
  for (const i of members) {
    const age = pool.age[i];
    const kind = pool.species[i];
    if (age < MATURITY[kind]) {
      // Older children help to gather.
      const job = age >= MATURITY[kind] * CITY.helpsFrom ? JOB.gatherer : JOB.none;
      if (pool.job[i] !== job) {
        dropWork(s, i);
        pool.job[i] = job;
      }
      if (job !== JOB.none) jobs[job]++;
      continue;
    }
    if (pool.job[i] !== JOB.none && left[pool.job[i]] > 0 && keepsPlace(s, c, i)) {
      left[pool.job[i]]--;
      jobs[pool.job[i]]++;
    } else pool.job[i] = JOB.none;
  }
  for (const i of members) {
    if (pool.job[i] !== JOB.none || pool.age[i] < MATURITY[pool.species[i]]) continue;
    for (const job of ORDER) {
      if (left[job] <= 0 || !takesPlace(s, c, i, job)) continue;
      left[job]--;
      jobs[job]++;
      pool.job[i] = job;
      break;
    }
  }
}
const ORDER = [JOB.builder, JOB.woodcutter, JOB.farmer, JOB.fisher, JOB.hunter, JOB.gatherer];

/** Farmers belong to a farm. */
function keepsPlace(s: Sim, c: City, i: number): boolean {
  const { pool } = s.animals;
  if (pool.job[i] !== JOB.farmer) return true;
  const b = s.world.buildings[pool.work[i]];
  if (!b || b.city !== c.id || b.stand !== STAND.whole || b.people >= BUILDING_DEFS[b.type].staff) return false;
  b.people++;
  return true;
}

function takesPlace(s: Sim, c: City, i: number, job: number): boolean {
  if (job !== JOB.farmer) return true;
  for (const b of c.buildings) {
    if (b.stand !== STAND.whole || b.land.length === 0 || b.people >= BUILDING_DEFS[b.type].staff) continue;
    b.people++;
    s.animals.pool.work[i] = b.id;
    return true;
  }
  return false;
}
