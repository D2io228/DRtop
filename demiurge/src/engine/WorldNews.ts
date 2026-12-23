import { DEFS } from '../sim/Kinds';
import type { Game } from './Game';
import type { Sim } from './Sim';
import { t } from './strings';

/** Turns events of the world into notifications and words on the map. */
export function reportNews(g: Game, sim: Sim): void {
  const quiet = (): boolean => g.forward.active || g.sim !== sim;

  sim.events.on('fire.started', ({ x = 0, y = 0 }) => {
    if (quiet()) return;
    g.stage.fx.labels.add(t('label.wildfire'), x + 0.5, y, 'ember');
    g.toasts.push({
      key: 'fire.started',
      icon: 'fire',
      tone: 'warning',
      text: (n) => (n === 1 ? t('toast.fireStarted') : t('toast.firesStarted', { n })),
      action: { x, y },
    });
  });

  sim.events.on('species.extinct', ({ data }) => news('extinct', Number(data?.species)));
  sim.events.on('species.returned', ({ data }) => news('returned', Number(data?.species)));
  sim.events.on('species.arrived', ({ data }) => news('arrived', Number(data?.species)));
  const news = (what: 'extinct' | 'returned' | 'arrived', species: number): void => {
    if (quiet()) return;
    const { key } = DEFS[species];
    g.toasts.push({
      key: `${what} ${key}`,
      icon: key,
      tone: what === 'extinct' ? 'danger' : 'success',
      text: () => t(`toast.${what}`, { species: t(`species.${key}.many`).toLowerCase() }),
    });
  };

  let burnt = 0;
  sim.events.on('fire.ended', ({ data, x = 0, y = 0 }) => {
    if (quiet()) return;
    // Later fires join the notification of the first one as long as it is on screen.
    burnt = Number(data?.tiles ?? 0) + (g.toasts.shows('fire.ended') ? burnt : 0);
    const tiles = burnt;
    g.toasts.push({
      key: 'fire.ended',
      icon: 'tree',
      tone: 'info',
      text: (n) => (n === 1 ? t('toast.fireEnded', { tiles }) : t('toast.firesEnded', { n, tiles })),
      action: { x, y },
    });
  });
  let killed = 0;
  sim.events.on('meteor.impact', ({ data, x = 0, y = 0 }) => {
    if (quiet()) return;
    killed = Number(data?.killed ?? 0) + (g.toasts.shows('meteor') ? killed : 0);
    const victims = t(killed === 0 ? 'toast.meteor.nobody' : killed === 1 ? 'toast.meteor.one' : 'toast.meteor.many', { n: killed });
    g.toasts.push({
      key: 'meteor',
      icon: 'meteor',
      tone: killed > 0 ? 'danger' : 'warning',
      text: (n) => (n === 1 ? t('toast.meteor', { victims }) : t('toast.meteors', { n, victims })),
      action: { x, y },
    });
  });

  sim.events.on('lake.formed', ({ data, x = 0, y = 0 }) => {
    if (quiet()) return;
    const name = String(data?.name);
    g.stage.fx.labels.add(t('label.lake', { name }), x, y, 'shallow');
    g.toasts.push({ key: `lake ${name}`, icon: 'shallowWater', tone: 'info', text: () => t('toast.lake', { name }), action: { x, y } });
  });
}
