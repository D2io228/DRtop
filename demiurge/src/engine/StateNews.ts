import { articled, formName } from '../inspect/laws';
import type { FormKey, OrganKey } from './config';
import type { Game } from './Game';
import type { Sim } from './Sim';
import { t } from './strings';

/** News of thrones and councils: new forms of rule, refused wars, plots, regents, divided realms. */
export function reportStates(g: Game, sim: Sim): void {
  const quiet = (): boolean => g.forward.active || g.sim !== sim;
  sim.events.on('state.formed', ({ data, x = 0, y = 0 }) => {
    if (quiet()) return;
    const words = { realm: String(data?.realm), form: articled(formName(data?.form as FormKey)) };
    sim.effects.sound('horn', x, y, 0.4, 0.8);
    g.toasts.push({ key: `state ${words.realm}`, icon: 'crown', tone: 'info', text: () => t('toast.state.formed', words), action: { x, y } });
  });
  sim.events.on('war.blocked', ({ data, x = 0, y = 0 }) => {
    if (quiet()) return;
    const words = { realm: String(data?.realm), body: t(`organ.${data?.body as OrganKey}`).toLowerCase() };
    g.toasts.push({ key: `refused ${words.realm}`, icon: 'pact', tone: 'success', light: true, text: () => t('toast.war.blocked', words), action: { x, y } });
  });
  for (const type of ['plot.found', 'plot.failed', 'crown.laid', 'regent.named', 'realm.divided'] as const) {
    sim.events.on(type, ({ data, x = 0, y = 0 }) => {
      if (quiet() || data?.first === 0) return;
      const words = { realm: String(data?.realm), name: String(data?.name) };
      const plot = type === 'plot.found' || type === 'plot.failed';
      if (plot) sim.effects.sound('quarrel', x, y, 0.5);
      g.toasts.push({ key: `${type} ${words.realm}`, icon: plot ? 'war' : 'crown', tone: plot ? 'warning' : 'info', text: () => t(`toast.${type}`, words), action: { x, y } });
    });
  }
}
