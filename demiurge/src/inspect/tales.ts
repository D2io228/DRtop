import { customWords } from './customs';
import { WAVE_CAUSES } from '../physics/GreatWaves';
import { floodSource } from '../physics/Origin';
import { CAUSES, CHRONICLE, CLASS_DEFS, ERAS, NAVY, RACES, RANKS, TITLES, type FormKey, type OrganKey, type DangerKey, type FaithKind, type FeastKey, type TenetKey } from '../engine/config';
import { DEFS } from '../sim/Kinds';
import type { EventData } from '../engine/EventBus';
import type { PeerKey } from '../society/Peerage';
import type { Sim } from '../engine/Sim';
import { agree, t, type StrKey, type StrParams } from '../engine/strings';
import type { ToastTone } from '../engine/Toasts';
import type { Entry } from '../chronicle/Chronicle';
import { factOf, type FactType, type Subject, type SubjectKind } from '../chronicle/Subjects';
import { isAlive } from '../dragon/Dragon';
import { lives } from '../folk/Person';
import type { IconId } from '../render/icons';
import { boatName } from './boat';
import { dateOf } from './course';
import { articled, formName, lawName } from './laws';
import { groundsOf, type Grounds } from './grounds';
import { epithetOf, nameById, realmName } from './names';
import { whatFell, whySlide } from './slopes';
import { years } from './tile';
import type { EndKey } from '../trade/Route';

/** What a line is about. The player can leave out whole topics. */
export const TOPICS = ['war', 'crown', 'city', 'faith', 'folk', 'doom'] as const;
export type TopicId = (typeof TOPICS)[number];

/** What a great storm took, in words: "4 houses, 2 ships and 11 lives". */
export function tollOf(d: EventData): string {
  const parts: string[] = [];
  for (const [key, n] of [['houses', Number(d.houses)], ['boats', Number(d.boats)], ['people', Number(d.people)]] as const) {
    if (n > 0) parts.push(t(n === 1 ? `toll.${key}.one` : `toll.${key}`, { n }));
  }
  return parts.length < 2 ? (parts[0] ?? t('toll.nothing')) : t('toll.and', { first: parts.slice(0, -1).join(', '), last: parts[parts.length - 1] });
}

/** A piece of a sentence: plain words, or a name that leads to its own story. */
export type Span = string | { readonly text: string; readonly to: SubjectKind; readonly id: number; readonly gone: boolean };

/** One thing that happened, ready to be read. */
export interface TaleLine {
  readonly key: string;
  /** "Spring 31". */
  readonly when: string;
  readonly icon: IconId;
  readonly tone: ToastTone;
  readonly weight: number;
  readonly spans: readonly Span[];
  /** Where it happened; null when it was nowhere in particular. */
  readonly at: { readonly x: number; readonly y: number } | null;
  /** What it was weighed by; null when nobody had to decide anything. */
  readonly why: Grounds | null;
}

/** Names that lead somewhere: placeholder → what bears the name. */
export type Bearers = Readonly<Record<string, Subject & { /** Use the name as it is given, without titles. */ readonly plain?: true }>>;

/** Is there still somebody or something of this name in the world? */
export function goneOf(s: Sim, to: SubjectKind, id: number): boolean {
  switch (to) {
    case 'person': { const p = s.folk.get(id); return !p || !lives(p); }
    case 'city': return s.cities.get(id) === null;
    case 'realm': return s.kingdoms.get(id) === null;
    case 'house': return (s.houses.get(id)?.ended ?? 0) >= 0;
    case 'faith': return (s.faiths.get(id)?.lost ?? 0) >= 0;
    case 'culture': return (s.cultures.get(id)?.lost ?? 0) >= 0;
    case 'plague': return (s.plagues.get(id)?.over ?? 0) >= 0;
    case 'line': return (s.families.line(id)?.ended ?? 0) >= 0;
    case 'dragon': return !s.dragons.list.some((d) => d.id === id && isAlive(d));
  }
}

/** How somebody or something is called in the middle of a sentence. */
const calledIn = (s: Sim, to: SubjectKind, id: number, name: string): string => (to === 'person' ? nameById(s, id, name) : to === 'realm' || to === 'faith' ? realmName(name) : name);

const upper = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);
const textOf = (span: Span): string => (typeof span === 'string' ? span : span.text);

/** Which form of a sentence was used last. Within one story no form follows itself. */
export type Voice = Map<StrKey, number>;

