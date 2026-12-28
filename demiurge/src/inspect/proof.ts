import { LEGENDS } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { t } from '../engine/strings';
import type { Entry } from '../chronicle/Chronicle';
import type { Subject, SubjectKind } from '../chronicle/Subjects';
import type { Kingdom } from '../civ/Kingdoms';
import { storyLines, storyOf } from './story';
import { plain, tellEntry, type TaleLine } from './tales';

/** What a reader would stumble over: a broken or repeated sentence, a wrong order, somebody who acts after their end, a war without one, a link to nowhere, a life or a kingdom nobody can follow. */
export type FlawKey = 'text' | 'echo' | 'order' | 'after' | 'war' | 'link' | 'lost';
export interface Flaw {
  readonly key: FlawKey;
  readonly text: string;
}

/** The whole Chronicle, read from the first page to the last. */
export interface Proof {
  /** Events in the Chronicle, and those with a place to fly to or a name to click. */
  events: number;
  live: number;
  /** Sentences on all pages; pages; names one can click; sentences with an answer to "Why?". */
  lines: number;
  pages: number;
  links: number;
  whys: number;
  /** Rulers who were looked up, and people of renown. */
  rulers: number;
  legends: number;
  readonly flaws: Flaw[];
}

/** Whatever ends the story of a kingdom, and whatever begins it. */
const ENDS: ReadonlySet<string> = new Set(['kingdom.fallen', 'kingdom.united']);
const BEGINNINGS: ReadonlySet<string> = new Set(['kingdom.founded', 'kingdom.split', 'city.revolted']);
/** What somebody can only do while they are alive. */
const DEEDS: ReadonlySet<string> = new Set(['ruler.crowned', 'person.wed', 'person.titled', 'army.marches', 'crown.faith', 'faith.founded', 'faith.split']);

const sound = (text: string): boolean => text.length >= 8 && !/[{}|]|undefined|NaN| {2}/.test(text) && /^["\p{Lu}\d]/u.test(text) && /[.!?"]$/.test(text);

/** Reads everything the Chronicle can tell, follows every link, and notes what does not fit together. */
export function proofread(s: Sim): Proof {
  const { entries, annals } = s.chronicle;
  const proof: Proof = { events: entries.length, live: 0, lines: 0, pages: 0, links: 0, whys: 0, rulers: 0, legends: 0, flaws: [] };
  const flaw = (key: FlawKey, text: string): void => {
    proof.flaws.push({ key, text: t(`proof.${key}`, { text }) });
  };
  /** Every page once; those at the end have not been read yet. Families are long: no page is read inside of another. */
  const pages = new Map<string, readonly TaleLine[]>();

  const read = (lines: readonly TaleLine[]): void => {
    let last = '';
    for (const { spans, when, why } of lines) {
      const text = plain(spans);
      proof.lines++;
      if (!sound(text)) flaw('text', text);
      if (`${when} ${text}` === last) flaw('echo', text);
      last = `${when} ${text}`;
      const names = spans.filter((span) => typeof span !== 'string');
      proof.links += names.length;
      if (why) proof.whys++;
      if (why && !sound(`${why.label}.`) && why.items.length > 0) flaw('text', why.label);
      for (const { to, id, text: name } of names) if (open(to, id).length === 0) flaw('link', name);
    }
  };

  /** Puts a page on the pile, unless it was there before; its lines. */
  function open(to: SubjectKind, id: number): readonly TaleLine[] {
    const key = `${to} ${id}`;
    const old = pages.get(key);
    if (old) return old;
    const lines = storyLines(s, { to, id });
    pages.set(key, lines);
    if (lines.length > 0 && storyOf(s, { to, id }).name === '') flaw('lost', key);
    return lines;
  }

  const book = entries.map((entry) => tellEntry(s, entry));
  proof.live = book.filter(({ spans, at }) => at || spans.some((span) => typeof span !== 'string')).length;
  read(book);
  for (const [n, entry] of entries.entries()) {
    if (n > 0 && entry.tick < entries[n - 1].tick) flaw('order', plain(book[n].spans));
    if (entry.subjects.some((subject) => entry.tick > endOf(s, entry, subject))) flaw('after', plain(book[n].spans));
  }
  const wars = (type: Entry['type']): Set<number> => new Set(entries.filter((entry) => entry.type === type).map(({ data }) => Number(data.war)));
  const [begun, over] = [wars('war.declared'), wars('war.ended')];
  for (const { type, data } of entries) {
    const war = Number(data.war);
    if (type === 'war.declared' ? over.has(war) === Boolean(s.wars.get(war)) : type === 'war.ended' && !begun.has(war)) flaw('war', `${data.from} – ${data.to}`);
  }

  for (const { of, gone } of annals.realms.values()) if (of.proclaimed) follow(of, gone);
  for (const house of s.houses.all) if (house && open('house', house.id).length === 0) flaw('lost', house.name);
  for (const p of s.folk.all) {
    if (!p || p.renown < LEGENDS.from) continue;
    proof.legends++;
    if (open('person', p.id).length === 0) flaw('lost', p.name);
  }
  // The pile grows while it is read.
  for (const lines of pages.values()) read(lines);
  proof.pages = pages.size;
  return proof;

  /** From its founding to its end, and through the lives of everybody who has ruled it. */
  function follow(k: Kingdom, gone: number): void {
    open('realm', k.id);
    const tale = s.chronicle.tale('realm', k.id)?.entries ?? [];
    if (!tale.some(({ type }) => BEGINNINGS.has(type)) || (gone >= 0 && !tale.some(({ type }) => ENDS.has(type)))) flaw('lost', k.name);
    for (const { person, name } of k.reigns) {
      proof.rulers++;
      if (!s.folk.get(person) || open('person', person).length === 0) flaw('lost', name);
    }
  }
}

/** Until when somebody or something could be part of what happened. */
function endOf(s: Sim, { type }: Entry, { to, id }: Subject): number {
  // A time may well be named after a kingdom that has fallen, and settlers may outlive the town they set out from.
  if (type === 'age.begun' || type === 'city.founded') return Infinity;
  const died = to === 'person' && DEEDS.has(type) ? (s.folk.get(id)?.died ?? -1) : -1;
  const gone = to === 'realm' ? (s.chronicle.annals.realms.get(id)?.gone ?? -1) : to === 'city' ? (s.chronicle.annals.cities.get(id)?.gone ?? -1) : -1;
  return died >= 0 ? died : gone >= 0 ? gone : Infinity;
}
