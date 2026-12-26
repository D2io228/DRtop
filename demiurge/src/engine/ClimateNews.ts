import type { Game } from './Game';
import type { Sim } from './Sim';
import { t } from './strings';

/** News of the climate: ice and heat, droughts, floods, and the people who had to leave because of them. */
export function reportClimate(g: Game, sim: Sim): void {
  const quiet = (): boolean => g.forward.active || g.sim !== sim;
  const { labels } = g.stage.fx;

  for (const type of ['climate.turned', 'climate.over'] as const) {
    sim.events.on(type, ({ data }) => {
      if (quiet()) return;
      const cause = data?.cause === 'iceAge' ? 'iceAge' : 'heatwave';
      const over = type === 'climate.over';
      const facts = { n: Math.abs(Number(data?.degrees)), years: Number(data?.years) };
      g.toasts.push({ key: 'climate', icon: cause, tone: over ? 'success' : 'danger', text: () => t(over ? `toast.${cause}.over` : `toast.${cause}`, facts) });
    });
  }
  sim.events.on('drought.began', ({ data, x = 0, y = 0 }) => {
    const name = String(data?.name);
    if (quiet() || name === '') return;
    labels.add(t('label.drought'), x, y - 2, 'desert');
    g.toasts.push({ key: 'drought', icon: 'heatwave', tone: 'warning', light: true, text: (n) => t(n === 1 ? 'toast.drought' : 'toast.droughts', { name, n: n - 1 }), action: { x, y } });
  });
  sim.events.on('river.flood', ({ data, x = 0, y = 0 }) => {
    if (quiet()) return;
    labels.add(t('label.flood'), x, y - 2, 'shallow');
    const name = String(data?.name);
    const houses = Number(data?.houses);
    if (name === '' || houses + Number(data?.fields) === 0) return;
    g.toasts.push({ key: `flood ${name}`, icon: 'river', tone: 'warning', light: houses === 0, text: () => t(houses === 0 ? 'toast.flood.fields' : houses === 1 ? 'toast.flood.house' : 'toast.flood.houses', { name, n: houses }), action: { x, y } });
  });
  sim.events.on('city.left', ({ data, x = 0, y = 0 }) => {
    if (quiet()) return;
    const [name, to] = [String(data?.name), String(data?.to)];
    labels.add(t('label.left'), x, y - 2, 'wool');
    g.toasts.push({ key: `left ${name}`, icon: 'house', tone: 'danger', text: () => t(to === '' ? 'toast.left' : 'toast.left.to', { name, to }), action: { x, y } });
  });
}
