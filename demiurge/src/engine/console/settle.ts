import { STAND } from '../../world/Building';
import { enter } from '../../civ/Knowledge';
import { BUILDINGS, ERAS, RACES } from '../config';
import type { Game } from '../Game';
import { t } from '../strings';

const REACH = 14;

/** Finds the nearest place around the middle of the view where a building fits. */
export function build(g: Game, args: string[]): boolean {
  const race = RACES.findIndex(({ key }) => key === args[0]?.toLowerCase());
  const type = BUILDINGS.findIndex(({ key }) => key === args[1]?.toLowerCase());
  const look = args.length > 2 ? Number(args[2]) - 1 : 0;
  if (race < 0 || type < 0 || args.length > 3 || !(look === 0 || look === 1 || look === 2)) return false;
  const { sim, console: log } = g;
  if (!sim) {
    log.print(t('cmd.noWorld'), 'error');
    return true;
  }
  const cx = Math.floor(g.stage.camera.x);
  const cy = Math.floor(g.stage.camera.y);
  let best: [number, number] | null = null;
  let bestD = Infinity;
  for (let y = cy - REACH; y <= cy + REACH; y++) {
    for (let x = cx - REACH; x <= cx + REACH; x++) {
      const d = (x - cx) ** 2 + (y - cy) ** 2;
      if (d >= bestD || !sim.buildings.fits(sim.world, type, x, y)) continue;
      best = [x, y];
      bestD = d;
    }
  }
  if (!best) {
    log.print(t('cmd.build.nowhere'), 'error');
    return true;
  }
  const b = sim.buildings.begin(sim, { type, race, look, color: 0, x: best[0], y: best[1], city: 0 });
  if (b.stand === STAND.site) sim.buildings.finish(sim, b);
  log.print(t('cmd.build.done', { race: t(`adjective.${RACES[race].key}`), building: t(`building.${BUILDINGS[type].key}`).toLowerCase() }), 'info');
  g.publishSoon();
  return true;
}

/** Teaches every kingdom at once what it takes centuries to find out. */
export function era(g: Game, args: string[]): boolean {
  const to = Number(args[0]) - 1;
  if (args.length !== 1 || !Number.isInteger(to) || to < 0 || to >= ERAS.length) return false;
  const { sim, console: log } = g;
  const list = sim?.kingdoms.list ?? [];
  let n = 0;
  for (const k of list) {
    if (!sim || k.era >= to) continue;
    enter(sim, k, to);
    n++;
  }
  log.print(list.length === 0 ? t('cmd.era.none') : t('cmd.era.done', { n, era: t(`era.${ERAS[to].key}`) }), list.length === 0 ? 'error' : 'info');
  g.publishSoon();
  return true;
}
