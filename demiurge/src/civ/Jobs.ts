import { dikeWork } from './Dikes';
import { ARM, ARTISANS, BUILDING, BUILDING_DEFS, CANALS, CITY, DIKES, FISHING, GOALS, GOOD, JOB, MASTER, PRIESTS, SOLDIER, TRADE } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { benchesOf } from '../sea/Shipyard';
import { MATURITY } from '../sim/Kinds';
import { STAND } from '../world/Building';
import { foodOf, goodsOf, hungerOf, radiusOf, wayOf, type City } from './City';
import { keepsPlace, openPlaces, takesPlace } from './Places';
import { costOf, dueOf, inWork } from './Bill';
import { countOf, goalOf, reapOf, wallLook } from './Supply';
import { spares } from './Walls';
import { groomed } from '../transport/Herd';
import { craftFor } from './trades/artisan';
import { findGame } from './trades/hunter';
import { findShore } from './trades/fisher';
import { choose, callBack } from './Vocation';
import { dropWork } from './Work';
import { knob } from '../politics/State';

const { yields } = TRADE;
/** Hands that should carry weapons: more of them after an attack. */
export const guardsOf = (s: Sim, c: City): number => c.held !== 0 ? 0 : knob(c, 'guards') * c.hands * wayOf(c).guards * (s.tick < c.alarm || s.diplomacy.wars(c.realm) > 0 ? SOLDIER.called : 1);

/** How many of each trade a city needs, the most urgent first. */
function want(s: Sim, c: City): void {
  const { wanted } = c;
  const { hunting, gathering } = wayOf(c);
  const hunted = yields.hunter * hunting;
  const gathered = yields.gatherer * gathering;
  wanted.fill(0);
  let hands = c.hands;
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
  const { due } = c;
  due.fill(0);
  due[GOOD.wood] += s.navy.woodFor(c.id);
  let fields = 0;
  for (const b of c.buildings) {
    const def = BUILDING_DEFS[b.type];
    if (inWork(b)) {
      sites++;
      due[GOOD.wood] += dueOf(b, GOOD.wood);
      due[GOOD.stone] += dueOf(b, GOOD.stone);
    } else if (b.health < TRADE.mend.below) sites++;
    if (b.stand === STAND.whole && b.land.length > 0) fields += def.staff;
  }
  if (dikeWork(s, c)) sites += DIKES.hands;
  if (s.waterworks.open(c.id)) sites += CANALS.hands;
  let ramparts = 0;
  for (const b of c.walls) {
    if (inWork(b)) {
      due[GOOD.wood] += dueOf(b, GOOD.wood);
      due[GOOD.stone] += dueOf(b, GOOD.stone);
    } else if (b.health >= TRADE.mend.below) continue;
    ramparts++;
  }
  // Most of a wall is known long before it is begun: the quarries start early.
  if (c.unbuilt > 0) {
    const piece = costOf(BUILDING.wall, wallLook(c));
    due[GOOD.wood] += c.unbuilt * piece.wood;
    due[GOOD.stone] += c.unbuilt * piece.stone;
  }
  if (ramparts > 0 && (spares(c, GOOD.wood) || spares(c, GOOD.stone))) sites += 1 + ramparts / 6;
  const reap = reapOf(c);
  // Empty stores need more than what is eaten; full ones let hands do something else.
  const need = hunger * (years < CITY.reserve * 0.35 ? 1.7 : years < CITY.reserve ? 1.25 : years < CITY.reserve * 2 ? 0.85 : 0.35);
  const starving = years < CITY.birthFood * 0.5;
  const build = (): void => {
    if (sites > 0) hire(JOB.builder, Math.min(1 + people / 12, sites * 3));
    if (due[GOOD.wood] > c.stock[GOOD.wood] || c.stock[GOOD.wood] < c.goodsRoom * 0.3) hire(JOB.woodcutter, 1 + people / 14);
  };
  // Nobody eats boards: hungry cities feed themselves first, the others keep at least one hand for it.
  // Whoever has boats lives off them, at least in part: they bring more than a rod, and leave the fields to others.
  const benches = benchesOf(s, c);
  let food = need - hire(JOB.fisher, Math.min(benches, 1 + people / 8, Math.max(1, (need * FISHING.diet) / FISHING.yields))) * FISHING.yields;
  food -= hire(JOB.farmer, Math.min(fields, starving ? Math.max(1, food / reap) : 1)) * reap;
  if (wanted[JOB.farmer] === 0) food -= hire(JOB.gatherer, 1) * gathered;
  if (!starving || hands > c.hands * 0.6) build();
  // A fleet that is wanted for a war is built by more than the fishers.
  if (!starving) hire(JOB.fisher, s.navy.wrights(c));
  food -= hire(JOB.farmer, Math.min(fields - wanted[JOB.farmer], Math.max(0, food / reap))) * reap;
  const land = s.world.landmass[s.world.at(c.x, c.y)];
  if (food > 0 && wanted[JOB.fisher] === 0 && findShore(s, c.x, c.y, radiusOf(c), land) >= 0) food -= hire(JOB.fisher, Math.min(1 + people / 12, food / yields.fisher)) * yields.fisher;
  if (food > 0 && c.members.length > 0 && findGame(s, c.members[0], c.x, c.y, radiusOf(c)) >= 0) {
    food -= hire(JOB.hunter, Math.min(1 + people / 14, food / hunted)) * hunted;
  }
  if (food > 0) hire(JOB.gatherer, food / gathered);
  if (!starving) industry(s, c, hire, 1);
  // Hungry towns send for bread as long as there is somebody to ask.
  else if (s.trade.hands(s, c) > 0) hire(JOB.trader, Math.min(1, openPlaces(s, c, JOB.trader)));
  if (wanted[JOB.builder] + wanted[JOB.woodcutter] === 0) build();
  // More than three only get in each other's way.
  hire(JOB.builder, Math.min(people / 12, sites * 3 - wanted[JOB.builder]));
  if (c.stock[GOOD.wood] < c.goodsRoom * 0.6) hire(JOB.woodcutter, people / 10);
  if (!starving) industry(s, c, hire, 1 + people / 40);
  // Whoever is left over finds an empty bench in a boat.
  hire(JOB.fisher, Math.min(benches, people / FISHING.each) - wanted[JOB.fisher]);
  hire(JOB.gatherer, hands * (years < CITY.birthFood ? 1 : 0.5));
}

