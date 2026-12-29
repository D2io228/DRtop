import { CRAFT, FATE, GOOD, GOODS, JOB, JOBS, PERSON, secondsToTicks, STEP, TOGETHER, TRADE, type JobKey } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { zestOf } from '../realm/Touched';
import { STATE } from '../sim/Creatures';
import { stay } from '../sim/Travel';
import { doorX, doorY, storageFor, store, type City } from './City';
import { earn } from '../economy/Wages';
import { loiter } from './Home';
import { builder } from './trades/builder';
import { farmer } from './trades/farmer';
import { fisher } from './trades/fisher';
import { gatherer } from './trades/gatherer';
import { hunter } from './trades/hunter';
import { miner } from './trades/miner';
import { priest } from './trades/priest';
import { ruler } from './trades/ruler';
import { seek } from './trades/salvage';
import { scholar } from './trades/scholar';
import { smith } from './trades/smith';
import { soldier } from './trades/soldier';
import { artisan, banker } from './trades/artisan';
import { groom } from './trades/groom';
import { trader } from './trades/trader';
import { craftOf } from './Supply';
import { ZEAL_BY_AIM } from '../mind/Needs';
import { paceOf, practise } from '../folk/Skill';
import type { Trade } from './trades/trade';
import { woodcutter } from './trades/woodcutter';
import { WAY, walkTo } from './Walk';

const TRADES: Record<Exclude<JobKey, 'none'>, Trade> = { gatherer, farmer, woodcutter, builder, hunter, fisher, miner, smith, trader, scholar, soldier, ruler, priest,
  miller: artisan, baker: artisan, carpenter: artisan, shepherd: artisan, weaver: artisan, potter: artisan, vintner: artisan, tanner: artisan, banker, groom, official: banker,
};
const BY_JOB = JOBS.map((key) => (key === 'none' ? null : TRADES[key]));
const BAGS = Float32Array.from(JOBS, (key) => TRADE.bags[key]);
/** What somebody lends a hand with when there is nothing to do in their own trade. */
const SPARE = Uint8Array.from(JOBS, (key) => (key === 'builder' ? JOB.woodcutter : key === 'none' || key === 'gatherer' || key === 'soldier' || key === 'ruler' ? JOB.none : JOB.gatherer));
/** Trades whose strokes go faster with better tools. */
const SWINGS = Uint8Array.from(JOBS, (key) => (key === 'woodcutter' || key === 'builder' || key === 'smith' || key === 'fisher' || key === 'gatherer' ? 1 : 0));
/** Trades that count the strokes of their hands, so that a blessing can add one. */
const HANDS = Uint8Array.from(JOBS, (key) => (key === 'none' || key === 'hunter' || key === 'trader' || key === 'scholar' || key === 'soldier' || key === 'ruler' || key === 'priest' ? 0 : 1));
/** Heavy goods land with a deeper sound. */
const WEIGHT = Float32Array.from(GOODS, ({ key }) => (key === 'stone' || key === 'ore' || key === 'gold' ? 0.72 : key === 'wood' || key === 'tools' || key === 'weapons' ? 1 : 1.3));
/** Those who are out and about pick up what lies in their way: driftwood, a trunk after the storm, a lost crate. */
const FINDS = Uint8Array.from(JOBS, (key) => (key === 'gatherer' || key === 'woodcutter' || key === 'fisher' || key === 'builder' || key === 'farmer' ? 1 : 0));
const REST = secondsToTicks(TRADE.barren);

/** Half a second of work: look for something to do, do it, carry home what came of it. */
export function work(s: Sim, i: number, city: City): void {
  const { pool } = s.animals;
  // Underground nobody can be disturbed.
  if (pool.state[i] === STATE.indoors && s.tick < pool.until[i]) {
    practise(s, i, pool.task[i]);
    if (pool.task[i] === JOB.scholar) s.effects.sound('quill', pool.x[i], pool.y[i]);
    return;
  }
  pool.state[i] = STATE.work;
  switch (pool.step[i]) {
    case STEP.labor:
      labor(s, i, city);
      break;
    case STEP.haul:
      haul(s, i, city);
      break;
    default:
      if (s.tick < pool.barrenUntil[i]) return loiter(s, i, city.x, city.y, false);
  }
  // One thing done, the next begins: no standing around in between.
  if (pool.step[i] === STEP.none) next(s, i, city);
}

