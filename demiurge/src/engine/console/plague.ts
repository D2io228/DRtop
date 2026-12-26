import { DEAD_WALK, ORIGIN_OF_PLAGUE } from '../config';
import type { Game } from '../Game';
import type { City } from '../../civ/City';
import { infect } from '../../plague/Contagion';
import { openGraves } from '../../powers/plague';
import { t } from '../strings';

/** The largest city, or null with a word of regret. */
function largest(g: Game): City | null {
  const list = g.sim?.cities.list ?? [];
  const best = list.reduce<City | null>((most, c) => (c.members.length > (most?.members.length ?? 0) ? c : most), null);
  if (!best) g.console.print(t(g.sim ? 'console.plague.none' : 'cmd.noWorld'), 'error');
  return best;
}

export function plague(g: Game, args: string[]): boolean {
  if (args.length > 0) return false;
  const c = largest(g);
  const { sim } = g;
  if (!c || !sim) return true;
  const well = c.members.filter((i) => sim.animals.pool.ill[i] === 0);
  const [first] = well;
  if (first === undefined) return true;
  const sickness = sim.plagues.begin(sim, 'fever', c.x, c.y, c, 'god', first);
  for (const i of well.slice(1, ORIGIN_OF_PLAGUE.first)) infect(sim, i, sickness, sickness.patient);
  g.console.print(t('console.plague.done', { name: sickness.name, town: c.name }), 'info');
  g.publishSoon();
  return true;
}

export function undead(g: Game, args: string[]): boolean {
  if (args.length > 0) return false;
  const c = largest(g);
  const { sim } = g;
  if (!c || !sim) return true;
  const { least, radius } = DEAD_WALK.power;
  const n = openGraves(sim, c.x + sim.rng.range(-1, 1) * 26, c.y + 26, radius * 4, least * 3);
  g.console.print(t('console.undead.done', { n, town: c.name }), 'info');
  g.publishSoon();
  return true;
}
