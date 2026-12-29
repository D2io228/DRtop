import { reportAges } from './AgeNews';
import { AURAS, ERAS, RANKS } from './config';
import { DEFS } from '../sim/Kinds';
import { reportClimate } from './ClimateNews';
import { reportCourts } from './CourtNews';
import { reportFaiths } from './FaithNews';
import { reportFolk } from './FolkNews';
import { reportDragons } from './DragonNews';
import { reportEarth } from './EarthNews';
import { reportPlanet } from './PlanetNews';
import { reportSlides } from './SlideNews';
import type { Game } from './Game';
import type { Sim } from './Sim';
import { t } from './strings';
import { reportFates } from './FateNews';
import { reportPlagues } from './PlagueNews';
import { reportSeas } from './SeaNews';
import { reportClans } from './ClanNews';
import { reportCustoms } from './CustomNews';
import { reportTidings } from './RealmNews';
import { reportStates } from './StateNews';
import { reportMoney } from './MoneyNews';
import { reportTrade } from './TradeNews';
import { reportUnrest } from './UnrestNews';
import { reportWars } from './WarNews';
import { reportStorms } from './StormNews';
import { reportWeather } from './WeatherNews';

/** Turns events of the world into notifications and words on the map. */
export function reportNews(g: Game, sim: Sim): void {
  const quiet = (): boolean => g.forward.active || g.sim !== sim;
  reportCourts(g, sim);
  reportFolk(g, sim);
  reportFaiths(g, sim);
  reportPlagues(g, sim);
  reportWars(g, sim);
  reportUnrest(g, sim);
  reportFates(g, sim);
  reportDragons(g, sim);
  reportWeather(g, sim);
  reportEarth(g, sim);
  reportPlanet(g, sim);
  reportSlides(g, sim);
  reportSeas(g, sim);
  reportTrade(g, sim);
  reportMoney(g, sim);
  reportClans(g, sim);
  reportCustoms(g, sim);
  reportTidings(g, sim);
  reportStates(g, sim);
  reportAges(g, sim);
  reportClimate(g, sim);
  reportStorms(g, sim);

  // All wildfires share one message, and it makes room for everything else.
  const fires = { begun: 0, ended: 0, tiles: 0 };
  const wildfires = (x: number, y: number, text: string, burning: boolean): void =>
    g.toasts.push({ key: 'wildfire', icon: burning ? 'fire' : 'tree', tone: burning ? 'warning' : 'info', light: true, text: () => text, action: { x, y } });
  sim.events.on('fire.started', ({ x = 0, y = 0 }) => {
    if (quiet()) return;
    g.stage.fx.labels.add(t('label.wildfire'), x + 0.5, y, 'ember');
    if (!g.toasts.shows('wildfire')) fires.begun = fires.ended = fires.tiles = 0;
    const n = ++fires.begun;
    wildfires(x, y, n === 1 ? t('toast.fireStarted') : t('toast.firesStarted', { n }), true);
  });
  sim.events.on('fire.ended', ({ data, x = 0, y = 0 }) => {
    if (quiet()) return;
    if (!g.toasts.shows('wildfire')) fires.begun = fires.ended = fires.tiles = 0;
    fires.tiles += Number(data?.tiles ?? 0);
    const n = ++fires.ended;
    wildfires(x, y, n === 1 ? t('toast.fireEnded', { tiles: fires.tiles }) : t('toast.firesEnded', { n, tiles: fires.tiles }), false);
  });

  sim.events.on('species.extinct', ({ data, x, y }) => news('extinct', Number(data?.species), x, y));
  sim.events.on('species.returned', ({ data, x, y }) => news('returned', Number(data?.species), x, y));
  sim.events.on('species.arrived', ({ data, x, y }) => news('arrived', Number(data?.species), x, y));
  const news = (what: 'extinct' | 'returned' | 'arrived', species: number, x?: number, y?: number): void => {
    if (quiet()) return;
    const { key } = DEFS[species];
    g.toasts.push({
      key: `${what} ${key}`,
      icon: key,
      tone: what === 'extinct' ? 'danger' : 'success',
      text: () => t(`toast.${what}`, { species: t(`species.${key}.many`).toLowerCase() }),
      action: x === undefined || y === undefined ? undefined : { x, y },
    });
  };

  sim.events.on('city.founded', ({ data, x = 0, y = 0 }) => {
    if (quiet()) return;
    const name = String(data?.name);
    const from = String(data?.from);
    g.stage.fx.labels.add(name, x, y - 1, 'gold');
    g.toasts.push({ key: 'city.founded', icon: 'house', tone: 'success', light: true, text: (n) => (n === 1 ? t(from === '' ? 'toast.city.founded' : 'toast.city.settled', { name, from }) : t('toast.cities.founded', { n })), action: { x, y } });
  });
  sim.events.on('city.grown', ({ data, x = 0, y = 0 }) => {
    if (quiet()) return;
    const rank = t(`rank.${RANKS[Number(data?.rank)].key}`);
    const name = String(data?.name);
    g.stage.fx.labels.add(t('label.city.grown', { name, rank }), x, y - 1, 'gold');
    if (Number(data?.rank) < 2) return;
    g.toasts.push({ key: 'city.grown', icon: 'house', tone: 'success', light: true, text: (n) => t(n === 1 ? 'toast.city.grown' : n === 2 ? 'toast.city.grownToo' : 'toast.cities.grown', { name, rank, n: n - 1 }), action: { x, y } });
  });
  sim.events.on('city.famine', ({ data, x = 0, y = 0 }) => {
    if (quiet()) return;
    const name = String(data?.name);
    g.stage.fx.labels.add(t('label.city.famine'), x, y - 1, 'ember');
    g.toasts.push({ key: 'city.famine', icon: 'house', tone: 'danger', text: (n) => t(n === 1 ? 'toast.city.famine' : n === 2 ? 'toast.city.famineToo' : 'toast.cities.famine', { name, n: n - 1 }), action: { x, y } });
  });
  sim.events.on('city.abandoned', ({ data, x = 0, y = 0 }) => {
    if (quiet()) return;
    const name = String(data?.name);
    g.toasts.push({ key: 'city.abandoned', icon: 'house', tone: 'danger', text: (n) => t(n === 1 ? 'toast.city.abandoned' : n === 2 ? 'toast.city.abandonedToo' : 'toast.cities.abandoned', { name, n: n - 1 }), action: { x, y } });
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
        key: `kingdom.${what} ${name}`, icon: 'crown', tone: what === 'fallen' ? 'danger' : what === 'founded' ? 'success' : 'info', light: what === 'capital',
        text: () => t(`toast.kingdom.${what}`, { name, city }), action: x === undefined || y === undefined ? undefined : { x, y },
      });
    });
  }

  sim.events.on('era.reached', ({ data, x, y }) => {
    if (quiet()) return;
    const name = String(data?.name);
    const era = t(`era.${ERAS[Number(data?.era)].key}`);
    const action = x === undefined || y === undefined ? undefined : { x, y };
    if (action) g.stage.fx.labels.add(t('label.era', { era }), action.x, action.y - 1.6, 'gold');
    // The first kingdom to get there is remembered for it; the others follow.
    const first = data?.first === 1;
    g.toasts.push({ key: first ? `era ${name}` : 'era', icon: 'book', tone: 'success', light: !first, text: () => t(first ? 'toast.era.first' : 'toast.era', { name, era }), action });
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
    g.toasts.push({ key: 'raid.beaten', icon: 'swords', tone: 'success', light: true, text: () => t('toast.raid.beaten', { from, to }), action: { x, y } });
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
