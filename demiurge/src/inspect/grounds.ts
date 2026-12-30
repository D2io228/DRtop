import { yearOf } from '../engine/Calendar';
import { CAUSES } from '../engine/config';
import type { EventData, EventType } from '../engine/EventBus';
import type { Sim } from '../engine/Sim';
import { t, type StrKey } from '../engine/strings';
import type { MatchKey } from '../folk/Couples';
import type { Marriage, Person } from '../folk/Person';
import type { Turn } from '../faith/Faith';
import { reasonsIn } from '../realm/Because';
import { breakdown, type Breakdown, type Item } from './breakdown';
import { nameById, realmName } from './names';
import { signed, signedFine } from './stores';

/** Reasons a message has room for. */
const GIST = 3;

/** Everything a decision was weighed by, for whoever asks why. */
export interface Grounds extends Breakdown {
  /** What no number says; empty = nothing. */
  readonly note: string;
}

interface Ground {
  /** The question the points answer. */
  readonly ask: (d: EventData, s: Sim) => string;
  /** Points → words: what stands before the key of a reason. */
  readonly words: string | ((d: EventData) => string);
  /** A tenth of a point counts. */
  readonly fine?: true;
  /** It came to this because of what speaks against somebody. */
  readonly against?: true;
  readonly note?: (d: EventData, s: Sim) => string;
}

/** Names as they are said in the middle of a sentence. */
const said = (d: EventData): Record<string, string> =>
  Object.fromEntries(['from', 'to', 'side', 'by', 'name', 'place'].map((key) => [key, realmName(String(d[key] ?? ''))]));
const asks = (key: 'war' | 'call' | 'peace' | 'pact' | 'end' | 'union' | 'loyalty' | 'apart' | 'fate' | 'lock') => (d: EventData): string => t(`because.${key}`, said(d));

const person = (s: Sim, d: EventData, name: string, id: string): string => nameById(s, Number(d[id] ?? 0), String(d[name] ?? ''));
const only = (d: EventData): string => (d.why === 'only' ? t('because.wed.only') : '');
const sunk = (d: EventData): string => t('because.loyalty.sunk', { n: d.loyalty });
const howOf = (d: EventData, s: Sim): string => (d.how === '' || d.how === undefined || d.how === 'sermon' ? '' : t(`belief.${d.how as Exclude<Turn, 'sermon'>}`, { name: nameById(s, Number(d.by), ''), n: yearOf(Math.max(0, Number(d.since))) }));

/** What was weighed when it came to something. Whatever is missing here just happened. */
const GROUNDS: Partial<Record<EventType, Ground>> = {
  'war.declared': { ask: (d) => t(d.cause === CAUSES.indexOf('throne') ? 'because.throne' : 'because.war'), words: (d) => (d.cause === CAUSES.indexOf('throne') ? 'feud.' : 'war.') },
  'war.joined': { ask: asks('call'), words: 'call.' },
  'war.refused': { ask: asks('call'), words: 'call.', against: true },
  'war.ended': { ask: asks('peace'), words: 'peace.' },
  'pact.signed': { ask: asks('pact'), words: 'term.' },
  'pact.ended': { ask: asks('end'), words: 'opinion.', against: true },
  'kingdom.united': { ask: asks('union'), words: 'term.' },
  'city.revolted': { ask: asks('loyalty'), words: 'loyalty.', against: true, note: sunk },
  'city.returned': { ask: asks('loyalty'), words: 'loyalty.', against: true, note: sunk },
  'ruler.deposed': { ask: (d) => t('because.loyalty', { name: String(d.seat) }), words: 'loyalty.', against: true, note: sunk },
  'kingdom.split': { ask: (d, s) => t('because.feud', { rival: person(s, d, 'rival', 'rivalId') }), words: 'feud.' },
  'ruler.crowned': {
    ask: (d, s) => t('because.claim', { name: person(s, d, 'name', 'person') }), words: 'claimant.',
    note: (d, s) => (d.second === '' ? t('because.claim.only') : t('because.claim.next', { second: person(s, d, 'second', 'secondId'), lead: signed(Number(d.lead)) })),
  },
  'person.wed': { ask: (d, s) => wooing(s, Number(d.by), Number(d.person) === d.by ? Number(d.other) : Number(d.person)), words: 'suit.', note: only },
  'house.wed': { ask: (d, s) => wooing(s, Number(d.by), Number(d.oneId) === d.by ? Number(d.otherId) : Number(d.oneId)), words: 'suit.', note: only },
  'faith.split': { ask: asks('apart'), words: 'schism.', fine: true },
  'crown.faith': { ask: (d, s) => t('because.sermon', { name: person(s, d, 'name', 'person') }), words: 'plea.', note: howOf },
  'city.faith': { ask: () => '', words: '', note: (d) => t('because.believers', { n: d.n, all: d.all, name: d.name }) },
  'army.melted': { ask: () => t('because.melted'), words: 'desert.', against: true },
  'city.bought': { ask: () => t('because.sale'), words: 'sale.' },
  'league.founded': { ask: (d) => t('because.league', { name: String(d.name) }), words: 'league.reason.' },
  'league.joined': { ask: (d) => t('because.league', { name: String(d.name) }), words: 'league.reason.' },
  'coalition.formed': { ask: (d) => t('because.coalition', { first: String(d.first) }), words: 'fear.' },
  'culture.born': { ask: asks('apart'), words: 'drift.', fine: true },
  'city.culture': { ask: () => '', words: '', note: (d) => t('because.customs', { n: d.n, all: d.all, name: d.name }) },
  'city.captured': { ask: asks('fate'), words: 'fate.' },
  'city.razed': { ask: asks('fate'), words: 'fate.' },
  'city.locked': { ask: asks('lock'), words: 'lock.' },
  'dragon.raid': { ask: (d) => t('because.dragon', { name: d.name, city: d.city }), words: 'dragon.aim.' },
};