/** One stroke, or none under a curse or if somebody is slow or new to the trade; good tools, a blessing, quick or practised hands now and then make it two. */
function labor(s: Sim, i: number, city: City): void {
  const { pool } = s.animals;
  const { rng } = s;
  const task = pool.task[i];
  const toil = FATE.toil[s.auras.at(s.world, pool.x[i], pool.y[i])] * zestOf(s.kingdoms.get(city.realm), 'toil') * (1 + pool.toil[i] + paceOf(s, i, task));
  practise(s, i, task);
  if (toil < 1 && rng.float() > toil) return;
  BY_JOB[task]?.labor(s, i, city);
  if (pool.strokes[i] === 0 || pool.step[i] !== STEP.labor || pool.state[i] === STATE.indoors) return;
  const more = (SWINGS[task] === 1 ? craftOf(city) : 0) + (HANDS[task] === 1 ? Math.max(0, toil - 1) : 0);
  if (more > 0 && rng.float() < more) BY_JOB[task]?.labor(s, i, city);
}

function next(s: Sim, i: number, city: City): void {
  const { pool } = s.animals;
  if (pool.load[i] > 0 && pool.load[i] >= BAGS[pool.task[i]] * 0.8) return carryHome(s, i);
  if (pool.load[i] === 0 && FINDS[pool.job[i]] === 1 && seek(s, i, city)) return start(s, i, city, JOB.gatherer);
  for (let job = pool.job[i]; job !== JOB.none; job = SPARE[job]) {
    // Something else in the basket goes home first.
    if (pool.load[i] > 0 && job !== pool.task[i]) break;
    if (!BY_JOB[job]?.begin(s, i, city)) continue;
    return start(s, i, city, job);
  }
  if (pool.load[i] > 0) return carryHome(s, i);
  pool.barrenUntil[i] = s.tick + REST;
}

function start(s: Sim, i: number, city: City, job: number): void {
  const { pool } = s.animals;
  pool.task[i] = job;
  pool.step[i] = STEP.labor;
  pool.strokes[i] = 0;
  pool.tries[i] = 0;
  stay(s, i);
  BY_JOB[job]?.labor(s, i, city);
}

function carryHome(s: Sim, i: number): void {
  const { pool } = s.animals;
  pool.step[i] = STEP.haul;
  pool.tries[i] = 0;
  stay(s, i);
}

/** To the nearest store, or to the fire if there is none yet. */
function haul(s: Sim, i: number, city: City): void {
  const { pool } = s.animals;
  const to = storageFor(city, pool.carry[i], pool.x[i], pool.y[i]);
  const x = to ? doorX(s.world, to) : city.x;
  const y = to ? doorY(s.world, to) : city.y;
  const way = walkTo(s, i, x, y, to ? 0.7 : 1.4);
  if (way === WAY.going) return;
  if (way === WAY.there) {
    store(city, pool.carry[i], pool.load[i]);
    // Whoever brings home a deer also brings its skin.
    if (pool.task[i] === JOB.hunter && pool.carry[i] === GOOD.meat) store(city, GOOD.hides, pool.load[i] * CRAFT.hides);
    earn(s, i, city, pool.carry[i], pool.load[i]);
    s.effects.sound('stow', x, y, 0.8, WEIGHT[pool.carry[i]]);
  }
  pool.load[i] = 0;
  pool.step[i] = STEP.none;
}

/** Forgets the work in hand, whatever it was. */
export function dropWork(s: Sim, i: number): void {
  const { pool } = s.animals;
  pool.step[i] = STEP.none;
  pool.load[i] = 0;
  pool.work[i] = 0;
  pool.job[i] = JOB.none;
}

/** How much a person wants to work: more so with full hands, and by nature. */
export const zeal = (s: Sim, i: number): number => TOGETHER.work + (s.animals.pool.load[i] > 0 ? TOGETHER.carrying : 0) + s.animals.pool.toil[i] * PERSON.zeal + (ZEAL_BY_AIM[s.folk.get(s.animals.pool.who[i])?.aim ?? 0]);
