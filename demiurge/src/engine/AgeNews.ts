import { whyOf } from '../inspect/story';
import type { Game } from './Game';
import type { Sim } from './Sim';
import { t } from './strings';

/** News of the turning of times: a gong, and what the world will remember. */
export function reportAges(g: Game, sim: Sim): void {
  sim.events.on('age.begun', ({ data }) => {
    if (g.forward.active || g.sim !== sim) return;
    const age = sim.chronicle.ages.list.find(({ id }) => id === data?.age);
    if (!age) return;
    const why = whyOf(age);
    g.audio.ui('age');
    g.toasts.push({ key: 'age', icon: 'hourglass', tone: 'info', grand: true, text: () => (why === '' ? t('toast.age', { name: age.name }) : t('toast.age.why', { name: age.name, why })), action: 'openChronicle' });
  });
}
