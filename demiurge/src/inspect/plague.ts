import { FIRST_RACE, PLAGUES, QUARANTINE, RACES } from '../engine/config';
import { yearOf } from '../engine/Calendar';
import type { Sim } from '../engine/Sim';
import { t } from '../engine/strings';
import type { City } from '../civ/City';
import type { Person } from '../folk/Person';
import { illOf, progressOf, tollOf } from '../plague/Illness';
import { kindOf, type Plague } from '../plague/Plague';
import { weighLock } from '../plague/Quarantine';
import { sumOf, type Reason } from '../realm/Opinions';
import { STATE } from '../sim/Creatures';
import type { InspectorModel, InspectorRow, PersonLink } from './model';
import { nameById, personLinks } from './names';
import { signed } from './stores';
import { followActions } from './creature';
import { percent, years } from './tile';

/** Cities listed at most. */
const TOWNS = 8;

export const plagueLink = ({ id, name, over }: Plague): PersonLink => ({ id, name, gone: over >= 0, to: 'plague' });
const heavy = <K extends string>(list: Array<Reason<K>>): Array<Reason<K>> => list.sort((a, b) => Math.abs(b.points) - Math.abs(a.points));

/** What somebody has, how far along they are, and what it will take from them. */
export function illnessRows(s: Sim, i: number): InspectorRow[] {
  const { pool } = s.animals;
  const p = s.folk.of(s, i);
  const ill = illOf(p);
  const plague = s.plagues.get(pool.ill[i]);
  if (!ill || !plague) return immuneRows(s, p);
  const n = yearOf(ill.since);
  const from = ill.by === 0 ? t('inspect.ill.nobody', { n }) : t('inspect.ill.from', { name: nameById(s, ill.by, ''), n });
  const reasons: Parameters<typeof tollOf>[4] = [];
  const toll = Math.round(tollOf(s, i, plague, ill, reasons));
  const over = progressOf(ill, s.tick);
  const left = Math.round(toll * (1 - over));
  const health = Math.max(1, Math.round(pool.health[i] * 100));
  const items = `${heavy(reasons).map(({ key, points }) => `${t(`toll.${key}`)} ${signed(points)}`).join(', ')}.`;
  return [
    { label: t('inspect.ill'), value: '', links: [plagueLink(plague)], bar: over, tone: 'bad', why: s.tick < ill.from ? t('inspect.ill.hatch', { from }) : from },
    { label: t('inspect.ill.toll'), value: t('inspect.ill.toll.value', { n: toll }), why: t(left < health ? 'inspect.ill.toll.lives' : 'inspect.ill.toll.dies', { left, health, items }) },
  ];
}

/** What somebody has been through and will never get again. */
export function immuneRows(s: Sim, p: Person): InspectorRow[] {
  const past = p.ills.filter(({ end }) => end >= 0 && end !== p.died).map(({ plague }) => s.plagues.get(plague)).filter((plague): plague is Plague => plague !== null);
  return past.length === 0 ? [] : [{ label: t('inspect.ill.had'), value: '', links: past.slice(-3).map(plagueLink), why: t('inspect.ill.had.why') }];
}

/** Did somebody stay in the grave? */
export function afterRow(s: Sim, { after }: Person): InspectorRow[] {
  if (!after) return [];
  const [n, to] = [yearOf(after.since), yearOf(after.until)];
  const label = t('soul.after');
  if (after.until < 0) return [{ label, value: t('soul.after.walks', { n }), why: t('soul.after.walks.why') }];
  return [{ label, value: t('soul.after.rest', { n }), why: after.by === 0 ? t('soul.after.rest.why', { to }) : t('soul.after.rest.by', { name: nameById(s, after.by, ''), to }) }];
}

