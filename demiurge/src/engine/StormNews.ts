import { tollOf } from '../inspect/tales';
import type { Game } from './Game';
import type { Sim } from './Sim';
import { t } from './strings';

/** News of great storms: where one gathers, whom it reaches, and what it took. */
export function reportStorms(g: Game, sim: Sim): void {
  const quiet = (): boolean => g.forward.active || g.sim !== sim;
  const { labels } = g.stage.fx;

  sim.events.on('tempest.began', ({ data, x = 0, y = 0 }) => {
    if (quiet()) return;
    const storm = String(data?.storm);
    labels.add(t('label.tempest', { storm }), x, y - 2, 'bone');
    g.toasts.push({ key: `tempest ${storm}`, icon: 'tempest', tone: 'warning', text: () => t('toast.tempest.began', { storm }), action: { x, y } });
  });
  sim.events.on('tempest.landed', ({ data, x = 0, y = 0 }) => {
    if (quiet()) return;
    const [storm, name] = [String(data?.storm), String(data?.name)];
    labels.add(t('label.tempest.landed', { storm }), x, y - 3, 'bone');
    g.toasts.push({ key: `landed ${storm} ${name}`, icon: 'tempest', tone: 'danger', light: true, text: () => t('toast.tempest.landed', { storm, name }), action: { x, y } });
  });
  sim.events.on('tempest.over', ({ data, x = 0, y = 0 }) => {
    if (quiet() || !data || Number(data.houses) + Number(data.people) + Number(data.boats) === 0) return;
    const { storm, name } = data;
    g.toasts.push({ key: `over ${storm}`, icon: 'tempest', tone: 'danger', text: () => t(name === '' ? 'toast.tempest.over' : 'toast.tempest.over.at', { storm, name, toll: tollOf(data) }), action: { x, y } });
  });
}
