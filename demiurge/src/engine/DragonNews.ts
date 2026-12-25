import type { Game } from './Game';
import type { Sim } from './Sim';
import { t } from './strings';

/** News of dragons: they come, they burn, they die. */
export function reportDragons(g: Game, sim: Sim): void {
  const quiet = (): boolean => g.forward.active || g.sim !== sim;
  const { labels } = g.stage.fx;

  sim.events.on('dragon.came', ({ data, x = 0, y = 0 }) => {
    if (quiet()) return;
    const name = String(data?.name);
    g.toasts.push({ key: `dragon ${name}`, icon: 'dragon', tone: 'danger', text: () => t('toast.dragon.came', { name }), action: { x, y } });
  });
  sim.events.on('dragon.raid', ({ data, x = 0, y = 0 }) => {
    if (quiet()) return;
    const [name, city] = [String(data?.name), String(data?.city)];
    g.toasts.push({ key: `dragon ${name}`, icon: 'dragon', tone: 'danger', text: () => t('toast.dragon.raid', { name, city }), action: { x, y } });
  });
  sim.events.on('dragon.left', ({ data, x = 0, y = 0 }) => {
    if (quiet()) return;
    const [name, city, people, houses] = [String(data?.name), String(data?.city), Number(data?.people), Number(data?.houses)];
    if (people + houses > 0) g.toasts.push({ key: `dragon ${name}`, icon: 'dragon', tone: 'warning', text: () => t('toast.dragon.left', { name, city, people, houses }), action: { x, y } });
  });
  sim.events.on('dragon.beaten', ({ data, x = 0, y = 0 }) => {
    if (quiet()) return;
    const [name, city] = [String(data?.name), String(data?.city)];
    labels.add(t('label.dragon.beaten'), x, y - 4, 'success');
    g.toasts.push({ key: `dragon ${name}`, icon: 'dragon', tone: 'success', text: () => t('toast.dragon.beaten', { name, city }), action: { x, y } });
  });
  sim.events.on('dragon.slain', ({ data, x = 0, y = 0 }) => {
    if (quiet()) return;
    const [name, slayer, realm] = [String(data?.name), String(data?.slayer), String(data?.realm)];
    labels.add(t('label.dragon.slain'), x, y - 3, 'gold');
    g.toasts.push({ key: `dragon ${name}`, icon: 'dragon', tone: 'success', text: () => (slayer !== '' && realm !== '' ? t('toast.dragon.slain.by', { name, slayer, realm }) : t('toast.dragon.slain', { name })), action: { x, y } });
  });
  sim.events.on('dragon.hoard', ({ data, x = 0, y = 0 }) => {
    if (quiet()) return;
    const [name, realm, gold] = [String(data?.name), String(data?.realm), Number(data?.gold)];
    g.toasts.push({ key: `hoard ${name}`, icon: 'hoard', tone: 'success', text: () => t('toast.dragon.hoard', { name, realm, gold }), action: { x, y } });
  });
}
