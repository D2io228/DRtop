import { CIV_TEST, ECO_TEST, FORCE_TEST, HIST_TEST, RACES, SEA_TEST, WAR_TEST, WORLD_SIZES, YEAR_TEST } from '../config';
import { CivTest, describeCiv, raceOf } from '../CivTest';
import { describeResult, EcoTest } from '../EcoTest';
import { describeForces, ForceTest } from '../ForceTest';
import type { Game } from '../Game';
import { describeHistory, HistTest } from '../HistTest';
import { t } from '../strings';
import { describeWar, WarTest } from '../WarTest';
import { testSeeds } from '../WorldTest';
import { describeYear, YearTest } from '../YearTest';

const MAX_SEEDS = 20;
const MAX_YEARS = 1000;

/** Number of worlds and years from the arguments, or null when they make no sense. */
function sizes(args: string[], usual: { seeds: number; years: number }): { count: number; years: number } | null {
  const count = args.length > 0 ? Number(args[0]) : usual.seeds;
  const years = args.length > 1 ? Number(args[1]) : usual.years;
  const good = Number.isInteger(count) && count >= 1 && count <= MAX_SEEDS && Number.isInteger(years) && years >= 1 && years <= MAX_YEARS;
  return good ? { count, years } : null;
}

/** Prints how a series went. */
function conclude(g: Game, test: 'ecotest' | 'civtest' | 'wartest' | 'histtest' | 'yeartest' | 'forcetest', results: ReadonlyArray<{ verdict: { pass: boolean } }>, ms: number, cancelled: boolean): void {
  const passed = results.filter((r) => r.verdict.pass).length;
  const good = passed === results.length;
  const word = cancelled ? 'cancelled' : good ? 'pass' : 'fail';
  g.console.print(t(`cmd.${test}.${word}`, { passed, n: results.length, seconds: (ms / 1000).toFixed(0) }), cancelled || good ? 'info' : 'error');
}

export function ecoTest(g: Game, args: string[]): boolean {
  const series = args.length > 2 ? null : sizes(args, ECO_TEST);
  if (!series) return false;
  const { count, years } = series;
  g.console.print(t('cmd.ecotest.start', { n: count, years, size: WORLD_SIZES.L }), 'info');
  const test: EcoTest = new EcoTest(
    testSeeds(count), years, g.hooks,
    (result) => describeResult(result).forEach((line) => g.console.print(line)),
    (ms, cancelled) => conclude(g, 'ecotest', test.results, ms, cancelled),
  );
  g.forward.run(test);
  return true;
}

export function civTest(g: Game, args: string[]): boolean {
  const series = args.length > 3 ? null : sizes(args, CIV_TEST);
  const race = args.length > 2 ? raceOf(args[2]) : 0;
  if (!series || race < 0) return false;
  const { count, years } = series;
  g.console.print(t('cmd.civtest.start', { n: count, years, size: WORLD_SIZES.L, race: t(`species.${RACES[race].key}.many`) }), 'info');
  const test: CivTest = new CivTest(
    testSeeds(count), years, race, g.hooks,
    (result) => describeCiv(result).forEach((line) => g.console.print(line)),
    (ms, cancelled) => conclude(g, 'civtest', test.results, ms, cancelled),
  );
  g.forward.run(test);
  return true;
}

/** `wartest [worlds] [years] [sea]`: on one land, or on both sides of a sea. */
export function warTest(g: Game, args: string[]): boolean {
  const sea = args.at(-1) === 'sea';
  const numbers = sea ? args.slice(0, -1) : args;
  const series = numbers.length > 2 ? null : sizes(numbers, sea ? SEA_TEST : WAR_TEST);
  if (!series) return false;
  const { count, years } = series;
  g.console.print(t(sea ? 'cmd.wartest.sea' : 'cmd.wartest.start', { n: count, years, size: WORLD_SIZES.L }), 'info');
  const test: WarTest = new WarTest(
    testSeeds(count), years, g.hooks,
    (result) => describeWar(result).forEach((line) => g.console.print(line)),
    (ms, cancelled) => conclude(g, 'wartest', test.results, ms, cancelled), sea,
  );
  g.forward.run(test);
  return true;
}

export function histTest(g: Game, args: string[]): boolean {
  const series = args.length > 2 ? null : sizes(args, HIST_TEST);
  if (!series) return false;
  const { count, years } = series;
  g.console.print(t('cmd.histtest.start', { n: count, years, size: WORLD_SIZES.L }), 'info');
  const test: HistTest = new HistTest(
    testSeeds(count), years, g.hooks,
    (result) => describeHistory(result).forEach((line) => g.console.print(line)),
    (ms, cancelled) => conclude(g, 'histtest', test.results, ms, cancelled),
  );
  g.forward.run(test);
  return true;
}

export function yearTest(g: Game, args: string[]): boolean {
  const series = args.length > 2 ? null : sizes(args, YEAR_TEST);
  if (!series) return false;
  const { count, years } = series;
  g.console.print(t('cmd.yeartest.start', { n: count, years, size: WORLD_SIZES.L }), 'info');
  const test: YearTest = new YearTest(
    testSeeds(count), years, g.hooks,
    (result) => describeYear(result).forEach((line) => g.console.print(line)),
    (ms, cancelled) => conclude(g, 'yeartest', test.results, ms, cancelled),
  );
  g.forward.run(test);
  return true;
}

export function forceTest(g: Game, args: string[]): boolean {
  const series = args.length > 2 ? null : sizes(args, FORCE_TEST);
  if (!series) return false;
  const { count, years } = series;
  g.console.print(t('cmd.forcetest.start', { n: count, years, size: WORLD_SIZES.L }), 'info');
  const test: ForceTest = new ForceTest(
    testSeeds(count), years, g.hooks,
    (result) => describeForces(result).forEach((line) => g.console.print(line)),
    (ms, cancelled) => conclude(g, 'forcetest', test.results, ms, cancelled),
  );
  g.forward.run(test);
  return true;
}
