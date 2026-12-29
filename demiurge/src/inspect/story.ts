import { ADULT, LEGENDS, RACES, RANKS, TITLES } from '../engine/config';
import { yearOf } from '../engine/Calendar';
import type { Sim } from '../engine/Sim';
import { t, type StrKey } from '../engine/strings';
import type { Annal } from '../chronicle/Annals';
import type { Age } from '../chronicle/Ages';
import type { Entry } from '../chronicle/Chronicle';
import type { Subject } from '../chronicle/Subjects';
import type { Kingdom } from '../civ/Kingdoms';
import { fameOf } from '../folk/Deeds';
import { likenessOf, type Likeness } from '../folk/Guise';
import { ageOf, type Person } from '../folk/Person';
import type { IconId } from '../render/icons';
import { dateOf } from './course';
import { curveOf } from './stats';
import { natureOf } from './crown';
import { describeCulture } from './culture';
import { deedText } from './deeds';
import { describeFaith } from './faith';
import { describeHouse } from './house';
import { greatest, relativesOf, type Relative } from './legends';
import { lifeOf } from './life';
import type { Arms, InspectorModel } from './model';
import { epithetOf, fullName } from './names';
import { describeLine } from './line';
import { describePlague } from './plague';
import { goneOf, inOrder, people, tellEntry, type Span, type TaleLine, type Voice } from './tales';

/** Something worth knowing before the story begins. */
export interface Fact {
  readonly label: string;
  readonly spans: readonly Span[];
  readonly why?: string;
}

export interface PersonCard {
  readonly likeness: Likeness;
  readonly family: readonly Relative[];
  /** Relatives who are not shown. */
  readonly more: number;
}

/** Everything that is remembered of one person, city, kingdom … */
export interface StoryView extends Subject {
  readonly name: string;
  readonly subtitle: string;
  readonly icon: IconId;
  readonly arms: Arms | null;
  /** The face of a person, and their family. */
  readonly card: PersonCard | null;
  /** How many people a kingdom, a faith or a culture had, season by season. */
  readonly curve: readonly number[];
  /** Number of the banner color + 1, 0 = no banner. */
  readonly color: number;
  readonly facts: readonly Fact[];
  readonly gone: boolean;
  /** Is there a page about it outside of the Chronicle? */
  readonly page: boolean;
}

/** One age, and what happened in it. */
export interface AgeGroup {
  readonly key: string;
  readonly name: string;
  readonly span: string;
  /** What it is remembered for; empty for the first ones. */
  readonly why: string;
  readonly lines: readonly TaleLine[];
}

/** One kingdom in the list of all there ever were. */
export interface RealmStoryRow {
  readonly id: number;
  readonly name: string;
  readonly race: number;
  readonly color: number;
  readonly span: string;
  readonly best: string;
  readonly gone: boolean;
}

export function spanOf(from: number, to: number): string {
  if (to < 0) return t('chronicle.span.now', { from: yearOf(from) });
  return yearOf(from) === yearOf(to) ? t('chronicle.span.one', { from: yearOf(from) }) : t('chronicle.span', { from: yearOf(from), to: yearOf(to) });
}

/** "5 battles, 3 cities taken": what an age is remembered for. */
export const whyOf = ({ why }: Age): string =>
  why.filter(({ points }) => points > 0).map(({ key, n }) => t((n === 1 && key.includes('.') ? `age.why.${key}.one` : `age.why.${key}`) as StrKey, { n })).join(', ');

const cities = (n: number): string => (n === 1 ? t('legend.political.city') : t('legend.political.cities', { n }));

/** Every kingdom there ever was: first those that stand, the largest first; then the fallen, the last one first. */
export function realmStories(s: Sim): RealmStoryRow[] {
  return [...s.chronicle.annals.realms.values()]
    .filter(({ of }) => of.proclaimed)
    .sort((a, b) => Number(a.gone >= 0) - Number(b.gone >= 0) || (a.gone < 0 ? b.of.people - a.of.people : b.gone - a.gone) || a.of.id - b.of.id)
    .map(({ of, gone, people: most, best }) => ({
      id: of.id, name: of.name, race: of.race, color: of.color, gone: gone >= 0,
      span: t(gone < 0 ? 'chronicle.realm.living' : 'chronicle.realm.gone', { from: yearOf(of.founded), to: yearOf(Math.max(0, gone)) }),
      best: t('chronicle.realm.best', { people: people(most), cities: cities(best.cities) }),
    }));
}

