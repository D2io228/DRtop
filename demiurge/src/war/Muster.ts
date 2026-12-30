import { equip } from './Arms';
import { ARM, ARMY, BOAT, BOAT_DEFS, FIRST_RACE, FOODS, HOSTS, JOB, NAVY, SAILING, SIEGE, STEP, TICKS_PER_SECOND, TICKS_PER_YEAR } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { appetite, foodOf, radiusOf, take, type City } from '../civ/City';
import type { Kingdom } from '../civ/Kingdoms';
import type { Dragon } from '../dragon/Dragon';
import { wayToLair } from '../dragon/Hunt';
import { personName } from '../civ/Naming';
import { dropWork } from '../civ/Work';
import type { Lane } from '../sea/Lanes';
import { defendersOf } from '../sea/Navy';
import { WALK } from '../sim/Kinds';
import { leave } from '../sim/Shelter';
import { carry, lengthOf, STAGE, type Army } from './Army';
import { wayToDock } from './Crossing';
import { arm, bestLeader, callUp, skillOf, warlord, type Fighter } from './Levy';
import type { Plan } from './Strategy';
import { LEG } from './Voyage';

/** Adds marks one tile apart on the straight line to a point. */
function straight(marks: number[], x: number, y: number): void {
  let [ax, ay] = marks.slice(-2);
  for (let left = Math.hypot(x - ax, y - ay); left >= 1; left--) {
    ax += (x - ax) / left;
    ay += (y - ay) / left;
    marks.push(ax, ay);
  }
}

/** The way of an army: on a city, or against another army on its own road, from its end back to where it is now. */
function wayOf(s: Sim, { base, goal, foe, prey, lane }: Plan): Float32Array | null {
  if (prey) return wayToLair(s, base, prey);
  if (lane) return wayToDock(s, base, lane.dock);
  if (!foe) {
    // Neighbors meet halfway between their houses.
    const stop = Math.min(radiusOf(goal) + ARMY.halt, Math.hypot(goal.x - base.x, goal.y - base.y) * 0.4);
    return s.routes.march(s, base.x, base.y, goal, stop);
  }
  const first = base === goal ? Float32Array.of(base.x, base.y) : s.routes.march(s, base.x, base.y, goal, radiusOf(goal));
  if (!first) return null;
  const marks = Array.from(first);
  // Those who come over the sea are awaited where they will go ashore, a little up from the water.
  if (foe.voyage && foe.voyage.leg <= LEG.land) {
    const { beach } = foe.voyage.lane;
    const up = s.routes.march(s, beach.x, beach.y, goal, radiusOf(goal));
    for (let n = up ? up.length / 2 - 1 : -1; up && n >= Math.min(NAVY.beach.inland, up.length / 4); n--) straight(marks, up[n * 2], up[n * 2 + 1]);
    return Float32Array.from(marks);
  }
  for (let n = lengthOf(foe); n >= Math.floor(foe.along); n -= 2) straight(marks, foe.way[n * 2], foe.way[n * 2 + 1]);
  straight(marks, foe.x, foe.y);
  return Float32Array.from(marks);
}

/** Calls the people of all cities nearby to arms, and puts them behind a banner. Null = too few came. */
export function muster(s: Sim, id: number, k: Kingdom, plan: Plan): Army | null {
  const { war, base, goal, foe, prey, lane } = plan;
  const way = wayOf(s, plan);
  if (!way || way.length < 4) return null;
  // Nobody is called who would find no place on board.
  const boats = lane ? s.navy.transports(s, lane.dock) : [];
  const [most, atSea] = lane ? [Math.min(ARMY.most, boats.length * SAILING.seats), yearsAt(lane)] : [ARMY.most, 0];
  let band: Fighter[] = [];
  let called = 0;
  // An army marches on bread; whoever defends the own houses eats at home.
  const years = foe ? 0 : (marchOf(way, k.race) / 2 + atSea) * ARMY.food + ARMY.bread;
  for (const c of k.cities) {
    if (c.held !== 0 || s.sieges.shut(c.id) || s.routes.between(s, c, base) > ARMY.call) continue;
    const people = callUp(s, c);
    called += people.length;
    band.push(...people.slice(0, years > 0 ? Math.floor((foodOf(c) * ARMY.share) / (years * appetite(c.race))) : people.length));
  }
  if (band.length < (lane ? defendersOf(s, goal) * NAVY.least : called * ARMY.missing)) return null;
  // Those who can shoot walk at the end of the column.
  arm(s, k.race, band);
  band = band.sort((a, b) => (a.arm & ARM.bow) - (b.arm & ARM.bow)).slice(0, most);
  if (band.length < ARMY.least) return null;
  equip(s, k, base, band, !lane);
  const lord = warlord(s, k);
  const seat = s.cities.get(k.capital);
  const first = bestLeader(s, band.map(({ i }) => i));
  // Even a brave ruler follows a hero.
  const hero = s.animals.pool.hero[band[first].i] !== 0;
  band.unshift(lord >= 0 && seat && !hero ? { i: lord, city: seat, arm: 0 } : band.splice(first, 1)[0]);
  // An army that is needed at home gathers between the houses.
  const start = foe ? radiusOf(base) * 0.5 : radiusOf(base) + ARMY.out;
  const army = form(s, id, k, war?.id ?? 0, base, goal, foe?.id ?? 0, prey, band, way, STAGE.muster);
  army.along = Math.min(way.length / 4, start);
  carry(army);
  if (lane) army.voyage = s.navy.embark(s, army, lane, boats);
  supply(s, army, band, atSea * 2);
  return army;
}

