import type { Game } from './Game';
import type { Sim } from './Sim';
import { t } from './strings';

/** News from the walls: sieges, breaches, and what becomes of cities. */
export function reportSieges(g: Game, sim: Sim): void {
  const quiet = (): boolean => g.forward.active || g.sim !== sim;
  const { labels } = g.stage.fx;

  sim.events.on('siege.begun', ({ data, x = 0, y = 0 }) => {
    if (quiet()) return;
    const [name, by] = [String(data?.name), String(data?.by)];
    labels.add(t('label.siege.begun'), x, y - 1.8, 'danger');
    g.toasts.push({ key: `siege ${data?.siege}`, icon: 'swords', tone: 'danger', text: () => t('toast.siege.begun', { name, by, people: Number(data?.people) }), action: { x, y } });
  });
  sim.events.on('siege.lifted', ({ data, x = 0, y = 0 }) => {
    if (quiet()) return;
    const [name, by] = [String(data?.name), String(data?.by)];
    labels.add(t('label.siege.lifted'), x, y - 1.8, 'success');
    g.toasts.push({ key: `siege ${data?.siege}`, icon: 'swords', tone: 'success', text: () => t('toast.siege.lifted', { name, by }), action: { x, y } });
  });
  sim.events.on('wall.breached', ({ data, x = 0, y = 0 }) => {
    if (quiet()) return;
    const [name, by] = [String(data?.name), String(data?.by)];
    labels.add(t('label.wall.breached'), x, y - 1.8, 'danger');
    g.toasts.push({ key: `siege ${data?.siege}`, icon: 'swords', tone: 'danger', text: () => t('toast.wall.breached', { name, by }), action: { x, y } });
  });
  for (const type of ['city.captured', 'city.razed', 'city.freed'] as const) {
    sim.events.on(type, ({ data, x = 0, y = 0 }) => {
      if (quiet()) return;
      const [name, by, from] = [String(data?.name), String(data?.by), String(data?.from)];
      const freed = type === 'city.freed';
      labels.add(t(`label.${type}`, { name }), x, y - 1.8, freed ? 'success' : 'danger');
      g.toasts.push({ key: `fate ${data?.city}`, icon: 'swords', tone: freed ? 'success' : 'danger', text: () => t(type === 'city.captured' && from !== name ? 'toast.city.captured.from' : `toast.${type}`, { name, by, from }), action: { x, y } });
    });
  }
  sim.events.on('refugees.fled', ({ data, x = 0, y = 0 }) => {
    if (!quiet()) labels.add(t('label.refugees', { n: Number(data?.people) }), x, y - 1, 'wool');
  });
}
