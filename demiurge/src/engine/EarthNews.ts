import type { EventData } from './EventBus';
import type { Game } from './Game';
import type { Sim } from './Sim';
import { t } from './strings';

/** What it has cost, as a sentence of its own. */
export function victims(d: EventData | undefined): string {
  const [dead, ruined] = [Number(d?.dead ?? 0), Number(d?.ruined ?? 0)];
  return t(dead + ruined === 0 ? 'toast.upheaval.nobody' : ruined === 0 ? 'toast.upheaval.dead' : dead === 0 ? 'toast.upheaval.ruined' : 'toast.upheaval.both', { dead, ruined });
}

/** News from below: the earth shakes, mountains spit fire, and islands come out of the sea. */
export function reportEarth(g: Game, sim: Sim): void {
  const quiet = (): boolean => g.forward.active || g.sim !== sim;
  const { labels } = g.stage.fx;

  sim.events.on('quake.struck', ({ data, x = 0, y = 0 }) => {
    if (quiet()) return;
    const [size, city, hit] = [String(data?.size), String(data?.city), Number(data?.hit)];
    const text = t(hit > 1 ? 'toast.quake.cities' : hit === 1 ? 'toast.quake.city' : 'toast.quake', { size, city, victims: victims(data) });
    g.toasts.push({ key: 'quake', icon: 'earthquake', tone: hit > 0 ? 'danger' : 'warning', light: hit === 0, text: () => text, action: { x, y } });
  });
  sim.events.on('volcano.born', ({ data, x = 0, y = 0 }) => {
    if (quiet()) return;
    const [name, island] = [String(data?.name), String(data?.island)];
    g.toasts.push({ key: `volcano ${name}`, icon: 'volcano', tone: 'danger', text: () => t(island === '' ? 'toast.volcano.born' : 'toast.volcano.island', { name, island }), action: { x, y } });
  });
  sim.events.on('volcano.stirs', ({ data, x = 0, y = 0 }) => {
    if (quiet()) return;
    const name = String(data?.name);
    labels.add(t('label.volcano.stirs', { name }), x, y - 4, 'bone');
    g.toasts.push({ key: `volcano ${name}`, icon: 'volcano', tone: 'warning', light: true, text: () => t('toast.volcano.stirs', { name }), action: { x, y } });
  });
  sim.events.on('volcano.woke', ({ data, x = 0, y = 0 }) => {
    if (quiet()) return;
    const [name, years] = [String(data?.name), Number(data?.years)];
    labels.add(t('label.volcano.wakes', { name }), x, y - 6, 'ember');
    const slept = years === 1 ? t('inspect.year') : t('inspect.years', { n: years });
    g.toasts.push({ key: `volcano ${name}`, icon: 'volcano', tone: 'danger', text: () => t(years < 1 ? 'toast.volcano.woke.soon' : 'toast.volcano.woke', { name, years: slept }), action: { x, y } });
  });
  sim.events.on('volcano.ended', ({ data, x = 0, y = 0 }) => {
    if (quiet()) return;
    const name = String(data?.name);
    const cost = Number(data?.dead) + Number(data?.ruined);
    g.toasts.push({ key: `volcano ${name}`, icon: 'volcano', tone: cost > 0 ? 'warning' : 'info', light: cost === 0, text: () => t('toast.volcano.ended', { name, victims: victims(data) }), action: { x, y } });
  });
  sim.events.on('island.formed', ({ data, x = 0, y = 0 }) => {
    if (!quiet()) labels.add(t('label.island', { name: String(data?.name) }), x, y + 4, 'shallow');
  });
}
