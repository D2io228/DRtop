import { RACES } from './config';
import { boatName } from '../inspect/boat';
import type { Game } from './Game';
import type { Sim } from './Sim';
import { t } from './strings';

const peopleOf = (race: unknown): string => t(`species.${RACES[Number(race)].key}.many`);

/** News from the sea: a people that builds its first boat, and boats that do not come back. */
export function reportSeas(g: Game, sim: Sim): void {
  const quiet = (): boolean => g.forward.active || g.sim !== sim;
  const { labels } = g.stage.fx;

  sim.events.on('sea.taken', ({ data, x = 0, y = 0 }) => {
    if (quiet()) return;
    const words = { name: String(data?.name), people: peopleOf(data?.race).toLowerCase() };
    labels.add(t('label.sea.taken'), x, y - 2, 'gold');
    g.toasts.push({ key: `sea ${words.people}`, icon: 'boat', tone: 'success', light: data?.first !== 1, text: () => t(data?.first === 1 ? 'toast.sea.first' : 'toast.sea.taken', words), action: { x, y } });
  });
  sim.events.on('boat.lost', ({ data, x = 0, y = 0 }) => {
    if (quiet() || data?.name === '') return;
    const words = { boat: boatName(Number(data?.race), Number(data?.boat)), name: String(data?.name) };
    labels.add(t('label.boat.lost'), x, y - 1, 'foam');
    g.toasts.push({ key: 'boat.lost', icon: 'boat', tone: 'warning', light: true, text: (n) => t(n === 1 ? 'toast.boat.lost' : n === 2 ? 'toast.boat.lostToo' : 'toast.boats.lost', { ...words, n: n - 1 }), action: { x, y } });
  });
  sim.events.on('dock.lost', ({ data, x = 0, y = 0 }) => {
    if (quiet()) return;
    const name = String(data?.name);
    labels.add(t('label.dock.lost'), x, y - 1, 'foam');
    g.toasts.push({ key: 'dock.lost', icon: 'boat', tone: 'warning', light: true, text: (n) => t(n === 1 ? 'toast.dock.lost' : 'toast.docks.lost', { name, n: n - 1 }), action: { x, y } });
  });
}