/** Lines of the whole world, put under the ages in which they happened. */
export function worldStory(s: Sim, entries: readonly Entry[]): AgeGroup[] {
  const groups: Array<{ age: Age; lines: TaleLine[] }> = [];
  for (const entry of entries) {
    const age = s.chronicle.ages.at(entry.tick);
    const last = groups.at(-1);
    const group = last?.age === age ? last : { age, lines: [] };
    if (group !== last) groups.push(group);
    group.lines.push(tellEntry(s, entry));
  }
  return groups.map(({ age, lines }) => ({ key: `age ${age.id}`, name: age.name, span: spanOf(age.since, age.until), why: whyOf(age), lines }));
}

const link = (s: Sim, to: Subject['to'], id: number, text: string): Span => ({ text, to, id, gone: goneOf(s, to, id) });

/** Names, separated by commas. */
const names = (list: readonly Span[]): Span[] => list.flatMap((span, n) => (n === 0 ? [span] : [', ', span]));

function height({ people: most, best }: Annal<unknown>, realm: boolean): Fact {
  return { label: t('story.height'), spans: [people(most)], why: t(realm ? 'story.height.why' : 'story.height.city.why', { cities: cities(best.cities), date: dateOf(best.at) }) };
}

const empty = (to: Subject['to'], id: number, name: string, icon: IconId): StoryView => ({ to, id, name, subtitle: '', icon, arms: null, card: null, curve: [], color: 0, facts: [], gone: true, page: false });

function realmStory(s: Sim, id: number, name: string): StoryView {
  const annal = s.chronicle.annals.realms.get(id);
  if (!annal) return empty('realm', id, name, 'crown');
  const { of, gone } = annal;
  const facts: Fact[] = [height(annal, true)];
  const rulers = rulersOf(s, of);
  if (rulers.length > 0) facts.push({ label: t('story.rulers'), spans: names(rulers) });
  const words = { race: t(`adjective.${RACES[of.race].key}`), from: yearOf(of.founded), to: yearOf(Math.max(0, gone)) };
  return { ...empty('realm', id, of.name, 'crown'), color: of.color, curve: curveOf(s, 'realms', id), subtitle: t(gone < 0 ? 'story.sub.realm' : 'story.sub.realm.gone', words), facts, gone: gone >= 0, page: gone < 0 };
}

const rulersOf = (s: Sim, { reigns }: Kingdom): Span[] => reigns.map(({ person, name }) => {
  const p = s.folk.get(person);
  return p ? link(s, 'person', person, fullName(p)) : name;
});

function cityStory(s: Sim, id: number, name: string): StoryView {
  const annal = s.chronicle.annals.cities.get(id);
  if (!annal) return empty('city', id, name, 'house');
  const { of, gone } = annal;
  const facts: Fact[] = [height(annal, false)];
  const realm = s.chronicle.annals.realms.get(of.realm);
  if (realm?.of.proclaimed) facts.push({ label: t(gone < 0 ? 'story.realm' : 'story.realm.last'), spans: [link(s, 'realm', of.realm, realm.of.name)] });
  const words = { race: t(`adjective.${RACES[of.race].key}`), rank: t(`rank.${RANKS[of.rank].key}`), from: yearOf(of.founded), to: yearOf(Math.max(0, gone)) };
  return { ...empty('city', id, of.name, 'house'), color: gone < 0 ? of.color : 0, subtitle: t(gone < 0 ? 'story.sub.city' : 'story.sub.city.gone', words), facts, gone: gone >= 0, page: gone < 0 };
}

