import type { DangerKey } from './config';
import type { Game } from './Game';
import type { Sim } from './Sim';
import { t } from './strings';

/** News of peoples that become one, towns that are saved, and faiths that think again. */
export function reportCustoms(g: Game, sim: Sim): void {
  const { labels } = g.stage.fx;
  const quiet = (): boolean => g.forward.active || g.sim !== sim;
  sim.events.on('culture.mixed', ({ data, x = 0, y = 0 }) => {
    if (quiet()) return;
    const [name, from, other] = [String(data?.name), String(data?.from), String(data?.other)];
    labels.add(t('culture.name', { name }), x, y - 2, 'gold');
    g.toasts.push({ key: `culture ${name}`, icon: 'culture', tone: 'info', text: () => t('toast.culture.mixed', { name, from, other }), action: { x, y } });
  });
  sim.events.on('city.rescued', ({ data, x = 0, y = 0 }) => {
    if (quiet()) return;
    const [name, danger] = [String(data?.name), data?.danger as DangerKey];
    labels.add(t('label.rescued'), x, y - 2.4, 'gold');
    g.toasts.push({ key: `rescued ${name}`, icon: 'revelation', tone: 'success', text: () => t('toast.city.rescued', { name, danger: t(`danger.${danger}`) }), action: { x, y } });
  });
  sim.events.on('faith.reformed', ({ data, x = 0, y = 0 }) => {
    if (quiet()) return;
    const [name, prophet] = [String(data?.name), String(data?.prophet)];
    g.toasts.push({ key: `reform ${name}`, icon: 'revelation', tone: 'info', light: true, text: () => t('toast.faith.reformed', { name, prophet }), action: { x, y } });
  });
}
