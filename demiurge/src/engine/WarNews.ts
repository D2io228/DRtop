import { isAlive } from '../dragon/Dragon';
import { CAUSES } from './config';
import type { Game } from './Game';
import type { Sim } from './Sim';
import { t } from './strings';

/** News of wars: who begins them, who comes along, and what peace costs. */
export function reportWars(g: Game, sim: Sim): void {
  const quiet = (): boolean => g.forward.active || g.sim !== sim;
  const { labels } = g.stage.fx;

  sim.events.on('war.declared', ({ data, x = 0, y = 0 }) => {
    if (quiet()) return;
    const [from, to] = [String(data?.from), String(data?.to)];
    const why = t(`cause.${CAUSES[Number(data?.cause)]}.for`);
    labels.add(t('label.war.declared'), x, y - 1.8, 'danger');
    g.toasts.push({ key: `war ${data?.war}`, icon: 'swords', tone: 'danger', text: () => t('toast.war.declared', { from, to, why }), action: { x, y } });
  });
  sim.events.on('war.joined', ({ data, x = 0, y = 0 }) => {
    if (quiet()) return;
    const [name, side] = [String(data?.name), String(data?.side)];
    labels.add(t('label.war.joined', { name: side }), x, y - 1.8, 'danger');
    g.toasts.push({ key: `war ${data?.war} ${name}`, icon: 'swords', tone: 'warning', text: () => t('toast.war.joined', { name, side }), action: { x, y } });
  });
  sim.events.on('war.refused', ({ x = 0, y = 0 }) => {
    if (!quiet()) labels.add(t('label.war.refused'), x, y - 1.8, 'wool');
  });
  sim.events.on('army.raised', ({ x = 0, y = 0 }) => {
    if (!quiet()) labels.add(t('label.army.raised'), x, y - 1.8, 'gold');
  });
  sim.events.on('army.marches', ({ data, x = 0, y = 0 }) => {
    if (quiet()) return;
    const [name, goal, general, people, prey] = [String(data?.name), String(data?.goal), String(data?.general), Number(data?.people), Number(data?.prey)];
    const dragon = sim.dragons.get(prey);
    const key = prey === 0 ? 'toast.army.marches' : dragon && isAlive(dragon) ? 'toast.dragon.hunt' : 'toast.dragon.fetch';
    g.toasts.push({ key: `army ${name}`, icon: prey === 0 ? 'swords' : 'dragon', tone: 'warning', text: () => t(key, { name, goal, general, people }), action: { x, y } });
  });
  sim.events.on('battle.begun', ({ data, x = 0, y = 0 }) => {
    if (quiet()) return;
    const [one, other, place] = [String(data?.one), String(data?.other), String(data?.place)];
    labels.add(t('label.battle.begun'), x, y - 2.4, 'danger');
    g.toasts.push({ key: `battle ${data?.battle}`, icon: 'swords', tone: 'danger', text: () => t('toast.battle.begun', { one, other, place }), action: { x, y } });
  });
  sim.events.on('battle.ended', ({ data, x = 0, y = 0 }) => {
    if (quiet()) return;
    const [winner, loser, place] = [String(data?.winner), String(data?.loser), String(data?.place)];
    g.toasts.push({ key: `battle ${data?.battle}`, icon: 'swords', tone: 'warning', text: () => t('toast.battle.ended', { winner, loser, place, fallen: Number(data?.fallen), people: Number(data?.people) }), action: { x, y } });
  });
  sim.events.on('army.routed', ({ x = 0, y = 0 }) => {
    if (!quiet()) labels.add(t('label.army.routed'), x, y - 1.8, 'wool');
  });
  sim.events.on('general.fell', ({ data, x = 0, y = 0 }) => {
    if (!quiet()) labels.add(t('label.general.fell', { name: String(data?.general) }), x, y - 1.8, 'wool');
  });
  sim.events.on('army.home', ({ data, x = 0, y = 0 }) => {
    if (quiet()) return;
    const name = String(data?.name);
    g.toasts.push({ key: `army ${name}`, icon: 'swords', tone: 'info', text: () => t('toast.army.home', { name, people: Number(data?.people), raised: Number(data?.raised) }), action: { x, y } });
  });
  sim.events.on('peace.refused', ({ x = 0, y = 0 }) => {
    if (!quiet()) labels.add(t('label.peace.refused'), x, y - 1.8, 'wool');
  });
  sim.events.on('city.ceded', ({ data, x = 0, y = 0 }) => {
    if (!quiet()) labels.add(t('label.city.ceded', { name: String(data?.to) }), x, y - 1.4, 'gold');
  });
  sim.events.on('war.ended', ({ data, x = 0, y = 0 }) => {
    if (quiet()) return;
    const [from, to, winner, loser, cities] = [data?.from, data?.to, data?.winner, data?.loser, data?.cities].map(String);
    const how = winner === '' ? 'even' : data?.throne === 1 ? 'throne' : loser === '' ? 'alone' : cities !== '' ? 'cities' : data?.vassal === 1 ? 'vassal' : data?.tribute === 1 ? 'tribute' : 'won';
    g.toasts.push({ key: `war ${data?.war}`, icon: 'pact', tone: 'success', text: () => t(`toast.war.ended.${how}`, { from, to, winner, loser, cities }), action: { x, y } });
  });
}