/** One of several ways to say the same thing. The same thing is always said in the same way. */
function formOf(key: StrKey, turn: number, voice?: Voice): string {
  const forms = t(key).split(' | ');
  let form = (turn + key.length) % forms.length;
  if (voice?.get(key) === form) form = (form + 1) % forms.length;
  voice?.set(key, form);
  return forms[form];
}

/** Puts a sentence together from its form, its words and its names. Forms take turns: `turn` = how often something like it was told before. */
export function compose(s: Sim, key: StrKey, turn: number, words: StrParams, bearers: Bearers = {}, voice?: Voice): Span[] {
  const spans: Span[] = [];
  let last = '';
  for (const part of formOf(key, turn, voice).split(/(\{\w+\})/)) {
    const name = /^\{(\w+)\}$/.exec(part)?.[1];
    if (name === undefined) {
      if (part !== '') spans.push(agree(part, last));
      continue;
    }
    const { [name]: word = '' } = words;
    const text = (last = typeof word === 'number' ? word.toLocaleString('en') : word);
    if (text === '') continue;
    const { [name]: who } = bearers;
    if (!who || who.id <= 0) spans.push(text);
    else spans.push({ text: who.plain ? text : calledIn(s, who.to, who.id, text), to: who.to, id: who.id, gone: goneOf(s, who.to, who.id) });
  }
  /** Whether a sentence starts with this part. */
  const starts = (k: number): boolean => k === 0 || /[.!] $/.test(textOf(spans[k - 1]));
  return spans.map((span, k) => (typeof span !== 'string' ? (starts(k) ? { ...span, text: upper(span.text) } : span) : k === 0 ? upper(span) : span));
}

/** The words of a sentence without its links. */
export const plain = (spans: readonly Span[]): string => spans.map(textOf).join('');

type Said = readonly [key: StrKey, words?: StrParams, bearers?: Bearers];
interface Teller {
  readonly icon: IconId | ((d: EventData) => IconId);
  readonly tone: ToastTone;
  readonly topic: TopicId;
  readonly say: (d: EventData, s: Sim, e: Entry) => Said;
}
const STORIES = ['burned', 'felled', 'died', 'full'] as const;
const teller = (icon: Teller['icon'], tone: ToastTone, topic: TopicId, say: Teller['say']): Teller => ({ icon, tone, topic, say });

/** "nobody", "1 person", "12 people". */
export const people = (n: number): string => (n === 0 ? t('tale.nobody') : n === 1 ? t('legend.political.person') : t('legend.political.people', { n: n.toLocaleString('en') }));
export const lasted = (n: number): string => (n < 1 ? t('tale.months') : years(n));
const isWild = (d: EventData): boolean => d.place === '' || d.place === undefined;
const beast = (d: EventData): string => t(`species.${DEFS[Number(d.species)].key}.many`).toLowerCase();
/** What the valley above a flood has to do with it. */
const storyIn = (d: EventData): string => {
  const story = STORIES.find((id) => id === d.story);
  return story ? t(`tale.flood.story.${story}`, { year: Number(d.year) }) : '';
};
const undeath = (d: EventData): boolean => d.kind === 1;
const sick = (d: EventData): IconId => (undeath(d) ? 'undead' : 'plague');

/** What a disaster has cost, as a sentence of its own. */
function toll(d: EventData): string {
  const [dead, ruined] = [Number(d.dead), Number(d.ruined ?? 0)];
  return t(ruined === 0 ? 'tale.toll.dead' : dead === 0 ? 'tale.toll.ruined' : 'tale.toll.both', { dead, ruined });
}

/** How somebody came to a crown. */
function crowned(d: EventData, s: Sim): Said {
  const after = String(d.after ?? '');
  const house = s.houses.get(Number(d.house));
  const words = { after };
  switch (d.claim) {
    case 'founder': return ['tale.crown.founder', words];
    case 'council': return [after === '' ? 'tale.crown.founder' : 'tale.crown.council', words];
    case 'strongest': return ['tale.crown.strongest', words];
    case 'elected': return ['tale.crown.elected', words];
    case 'rival': return ['tale.crown.rival', words];
    case 'rebel': return ['tale.crown.rebel', words];
    case 'revolt': return ['tale.crown.revolt', words];
    case 'plot': return ['tale.crown.plot', words];
    case 'share': return ['tale.crown.share', words];
    default: return d.line === 1 || !house ? ['tale.crown.heir', words] : ['tale.crown.house', { ...words, house: house.name }, { house: { to: 'house', id: house.id } }];
  }
}

