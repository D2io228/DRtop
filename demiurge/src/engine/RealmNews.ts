import { SCIENCE, type TidingKey } from './config';
import type { EventData } from './EventBus';
import type { Game } from './Game';
import type { Sim } from './Sim';
import type { EndOfMarch } from '../war/Campaigns';
import { t } from './strings';
import { findText } from '../inspect/finds';
import { gistOf } from '../inspect/grounds';
import { timeOf } from '../inspect/teller';

/** News that arrives, spies, coalitions, leagues and companies. */
export function reportTidings(g: Game, sim: Sim): void {
  const { labels } = g.stage.fx;
  const quiet = (): boolean => g.forward.active || g.sim !== sim;
  const word = (d: EventData | undefined, key: string): string => String(d?.[key] ?? '');
  sim.events.on('news.heard', ({ data, x = 0, y = 0 }) => {
    if (quiet()) return;
    labels.add(t('label.news'), x, y - 1.8, 'gold');
    if (data?.news !== 'revolt' && data?.news !== 'fallen') return;
    const [news, name, realm, late] = [t(`news.${data.news as TidingKey}`), word(data, 'name'), word(data, 'realm'), timeOf(Number(data.late))];
    g.toasts.push({ key: `news ${name}`, icon: 'envoy', tone: 'info', text: () => t('toast.news.heard', { news, name, realm, late }), action: { x, y } });
  });
  sim.events.on('army.melted', ({ data, x = 0, y = 0 }) => {
    if (quiet()) return;
    labels.add(t('label.army.melted'), x, y - 1.8, 'wool');
    g.toasts.push({ key: `melted ${word(data, 'name')}`, icon: 'swords', tone: 'warning', text: () => t(`toast.army.melted.${data?.why as EndOfMarch}`, { name: word(data, 'name') }), action: { x, y } });
  });
  sim.events.on('discovery.made', ({ data, x, y }) => {
    if (quiet() || x === undefined || y === undefined) return;
    const find = findText(data?.find);
    labels.add(t('label.discovery', { find }), x, y - 1.8, 'gold');
    if (data?.first !== 1 || Number(data.level) < SCIENCE.toast) return;
    g.toasts.push({ key: 'discovery', icon: 'book', tone: 'info', light: true, text: () => t('toast.discovery', { name: word(data, 'name'), find }), action: { x, y } });
  });
  sim.events.on('knowledge.lost', ({ data, x, y }) => {
    if (quiet()) return;
    const [name, find] = [word(data, 'name'), findText(data?.find)];
    g.toasts.push({ key: `lost ${find}`, icon: 'book', tone: 'warning', text: () => (data?.world === 1 ? t('toast.lost.world', { find }) : t('toast.lost', { name, find })), ...(x === undefined || y === undefined ? {} : { action: { x, y } }) });
  });
  sim.events.on('captives.taken', ({ data, x = 0, y = 0 }) => {
    if (!quiet()) labels.add(Number(data?.n) === 1 ? t('label.captives.one') : t('label.captives', { n: Number(data?.n) }), x, y - 1.8, 'wool');
  });
  sim.events.on('news.caught', ({ data, x = 0, y = 0 }) => {
    if (quiet()) return;
    g.toasts.push({ key: `caught ${word(data, 'realm')}`, icon: 'envoy', tone: 'warning', light: true, text: () => t('toast.news.caught', { name: word(data, 'name') }), action: { x, y } });
  });
  sim.events.on('spy.caught', ({ data, x = 0, y = 0 }) => {
    if (quiet()) return;
    labels.add(t('label.spy'), x, y - 1.8, 'ember');
    g.toasts.push({ key: `spy ${word(data, 'from')}`, icon: 'eye', tone: 'warning', text: () => t('toast.spy.caught', { from: word(data, 'from'), to: word(data, 'to') }), action: { x, y } });
  });
  sim.events.on('coalition.formed', ({ data, x = 0, y = 0 }) => {
    if (quiet()) return;
    g.toasts.push({ key: `coalition ${word(data, 'foe')}`, icon: 'pact', tone: 'warning', text: () => t('toast.coalition', { names: word(data, 'names'), foe: word(data, 'foe') }), why: gistOf('coalition.formed', data), action: { x, y } });
  });
  sim.events.on('city.bought', ({ data, x = 0, y = 0 }) => {
    if (quiet()) return;
    labels.add(t('label.bought'), x, y - 1.8, 'gold');
    g.toasts.push({ key: `bought ${word(data, 'name')}`, icon: 'coins', tone: 'info', text: () => t('toast.city.bought', { name: word(data, 'name'), from: word(data, 'from'), to: word(data, 'to') }), why: gistOf('city.bought', data), action: { x, y } });
  });
  sim.events.on('crown.inherited', ({ data, x = 0, y = 0 }) => {
    if (quiet()) return;
    g.toasts.push({ key: `heir ${word(data, 'from')}`, icon: 'crown', tone: 'info', text: () => t('toast.crown.inherited', { ruler: word(data, 'ruler'), from: word(data, 'from'), to: word(data, 'to') }), action: { x, y } });
  });
  sim.events.on('league.founded', ({ data, x = 0, y = 0 }) => {
    if (quiet()) return;
    labels.add(t('label.league'), x, y - 1.8, 'gold');
    g.toasts.push({ key: `league ${word(data, 'league')}`, icon: 'coins', tone: 'success', text: () => t('toast.league.founded', { name: word(data, 'name'), league: word(data, 'league') }), why: gistOf('league.founded', data), action: { x, y } });
  });
  sim.events.on('league.shuns', ({ data, x = 0, y = 0 }) => {
    if (quiet()) return;
    g.toasts.push({ key: `shuns ${word(data, 'realm')}`, icon: 'coins', tone: 'warning', light: true, text: () => t('toast.league.shuns', { league: word(data, 'league'), realm: word(data, 'realm') }), action: { x, y } });
  });
  sim.events.on('company.founded', ({ data, x = 0, y = 0 }) => {
    if (quiet()) return;
    g.toasts.push({ key: `company ${word(data, 'company')}`, icon: 'coins', tone: 'success', light: true, text: () => t('toast.company.founded', { company: word(data, 'company'), name: word(data, 'name') }), action: { x, y } });
  });
  sim.events.on('company.ended', ({ data, x = 0, y = 0 }) => {
    if (quiet() || data?.why !== 'broke') return;
    g.toasts.push({ key: `company ${word(data, 'company')}`, icon: 'coins', tone: 'warning', light: true, text: () => t('toast.company.broke', { company: word(data, 'company') }), action: { x, y } });
  });
}
