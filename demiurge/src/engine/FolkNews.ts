import { GREAT, JOBS, TITLES } from './config';
import { rulerIn } from '../inspect/crown';
import { epithetOf, fullName } from '../inspect/names';
import type { Game } from './Game';
import type { Sim } from './Sim';
import { t } from './strings';

/** News of single people and of what they have in common: weddings of rulers, masters, earned names, cultures. */
export function reportFolk(g: Game, sim: Sim): void {
  const quiet = (): boolean => g.forward.active || g.sim !== sim;
  const { labels } = g.stage.fx;

  sim.events.on('person.wed', ({ data, x = 0, y = 0 }) => {
    if (quiet()) return;
    const ruler = rulerIn(sim, data);
    const realm = String(data?.realm);
    g.toasts.push({ key: `ruler ${realm}`, icon: 'heart', tone: 'success', text: () => t('toast.ruler.wed', { ruler, realm, spouse: String(data?.spouse) }), action: { x, y } });
  });
  sim.events.on('culture.born', ({ data, x = 0, y = 0 }) => {
    if (quiet()) return;
    const [name, from] = [String(data?.name), String(data?.from)];
    labels.add(t('culture.name', { name }), x, y - 2, 'gold');
    g.toasts.push({ key: `culture ${name}`, icon: 'culture', tone: 'info', text: () => t('toast.culture.born', { name, from, why: t(`drift.${String(data?.why) as 'time'}.why`) }), action: { x, y } });
  });
  sim.events.on('culture.lost', ({ data, x = 0, y = 0 }) => {
    if (!quiet()) g.toasts.push({ key: `culture ${String(data?.name)}`, icon: 'culture', tone: 'warning', text: () => t('toast.culture.lost', { name: String(data?.name) }), action: { x, y } });
  });
  sim.events.on('city.culture', ({ data, x = 0, y = 0 }) => {
    if (!quiet()) labels.add(t('label.city.culture', { name: String(data?.name), to: String(data?.to) }), x, y - 2, 'wool');
  });
  sim.events.on('person.mastered', ({ data, x = 0, y = 0 }) => {
    if (!quiet()) labels.add(t('label.mastered', { job: t(`job.${JOBS[Number(data?.job)]}`).toLowerCase() }), x, y - 1.8, 'gold');
  });
  sim.events.on('person.titled', ({ data, x = 0, y = 0 }) => {
    const p = sim.folk.get(Number(data?.person));
    if (quiet() || !p) return;
    const { key, weight } = TITLES[Number(data?.title)];
    labels.add(t('label.titled', { name: fullName(p) }), x, y - 1.8, 'gold');
    if (weight < GREAT) return;
    g.toasts.push({ key: `title ${p.id}`, icon: 'laurel', tone: 'info', light: key !== 'dragonslayer', text: () => t('toast.titled', { name: p.name, title: epithetOf(Number(data?.title)), why: t(`epithet.${key}.why`) }), action: { x, y } });
  });
}
