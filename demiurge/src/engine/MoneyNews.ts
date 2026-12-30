import type { Game } from './Game';
import type { Sim } from './Sim';
import { t } from './strings';

/** News of money: first coins, and towns that cannot pay. */
export function reportMoney(g: Game, sim: Sim): void {
  const quiet = (): boolean => g.forward.active || g.sim !== sim;
  sim.events.on('realm.coined', ({ data, x = 0, y = 0 }) => {
    if (quiet()) return;
    const words = { name: String(data?.name), coin: String(data?.coin) };
    sim.effects.sound('coin', x, y);
    g.toasts.push({ key: 'realm.coined', icon: 'crown', tone: 'success', light: true, text: () => t('toast.realm.coined', words) });
  });
  sim.events.on('state.broke', ({ data, x, y }) => {
    if (quiet()) return;
    const name = String(data?.name ?? '');
    g.toasts.push({ key: `broke ${name}`, icon: 'crown', tone: 'danger', light: true, text: () => t('toast.state.broke', { name }), action: x === undefined || y === undefined ? undefined : { x, y } });
  });
  sim.events.on('city.defaulted', ({ data }) => {
    if (quiet()) return;
    const words = { name: String(data?.name) };
    g.toasts.push({ key: 'city.defaulted', icon: 'house', tone: 'warning', light: true, text: () => t('toast.city.defaulted', words) });
  });
}
