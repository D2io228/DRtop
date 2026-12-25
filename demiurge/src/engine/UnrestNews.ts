import type { LoyaltyKey } from '../realm/Loyalty';
import { titled } from '../inspect/crown';
import type { Game } from './Game';
import type { Sim } from './Sim';
import { t } from './strings';

/** News of crowns that shake: crowds, rebellions, civil wars, and kingdoms that become one. */
export function reportUnrest(g: Game, sim: Sim): void {
  const quiet = (): boolean => g.forward.active || g.sim !== sim;
  const { labels } = g.stage.fx;

  sim.events.on('city.murmurs', ({ data, x = 0, y = 0 }) => {
    if (!quiet()) labels.add(t(`shout.${String(data?.why) as LoyaltyKey}`), x, y - 2, 'ember');
  });
  sim.events.on('city.revolted', ({ data, x = 0, y = 0 }) => {
    if (quiet()) return;
    const [name, from] = [String(data?.name), String(data?.from)];
    const why = t(`why.revolt.${String(data?.why) as LoyaltyKey}`);
    labels.add(t('label.city.revolted'), x, y - 1.8, 'ember');
    g.toasts.push({ key: `revolt ${data?.city}`, icon: 'swords', tone: 'danger', text: () => t(Number(data?.cities) > 1 ? 'toast.city.revolted.more' : 'toast.city.revolted', { name, from, why }), action: { x, y } });
  });
  sim.events.on('city.returned', ({ data, x = 0, y = 0 }) => {
    if (quiet()) return;
    const [name, from, to] = [String(data?.name), String(data?.from), String(data?.to)];
    labels.add(t('label.city.returned'), x, y - 1.8, 'ember');
    g.toasts.push({ key: `revolt ${data?.city}`, icon: 'swords', tone: 'danger', text: () => t('toast.city.returned', { name, from, to }), action: { x, y } });
  });
  sim.events.on('ruler.deposed', ({ data, x = 0, y = 0 }) => {
    if (quiet()) return;
    const ruler = titled(Number(data?.race), String(data?.name), data?.female === 1);
    const realm = String(data?.realm);
    labels.add(t('label.ruler.deposed'), x, y - 2.4, 'ember');
    g.toasts.push({ key: `deposed ${realm}`, icon: 'crown', tone: 'danger', text: () => t('toast.ruler.deposed', { ruler, realm }), action: { x, y } });
  });
  sim.events.on('kingdom.split', ({ data, x = 0, y = 0 }) => {
    if (quiet()) return;
    const [from, to] = [String(data?.from), String(data?.to)];
    labels.add(t('label.kingdom.split'), x, y - 2.4, 'ember');
    g.toasts.push({ key: `split ${from}`, icon: 'crown', tone: 'danger', text: () => t('toast.kingdom.split', { from, to }), action: { x, y } });
  });
  sim.events.on('kingdom.united', ({ data, x = 0, y = 0 }) => {
    if (quiet()) return;
    const [from, to] = [String(data?.from), String(data?.to)];
    labels.add(t('label.kingdom.united'), x, y - 2.4, 'gold');
    // The end of a war for the throne has its own news.
    if (data?.sworn === 1) g.toasts.push({ key: `united ${to}`, icon: 'pact', tone: 'success', text: () => t('toast.kingdom.united', { from, to }), action: { x, y } });
  });
}
