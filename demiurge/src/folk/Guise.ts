import { ARM, ERAS, FAME, GREY_FROM, JOB } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { metalOf } from '../civ/Supply';
import { bannerOf } from '../civ/Kingdoms';
import { suffers } from '../plague/Illness';
import type { Creatures } from '../sim/Creatures';
import { MATURITY } from '../sim/Kinds';
import { slotOf, type Person } from './Person';

/** Heroes carry gold, whatever the smiths of their city know. */
export const GOLDEN = ERAS.length;

/** What changes about the looks of somebody in the course of a life. The dead keep the last one. */
export interface Guise {
  /** 0 grown, 1 young, 2 grey. */
  readonly age: number;
  /** Color of their kingdom + 1, 0 = undyed cloth. */
  readonly banner: number;
  readonly job: number;
  /** Fights with a bow, whatever others of their people use. */
  readonly bow: boolean;
  readonly helmet: boolean;
  /** Age of the metal they carry, or `GOLDEN`. */
  readonly metal: number;
  readonly sick: boolean;
}

/** Everything a portrait is painted from. */
export interface Likeness extends Guise {
  /** Counted from 0. */
  readonly race: number;
  readonly female: boolean;
  /** Skin and hair. */
  readonly looks: number;
  readonly gone: boolean;
  /** Everybody has heard of them. */
  readonly legend: boolean;
}

/** Renown from which on somebody is a legend. */
const LEGEND = FAME[FAME.length - 1].from;

/** 0 grown, 1 young, 2 grey. */
export const stageOf = (pool: Creatures, i: number): number =>
  pool.age[i] < MATURITY[pool.species[i]] ? 1 : pool.age[i] > pool.life[i] * GREY_FROM ? 2 : 0;

/** The metal somebody carries. */
export function metalOn(s: Sim, i: number): number {
  const { hero, city } = s.animals.pool;
  if (hero[i] !== 0) return GOLDEN;
  const home = s.cities.get(city[i]);
  return home ? metalOf(home) : 0;
}

/** Those who only take up arms in need own no helmet, and a ruler wears a crown. */
export const wearsHelmet = (pool: Creatures, i: number, metal: number, age: number): boolean =>
  (pool.job[i] === JOB.soldier || metal === GOLDEN) && pool.job[i] !== JOB.ruler && (pool.arm[i] & ARM.levy) === 0 && age !== 1;

export const hasBow = (pool: Creatures, i: number): boolean => (pool.arm[i] & ARM.bow) !== 0;

export function guiseOf(s: Sim, i: number): Guise {
  const { pool } = s.animals;
  const [age, metal] = [stageOf(pool, i), metalOn(s, i)];
  return { age, banner: bannerOf(s, i), job: pool.job[i], bow: hasBow(pool, i), helmet: wearsHelmet(pool, i, metal, age), metal, sick: suffers(pool, i, s.tick) };
}

const PLAIN: Guise = { age: 0, banner: 0, job: JOB.none, bow: false, helmet: false, metal: 0, sick: false };

/** How somebody looks, or looked on their last day. */
export function likenessOf(s: Sim, p: Person): Likeness {
  const i = slotOf(s, p);
  return { ...(i >= 0 ? guiseOf(s, i) : (p.guise ?? PLAIN)), race: p.race, female: p.female, looks: p.looks, gone: p.died >= 0, legend: p.renown >= LEGEND };
}
