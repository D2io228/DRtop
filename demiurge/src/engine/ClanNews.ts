import type { Game } from './Game';
import type { Sim } from './Sim';
import { t } from './strings';

/** News of great families: letters of nobility, feuds, and how they end. */
export function reportClans(g: Game, sim: Sim): void {
  const quiet = (): boolean => g.forward.active || g.sim !== sim;
  sim.events.on('family.ennobled', ({ data, x = 0, y = 0 }) => {
    if (quiet()) return;
    const words = { name: String(data?.name), ruler: String(data?.ruler), city: String(data?.city) };
    sim.effects.sound('acclaim', x, y, 0.5, 1.2);
    g.toasts.push({ key: 'family.ennobled', icon: 'laurel', tone: 'success', light: true, text: () => t('toast.family.ennobled', words), action: { x, y } });
  });
  for (const type of ['clan.feud', 'clan.peace'] as const) {
    sim.events.on(type, ({ data, x = 0, y = 0 }) => {
      if (quiet()) return;
      const words = { name: String(data?.name), other: String(data?.other) };
      g.toasts.push({ key: `${type} ${words.name}`, icon: type === 'clan.feud' ? 'war' : 'pact', tone: type === 'clan.feud' ? 'warning' : 'success', light: true, text: () => t(`toast.${type}`, words), action: { x, y } });
    });
  }
}