/** Everybody in a city who can still hold a weapon. Null = too few. */
export function rally(s: Sim, id: number, war: number, c: City): Army | null {
  const k = s.kingdoms.get(c.realm);
  const band = callUp(s, c, true);
  if (!k || band.length < SIEGE.least) return null;
  arm(s, c.race, band);
  equip(s, k, c, band, false);
  band.sort((a, b) => (a.arm & ARM.bow) - (b.arm & ARM.bow));
  band.unshift(...band.splice(bestLeader(s, band.map(({ i }) => i)), 1));
  const army = form(s, id, k, war, c, c, 0, null, band, Float32Array.of(c.x, c.y, c.x, c.y + 1), STAGE.guard);
  s.armies.close(s, army);
  return army;
}

/** Puts people behind a banner, the first of them as their general. */
function form(s: Sim, id: number, k: Kingdom, war: number, base: City, goal: City, foe: number, prey: Dragon | null, band: readonly Fighter[], way: Float32Array, stage: number): Army {
  const { pool } = s.animals;
  const army: Army = {
    id, kingdom: k.id, name: k.name, color: k.color, race: k.race, war, base: base.id, baseName: base.name, goal: goal.id, goalName: prey?.name ?? goal.name, foe, prey: prey?.id ?? 0,
    general: pool.handle(band[0].i), generalName: personName(s, band[0].i), generalId: pool.who[band[0].i], skill: skillOf(s, band[0].i), stage, since: s.tick, until: 0,
    raised: band.length, people: band.length, ready: 0, fighting: 0, energy: 1, hunger: 0, camps: false, campedAt: -1e9, way, along: 0, speed: 0, files: HOSTS[k.race].files, voyage: null,
    battle: 0, strength: band.length, wide: 1, morale: HOSTS[k.race].spirit * 100, shaken: 0, midX: base.x, midY: base.y, x: base.x, y: base.y, dx: 1, dy: 0,
  };
  for (const [n, one] of band.entries()) enlist(s, army, one, n + 1);
  return army;
}

function enlist(s: Sim, army: Army, { i, arm: weapons }: Fighter, post: number): void {
  const { pool } = s.animals;
  leave(s, i);
  if ((weapons & ARM.levy) !== 0) {
    dropWork(s, i);
    pool.job[i] = JOB.soldier;
  }
  pool.army[i] = army.id;
  pool.post[i] = post;
  pool.arm[i] = weapons;
  pool.step[i] = STEP.none;
  pool.strokes[i] = pool.tries[i] = 0;
  pool.load[i] = 0;
}

/** Years it takes to march along a way, there and back. */
const marchOf = (way: Float32Array, race: number): number => (way.length * TICKS_PER_SECOND) / WALK[FIRST_RACE + race] / TICKS_PER_YEAR;

/** Years for which bread is needed on the water and on the way up from the beach: at sea somebody always holds a line over the side. */
const yearsAt = ({ far, beach }: Lane): number => (((far * NAVY.bread) / BOAT_DEFS[BOAT.transport].speed + beach.walk / WALK[FIRST_RACE]) * TICKS_PER_SECOND) / TICKS_PER_YEAR;

/** Bread for the way there, for the time before the walls, and for the way back. */
function supply(s: Sim, army: Army, band: ReadonlyArray<{ readonly i: number; readonly city: City }>, atSea: number): void {
  const { pool } = s.animals;
  const years = (marchOf(army.way, army.race) + atSea) * ARMY.food + ARMY.stock;
  // Every city feeds its own people.
  const shares = new Map<City, number>();
  for (const { city } of band) shares.set(city, (shares.get(city) ?? 0) + 1);
  for (const [city, heads] of shares) shares.set(city, (foodOf(city) * ARMY.share) / heads);
  for (const { i, city } of band) {
    let need = Math.min(years * appetite(city.race) - pool.rations[i], shares.get(city) ?? 0);
    for (let g = 0; g < FOODS && need > 0; g++) {
      const got = take(city, g, need);
      pool.rations[i] += got;
      need -= got;
    }
  }
}
