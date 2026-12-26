import { GREAT, JOBS, TITLES } from './config';
import { rulerIn } from '../inspect/crown';
import { epithetOf, fullName } from '../inspect/names';
import type { Game } from './Game';
import type { Sim } from './Sim';
import { t } from './strings';

/** News of single people: weddings of rulers, masters, and names that have been earned. */
export function reportFolk(g: Game, sim: Sim): void {
  const quiet = (): boolean => g.forward.active || g.sim !== sim;
  const { labels } = g.stage.fx;

  sim.events.on('person.wed', ({ data, x = 0, y = 0 }) => {
    if (quiet()) return;
    const ruler = rulerIn(sim, data);
    const realm = String(data?.realm);
    g.toasts.push({ key: `ruler ${realm}`, icon: 'heart', tone: 'success', text: () => t('toast.ruler.wed', { ruler, realm, spouse: String(data?.spouse) }), action: { x, y } });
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
