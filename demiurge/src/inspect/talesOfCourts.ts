import type { MissionKey, TidingKey } from '../engine/config';
import type { EventData, EventType } from '../engine/EventBus';
import { t } from '../engine/strings';
import type { WordKey } from '../court/Tidings';
import type { LapseKey } from '../science/Science';
import type { EndOfMarch } from '../war/Campaigns';
import { findText } from './finds';
import { lasted, people, teller, timeOf, type Teller } from './teller';

const newsOf = (d: EventData): Record<string, string> => ({ news: t(`news.${d.news as TidingKey}`), late: timeOf(Number(d.late ?? 0)), by: d.by === undefined ? '' : t(`news.by.${d.by as WordKey}`) });
const mission = (d: EventData): string => t(`mission.${d.mission as MissionKey}`);

/** What is told about courts, leagues and companies. */
export const COURT_TELLERS = {
  'discovery.made': teller('book', 'success', 'crown', (d) => [`tale.discovery${d.who === '' ? '.nobody' : ''}${d.first === 1 ? '.first' : ''}`, { find: findText(d.find) }]),
  'knowledge.lost': teller('book', 'warning', 'crown', (d) => [d.world === 1 ? 'tale.lost.world' : `tale.lost.${d.why as LapseKey}`, { find: findText(d.find) }]),
  'army.melted': teller('swords', 'warning', 'war', (d) => [`tale.army.melted.${d.why as EndOfMarch}`, { left: people(Number(d.left)), dead: people(Number(d.dead)), people: people(Number(d.people)) }]),
  'captives.taken': teller('swords', 'warning', 'war', (d) => ['tale.captives.taken', { people: people(Number(d.n)), place: d.place }]),
  'captives.exchanged': teller('peace', 'success', 'war', (d) => ['tale.captives.exchanged', { a: d.a, b: d.b }]),
  'captive.ransomed': teller('coins', 'success', 'folk', (d) => ['tale.captive.ransomed', { price: d.price }]),
  'news.heard': teller('envoy', 'info', 'crown', (d) => [d.lost === 1 ? 'tale.news.heard.lost' : 'tale.news.heard', newsOf(d)]),
  'news.caught': teller('envoy', 'warning', 'war', (d) => ['tale.news.caught', { news: t(`news.${d.news as TidingKey}`), by: d.by }]),
  'spy.caught': teller('eye', 'warning', 'crown', (d) => [d.hangs === 1 ? 'tale.spy.caught.hangs' : 'tale.spy.caught', { mission: mission(d) }]),
  'spy.done': teller('eye', 'info', 'crown', (d) => [`tale.spy.${d.what as MissionKey | 'nothing'}`, { town: d.town }]),
  'coalition.formed': teller('pact', 'warning', 'crown', (d) => ['tale.coalition', { names: d.names }]),
  'coalition.ended': teller('pact', 'info', 'crown', (d) => [`tale.coalition.over.${d.why as 'gone' | 'few' | 'old' | 'calm'}`]),
  'city.bought': teller('coins', 'info', 'crown', (d) => ['tale.city.bought', { price: d.price }]),
  'crown.inherited': teller('crown', 'info', 'crown', (d) => ['tale.crown.inherited', { ruler: d.ruler }]),
  'crown.fed': teller('caravan', 'success', 'city', () => ['tale.crown.fed']),
  'league.founded': teller('coins', 'success', 'city', (d) => ['tale.league.founded', { others: d.others, league: d.league }]),
  'league.joined': teller('coins', 'success', 'city', (d) => ['tale.league.joined', { league: d.league, n: d.count }]),
  'league.shuns': teller('coins', 'warning', 'city', (d) => ['tale.league.shuns', { league: d.league }]),
  'league.ended': teller('coins', 'warning', 'city', (d) => ['tale.league.ended', { league: d.league }]),
  'company.founded': teller('coins', 'success', 'city', (d) => ['tale.company.founded', { company: d.company, n: d.count }]),
  'company.post': teller('coins', 'success', 'city', (d) => ['tale.company.post', { company: d.company }]),
  'company.ended': teller('coins', 'warning', 'city', (d) => [d.why === 'broke' ? 'tale.company.broke' : 'tale.company.gone', { company: d.company, years: lasted(Number(d.years)) }]),
} as const satisfies Partial<Record<EventType, Teller>>;