function personStory(s: Sim, p: Person): StoryView {
  const { key } = RACES[p.race];
  const sex = t(ageOf(s, p) < ADULT[p.race] ? (p.female ? 'sex.girl' : 'sex.boy') : p.female ? 'sex.woman' : 'sex.man');
  const words = { race: t(`adjective.${key}`), sex, from: yearOf(Math.max(0, p.born)), to: yearOf(Math.max(0, p.died)) };
  const old = p.born < 0;
  const subtitle = t(p.died < 0 ? (old ? 'story.sub.person.first' : 'story.sub.person') : old ? 'story.sub.person.gone.first' : 'story.sub.person.gone', words);
  const facts: Fact[] = [{ label: t('story.known'), spans: [t(`fame.${fameOf(p)}`)], why: p.title < 0 ? undefined : t('inspect.fame.title', { title: epithetOf(p.title), why: t(`epithet.${TITLES[p.title].key}.why`) }) }];
  const [best, ...others] = greatest(p).slice(0, LEGENDS.deeds).map(deedText);
  if (best) facts.push({ label: t('story.deeds'), spans: [best], why: others.length > 0 ? t('story.deeds.more', { list: others.join('; ') }) : undefined });
  if (p.traits.length > 0) facts.push({ label: t('story.nature'), spans: [natureOf(p)] });
  const house = s.houses.get(p.house);
  if (house) facts.push({ label: t('inspect.house'), spans: [link(s, 'house', house.id, t('house.name', { name: house.name }))] });
  const { faces, more } = relativesOf(s, p);
  return { ...empty('person', p.id, fullName(p), key), arms: house ? { seed: house.arms, race: house.race } : null, card: { likeness: likenessOf(s, p), family: faces, more }, subtitle, facts, gone: p.died >= 0, page: true };
}

/** What the Inspector says about something serves as its title page. */
function pageStory(s: Sim, { to, id }: Subject, model: InspectorModel | null, name: string, icon: IconId): StoryView {
  if (!model) return empty(to, id, name, icon);
  return { ...empty(to, id, model.title, model.icon ?? icon), arms: model.arms ?? null, subtitle: model.subtitle ?? '', gone: goneOf(s, to, id), page: true };
}

/** Who or what a story is about. */
export function storyOf(s: Sim, of: Subject): StoryView {
  const { to, id } = of;
  const tale = s.chronicle.tale(to, id);
  const name = tale?.name ?? '';
  switch (to) {
    case 'realm': return realmStory(s, id, name);
    case 'city': return cityStory(s, id, name);
    case 'person': { const p = s.folk.get(id); return p ? personStory(s, p) : empty(to, id, name, 'laurel'); }
    case 'house': { const house = s.houses.get(id); return pageStory(s, of, house && describeHouse(s, house), name, 'crown'); }
    case 'faith': { const faith = s.faiths.get(id); return { ...pageStory(s, of, faith && describeFaith(s, faith), name, 'revelation'), curve: curveOf(s, 'faiths', id) }; }
    case 'culture': { const culture = s.cultures.get(id); return { ...pageStory(s, of, culture && describeCulture(s, culture), name, 'culture'), curve: curveOf(s, 'cultures', id) }; }
    case 'plague': { const plague = s.plagues.get(id); return pageStory(s, of, plague && describePlague(s, plague), name, 'plague'); }
    case 'line': { const line = s.families.line(id); return pageStory(s, of, line && describeLine(s, line), name, 'laurel'); }
    case 'dragon': return { ...empty(to, id, name, 'dragon'), subtitle: t('story.sub.dragon', { from: yearOf(tale?.entries[0]?.tick ?? 0) }), gone: goneOf(s, to, id), page: s.dragons.list.some((d) => d.id === id) };
  }
}

/** The lines of a story, oldest first. */
export function storyLines(s: Sim, { to, id }: Subject): TaleLine[] {
  const entries = inOrder(s.chronicle.tale(to, id)?.entries ?? []);
  const p = to === 'person' ? s.folk.get(id) : null;
  const voice: Voice = new Map();
  const lines = p ? lifeOf(s, p, entries) : entries.map((entry) => tellEntry(s, entry, voice));
  // Nobody needs a link to the page they are reading.
  const own = (span: Span): Span => (typeof span !== 'string' && span.to === to && span.id === id ? span.text : span);
  return lines.map((line) => ({ ...line, spans: line.spans.map(own) }));
}
