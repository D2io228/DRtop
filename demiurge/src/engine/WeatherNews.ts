import type { Game } from './Game';
import type { Sim } from './Sim';
import { t } from './strings';

/** News of the weather: only what a storm has done, and the first snow. */
export function reportWeather(g: Game, sim: Sim): void {
  const quiet = (): boolean => g.forward.active || g.sim !== sim;

  sim.events.on('storm.hit', ({ data, x = 0, y = 0 }) => {
    if (quiet()) return;
    const name = String(data?.name);
    const burns = data?.burns === 1;
    g.stage.fx.labels.add(t('label.storm.hit'), x, y - 2, 'gold');
    g.toasts.push({ key: `storm ${name}`, icon: 'lightning', tone: burns ? 'warning' : 'info', light: !burns, text: () => t(burns ? 'toast.storm.burns' : 'toast.storm.hit', { name }), action: { x, y } });
  });
  sim.events.on('snow.first', ({ data, x = 0, y = 0 }) => {
    if (quiet()) return;
    const name = String(data?.name);
    g.toasts.push({ key: 'snow.first', icon: 'winter', tone: 'info', light: true, text: () => t('toast.snow.first', { name }), action: { x, y } });
  });
}
