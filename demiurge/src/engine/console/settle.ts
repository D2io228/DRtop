import { STAND } from '../../world/Building';
import { BUILDINGS, RACES } from '../config';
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
