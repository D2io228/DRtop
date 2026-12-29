import { rulerIn } from '../inspect/crown';
import type { Cause } from '../sim/Creatures';
import { gistOf } from '../inspect/grounds';
import { years } from '../inspect/tile';
import type { ClaimKey, RelationKey } from './config';
import type { Game } from './Game';
import type { Sim } from './Sim';
import { t } from './strings';

/** Claims by which a crown is handed on in peace; the others have news of their own. */
const HANDED: ReadonlySet<string> = new Set(['child', 'house', 'worthiest', 'elected', 'strongest', 'council'] satisfies ClaimKey[]);

/** News from the thrones: who rules, and what kingdoms agree on or fall out over. */
export function reportCourts(g: Game, sim: Sim): void {
  const quiet = (): boolean => g.forward.active || g.sim !== sim;
  const { labels } = g.stage.fx;

  sim.events.on('ruler.crowned', ({ data, x = 0, y = 0 }) => {
    if (quiet()) return;
    const ruler = rulerIn(sim, data);
    const realm = String(data?.realm);
    labels.add(t('label.ruler.crowned', { ruler }), x, y - 1.8, 'gold');
    // The news of a new kingdom, or of a rebellion, says enough about its first ruler.
    if (!HANDED.has(String(data?.claim))) return;
    const house = data?.line === 1 ? null : sim.houses.get(Number(data?.house));
    g.toasts.push({ key: `ruler ${realm}`, icon: 'crown', tone: 'info', text: () => (house ? t('toast.ruler.house', { ruler, realm, house: house.name }) : t('toast.ruler.crowned', { ruler, realm })), why: gistOf('ruler.crowned', data), action: { x, y } });
  });
  sim.events.on('ruler.died', ({ data, x = 0, y = 0 }) => {
    if (quiet()) return;
    const ruler = rulerIn(sim, data);
    const realm = String(data?.realm);
    const cause = t(`end.${String(data?.cause) as Cause}`);
    g.toasts.push({ key: `ruler ${realm}`, icon: 'crown', tone: 'warning', text: () => t('toast.ruler.died', { ruler, realm, cause, age: Number(data?.age) }), action: { x, y } });
  });

  sim.events.on('house.ended', ({ importance, data, x = 0, y = 0 }) => {
    if (quiet() || importance < 2) return;
    const [name, rulers, span] = [String(data?.name), Number(data?.rulers), years(Math.max(1, Number(data?.years)))];
    g.toasts.push({ key: `house ${name}`, icon: 'crown', tone: 'warning', text: () => t(rulers === 1 ? 'toast.house.ended.one' : 'toast.house.ended', { name, rulers, years: span }), action: { x, y } });
  });
  sim.events.on('house.wed', ({ data, x = 0, y = 0 }) => {
    if (quiet()) return;
    labels.add(t('label.house.wed'), x, y - 2.2, 'blossom');
    g.toasts.push({ key: `wed ${String(data?.from)} ${String(data?.to)}`, icon: 'pact', tone: 'success', light: true, text: () => t('toast.house.wed', { from: String(data?.from), to: String(data?.to) }), action: { x, y } });
  });

  sim.events.on('pact.signed', ({ data, x = 0, y = 0 }) => {
    const kind = String(data?.kind) as 'trade' | 'alliance' | 'vassal' | 'pact' | 'defense' | 'guarantee' | 'embargo';
    if (quiet()) return;
    const [from, to] = [String(data?.from), String(data?.to)];
    const shut = kind === 'embargo';
    labels.add(t(`label.pact.${kind}`), x, y - 1.6, shut ? 'ember' : 'success');
    // Traders shake hands all the time.
    const trade = kind === 'trade';
    g.toasts.push({
      key: trade ? 'pact.trade' : `pact ${from} ${to}`, icon: 'pact', tone: shut ? 'warning' : 'success', light: trade || kind === 'pact',
      text: (n) => (trade && n > 1 ? t('toast.pacts.trade', { n, from, to }) : t(`toast.pact.${kind}`, { from, to })), why: trade ? [] : gistOf('pact.signed', data), action: { x, y },
    });
  });
  sim.events.on('pact.refused', ({ x = 0, y = 0 }) => {
    if (!quiet()) labels.add(t('label.pact.refused'), x, y - 1.6, 'wool');
  });
  sim.events.on('pact.ended', ({ data, x = 0, y = 0 }) => {
    if (quiet()) return;
    const [from, to] = [String(data?.from), String(data?.to)];
    const relation = String(data?.relation) as Exclude<RelationKey, 'peace' | 'war'>;
    labels.add(t('label.pact.ended'), x, y - 1.6, 'ember');
    g.toasts.push({ key: `pact ${from} ${to}`, icon: 'pact', tone: 'warning', light: relation === 'trade', text: () => t(`toast.ended.${relation}`, { from, to }), why: gistOf('pact.ended', data), action: { x, y } });
  });
  sim.events.on('court.gesture', ({ data, x = 0, y = 0 }) => {
    const kind = String(data?.kind) as 'gift' | 'insult' | 'tribute';
    if (!quiet()) labels.add(t(`label.court.${kind}`, { from: String(data?.from) }), x, y - 1.6, kind === 'insult' ? 'ember' : 'gold');
  });
}
