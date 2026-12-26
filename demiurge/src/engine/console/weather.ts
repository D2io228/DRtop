import type { Game } from '../Game';
import { t } from '../strings';

/** Brings a front to the middle of the view, or makes all of them dissolve. */
export function weather(g: Game, args: string[]): boolean {
  const [what] = args;
  if (args.length !== 1 || (what !== 'rain' && what !== 'storm' && what !== 'snow' && what !== 'clear')) return false;
  const { sim } = g;
  if (!sim) {
    g.console.print(t('cmd.noWorld'), 'error');
    return true;
  }
  const { camera } = g.stage;
  if (what === 'clear') sim.weather.clear();
  else sim.weather.call(sim, what, camera.x, camera.y);
  g.console.print(t(`cmd.weather.${what}`), 'info');
  g.publishSoon();
  return true;
}