/** The sick of a city, and whether its gates are open. Nothing to say in good times. */
export function healthSection(s: Sim, c: City): InspectorModel['sections'] {
  const people = Math.max(1, c.members.length);
  const plague = s.plagues.get(c.plague);
  const rows: InspectorRow[] = [];
  if (c.sick > 0) {
    rows.push({ label: t('inspect.city.sick'), value: t('inspect.city.sick.value', { n: c.sick, people }), bar: c.sick / people, tone: 'bad' });
    if (plague) rows.push({ label: t('inspect.city.sick.of'), value: '', links: [plagueLink(plague)] });
  }
  const reasons = s.plagues.rages ? weighLock(s, c) : [];
  if (reasons.length > 0) {
    const items = heavy(reasons).map(({ key, points }) => `${t(`lock.${key}`)} ${signed(points)}`).join(', ');
    const sum = sumOf(reasons);
    rows.push({
      label: t('inspect.city.gates'), value: t(c.locked === 0 ? 'inspect.city.gates.open' : 'inspect.city.gates.locked'), bar: Math.max(0, Math.min(1, sum / QUARANTINE.from)), tone: c.locked === 0 ? 'plain' : 'fair',
      why: t('inspect.city.gates.why', { items, from: QUARANTINE.from }),
    });
  }
  return rows.length === 0 ? [] : [{ label: t('inspect.health.title'), rows }];
}

/** Everything about a sickness: what it has done, where it came from, and which way it went. */
export function describePlague(s: Sim, plague: Plague): InspectorModel {
  const { id, name, kind, since, over, sick, caught, dead, well, risen, felled, walking, strain, towns, why, place, patient } = plague;
  const undeath = kindOf(plague) === 'undeath';
  const done = dead + well;
  const now: InspectorRow[] = [];
  if (over < 0) {
    if (undeath) now.push({ label: t('plague.walking'), value: walking.toLocaleString('en') });
    now.push({ label: t('plague.sick'), value: sick === 0 ? t('plague.sick.none') : sick.toLocaleString('en'), why: sick > 0 ? t('plague.sick.why') : undefined });
  }
  const toll: InspectorRow[] = [
    { label: t('plague.caught'), value: caught.toLocaleString('en') },
    { label: t('plague.dead'), value: dead.toLocaleString('en'), why: done > 0 && !undeath ? t('plague.dead.why', { n: Math.round((dead / done) * 100) }) : undefined },
    { label: t('plague.well'), value: well.toLocaleString('en'), why: t('plague.well.why') },
  ];
  if (undeath) toll.push({ label: t('plague.risen'), value: risen.toLocaleString('en') }, { label: t('plague.felled'), value: felled.toLocaleString('en'), why: t('plague.felled.why') });
  const { [kind]: def } = PLAGUES;
  toll.push({ label: t('plague.strain'), value: t(strain > def.strain / 3 ? 'plague.strain.grim' : strain < -def.strain / 3 ? 'plague.strain.mild' : 'plague.strain.usual'), why: t('plague.strain.why', { n: def.toll + strain }) });
  const roots: InspectorRow[] = [{ label: t('plague.why'), value: '', why: capital(t(`plague.origin.${why}`)) }];
  const home = s.cities.get(plague.city);
  roots.push(home ? { label: t('plague.place'), value: '', links: [{ id: home.id, name: home.name, gone: false, to: 'city' }] } : { label: t('plague.place'), value: place === '' ? t('plague.place.wild') : place });
  if (patient !== 0) roots.push({ label: t('plague.patient'), value: '', links: personLinks(s, patient) });
  const sections: InspectorModel['sections'] = [];
  if (now.length > 0) sections.push({ label: t('plague.now'), rows: now });
  sections.push({ label: t('plague.toll'), rows: toll }, { label: t('plague.origin'), rows: roots });
  if (towns.length > 0) sections.push({ label: t('plague.way'), rows: wayRows(s, plague) });
  const words = { n: yearOf(since), from: yearOf(since), to: yearOf(over) };
  return {
    key: `plague ${id}`,
    title: name,
    subtitle: t(undeath ? (over < 0 ? 'plague.subtitle.undead' : 'plague.subtitle.undead.over') : over < 0 ? 'plague.subtitle' : 'plague.subtitle.over', words),
    icon: undeath ? 'undead' : 'plague',
    sections,
    actions: [{ id: 'flyTo', labelKey: 'inspect.flyTo', descKey: 'inspect.flyTo.desc' }],
  };
}

