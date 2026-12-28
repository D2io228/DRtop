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
  sim.events.on('wave.rose', ({ data, x = 0, y = 0 }) => {
    if (quiet()) return;
    labels.add(t('label.wave'), x, y - 2, 'shallow');
    const cause = data?.cause;
    if (cause !== 'quake' && cause !== 'star' && cause !== 'slide') return;
    g.toasts.push({ key: `wave ${sim.tick}`, icon: 'greatWave', tone: 'warning', text: () => t(`toast.wave.${cause}`), action: { x, y } });
  });
  sim.events.on('water.watch', ({ data, x = 0, y = 0 }) => {
    if (quiet() || !data) return;
    const { name, year } = data;
    labels.add(t('label.watch', { name }), x, y - 3, 'bone');
    g.toasts.push({ key: `watch ${name}`, icon: 'river', tone: 'warning', light: true, text: () => t('toast.watch', { name, year }), action: { x, y } });
  });
  sim.events.on('dike.closed', ({ data, x = 0, y = 0 }) => {
    if (quiet() || !data) return;
    const { name } = data;
    g.toasts.push({ key: `dike ${name}`, icon: 'river', tone: 'success', light: true, text: () => t('toast.dike', { name }), action: { x, y } });
  });
  sim.events.on('wave.over', ({ data, x = 0, y = 0 }) => {
    if (quiet() || !data || Number(data.houses) + Number(data.people) + Number(data.boats) === 0) return;
    const { name } = data;
    g.toasts.push({ key: `waveover ${sim.tick}`, icon: 'greatWave', tone: 'danger', text: () => t(name === '' ? 'toast.wave.over' : 'toast.wave.over.at', { name, toll: tollOf(data) }), action: { x, y } });
  });
  sim.events.on('tempest.over', ({ data, x = 0, y = 0 }) => {
    if (quiet() || !data || Number(data.houses) + Number(data.people) + Number(data.boats) === 0) return;
    const { storm, name } = data;
    g.toasts.push({ key: `over ${storm}`, icon: 'tempest', tone: 'danger', text: () => t(name === '' ? 'toast.tempest.over' : 'toast.tempest.over.at', { storm, name, toll: tollOf(data) }), action: { x, y } });
  });
}