/** Stone, ore, tools, trade and learning: up to `most` people each, as long as there is a place and a need. */
function industry(s: Sim, c: City, hire: (job: number, n: number) => number, most: number): void {
  const { wanted, stock } = c;
  const more = (job: number, at = most): number => Math.min(at, openPlaces(s, c, job) - wanted[job]);
  const goods = goodsOf(c) < c.goodsRoom * 0.95;
  if (goods && (stock[GOOD.tools] < goalOf(c, GOOD.tools) * GOALS.export || stock[GOOD.weapons] < goalOf(c, GOOD.weapons) * GOALS.export)) hire(JOB.smith, more(JOB.smith));
  if (goods) hire(JOB.miner, more(JOB.miner));
  for (const job of ARTISANS) if (openPlaces(s, c, job) > wanted[job] && craftFor(s, c, job)) hire(job, more(job, 1 + Math.floor(c.members.length / 60)));
  if (openPlaces(s, c, JOB.banker) > wanted[JOB.banker]) hire(JOB.banker, 1);
  if (openPlaces(s, c, JOB.official) > wanted[JOB.official]) hire(JOB.official, 1);
  if (openPlaces(s, c, JOB.groom) > wanted[JOB.groom] && groomed(s, c)) hire(JOB.groom, 1);
  // Partners who wait for goods are worth another pair of hands.
  hire(JOB.trader, more(JOB.trader, most + s.trade.hands(s, c)));
  const guards = Math.round(guardsOf(s, c));
  hire(JOB.soldier, Math.min(more(JOB.soldier, guards), (most === 1 ? guards / 2 : guards) - wanted[JOB.soldier]));
  hire(JOB.scholar, more(JOB.scholar, Math.max(1, Math.round(most * wayOf(c).study)) + countOf(c, BUILDING.school) + countOf(c, BUILDING.academy) + countOf(c, BUILDING.university) * 2));
  if (c.faith !== 0) hire(JOB.priest, Math.min(Math.ceil((c.creeds.get(c.faith) ?? 0) / PRIESTS.each) - wanted[JOB.priest], more(JOB.priest)));
}

const left = new Int16Array(32);

/** Hands out trades. Whoever has one that is still needed keeps it; the work in hand is finished first. */
export function assign(s: Sim, c: City): void {
  want(s, c);
  const { pool } = s.animals;
  const { jobs, wanted, members, masters } = c;
  jobs.fill(0);
  masters.fill(0);
  left.fill(0);
  for (let j = 0; j < wanted.length; j++) left[j] = wanted[j];
  for (const b of c.buildings) b.people = 0;
  for (const i of members) {
    if (pool.job[i] === JOB.ruler) {
      jobs[JOB.ruler]++;
      continue;
    }
    // Whoever is on the march stays a soldier until they are home.
    if (pool.captive[i] !== 0) continue;
    if (pool.raid[i] !== 0 || pool.army[i] !== 0) {
      keepsPlace(s, c, i);
      // Those who were called from the fields do not replace a guard.
      if ((pool.arm[i] & ARM.levy) === 0) left[JOB.soldier]--;
      jobs[JOB.soldier]++;
      continue;
    }
    // Whoever has heard the voice does nothing else, with or without a temple.
    if (s.faiths.isProphet(s.folk.of(s, i)) && pool.age[i] >= MATURITY[pool.species[i]]) {
      if (pool.job[i] !== JOB.priest) dropWork(s, i);
      pool.job[i] = JOB.priest;
      if (!keepsPlace(s, c, i)) takesPlace(s, c, i, JOB.priest);
      left[JOB.priest]--;
      jobs[JOB.priest]++;
      continue;
    }
    // Heroes know one trade only.
    if (pool.hero[i] !== 0) {
      if (pool.job[i] !== JOB.soldier) dropWork(s, i);
      pool.job[i] = JOB.soldier;
      if (!keepsPlace(s, c, i)) takesPlace(s, c, i, JOB.soldier);
      left[JOB.soldier]--;
      jobs[JOB.soldier]++;
      continue;
    }
    const age = pool.age[i];
    const kind = pool.species[i];
    if (age < MATURITY[kind] * CITY.worksFrom) {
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
  callBack(s, c, left);
  for (const i of members) {
    if (pool.job[i] !== JOB.none || pool.captive[i] !== 0 || pool.raid[i] !== 0 || pool.army[i] !== 0 || pool.age[i] < MATURITY[pool.species[i]] * CITY.worksFrom) continue;
    const job = choose(s, c, i, left);
    if (job === JOB.none) continue;
    left[job]--;
    jobs[job]++;
    pool.job[i] = job;
  }
  for (const i of members) if (pool.city[i] === c.id && s.folk.of(s, i).skills[pool.job[i]] >= MASTER) masters[pool.job[i]]++;
}
