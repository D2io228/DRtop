import type { OriginKey } from '../plague/Plague';
import { years } from '../inspect/tile';
import type { Game } from './Game';
import type { Sim } from './Sim';
import { t } from './strings';

/** News of sicknesses, of gates that close, and of graves that open. */
export function reportPlagues(g: Game, sim: Sim): void {
  const quiet = (): boolean => g.forward.active || g.sim !== sim;
  const { labels } = g.stage.fx;

  sim.events.on('plague.begun', ({ data, x = 0, y = 0 }) => {
    if (quiet()) return;
    const [name, town, origin, undeath] = [String(data?.name), String(data?.town), String(data?.why) as OriginKey, data?.kind === 1];
    if (origin !== 'god' && origin !== 'grave') sim.effects.sound(undeath ? 'groan' : 'plague', x, y);
    const text = undeath ? t(town === '' ? 'toast.undead.begun' : 'toast.undead.begun.town', { name, town }) : t(town === '' ? 'toast.plague.begun.wild' : 'toast.plague.begun', { name, town, why: t(`plague.origin.${origin}`) });
    g.toasts.push({ key: `plague ${name}`, icon: undeath ? 'undead' : 'plague', tone: 'danger', text: () => text, action: { x, y } });
  });
  sim.events.on('plague.reached', ({ data, x = 0, y = 0 }) => {
    if (quiet()) return;
    const [name, town, by] = [String(data?.name), String(data?.town), String(data?.person)];
    labels.add(t('label.plague.reached', { name }), x, y - 2, 'skinSick');
    g.toasts.push({ key: `plague ${name}`, icon: 'plague', tone: 'warning', light: true, text: () => t(by === '' ? 'toast.plague.reached.nobody' : 'toast.plague.reached', { name, town, by }), action: { x, y } });
  });
  sim.events.on('plague.over', ({ data, x = 0, y = 0 }) => {
    if (quiet()) return;
    const [name, undeath] = [String(data?.name), data?.kind === 1];
    const facts = { name, dead: Number(data?.dead), well: Number(data?.well), risen: Number(data?.risen), felled: Number(data?.felled), years: years(Math.max(1, Math.round(Number(data?.years)))) };
    g.toasts.push({ key: `plague ${name}`, icon: undeath ? 'undead' : 'plague', tone: 'success', text: () => t(undeath ? 'toast.undead.over' : 'toast.plague.over', facts), action: { x, y } });
  });
  sim.events.on('city.locked', ({ data, x = 0, y = 0 }) => {
    if (quiet()) return;
    const [name, plague, from] = [String(data?.name), String(data?.plague), String(data?.from)];
    labels.add(t('label.locked'), x, y - 2, 'wool');
    if (plague !== '') g.toasts.push({ key: 'city.locked', icon: 'house', tone: 'info', light: true, text: (n) => t(n === 1 ? 'toast.locked' : n === 2 ? 'toast.lockedToo' : 'toast.locked.more', { name, plague, from, n: n - 1 }), action: { x, y } });
  });
  sim.events.on('city.unlocked', ({ x = 0, y = 0 }) => {
    if (!quiet()) labels.add(t('label.unlocked'), x, y - 2, 'wool');
  });
}
