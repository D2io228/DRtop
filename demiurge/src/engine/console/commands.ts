import { seasonOf, yearOf } from '../Calendar';
import { CIV_TEST, ECO_TEST, HIST_TEST, SPECIES, TICKS_PER_YEAR, WAR_TEST, FORCE_TEST, YEAR_TEST, yearsToTicks } from '../config';
import { YearsJob } from '../FastForward';
import type { Game } from '../Game';
import { Loop } from '../Loop';
import type { Sim } from '../Sim';
import { t, type StrKey } from '../strings';
import { describeWorld } from '../WorldFlow';
import { daytime } from './daytime';
import { plague, undead } from './plague';
import { civTest, ecoTest, histTest, warTest, forceTest, yearTest } from './series';
import { build, era, raid } from './settle';
import { weather } from './weather';
import { events, kill, spawn } from './wildlife';

export interface ConsoleCommand {
  name: string;
  /** Arguments as shown by `help`; empty when there are none. */
  usage: string;
  descKey: StrKey;
  /** Returns false when the arguments make no sense. */
  run(g: Game, args: string[]): boolean;
}

const COMMANDS: readonly ConsoleCommand[] = [
  { name: 'help', usage: '', descKey: 'cmd.help.desc', run: help },
  { name: 'seed', usage: '[number or word]', descKey: 'cmd.seed.desc', run: seed },
  { name: 'stats', usage: '', descKey: 'cmd.stats.desc', run: stats },
  { name: 'ff', usage: '<years>', descKey: 'cmd.ff.desc', run: fastForward },
  { name: 'ecotest', usage: `[seeds=${ECO_TEST.seeds}] [years=${ECO_TEST.years}]`, descKey: 'cmd.ecotest.desc', run: ecoTest },
  { name: 'civtest', usage: `[seeds=${CIV_TEST.seeds}] [years=${CIV_TEST.years}] [race]`, descKey: 'cmd.civtest.desc', run: civTest },
  { name: 'wartest', usage: `[seeds=${WAR_TEST.seeds}] [years=${WAR_TEST.years}] [sea]`, descKey: 'cmd.wartest.desc', run: warTest },
  { name: 'histtest', usage: `[seeds=${HIST_TEST.seeds}] [years=${HIST_TEST.years}]`, descKey: 'cmd.histtest.desc', run: histTest },
  { name: 'yeartest', usage: `[seeds=${YEAR_TEST.seeds}] [years=${YEAR_TEST.years}]`, descKey: 'cmd.yeartest.desc', run: yearTest },
  { name: 'forcetest', usage: `[seeds=${FORCE_TEST.seeds}] [years=${FORCE_TEST.years}]`, descKey: 'cmd.forcetest.desc', run: forceTest },
  { name: 'spawn', usage: '<species> <n>', descKey: 'cmd.spawn.desc', run: spawn },
  { name: 'kill', usage: '<species>', descKey: 'cmd.kill.desc', run: kill },
  { name: 'build', usage: '<race> <building> [look 1-3]', descKey: 'cmd.build.desc', run: build },
  { name: 'era', usage: '<1-9>', descKey: 'cmd.era.desc', run: era },
  { name: 'raid', usage: '', descKey: 'cmd.raid.desc', run: raid },
  { name: 'plague', usage: '', descKey: 'console.plague.help', run: plague },
  { name: 'undead', usage: '', descKey: 'console.undead.help', run: undead },
  { name: 'daytime', usage: '<0..24|run>', descKey: 'cmd.daytime.desc', run: daytime },
  { name: 'weather', usage: '<rain | storm | snow | clear>', descKey: 'cmd.weather.desc', run: weather },
  { name: 'events', usage: '[n]', descKey: 'cmd.events.desc', run: events },
  { name: 'gallery', usage: '', descKey: 'cmd.gallery.desc', run: gallery },
  { name: 'crashtest', usage: '[system | layer | panel]', descKey: 'cmd.crashtest.desc', run: crash },
  { name: 'clear', usage: '', descKey: 'cmd.clear.desc', run: clear },
];

export function runCommand(g: Game, line: string): void {
  const text = line.trim();
  if (text === '') return;
  const [name, ...args] = text.split(/\s+/);
  g.console.remember(text);
  g.console.print(text, 'input');
  const command = COMMANDS.find((c) => c.name === name.toLowerCase());
  if (!command) g.console.print(t('console.unknown', { name }), 'error');
  else if (!command.run(g, args)) {
    g.console.print(t('console.usage', { usage: `${command.name} ${command.usage}` }), 'error');
  }
}

/** Longest common completion of a partly typed command name. */
export function completeCommand(prefix: string): string {
  const names = COMMANDS.map((c) => c.name).filter((n) => n.startsWith(prefix.toLowerCase()));
  if (names.length === 0 || prefix === '') return prefix;
  let common = names[0];
  for (const name of names) while (!name.startsWith(common)) common = common.slice(0, -1);
  return common;
}

