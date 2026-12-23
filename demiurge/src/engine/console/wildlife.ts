import { yearOf } from '../Calendar';
import { DEFS } from '../../sim/Kinds';
import { ECO_TEST, WORLD_SIZES } from '../config';
import { describeResult, EcoTest } from '../EcoTest';
import type { Game } from '../Game';
import { t, type StrKey } from '../strings';

const MAX_SPAWN = 500;
const MAX_EVENTS = 200;

/** Accepts the key, the name and the plural. */
function speciesOf(word: string | undefined): number {
  const wanted = word?.toLowerCase();
  return DEFS.findIndex(({ key }) =>
    [key, t(`species.${key}`).toLowerCase(), t(`species.${key}.many`).toLowerCase()].includes(wanted ?? ''),
  );
}

export function spawn(g: Game, args: string[]): boolean {
  const species = speciesOf(args[0]);
  const wanted = args.length > 1 ? Number(args[1]) : 1;
  if (species < 0 || args.length > 2 || !Number.isInteger(wanted) || wanted < 1 || wanted > MAX_SPAWN) return false;
  const { sim, console: log } = g;
  const { camera } = g.stage;
  if (!sim) {
    log.print(t('cmd.noWorld'), 'error');
    return true;
  }
  const { group } = DEFS[species];
  const reach = Math.max(3, Math.sqrt(wanted) * 1.5);
  let placed = 0;
  let pack = 0;
  let size = 0;
  for (let n = 0; n < wanted; n++) {
    if (size === 0) {
      size = sim.rng.int(group[0], group[1]);
      pack = size > 1 ? sim.animals.groups.create() : 0;
    }
    const spot = sim.animals.place(sim, species, camera.x, camera.y, reach);
    if (!spot) continue;
    if (sim.animals.spawn(sim, species, spot.x, spot.y, pack) >= 0) placed++;
    size--;
  }
  const key: StrKey = placed === 0 ? 'cmd.spawn.nowhere' : 'cmd.spawn.done';
  log.print(t(key, { n: placed, species: t(`species.${DEFS[species].key}.many`) }), placed === 0 ? 'error' : 'info');
  g.publishSoon();
  return true;
}

export function kill(g: Game, args: string[]): boolean {
  const species = speciesOf(args[0]);
  if (species < 0 || args.length !== 1) return false;
  const { sim, console: log } = g;
  if (!sim) {
    log.print(t('cmd.noWorld'), 'error');
    return true;
  }
  const n = sim.animals.eraseAll(sim, species);
  log.print(t('cmd.kill.done', { n, species: t(`species.${DEFS[species].key}.many`) }), 'info');
  g.publishSoon();
  return true;
}

export function events(g: Game, args: string[]): boolean {
  const wanted = args.length > 0 ? Number(args[0]) : 10;
  if (!Number.isInteger(wanted) || wanted < 1 || wanted > MAX_EVENTS) return false;
  const past = g.sim?.events.history.slice(-wanted) ?? [];
  if (past.length === 0) g.console.print(t('cmd.events.none'));
  for (const { type, tick, x, y, data } of past) {
    const place = x === undefined || y === undefined ? '' : ` · ${Math.round(x)}, ${Math.round(y)}`;
    const facts = data ? ` · ${Object.entries(data).map(([key, value]) => `${key} ${value}`).join(', ')}` : '';
    g.console.print(t('cmd.events.line', { year: yearOf(tick), tick, type }) + place + facts);
  }
  return true;
}

export function ecoTest(g: Game, args: string[]): boolean {
  const count = args.length > 0 ? Number(args[0]) : ECO_TEST.seeds;
  const years = args.length > 1 ? Number(args[1]) : ECO_TEST.years;
  if (args.length > 2 || !Number.isInteger(count) || count < 1 || count > 20) return false;
  if (!Number.isInteger(years) || years < 1 || years > 1000) return false;
  const { console: log } = g;
  const seeds = Array.from({ length: count }, (_, n) => `${ECO_TEST.seedName} ${n + 1}`);
  log.print(t('cmd.ecotest.start', { n: count, years, size: WORLD_SIZES.L }), 'info');
  const test = new EcoTest(
    seeds,
    years,
    { onFault: g.hooks.onFault, onEventError: g.hooks.onEventError },
    (result) => describeResult(result).forEach((line) => log.print(line)),
    (ms, cancelled) => {
      const passed = test.results.filter((r) => r.verdict.pass).length;
      const facts = { passed, n: test.results.length, seconds: (ms / 1000).toFixed(0) };
      if (cancelled) log.print(t('cmd.ecotest.cancelled', facts), 'info');
      else log.print(t(passed === count ? 'cmd.ecotest.pass' : 'cmd.ecotest.fail', facts), passed === count ? 'info' : 'error');
    },
  );
  g.forward.run(test);
  return true;
}
