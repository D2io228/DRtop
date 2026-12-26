import { FEATS, TICKS_PER_YEAR, type FeatKey } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { t, type StrKey, type StrParams } from '../engine/strings';
import type { ToastTone } from '../engine/Toasts';
import type { Entry } from '../chronicle/Chronicle';
import type { FactType } from '../chronicle/Subjects';
import { ORIGIN, type Person } from '../folk/Person';
import type { IconId } from '../render/icons';
import { dateOf } from './course';
import { deedText } from './deeds';
import { groundsOfBelief, groundsOfWedding, type Grounds } from './grounds';
import { compose, lasted, tellEntry, type Bearers, type TaleLine, type Voice } from './tales';

/** Deeds that have an entry of their own in the Chronicle. */
const TOLD: Partial<Record<FeatKey, readonly FactType[]>> = { crown: ['ruler.crowned'], throne: ['ruler.crowned'], faith: ['faith.founded', 'faith.split'], dragon: ['dragon.slain'] };

interface Line extends TaleLine {
  readonly tick: number;
}

/** A life from birth to death: what the Chronicle knows, and what the records of the person add to it. Oldest first. */
export function lifeOf(s: Sim, p: Person, entries: readonly Entry[]): TaleLine[] {
  const voice: Voice = new Map();
  const lines: Line[] = entries.map((entry) => ({ ...tellEntry(s, entry, voice), tick: entry.tick }));
  const add = (tick: number, icon: IconId, tone: ToastTone, weight: number, key: StrKey, words: StrParams = {}, bearers: Bearers = {}, why: Grounds | null = null): void => {
    lines.push({ key: `l${lines.length}`, tick, when: dateOf(Math.max(0, tick)), icon, tone, weight, spans: compose(s, key, p.id * 31 + lines.length, words, bearers, voice), at: null, why });
  };
  const person = (id: number): { name: string; to: { to: 'person'; id: number } } => ({ name: s.folk.get(id)?.name ?? '', to: { to: 'person', id } });
  const plague = (id: number): { name: string; to: { to: 'plague'; id: number } } => ({ name: s.plagues.get(id)?.name ?? '', to: { to: 'plague', id } });

  const age = Math.max(0, Math.floor(-p.born / TICKS_PER_YEAR));
  const [mother, father] = [person(p.mother), person(p.father)];
  if (p.origin === ORIGIN.first) add(-1, 'laurel', 'info', 3, 'life.first', { age: lasted(age) });
  else if (p.origin === ORIGIN.afar) add(Math.max(0, p.born), 'laurel', 'info', 3, 'life.afar', { age: lasted(age) });
  else {
    const known = mother.name !== '' && father.name !== '';
    const [wild, words] = [p.birthplace === '', { place: p.birthplace, mother: mother.name, father: father.name }];
    add(p.born, 'heart', 'success', 3, wild ? (known ? 'life.born.wild.of' : 'life.born.wild') : known ? 'life.born.of' : 'life.born', words, { mother: mother.to, father: father.to });
  }
  const faith = s.faiths.get(p.faith);
  // When a ruler kneels before a new faith, the whole kingdom hears of it.
  const knelt = entries.some(({ type, data, tick }) => type === 'crown.faith' && data.faith === p.faith && Math.abs(tick - (p.belief?.since ?? 0)) < TICKS_PER_YEAR);
  if (faith && p.belief && p.belief.since > p.born && p.belief.how !== 'prophet' && !knelt) add(p.belief.since, 'revelation', 'info', 1, 'life.faith', { to: faith.name }, { to: { to: 'faith', id: faith.id } }, groundsOfBelief(p));

  const married = new Set(entries.flatMap(({ type, subjects }) => (type === 'person.wed' || type === 'house.wed' ? subjects.filter(({ to }) => to === 'person').map(({ id }) => id) : [])));
  for (const marriage of p.marriages) {
    const { to, since, until } = marriage;
    const other = person(to);
    if (other.name === '') continue;
    if (!married.has(to)) add(since, 'heart', 'success', 2, 'life.wed', { other: other.name }, { other: other.to }, groundsOfWedding(s, p, marriage));
    if (until >= 0 && until !== p.died) add(until, 'heart', 'warning', 2, 'life.widowed', { other: other.name }, { other: other.to });
  }
  for (const id of p.children) {
    const child = s.folk.get(id);
    if (child) add(child.born, 'heart', 'success', 1, child.female ? 'life.child.female' : 'life.child.male', { child: child.name }, { child: { to: 'person', id } });
  }
  for (const deed of p.deeds) {
    const { key } = FEATS[deed.key];
    if (TOLD[key]?.some((type) => entries.some((entry) => entry.type === type))) continue;
    lines.push({ key: `d${deed.key} ${deed.about}`, tick: deed.last, when: dateOf(deed.last), icon: 'laurel', tone: 'info', weight: 2, spans: [`${deedText(deed)}.`], at: null, why: null });
  }
  for (const { plague: id, by, from, end } of p.ills) {
    const [ill, giver] = [plague(id), person(by)];
    const words = { plague: ill.name, person: giver.name };
    add(from, 'plague', 'danger', 1, giver.name === '' ? 'life.ill' : 'life.ill.by', words, { plague: ill.to, person: giver.to });
    if (end >= 0 && end !== p.died) add(end, 'plague', 'success', 1, 'life.well', words, { plague: ill.to });
  }
  if (p.died >= 0) {
    // The end of a ruler is told with their reign.
    if (!entries.some(({ type, tick }) => type === 'ruler.died' && tick === p.died)) add(p.died, 'curse', 'warning', 3, 'life.died', { cause: t(`end.${p.cause ?? 'age'}`), age: lasted(Math.floor((p.died - p.born) / TICKS_PER_YEAR)) });
    if (p.after) {
      const [host, hand] = [plague(p.after.plague), person(p.after.by)];
      add(p.after.since, 'undead', 'danger', 2, 'life.risen', { plague: host.name }, { plague: host.to });
      if (p.after.until >= 0) add(p.after.until, 'undead', 'success', 2, hand.name === '' ? 'life.rested' : 'life.rested.by', { person: hand.name }, { person: hand.to });
    }
  }
  return lines.sort((a, b) => a.tick - b.tick);
}