const wooing = (s: Sim, one: number, other: number): string => t('because.wed', { one: s.folk.get(one)?.name ?? '', other: s.folk.get(other)?.name ?? '' });

/** Causes of war stand beside the other reasons for one, and have words of their own. */
const wordOf = (words: string, key: string): StrKey => (key.startsWith('cause.') ? key : words + key) as StrKey;
const upper = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

function weighed(label: string, text: string, words: string, note = '', fine = false): Grounds | null {
  if (text === '' && note === '') return null;
  const all = breakdown(label, reasonsIn(text), (key) => wordOf(words, key), (sum) => (sum >= 0 ? 'good' : 'bad'), fine);
  return { ...all, items: all.items.map((item) => ({ ...item, label: upper(item.label) })), note };
}

/** Why it came to something, or null if nobody had to decide anything. */
export function groundsOf(s: Sim, type: EventType, d: EventData): Grounds | null {
  const { [type]: ground } = GROUNDS;
  const text = String(d.because ?? '');
  if (!ground) return null;
  const { ask, words, note, fine } = ground;
  // Only what was weighed has somebody who came second.
  const more = text === '' && type === 'ruler.crowned' ? '' : (note?.(d, s) ?? '');
  return weighed(ask(d, s), text, typeof words === 'string' ? words : words(d), more, fine);
}

/** What spoke most for what happened, or against what broke: at most three reasons, for a message. */
export function gistOf(type: EventType, d: EventData = {}): Item[] {
  const { [type]: ground } = GROUNDS;
  const reasons = reasonsIn(String(d.because ?? ''));
  if (!ground) return [];
  const { words, fine, against } = ground;
  const side = against ? -1 : 1;
  const before = typeof words === 'string' ? words : words(d);
  return reasons.filter(({ points }) => points * side > 0).slice(0, GIST).map(({ key, points }) => ({ label: upper(t(wordOf(before, key))), points: fine ? signedFine(points) : signed(points), good: points > 0 }));
}

/** What one of the two saw in the other. */
export const groundsOfWedding = (s: Sim, p: Person, { to, by, why, because }: Marriage): Grounds | null =>
  weighed(wooing(s, by, by === p.id ? to : p.id), because, 'suit.', why === 'only' ? t('because.wed.only') : '');

/** What opened somebody's heart to a sermon. */
export const groundsOfBelief = ({ name, belief }: Person): Grounds | null => weighed(t('because.sermon', { name }), belief?.because ?? '', 'plea.');

/** "A spark +12, old friends +9": the same in one line, for a row of the Inspector. */
export function listOf(text: string, words: 'suit.' | 'plea.' | 'schism.' | 'drift.' | 'claimant.', fine = false): string {
  const list = reasonsIn<MatchKey>(text).map(({ key, points }) => `${t(wordOf(words, key))} ${fine ? signedFine(points) : signed(points)}`).join(', ');
  return list === '' ? '' : `${upper(list)}.`;
}
