import { titled } from '../inspect/crown';
import type { Game } from './Game';
import type { Sim } from './Sim';
import { t } from './strings';

/** News of what a god has begun: rulers who lose their minds, heroes who fall. */
export function reportFates(g: Game, sim: Sim): void {
  const quiet = (): boolean => g.forward.active || g.sim !== sim;

  sim.events.on('ruler.maddened', ({ data, x = 0, y = 0 }) => {
    if (quiet()) return;
    const ruler = titled(Number(data?.race), String(data?.name), data?.female === 1);
    const realm = String(data?.realm);
    g.toasts.push({ key: `mad ${realm}`, icon: 'madness', tone: 'danger', text: () => t('toast.ruler.maddened', { ruler, realm }), action: { x, y } });
  });
  sim.events.on('hero.fell', ({ data, x = 0, y = 0 }) => {
    if (quiet()) return;
    const [name, realm, n] = [String(data?.name), String(data?.realm), Number(data?.kills)];
    g.stage.fx.labels.add(t('label.hero.fell'), x, y - 2, 'ember');
    g.toasts.push({ key: `hero ${name}`, icon: 'hero', tone: 'warning', text: () => t('toast.hero.fell', { name, realm, n }), action: { x, y } });
  });
}