/** How a war came to its end. */
function warOver(d: EventData): StrKey {
  if (d.loser === '') return d.winner === '' ? 'tale.war.even' : 'tale.war.alone';
  if (typeof d.creed === 'string' && d.creed !== '') return 'tale.war.won.creed';
  return d.throne === 1 ? 'tale.war.won.throne' : d.cities === d.loser ? 'tale.war.won.all' : d.cities !== '' ? 'tale.war.won.cities' : d.vassal === 1 ? 'tale.war.won.vassal' : d.tribute === 1 ? 'tale.war.won.tribute' : 'tale.war.won';
}

/** Ends of a boat that have words of their own. */
const FATES: ReadonlySet<string> = new Set(['storm', 'fire', 'lightning', 'meteor', 'dragon', 'war', 'wave', 'whirlpool']);

/** What is said about each kind of event, and how it is shown. */
const TELLERS: Record<FactType, Teller> = {
  'age.begun': teller('hourglass', 'info', 'crown', () => ['tale.age']),
  'fire.ended': teller('fire', 'warning', 'doom', (d) => [isWild(d) ? 'tale.fire.wild' : 'tale.fire', { n: d.tiles }]),
  'species.extinct': teller('paw', 'danger', 'doom', (d) => ['tale.species.extinct', { species: beast(d) }]),
  'species.returned': teller('paw', 'success', 'doom', (d) => ['tale.species.returned', { species: beast(d) }]),
  'species.arrived': teller('paw', 'info', 'doom', (d) => ['tale.species.arrived', { species: beast(d) }]),
  'bridge.fell': teller('collapse', 'warning', 'doom', (d) => [d.name ? 'tale.bridge.city' : 'tale.bridge', { n: people(Number(d.n)) }]),
  'ice.broke': teller('blizzard', 'warning', 'doom', (d) => ['tale.ice', { n: people(Number(d.n)) }]),
  'shock.over': teller('meteor', 'danger', 'doom', (d) => [Number(d.houses) > 0 ? 'tale.shock.houses' : 'tale.shock', { trees: d.trees, houses: t(Number(d.houses) === 1 ? 'tale.gale.house' : 'tale.gale.many', { n: Number(d.houses) }), dead: people(Number(d.killed)) }]),
  'veil.began': teller('climate', 'danger', 'doom', (d) => ['tale.veil', { light: d.light }]),
  'age.passed': teller('hourglass', 'info', 'doom', (d) => [Number(d.cities) > 1 ? 'tale.ages.peoples' : Number(d.cities) === 1 ? 'tale.ages.town' : 'tale.ages', { n: Number(d.years).toLocaleString('en'), name: d.name }]),
  'veil.over': teller('climate', 'success', 'doom', (d) => [Number(d.lost) > 0 ? 'tale.veil.over.lost' : Number(d.cities) > 0 ? 'tale.veil.over.hunger' : 'tale.veil.over', { age: years(Number(d.years)), cities: d.cities, lost: d.lost }]),
  firewhirl: teller('fire', 'danger', 'doom', () => ['tale.firewhirl']),
  'hail.fell': teller('blizzard', 'warning', 'doom', (d) => [Number(d.roofs) >= 3 ? 'tale.hail.roofs' : 'tale.hail', { size: d.size }]),
  'dust.over': teller('tornado', 'warning', 'doom', () => ['tale.dust']),
  'sea.risen': teller('shallowWater', 'warning', 'doom', () => ['tale.sea.risen']),
  'sea.fallen': teller('shallowWater', 'info', 'doom', () => ['tale.sea.fallen']),
  'river.cutoff': teller('river', 'info', 'doom', (d) => [isWild(d) ? 'tale.river.cutoff.wild' : 'tale.river.cutoff']),
  'river.captured': teller('river', 'info', 'doom', (d) => [isWild(d) ? 'tale.river.captured.wild' : 'tale.river.captured']),
  'lake.formed': teller('shallowWater', 'info', 'doom', (d) => [isWild(d) ? 'tale.lake.wild' : 'tale.lake']),
  'storm.hit': teller('lightning', 'warning', 'doom', (d) => [d.burns === 1 ? 'tale.storm.burns' : 'tale.storm']),
  'meteor.impact': teller('meteor', 'danger', 'doom', (d, _, e) => {
    const n = Number(d.killed);
    return [isWild(d) ? 'tale.meteor.wild' : 'tale.meteor', { victims: t(n === 0 ? 'tale.victims.none' : n === 1 ? 'tale.victims.one' : 'tale.victims.many', { n }).split(' | ')[e.id % 2] }];
  }),

  'climate.turned': teller('climate', 'danger', 'doom', (d) => [d.cause === 'iceAge' ? 'tale.climate.iceAge' : 'tale.climate.heatwave']),
  'climate.over': teller('climate', 'success', 'doom', (d) => [d.cause === 'iceAge' ? 'tale.climate.iceAge.over' : 'tale.climate.heatwave.over']),
  'drought.began': teller('heatwave', 'warning', 'doom', () => ['tale.drought']),
  'river.flood': teller('river', 'warning', 'doom', (d) => [d.houses === 0 ? `tale.flood.${floodSource(d.source)}` : `tale.flood.${floodSource(d.source)}.houses`, { story: storyIn(d) }]),

  'blizzard.began': teller('blizzard', 'danger', 'doom', () => ['tale.blizzard.began']),
  'blizzard.over': teller('blizzard', 'danger', 'doom', (d) => {
    const n = Number(d.people) || 0;
    return [d.name === '' ? 'tale.blizzard.wild' : n === 0 ? 'tale.blizzard.fields' : n === 1 ? 'tale.blizzard.one' : 'tale.blizzard', { n }];
  }),
  'water.watch': teller('river', 'info', 'doom', () => ['tale.watch']),
  'dike.closed': teller('river', 'success', 'city', () => ['tale.dike']),
  'wave.rose': teller('greatWave', 'danger', 'doom', () => ['tale.wave.rose']),
  'wave.over': teller('greatWave', 'danger', 'doom', (d) => {
    const cause = WAVE_CAUSES.find((id) => id === d.cause) ?? 'god';
    return [Number(d.houses) + Number(d.people) + Number(d.boats) === 0 ? 'tale.wave.idle' : d.name === '' ? 'tale.wave.wild' : `tale.wave.${cause}`, { toll: tollOf(d) }];
  }),
  'tempest.began': teller('tempest', 'danger', 'doom', () => ['tale.tempest.began']),
  'tempest.landed': teller('tempest', 'danger', 'doom', () => ['tale.tempest.landed']),
  'tempest.over': teller('tempest', 'danger', 'doom', (d) => [Number(d.houses) + Number(d.people) + Number(d.boats) > 0 ? (d.name === '' ? 'tale.tempest.wild' : 'tale.tempest') : 'tale.tempest.idle', { toll: tollOf(d) }]),
  'tornado.began': teller('tornado', 'danger', 'doom', () => ['tale.tornado.began']),
  'tornado.over': teller('tornado', 'danger', 'doom', (d) => {
    const [houses, killed] = [Number(d.houses) || 0, Number(d.killed) || 0];
    const toll = [
      ...(houses === 0 ? [] : [t(houses === 1 ? 'tale.tornado.house' : 'tale.tornado.houses', { n: houses })]),
      ...(killed === 0 ? [] : [t(killed === 1 ? 'tale.tornado.life' : 'tale.tornado.lives', { n: killed })]),
    ];
    return [d.name === '' ? 'tale.tornado.wild' : 'tale.tornado', { toll: toll.length === 0 ? t('tale.tornado.nothing') : toll.join(t('tale.tornado.and')) }];
  }),

  'gale.over': teller('wind', 'warning', 'doom', (d) => {
    const [houses, trees, crops] = [Number(d.houses) || 0, Number(d.trees) || 0, Number(d.crops) || 0];
    if (d.name === '') return ['tale.gale.wild', { n: trees }];
    if (houses > 0) return ['tale.gale.houses', { houses: t(houses === 1 ? 'tale.gale.house' : 'tale.gale.many', { n: houses }) }];
    return crops > trees ? ['tale.gale.crops'] : ['tale.gale.trees', { n: trees }];
  }),

  'city.founded': teller('house', 'success', 'city', (d) => [d.from === '' ? 'tale.city.founded' : 'tale.city.founded.from']),
  'city.grown': teller('house', 'success', 'city', (d) => [`tale.city.grown.${RANKS[Number(d.rank)].key}`]),
  'city.abandoned': teller('house', 'danger', 'city', () => ['tale.city.abandoned']),
  'city.famine': teller('house', 'danger', 'city', (d) => [d.why === 'veil' ? 'tale.city.famine.veil' : d.why === 'cold' ? 'tale.city.famine.cold' : d.why === 'drought' || d.why === 'heat' ? 'tale.city.famine.dry' : d.why === 'flood' ? 'tale.city.famine.flood' : 'tale.city.famine']),
  'city.left': teller('house', 'danger', 'city', (d) => [d.why === 'veil' ? (d.to === '' ? 'tale.left.veil' : 'tale.left.veil.to') : d.why === 'cold' ? (d.to === '' ? 'tale.left.cold' : 'tale.left.cold.to') : d.why === 'drought' || d.why === 'heat' ? (d.to === '' ? 'tale.left.dry' : 'tale.left.dry.to') : d.to === '' ? 'tale.left' : 'tale.left.to']),
  'raid.struck': teller('swords', 'danger', 'war', (d) => ['tale.raid.struck', { people: people(Number(d.people)) }]),
  'raid.beaten': teller('swords', 'success', 'war', () => ['tale.raid.beaten']),
  'grudge.begun': teller('swords', 'warning', 'crown', (d) => [d.why === 'felling' ? 'tale.grudge.felling' : 'tale.grudge']),

  'kingdom.founded': teller('crown', 'success', 'crown', (d) => [d.name === d.seat ? 'tale.kingdom.founded.city' : 'tale.kingdom.founded']),
  'kingdom.capital': teller('crown', 'info', 'crown', () => ['tale.kingdom.capital']),
  'kingdom.fallen': teller('crown', 'danger', 'crown', (d) => [d.by === '' ? 'tale.kingdom.fallen' : 'tale.kingdom.fallen.by']),
  'kingdom.split': teller('crown', 'danger', 'crown', () => ['tale.kingdom.split']),
  'kingdom.united': teller('pact', 'success', 'crown', (d) => [d.sworn === 1 ? 'tale.kingdom.united' : 'tale.kingdom.united.throne']),
  'era.reached': teller('book', 'success', 'crown', (d) => [d.first === 1 ? 'tale.era.first' : 'tale.era', { era: t(`era.${ERAS[Number(d.era)].key}`) }]),
  'ruler.crowned': teller('crown', 'info', 'crown', crowned),
  'ruler.died': teller('crown', 'warning', 'crown', (d) => ['tale.ruler.died', { cause: t(`end.${d.cause as 'age'}`), age: lasted(Number(d.age)), years: lasted(Number(d.years)) }]),
  'ruler.deposed': teller('crown', 'danger', 'crown', () => ['tale.ruler.deposed']),
  'ruler.maddened': teller('madness', 'danger', 'crown', () => ['tale.ruler.maddened']),
  'pact.signed': teller('pact', 'success', 'crown', (d) => [`tale.pact.${d.kind as 'trade'}`]),
  'pact.ended': teller('pact', 'warning', 'crown', (d) => [`tale.pact.over.${d.relation as 'trade'}`]),

  'war.declared': teller('swords', 'danger', 'war', (d) => ['tale.war.declared', { why: t(`cause.${CAUSES[Number(d.cause)]}.for`) }]),
  'war.joined': teller('swords', 'warning', 'war', () => ['tale.war.joined']),
  'war.refused': teller('swords', 'info', 'war', () => ['tale.war.refused']),
  'war.ended': teller('peace', 'success', 'war', (d) => [warOver(d)]),
  'army.marches': teller((d) => (Number(d.prey) > 0 ? 'dragon' : 'swords'), 'warning', 'war', (d) => [d.own === 1 ? 'tale.army.home' : 'tale.army', { people: people(Number(d.people)) }]),
  'battle.begun': teller('swords', 'danger', 'war', () => ['tale.battle.begun']),
  'battle.ended': teller('swords', 'warning', 'war', (d) => [d.fallen === 0 ? 'tale.battle.bloodless' : Number(d.people) >= CHRONICLE.battle[1] ? 'tale.battle.great' : 'tale.battle', { n: d.people, lives: d.fallen === 1 ? t('tale.life') : t('tale.lives', { n: Number(d.fallen) }) }]),
  'general.fell': teller('swords', 'warning', 'war', () => ['tale.general.fell']),
  'siege.begun': teller('swords', 'danger', 'war', (d) => ['tale.siege.begun', { people: people(Number(d.people)) }]),
  'siege.lifted': teller('swords', 'success', 'war', () => ['tale.siege.lifted']),
  'city.captured': teller('swords', 'danger', 'war', (d) => [d.from === d.name ? 'tale.city.captured' : 'tale.city.captured.from']),
  'city.razed': teller('fire', 'danger', 'war', () => ['tale.city.razed']),
  'city.freed': teller('swords', 'success', 'war', () => ['tale.city.freed']),
  'refugees.fled': teller('house', 'warning', 'war', (d) => [d.to === '' ? 'tale.refugees.nowhere' : 'tale.refugees', { people: people(Number(d.people)) }]),
  'army.landed': teller('boat', 'danger', 'war', (d) => ['tale.army.landed', { people: people(Number(d.people)) }]),
  'sea.battle': teller('boat', 'warning', 'war', (d) => {
    const n = Number(d.sunk) + Number(d.own);
    const lives = Number(d.fallen) === 1 ? t('tale.life') : t('tale.lives', { n: Number(d.fallen) });
    const ships = t(`tale.sea.${n === 1 ? 'ship' : 'ships'}${d.fallen === 0 ? '.dry' : ''}`, { n, lives });
    return [n === 0 ? 'tale.sea.battle.even' : n >= NAVY.battle.great ? 'tale.sea.battle.great' : 'tale.sea.battle', { lives, ships }];
  }),
  'city.ceded': teller('house', 'info', 'crown', (d) => [d.from === '' ? 'tale.city.ceded.new' : d.from === d.name ? 'tale.city.ceded.seat' : 'tale.city.ceded']),
  'city.revolted': teller('swords', 'danger', 'crown', (d) => [Number(d.cities) > 1 ? 'tale.city.revolted.more' : d.name === d.to ? 'tale.city.revolted.same' : 'tale.city.revolted', { why: t(`why.revolt.${d.why as 'habit'}`) }]),
  'city.returned': teller('swords', 'danger', 'crown', () => ['tale.city.returned']),

  'faith.founded': teller('revelation', 'info', 'faith', (d) => [isWild(d) ? 'tale.faith.founded.wild' : 'tale.faith.founded', { why: t(`faith.call.${d.why as 'voice'}`) }]),
  'faith.split': teller('revelation', 'warning', 'faith', (d) => ['tale.faith.split', { why: d.why === 'revelation' ? t('faith.call.revelation') : t(`schism.${d.why as 'time'}.why`) }]),
  'faith.lost': teller('revelation', 'warning', 'faith', () => ['tale.faith.lost']),
  'city.faith': teller('revelation', 'info', 'faith', (d) => [d.from === '' ? 'tale.city.faith' : 'tale.city.faith.from']),
  'crown.faith': teller('revelation', 'info', 'faith', (d) => [d.from === '' ? 'tale.crown.faith' : 'tale.crown.faith.from']),
  'house.ended': teller('crown', 'warning', 'folk', (d) => [d.rulers === 1 ? 'tale.house.ended.one' : 'tale.house.ended', { n: d.rulers, years: lasted(Number(d.years)) }]),
  'house.wed': teller('heart', 'success', 'folk', () => ['tale.house.wed']),
  'culture.born': teller('culture', 'info', 'faith', (d) => ['tale.culture.born', { why: t(`drift.${d.why as 'time'}.why`) }]),
  'culture.mixed': teller('culture', 'info', 'faith', () => ['tale.culture.mixed']),
  'culture.custom': teller('culture', 'info', 'faith', (d) => ['tale.culture.custom', { ...customWords(String(d.custom), String(d.choice), String(d.was)), why: d.from === '' ? t('tale.culture.custom.why', { reason: t(`custom.reason.${d.why as 'whim'}`) }) : t('tale.culture.custom.from', { from: String(d.from) }) }]),
  'city.feast': teller('heart', 'success', 'folk', (d) => [d.feast === 'rescue' ? 'tale.city.feast.rescue' : 'tale.city.feast', { feast: t(`feast.${d.feast as FeastKey}`) }]),
  'city.rescued': teller('revelation', 'success', 'faith', (d) => ['tale.city.rescued', { danger: t(`danger.${d.danger as DangerKey}`) }]),
  'faith.reformed': teller('revelation', 'info', 'faith', (d) => [d.kind ? 'tale.faith.reformed.kind' : 'tale.faith.reformed', { kind: d.kind ? t(`creed.${d.kind as FaithKind}.new`) : '', was: t(`tenet.${d.was as TenetKey}`), now: t(`tenet.${d.now as TenetKey}`) }]),
  'culture.lost': teller('culture', 'warning', 'faith', () => ['tale.culture.lost']),
  'city.culture': teller('culture', 'info', 'faith', () => ['tale.city.culture']),
  'person.wed': teller('heart', 'success', 'folk', () => ['tale.person.wed']),
  'person.slew': teller('war', 'warning', 'folk', () => ['tale.person.slew']),
  'realm.coined': teller('crown', 'success', 'crown', () => ['tale.realm.coined']),
  'realm.debased': teller('crown', 'warning', 'crown', () => ['tale.realm.debased']),
  'city.defaulted': teller('house', 'warning', 'city', () => ['tale.city.defaulted']),
  'family.ruined': teller('house', 'warning', 'folk', () => ['tale.family.ruined']),
  'state.formed': teller('crown', 'info', 'crown', (d) => [`tale.state.formed.${d.how as 'grown'}`, { form: articled(formName(d.form as FormKey)) }]),
  'law.passed': teller('pact', 'info', 'crown', (d) => [d.decree === 1 ? 'tale.law.decree' : 'tale.law.passed', { law: lawName(d) }]),
  'law.refused': teller('pact', 'warning', 'crown', (d) => ['tale.law.refused', { law: lawName(d) }]),
  'war.blocked': teller('pact', 'success', 'crown', (d) => ['tale.war.blocked', { body: t(`organ.${d.body as OrganKey}`).toLowerCase() }]),
  'plot.found': teller('war', 'warning', 'crown', (d) => [`tale.plot.found.${d.fate as 'death'}`]),
  'plot.failed': teller('war', 'danger', 'crown', (d) => [`tale.plot.failed.${d.fate as 'death'}`]),
  'crown.laid': teller('crown', 'info', 'crown', () => ['tale.crown.laid']),
  'regent.named': teller('crown', 'info', 'crown', () => ['tale.regent.named']),
  'realm.divided': teller('crown', 'warning', 'crown', () => ['tale.realm.divided']),
  'family.ennobled': teller('laurel', 'success', 'folk', (d) => {
    const why = t(`peer.${d.why as PeerKey}`);
    const from = CLASS_DEFS[Number(d.from)].key;
    return from === 'destitute' || from === 'peasants' || from === 'workers' ? ['tale.family.ennobled.from', { why, from: t(`class.${from}`).toLowerCase() }] : ['tale.family.ennobled', { why }];
  }),
  'family.disgraced': teller('house', 'warning', 'folk', () => ['tale.family.disgraced']),
  'clan.head': teller('laurel', 'info', 'folk', () => ['tale.clan.head']),
  'clan.ended': teller('house', 'warning', 'folk', () => ['tale.clan.ended']),
  'clan.feud': teller('war', 'warning', 'folk', () => ['tale.clan.feud']),
  'clan.peace': teller('pact', 'success', 'folk', (d) => [`tale.clan.peace.${d.how as 'time'}`, { years: lasted(Number(d.years)) }]),
  'person.divorced': teller('heart', 'warning', 'folk', () => ['tale.person.divorced']),
  'person.titled': teller('laurel', 'info', 'folk', (d) => ['tale.person.titled', { title: epithetOf(Number(d.title)), why: t(`epithet.${TITLES[Number(d.title)].key}.why`) }, { name: { to: 'person', id: Number(d.person), plain: true } }]),
  'hero.fell': teller('hero', 'warning', 'folk', (d) => [isWild(d) ? 'tale.hero.fell.wild' : 'tale.hero.fell', { n: d.kills }]),

  'plague.begun': teller(sick, 'danger', 'doom', (d) => {
    const wild = d.town === '';
    return [undeath(d) ? (wild ? 'tale.undead.begun.wild' : 'tale.undead.begun') : wild ? 'tale.plague.begun.wild' : 'tale.plague.begun', { why: t(`plague.origin.${d.why as 'crowd'}`) }];
  }),
  'plague.reached': teller('plague', 'warning', 'doom', (d) => [d.person === '' ? 'tale.plague.reached' : 'tale.plague.reached.by']),
  'plague.over': teller(sick, 'success', 'doom', (d) => [undeath(d) ? 'tale.undead.over' : 'tale.plague.over', { people: people(Number(d.dead)), years: lasted(Math.round(Number(d.years))) }]),
  'city.locked': teller('house', 'info', 'doom', (d) => [d.plague === '' || d.from === '' ? 'tale.city.locked.plain' : 'tale.city.locked']),

  'quake.struck': teller('earthquake', 'warning', 'doom', (d) => {
    const n = Number(d.dead);
    return [n > 0 ? (isWild(d) ? 'tale.quake.killed.wild' : 'tale.quake.killed') : isWild(d) ? 'tale.quake.wild' : 'tale.quake'];
  }),
  'city.quaked': teller('earthquake', 'danger', 'doom', (d) => ['tale.city.quaked', { toll: toll(d) }]),
  'volcano.born': teller('volcano', 'danger', 'doom', (d) => [d.island !== '' ? 'tale.volcano.born.sea' : isWild(d) ? 'tale.volcano.born' : 'tale.volcano.born.near']),
  'volcano.stirs': teller('volcano', 'warning', 'doom', () => ['tale.volcano.stirs']),
  'volcano.woke': teller('volcano', 'danger', 'doom', (d) => [Number(d.years) < 1 ? 'tale.volcano.woke.soon' : 'tale.volcano.woke', { years: lasted(Number(d.years)) }]),
  'volcano.ended': teller('volcano', 'info', 'doom', (d) => [Number(d.dead) + Number(d.ruined) > 0 ? 'tale.volcano.ended.toll' : 'tale.volcano.ended', { toll: toll(d) }]),
  'city.scorched': teller('volcano', 'danger', 'doom', (d) => ['tale.city.scorched', { toll: toll(d) }]),
  'island.formed': teller('island', 'success', 'doom', () => ['tale.island']),
  'slide.fell': teller('slide', 'danger', 'doom', (d) => {
    const cost = Number(d.dead) + Number(d.ruined);
    const wild = isWild(d) ? '.wild' : '';
    const key = cost > 0 ? (d.city === '' ? `tale.slide.killed${wild}` : 'tale.slide.city') : d.dam === 1 ? `tale.slide.dam${wild}` : d.roads === 1 && wild === '' ? 'tale.slide.road' : d.fields === 1 && wild === '' ? 'tale.slide.fields' : `tale.slide${wild}`;
    return [key as 'tale.slide', { what: whatFell(String(d.kind)), why: whySlide(d as { spark: string; wood: string; year: number }), toll: toll(d) }];
  }),
  'sea.taken': teller('boat', 'success', 'folk', (d) => [d.first === 1 ? 'tale.sea.first' : 'tale.sea.taken', { people: t(`species.${RACES[Number(d.race)].key}.many`).toLowerCase() }]),
  'boat.lost': teller('boat', 'warning', 'folk', (d) => [
    FATES.has(String(d.cause)) ? `tale.boat.lost.${d.cause as 'fire'}` : 'tale.boat.lost', { boat: boatName(Number(d.race), Number(d.boat)), crew: people(Number(d.people)) },
  ]),

  'dock.lost': teller('boat', 'warning', 'city', () => ['tale.dock.lost']),
  'route.opened': teller('caravan', 'success', 'city', (d) => [d.sea === 1 ? 'tale.route.sea' : 'tale.route.land']),
  'route.closed': teller('caravan', 'warning', 'city', (d) => [`tale.route.over.${d.why as EndKey}`, { gone: d.gone, age: lasted(Number(d.years)) }]),
  'caravan.robbed': teller('caravan', 'danger', 'war', (d) => [d.byId === 0 ? 'tale.caravan.army' : 'tale.caravan.robbed', { by: d.byId === 0 ? realmName(String(d.by)) : d.by }]),

  'dragon.came': teller('dragon', 'danger', 'doom', () => ['tale.dragon.came']),
  'dragon.raid': teller('dragon', 'danger', 'doom', () => ['tale.dragon.raid']),
  'dragon.beaten': teller('dragon', 'success', 'doom', () => ['tale.dragon.beaten']),
  'dragon.slain': teller('dragon', 'success', 'doom', (d) => [d.slayer === '' ? 'tale.dragon.slain' : d.realm === '' ? 'tale.dragon.slain.lone' : 'tale.dragon.slain.by', { people: people(Number(d.people)) }]),
};