const capital = (text: string): string => `${text.charAt(0).toUpperCase()}${text.slice(1)}.`;

/** From city to city, in the order of its coming. */
function wayRows(s: Sim, { towns }: Plague): InspectorRow[] {
  const rows = towns.slice(0, TOWNS).map(({ city, name, since, by, dead }, k): InspectorRow => {
    const n = yearOf(since);
    const bearer = by === 0 ? '' : nameById(s, by, '');
    const standing = s.cities.get(city) !== null;
    return {
      label: standing ? '' : name, links: standing ? [{ id: city, name, gone: false, to: 'city' }] : undefined, value: dead > 0 ? t('plague.way.dead', { n: dead }) : '',
      why: k === 0 ? `${t('plague.way.nobody', { n })} ${capital(t('plague.way.first'))}` : bearer === '' ? t('plague.way.nobody', { n }) : t('plague.way.by', { n, name: bearer }),
    };
  });
  if (towns.length > TOWNS) rows.push({ label: '', value: t('plague.way.more', { n: towns.length - TOWNS }) });
  return rows;
}

/** Somebody who was a person once. */
export function describeRisen(s: Sim, i: number, following: boolean): InspectorModel {
  const { pool } = s.animals;
  const p = s.folk.get(pool.who[i]);
  const plague = s.plagues.get(pool.ill[i]);
  const race = t(`adjective.${RACES[pool.variant[i] >> 1].key}`).toLowerCase();
  const gone = pool.state[i] === STATE.dead;
  const rows: InspectorRow[] = [];
  if (!gone) {
    const health = Math.max(0, pool.health[i]);
    rows.push({ label: t('inspect.health'), value: percent(health), bar: health, tone: 'plain' });
    rows.push({ label: t('risen.crumbles'), value: years(Math.max(1, Math.ceil(pool.life[i] - pool.age[i]))), why: t('risen.crumbles.why') }, doingRow(s, i));
  }
  if (pool.kills[i] > 0) rows.push({ label: t('risen.kills'), value: String(pool.kills[i]) });
  const roots: InspectorRow[] = [{ label: t('risen.was'), value: p ? '' : t('risen.was.nobody'), links: p ? personLinks(s, p.id) : undefined }];
  if (plague) roots.push({ label: t('risen.part'), value: '', links: [plagueLink(plague)] });
  return {
    key: `creature ${pool.handle(i)}`,
    title: p ? t('risen.title', { name: p.name }) : t('risen.title.nobody'),
    subtitle: p?.after ? t('risen.subtitle', { race, n: yearOf(p.after.since) }) : t('risen.subtitle.nobody', { race }),
    icon: 'undead',
    sections: [{ label: t('inspect.body'), rows }, { label: t('inspect.life'), rows: roots }],
    actions: followActions(following),
  };
}

function doingRow(s: Sim, i: number): InspectorRow {
  const { pool } = s.animals;
  const label = t('risen.doing');
  if (pool.state[i] === STATE.sleep) return { label, value: t('risen.climb') };
  const j = pool.resolve(pool.target[i]);
  if (j >= 0 && pool.species[j] >= FIRST_RACE && pool.who[j] !== 0) return { label, value: t('risen.chase'), why: t('risen.chase.why', { name: nameById(s, pool.who[j], '') }) };
  const c = s.cities.get(pool.spot[i]);
  return c ? { label, value: t('risen.walk', { city: c.name }), why: t('risen.walk.why') } : { label, value: t('risen.wander'), why: t('risen.wander.why') };
}
