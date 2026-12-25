import { AURAS, ERAS, RANKS } from './config';
import { titled } from '../inspect/crown';
import type { Cause } from '../sim/Creatures';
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

  sim.events.on('city.founded', ({ data, x = 0, y = 0 }) => {
    if (quiet()) return;
    const name = String(data?.name);
    const from = String(data?.from);
    g.stage.fx.labels.add(name, x, y - 1, 'gold');
    g.toasts.push({ key: 'city.founded', icon: 'house', tone: 'success', text: (n) => (n === 1 ? t(from === '' ? 'toast.city.founded' : 'toast.city.settled', { name, from }) : t('toast.cities.founded', { n })), action: { x, y } });
  });
  sim.events.on('city.grown', ({ data, x = 0, y = 0 }) => {
    if (quiet()) return;
    const rank = t(`rank.${RANKS[Number(data?.rank)].key}`);
    const name = String(data?.name);
    g.stage.fx.labels.add(t('label.city.grown', { name, rank }), x, y - 1, 'gold');
    if (Number(data?.rank) < 2) return;
    g.toasts.push({ key: 'city.grown', icon: 'house', tone: 'success', text: (n) => t(n === 1 ? 'toast.city.grown' : n === 2 ? 'toast.city.grownToo' : 'toast.cities.grown', { name, rank, n: n - 1 }), action: { x, y } });
  });
  sim.events.on('city.famine', ({ data, x = 0, y = 0 }) => {
    if (quiet()) return;
    const name = String(data?.name);
    g.stage.fx.labels.add(t('label.city.famine'), x, y - 1, 'ember');
    g.toasts.push({ key: `city.famine ${name}`, icon: 'house', tone: 'danger', text: () => t('toast.city.famine', { name }), action: { x, y } });
  });
  sim.events.on('city.abandoned', ({ data, x = 0, y = 0 }) => {
    if (quiet()) return;
    const name = String(data?.name);
    g.toasts.push({ key: `city.abandoned ${name}`, icon: 'house', tone: 'danger', text: () => t('toast.city.abandoned', { name }), action: { x, y } });
  });

  sim.events.on('trek.sent', ({ data, x = 0, y = 0 }) => {
    if (!quiet()) g.stage.fx.labels.add(t('label.trek', { n: Number(data?.people) }), x, y - 1, 'wool');
  });
  for (const what of ['founded', 'capital', 'fallen'] as const) {
    sim.events.on(`kingdom.${what}`, ({ data, x, y }) => {
      if (quiet()) return;
      const name = String(data?.name);
      const city = String(data?.city);
      g.toasts.push({
        key: `kingdom.${what} ${name}`, icon: 'crown', tone: what === 'fallen' ? 'danger' : what === 'founded' ? 'success' : 'info',
        text: () => t(`toast.kingdom.${what}`, { name, city }), action: x === undefined || y === undefined ? undefined : { x, y },
      });
    });
  }

  sim.events.on('ruler.crowned', ({ data, x = 0, y = 0 }) => {
    if (quiet()) return;
    const ruler = titled(Number(data?.race), String(data?.name), data?.female === 1);
    const realm = String(data?.realm);
    g.stage.fx.labels.add(t('label.ruler.crowned', { ruler }), x, y - 1.8, 'gold');
    // The news of a new kingdom says enough about its first ruler.
    if (data?.claim !== 'founder') g.toasts.push({ key: `ruler ${realm}`, icon: 'crown', tone: 'info', text: () => t('toast.ruler.crowned', { ruler, realm }), action: { x, y } });
  });
  sim.events.on('ruler.died', ({ data, x = 0, y = 0 }) => {
    if (quiet()) return;
    const ruler = titled(Number(data?.race), String(data?.name), data?.female === 1);
    const realm = String(data?.realm);
    const cause = t(`end.${String(data?.cause) as Cause}`);
    g.toasts.push({ key: `ruler ${realm}`, icon: 'crown', tone: 'warning', text: () => t('toast.ruler.died', { ruler, realm, cause, age: Number(data?.age) }), action: { x, y } });
  });

  sim.events.on('era.reached', ({ data, x, y }) => {
    if (quiet()) return;
    const name = String(data?.name);
    const era = t(`era.${ERAS[Number(data?.era)].key}`);
    const action = x === undefined || y === undefined ? undefined : { x, y };
    if (action) g.stage.fx.labels.add(t('label.era', { era }), action.x, action.y - 1.6, 'gold');
    g.toasts.push({ key: `era ${name}`, icon: 'book', tone: 'success', text: () => t('toast.era', { name, era }), action });
  });

  sim.events.on('raid.sent', ({ data, x = 0, y = 0 }) => {
    if (!quiet()) g.stage.fx.labels.add(t('label.raid.sent', { n: Number(data?.people), to: String(data?.to) }), x, y - 1, 'wool');
  });
  sim.events.on('raid.struck', ({ data, x = 0, y = 0 }) => {
    if (quiet()) return;
    const from = String(data?.from);
    const to = String(data?.to);
    g.stage.fx.labels.add(t('label.raid.struck'), x, y - 1.6, 'ember');
    g.toasts.push({ key: 'raid.struck', icon: 'swords', tone: 'danger', text: (n) => (n === 1 ? t('toast.raid.struck', { from, to }) : t('toast.raids.struck', { n, to })), action: { x, y } });
  });
  sim.events.on('raid.beaten', ({ data, x = 0, y = 0 }) => {
    if (quiet()) return;
    const from = String(data?.from);
    const to = String(data?.to);
    g.toasts.push({ key: `raid.beaten ${to}`, icon: 'swords', tone: 'success', text: () => t('toast.raid.beaten', { from, to }), action: { x, y } });
  });
  sim.events.on('raid.home', ({ data, x = 0, y = 0 }) => {
    if (!quiet()) g.stage.fx.labels.add(t('label.raid.home', { to: String(data?.to) }), x, y - 1, 'gold');
  });
  sim.events.on('grudge.begun', ({ data, x, y }) => {
    if (quiet() || data?.why !== 'felling') return;
    const name = String(data.name);
    const other = String(data.other);
    g.toasts.push({ key: `grudge ${name} ${other}`, icon: 'swords', tone: 'warning', text: () => t('toast.grudge.felling', { name, other }), action: x === undefined || y === undefined ? undefined : { x, y } });
  });

  sim.events.on('aura.faded', ({ data, x = 0, y = 0 }) => {
    const city = String(data?.city ?? '');
    if (quiet() || city === '') return;
    const { key } = AURAS[Number(data?.kind)];
    g.toasts.push({ key: `aura ${key} ${city}`, icon: key, tone: 'info', text: () => t(`toast.aura.${key}`, { city }), action: { x, y } });
  });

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
