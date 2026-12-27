import { TRADE_ROUTE } from './config';
import { years } from '../inspect/tile';
import type { Game } from './Game';
import type { Sim } from './Sim';
import { t } from './strings';

/** News of trade: only what ties two realms together, or ends something old. All of a kind share one message. */
export function reportTrade(g: Game, sim: Sim): void {
  const quiet = (): boolean => g.forward.active || g.sim !== sim;
  const { labels } = g.stage.fx;

  sim.events.on('route.opened', ({ data, x = 0, y = 0 }) => {
    if (quiet() || data?.first !== 1) return;
    const words = { from: String(data.from), to: String(data.to) };
    labels.add(t(data.sea === 1 ? 'label.route.sea' : 'label.route.land'), x, y - 1, 'gold');
    g.toasts.push({ key: 'route.opened', icon: data.sea === 1 ? 'boat' : 'caravan', tone: 'success', light: true, text: (n) => (n === 1 ? t(data.sea === 1 ? 'toast.route.sea' : 'toast.route.land', words) : t('toast.routes', { ...words, n })), action: { x, y } });
  });
  sim.events.on('route.closed', ({ data, x = 0, y = 0 }) => {
    // A war or a grave has news of its own.
    if (quiet() || data?.kin === 1 || data?.why === 'war' || data?.why === 'gone' || Number(data?.years) < TRADE_ROUTE.tale[1]) return;
    const words = { from: String(data?.from), to: String(data?.to), age: years(Number(data?.years)) };
    g.toasts.push({ key: 'route.closed', icon: 'caravan', tone: 'warning', light: true, text: (n) => (n === 1 ? t('toast.route.closed', words) : t('toast.routes.closed', { ...words, n })), action: { x, y } });
  });
  sim.events.on('caravan.robbed', ({ data, x = 0, y = 0 }) => {
    if (quiet()) return;
    const words = { from: String(data?.from), to: String(data?.to) };
    labels.add(t('label.caravan.robbed'), x, y - 1, 'danger');
    g.toasts.push({ key: 'caravan.robbed', icon: 'caravan', tone: 'warning', light: true, text: (n) => (n === 1 ? t('toast.caravan.robbed', words) : t('toast.caravans.robbed', { ...words, n })), action: { x, y } });
  });
}