function help(g: Game): boolean {
  const heads = COMMANDS.map((c) => `${c.name} ${c.usage}`.trim());
  const width = Math.max(...heads.map((h) => h.length)) + 2;
  COMMANDS.forEach((c, i) => g.console.print(heads[i].padEnd(width) + t(c.descKey)));
  return true;
}

function seed(g: Game, args: string[]): boolean {
  if (args.length > 0) return g.cmd.beginWorld(args.join(' '));
  g.console.print(t('cmd.seed.current', { seed: g.seed.label, value: g.seed.value }));
  return true;
}

function stats(g: Game): boolean {
  const { loop, perf, console: log } = g;
  const speed = loop.speed;
  log.print(
    t('cmd.stats.world', {
      seed: g.seed.label,
      year: yearOf(g.tick()),
      season: t(`season.${seasonOf(g.tick())}`),
      tick: g.tick(),
    }),
  );
  if (g.sim) {
    for (const line of describeWorld(g.sim.kit)) log.print(line);
    log.print(nature(g.sim));
    log.print(wildlife(g.sim));
  }
  log.print(
    t('cmd.stats.loop', {
      fps: perf.fps().toFixed(0),
      low: perf.fpsLow().toFixed(0),
      sim: perf.simMs().toFixed(2),
      render: perf.renderMs().toFixed(2),
    }),
  );
  log.print(
    t('cmd.stats.speed', {
      state: loop.paused
        ? t('cmd.stats.paused', { speed })
        : t('cmd.stats.running', { speed, effective: loop.effectiveSpeed.toFixed(1) }),
      ticks: perf.ticksPerFrame().toFixed(2),
    }),
  );
  log.print(
    t('cmd.stats.engines', {
      engines: g.aliveCount(),
      loops: Loop.alive,
      events: g.sim?.events.history.length ?? 0,
    }),
  );
  for (const unit of g.units()) {
    log.print(
      t('cmd.stats.unit', {
        kind: t(`cmd.stats.kind.${unit.kind}`),
        id: unit.id.padEnd(16),
        ms: unit.averageMs.toFixed(3),
        state: t(unit.suspended ? 'cmd.stats.unit.suspended' : 'cmd.stats.unit.ok'),
      }),
      unit.suspended ? 'error' : 'output',
    );
  }
  return true;
}

function nature({ world, fire, storms }: Sim): string {
  return t('cmd.stats.nature', { trees: world.treeCount, burning: fire.tiles.length, burnt: fire.burnt, strikes: storms.strikes });
}

function wildlife({ ecology }: Sim): string {
  const list = SPECIES.map(({ key }, k) => `${ecology.counts[k]} ${t(`species.${key}.many`).toLowerCase()}`).join(' · ');
  return t('cmd.stats.wildlife', { total: ecology.total, list });
}

const MAX_YEARS = 5000;

function fastForward(g: Game, args: string[]): boolean {
  const years = Number(args[0]);
  if (args.length !== 1 || !(years > 0 && years <= MAX_YEARS)) return false;
  const { sim, console: log } = g;
  if (!sim) {
    log.print(t('cmd.noWorld'), 'error');
    return true;
  }
  const ticks = yearsToTicks(years);
  const last = yearOf(sim.tick + ticks);
  const note = (): string => t('cmd.ff.note', { year: yearOf(sim.tick), last });
  g.forward.run(
    new YearsJob(sim, ticks, note, (done, ms, cancelled) => {
      if (cancelled) log.print(t('cmd.ff.cancelled', { years: (done / TICKS_PER_YEAR).toFixed(1) }), 'info');
      log.print(t('cmd.ff.done', { years: Number((done / TICKS_PER_YEAR).toFixed(1)), seconds: (ms / 1000).toFixed(1), tick: (ms / Math.max(1, done)).toFixed(2) }), 'info');
      log.print(nature(sim));
      log.print(wildlife(sim));
      g.publishSoon();
    }),
  );
  return true;
}

function crash(g: Game, args: string[]): boolean {
  switch (args[0] ?? 'system') {
    case 'system':
      g.crashTest.armSystem(g);
      g.console.print(t(g.loop.paused ? 'cmd.crashtest.paused' : 'cmd.crashtest.system'), 'info');
      return true;
    case 'layer':
      g.crashTest.armLayer(g);
      g.console.print(t('cmd.crashtest.layer'), 'info');
      return true;
    case 'panel':
      g.store.patch('shell', { crashPanel: true });
      g.console.print(t('cmd.crashtest.panel'), 'info');
      return true;
    default:
      return false;
  }
}

function gallery(g: Game): boolean {
  g.cmd.toggleGallery();
  return true;
}

function clear(g: Game): boolean {
  g.console.clear();
  g.diagnostics.clear();
  return true;
}
