import { JOB, JOBS, type JobKey } from './civ';
import { RACES } from './races';
import { TICKS_PER_YEAR } from './time';
import type { GiftKey } from './persons';

/** What practice makes of people. All of it counts from `usual`, what a common hand can do: a land of beginners is slower than before, a land of masters faster. */
export const SKILL = {
  /** Years spent working until two thirds of a trade are learned; people work for a good half of their days. */
  years: { human: 4, elf: 6, dwarf: 4.6, orc: 3.6 },
  usual: 0.3,
  /** Pace of work, weight of blows, aim, price of a load, and loyalty, for everything there is to know. */
  work: 0.55,
  might: 0.3,
  aim: 0.35,
  haggle: 0.5,
  statecraft: 14,
  /** Where a common ruler stands: nobody learns to rule before they do. */
  crown: 0.3,
  /** How much faster somebody learns whose trade has a master in town. */
  taught: 0.5,
  /** One real blow teaches as much as so many strokes in training. */
  blow: 8,
  /** What those who were grown when the world began, or come from afar, know already: at most this much in one trade, and this share of it in a second. */
  past: 0.6,
  aside: 0.4,
  /** Choosing a trade: points for knowing everything about it, for a gift that helps, and for each place it stands before others in line. */
  known: 1,
  bent: 0.6,
  line: 0.05,
  /** Somebody who knows this much more about a trade that needs hands leaves the berries to others. */
  calls: 0.35,
} as const;

/** How far somebody has come. Order is part of the save format: only append. */
export const GRADES = [
  { key: 'novice', from: 0 },
  { key: 'apprentice', from: 0.15 },
  { key: 'trained', from: 0.35 },
  { key: 'skilled', from: 0.6 },
  { key: 'master', from: 0.85 },
] as const;
export type GradeKey = (typeof GRADES)[number]['key'];
export const MASTER = GRADES[4].from;

/** Share of what is still unknown that is learned with one stroke, by race. Everybody thinks, and strikes, every ten ticks. */
export const PACE_OF_LEARNING = RACES.map(({ key }) => 10 / TICKS_PER_YEAR / SKILL.years[key]);

/** What somebody has to be good at by nature to like a trade. */
const LIKES: Partial<Record<JobKey, Partial<Record<GiftKey, number>>>> = {
  soldier: { force: 1, heart: 1 },
  hunter: { heart: 0.4, force: 0.3 },
  scholar: { wits: 1 },
  priest: { social: 0.6, wits: 0.3 },
  trader: { social: 0.5, wits: 0.4 },
  smith: { force: 0.4, toil: 0.4 },
  miner: { force: 0.6 },
  builder: { force: 0.4, toil: 0.3 },
  woodcutter: { force: 0.4 },
  farmer: { toil: 0.4 },
  groom: { toil: 0.2 },
  official: { wits: 0.3 },
};
export const BENT: ReadonlyArray<ReadonlyArray<readonly [GiftKey, number]>> = JOBS.map((job) => Object.entries(LIKES[job] ?? {}) as Array<[GiftKey, number]>);

/** Trades that can be learned before the world begins. */
export const LEARNED = [JOB.gatherer, JOB.farmer, JOB.woodcutter, JOB.builder, JOB.hunter, JOB.fisher, JOB.miner, JOB.smith, JOB.trader, JOB.scholar, JOB.soldier] as const;
