import { rulerIn } from '../inspect/crown';
import { gistOf } from '../inspect/grounds';
import type { SchismKey } from '../faith/Persuasion';
import type { Game } from './Game';
import type { Sim } from './Sim';
import { t } from './strings';

/** News of prophets and of those who listen to them. */
export function reportFaiths(g: Game, sim: Sim): void {
  const quiet = (): boolean => g.forward.active || g.sim !== sim;
  const { labels } = g.stage.fx;

  sim.events.on('faith.founded', ({ data, x = 0, y = 0 }) => {
    if (quiet()) return;
    const [name, prophet, place] = [String(data?.name), String(data?.prophet), String(data?.place)];
    // Whoever has just spoken to them knows it already.
    if (data?.why !== 'revelation') labels.add(t('label.faith.founded'), x, y - 3.2, 'gold');
    g.toasts.push({ key: `faith ${name}`, icon: 'revelation', tone: 'info', text: () => t(place === '' ? 'toast.faith.founded.wild' : 'toast.faith.founded', { name, prophet, place }), action: { x, y } });
  });
  sim.events.on('faith.split', ({ data, x = 0, y = 0 }) => {
    if (quiet()) return;
    const [name, prophet, from, why] = [String(data?.name), String(data?.prophet), String(data?.from), String(data?.why)];
    const reason = why === 'revelation' ? t('faith.call.revelation') : t(`schism.${why as Exclude<SchismKey, 'priest' | 'realm' | 'prophet'>}.why`);
    if (why !== 'revelation') labels.add(t('label.faith.split'), x, y - 3.2, 'ember');
    g.toasts.push({ key: `faith ${name}`, icon: 'revelation', tone: 'warning', text: () => t('toast.faith.split', { name, prophet, from, why: reason }), why: gistOf('faith.split', data), action: { x, y } });
  });
  sim.events.on('faith.lost', ({ data, x = 0, y = 0 }) => {
    if (!quiet()) g.toasts.push({ key: `faith ${String(data?.name)}`, icon: 'revelation', tone: 'warning', text: () => t('toast.faith.lost', { name: String(data?.name) }), action: { x, y } });
  });
  sim.events.on('city.faith', ({ data, x = 0, y = 0 }) => {
    if (!quiet()) labels.add(t('label.city.faith', { name: String(data?.name), to: String(data?.to) }), x, y - 2, 'wool');
  });
  sim.events.on('crown.faith', ({ data, x = 0, y = 0 }) => {
    if (quiet()) return;
    const [ruler, realm, to, from] = [rulerIn(sim, data), String(data?.realm), String(data?.to), String(data?.from)];
    labels.add(t('label.crown.faith'), x, y - 2, 'gold');
    g.toasts.push({ key: `crown faith ${realm}`, icon: 'crown', tone: 'info', light: true, text: () => t(from === '' ? 'toast.crown.faith' : 'toast.crown.faith.from', { ruler, realm, to, from }), why: gistOf('crown.faith', data), action: { x, y } });
  });
}