/** Of what happens on the same day, some things come after the others. */
const LATER: Partial<Record<FactType, number>> = { 'ruler.crowned': 1, 'crown.faith': 1, 'refugees.fled': 1, 'kingdom.fallen': 1, 'city.grown': 1, 'island.formed': 1, 'person.titled': 2 };
export const inOrder = (entries: readonly Entry[]): Entry[] => entries.toSorted((a, b) => a.tick - b.tick || (LATER[a.type] ?? 0) - (LATER[b.type] ?? 0));

export const topicOf = (type: FactType): TopicId => TELLERS[type].topic;

/** The sentence for one entry, with everything around it. */
export function tellEntry(s: Sim, entry: Entry, voice?: Voice): TaleLine {
  const { id, nth, type, tick, weight, x, y, data } = entry;
  const { icon, tone, say } = TELLERS[type];
  const [key, words, more] = say(data, s, entry);
  const bearers: Record<string, Bearers[string]> = {};
  for (const [name, [to, at]] of Object.entries(factOf(type).refs)) bearers[name] = { to, id: Number(data[at] ?? 0) };
  return { key: `e${id}`, when: dateOf(tick), icon: typeof icon === 'function' ? icon(data) : icon, tone, weight, spans: compose(s, key, nth, { ...data, ...words }, { ...bearers, ...more }, voice), at: x < 0 ? null : { x, y }, why: groundsOf(s, type, data) };
}
