import { titled } from '../inspect/crown';
import type { Cause } from '../sim/Creatures';
import type { RelationKey } from './config';
import type { Game } from './Game';
import type { Sim } from './Sim';
import { t } from './strings';

/** News from the thrones: who rules, and what kingdoms agree on or fall out over. */
export function reportCourts(g: Game, sim: Sim): void {
  const quiet = (): boolean => g.forward.active || g.sim !== sim;
  const { labels } = g.stage.fx;

  sim.events.on('ruler.crowned', ({ data, x = 0, y = 0 }) => {
    if (quiet()) return;
    const ruler = titled(Number(data?.race), String(data?.name), data?.female === 1);
    const realm = String(data?.realm);
    labels.add(t('label.ruler.crowned', { ruler }), x, y - 1.8, 'gold');
    // The news of a new kingdom, or of a rebellion, says enough about its first ruler.
    if (data?.claim === 'child' || data?.claim === 'council') g.toasts.push({ key: `ruler ${realm}`, icon: 'crown', tone: 'info', text: () => t('toast.ruler.crowned', { ruler, realm }), action: { x, y } });
  });
  sim.events.on('ruler.died', ({ data, x = 0, y = 0 }) => {
    if (quiet()) return;
    const ruler = titled(Number(data?.race), String(data?.name), data?.female === 1);
    const realm = String(data?.realm);
    const cause = t(`end.${String(data?.cause) as Cause}`);
    g.toasts.push({ key: `ruler ${realm}`, icon: 'crown', tone: 'warning', text: () => t('toast.ruler.died', { ruler, realm, cause, age: Number(data?.age) }), action: { x, y } });
  });
  sim.events.on('person.wed', ({ data, x = 0, y = 0 }) => {
    if (quiet()) return;
    const ruler = titled(Number(data?.race), String(data?.name), data?.female === 1);
    const realm = String(data?.realm);
    g.toasts.push({ key: `ruler ${realm}`, icon: 'heart', tone: 'success', text: () => t('toast.ruler.wed', { ruler, realm, spouse: String(data?.spouse) }), action: { x, y } });
  });

  sim.events.on('pact.signed', ({ data, x = 0, y = 0 }) => {
    const kind = String(data?.kind) as 'trade' | 'alliance' | 'vassal';
    if (quiet()) return;
    const [from, to] = [String(data?.from), String(data?.to)];
    labels.add(t(`label.pact.${kind}`), x, y - 1.6, 'success');
    g.toasts.push({ key: `pact ${from} ${to}`, icon: 'pact', tone: 'success', text: () => t(`toast.pact.${kind}`, { from, to }), action: { x, y } });
  });
  sim.events.on('pact.refused', ({ x = 0, y = 0 }) => {
    if (!quiet()) labels.add(t('label.pact.refused'), x, y - 1.6, 'wool');
  });
  sim.events.on('pact.ended', ({ data, x = 0, y = 0 }) => {
    if (quiet()) return;
    const [from, to] = [String(data?.from), String(data?.to)];
    const relation = String(data?.relation) as Exclude<RelationKey, 'peace' | 'war'>;
    labels.add(t('label.pact.ended'), x, y - 1.6, 'ember');
    g.toasts.push({ key: `pact ${from} ${to}`, icon: 'pact', tone: 'warning', text: () => t(`toast.ended.${relation}`, { from, to }), action: { x, y } });
  });
  sim.events.on('court.gesture', ({ data, x = 0, y = 0 }) => {
    const kind = String(data?.kind) as 'gift' | 'insult' | 'tribute';
    if (!quiet()) labels.add(t(`label.court.${kind}`, { from: String(data?.from) }), x, y - 1.6, kind === 'insult' ? 'ember' : 'gold');
  });
}
