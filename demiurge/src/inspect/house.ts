import { CLAIMS, LAWS, RACES, TICKS_PER_YEAR, type LawKey } from '../engine/config';
import { yearOf } from '../engine/Calendar';
import type { Sim } from '../engine/Sim';
import { t } from '../engine/strings';
import type { Kingdom } from '../civ/Kingdoms';
import { lives, type Person } from '../folk/Person';
import { heldFor, type House, type Reign } from '../realm/Houses';
import { claimants, lawOf, type Claimant } from '../realm/Succession';
import type { InspectorModel, InspectorRow, PersonLink, TreeRow } from './model';
import { listOf } from './grounds';
import { fullName, nameById, personLinks } from './names';
import { signed } from './stores';
import { years } from './tile';

/** Rows of a family tree at most. */
const ROWS = 90;
/** Renown from which somebody of a common family is kept in its tree. */
const KNOWN = 20;
/** Places in line that are told. */
const LINE = 5;

const linkTo = (p: Person): PersonLink => ({ id: p.id, name: fullName(p), gone: !lives(p) });
export const houseLink = ({ id, name, ended }: House): PersonLink => ({ id, name: t('house.name', { name }), gone: ended >= 0, to: 'house' });
const span = (from: number, to: number): string => t('house.span', { from: yearOf(from), to: yearOf(to) });

/** Born and died; whoever is older than the world keeps the first to themselves. */
function lifeOf(p: Person): string {
  if (lives(p)) return p.born < 0 ? t('house.span.old') : t('house.span.alive', { n: yearOf(p.born) });
  return p.born < 0 ? t('house.span.died', { n: yearOf(p.died) }) : span(p.born, p.died);
}

/** The founder, their children, and theirs: everybody who ruled or lives, and those in between. The others are counted. */
export function familyTree(s: Sim, house: Pick<House, 'members' | 'reigns'>): TreeRow[] {
  const members = house.members.map((id) => s.folk.get(id)).filter((p): p is Person => p !== null);
  const kin = new Set(house.members);
  const ruled = new Set(house.reigns.map(({ person }) => person));
  const parentOf = (p: Person): Person | null => s.folk.get(kin.has(p.father) ? p.father : kin.has(p.mother) ? p.mother : 0);
  const keep = new Set<number>();
  const mark = (test: (p: Person) => boolean): void => {
    for (const p of members) if (test(p)) for (let q: Person | null = p; q && !keep.has(q.id); q = parentOf(q)) keep.add(q.id);
  };
  mark((p) => ruled.has(p.id));
  if (house.reigns.length === 0) mark((p) => p.renown >= KNOWN);
  // First the living closest to the crown, then the others, as long as there is room.
  for (const branch of [1, 2]) if (keep.size + members.filter((p) => lives(p) && (p.branch === branch || house.reigns.length === 0)).length <= ROWS) mark((p) => lives(p) && (p.branch <= branch || house.reigns.length === 0));
  const rows: TreeRow[] = [];
  const grow = (p: Person, depth: number): void => {
    const children = members.filter((child) => parentOf(child) === p).sort((a, b) => a.born - b.born || a.id - b.id);
    const shown = children.filter(({ id }) => keep.has(id));
    const other = s.folk.get(p.marriages.at(-1)?.to ?? 0);
    rows.push({ depth, person: linkTo(p), spouse: other ? linkTo(other) : undefined, span: lifeOf(p), crowned: ruled.has(p.id), more: children.length - shown.length });
    for (const child of shown) grow(child, depth + 1);
  };
  for (const p of members) if (keep.has(p.id) && !parentOf(p)) grow(p, 0);
  return rows;
}

/** How somebody came to a throne, everything that spoke for them, and who came close. */
export function claimOf(s: Sim, { claim, after, because, second, secondId, lead }: Reign): string {
  const list = listOf(because, 'claimant.');
  const next = list === '' || second === '' ? '' : t('because.claim.next', { second: nameById(s, secondId, second), lead: signed(lead) });
  return [t(`claim.${CLAIMS[claim]}`, { name: after }), list, next].filter((text) => text !== '').join(' ');
}

/** "12–40 Berlyn the Bold: Heir of …" */
export function reignRow(s: Sim, reign: Reign, realm: string): InspectorRow {
  const { person, name, since, until } = reign;
  return {
    label: until < 0 ? t('house.span.reign', { n: yearOf(since) }) : span(since, until), value: personLinks(s, person) ? '' : name, links: personLinks(s, person),
    why: realm === '' ? claimOf(s, reign) : `${realm} ${claimOf(s, reign)}`,
  };
}

/** Everybody who has worn the crown of a kingdom, the last one first. */
export const reignRows = (s: Sim, k: Kingdom): InspectorRow[] => (k.reigns.length < 2 ? [] : [...k.reigns].reverse().map((reign) => reignRow(s, reign, '')));

export function describeHouse(s: Sim, house: House): InspectorModel {
  const race = t(`adjective.${RACES[house.race].key}`);
  const thrones = s.kingdoms.list.filter((k) => k.ruler && k.reigns.at(-1)?.until === -1 && s.houses.on(k) === house);
  const bonds = s.houses.all.filter((other): other is House => other !== null && other !== house && other.ended < 0 && s.houses.bound(house.id, other.id));
  const lost = Math.max(...house.reigns.map(({ until }) => until));
  const about: InspectorRow[] = [
    { label: t('house.founder'), value: '', links: personLinks(s, house.founder), why: t('house.founder.why', { place: house.place, n: yearOf(house.since) }) },
    thrones.length > 0 ? { label: t('house.thrones'), value: '', links: thrones.map(({ id, name }) => ({ id, name, gone: false, to: 'realm' })) }
      : { label: t('house.thrones'), value: t('house.thrones.none'), why: t('house.thrones.none.why', { n: yearOf(lost) }) },
    house.ended >= 0 ? { label: t('house.living'), value: t('house.living.none'), why: t('house.living.none.why', { n: yearOf(house.ended) }) }
      : { label: t('house.living'), value: String(house.living), why: t('house.living.why') },
  ];
  if (bonds.length > 0) about.push({ label: t('house.bonds'), value: '', links: bonds.map(houseLink), why: t('house.bonds.why') });
  const tree = familyTree(s, house);
  return {
    key: `house ${house.id}`,
    title: t('house.name', { name: house.name }),
    subtitle: house.ended >= 0 ? t('house.subtitle.gone', { race, from: yearOf(house.since), to: yearOf(house.ended) }) : t('house.subtitle', { race, n: yearOf(house.since) }),
    arms: { seed: house.arms, race: house.race },
    sections: [
      { label: t('house.about'), rows: about },
      { label: t('house.rulers'), rows: [...house.reigns].reverse().map((reign) => reignRow(s, reign, `${reign.realm}.`)) },
      { label: t('house.tree'), rows: tree.length > 0 ? [] : [{ label: t('house.tree.none'), value: '' }], tree },
    ],
    actions: [{ id: 'flyTo', labelKey: 'inspect.flyTo', descKey: 'inspect.flyTo.desc' }],
  };
}

/** The house somebody belongs to, and why. */
export function houseRow(s: Sim, p: Person): InspectorRow[] {
  const house = s.houses.get(p.house);
  if (!house) return [];
  return [{ label: t('inspect.house'), value: '', links: [houseLink(house)], arms: { seed: house.arms, race: house.race }, why: t(house.founder === p.id ? 'inspect.house.founder' : `inspect.house.${p.branch as 0 | 1 | 2}`) }];
}

const reasonsOf = ({ reasons }: Claimant): string => {
  const text = reasons.map(({ key, points }) => t('heir.item', { key: t(`claimant.${key}`), n: signed(points) })).join(', ');
  return `${text.charAt(0).toUpperCase()}${text.slice(1)}.`;
};

/** A law in words. */
export const lawText = (law: LawKey): { value: string; why: string } => ({ value: t(`law.${law}`), why: t(`law.${law}.why`) });
export const lawAt = (n: number): LawKey => LAWS[n];

/** The house on a throne, the law by which it is handed on, and who is next. */
export function throneRows(s: Sim, k: Kingdom): InspectorRow[] {
  const house = s.houses.on(k);
  const { value, why } = lawText(lawOf(s, k));
  const rows: InspectorRow[] = [];
  if (house) rows.push({ label: t('inspect.house'), value: '', links: [houseLink(house)], arms: { seed: house.arms, race: house.race }, why: t('inspect.house.on.why', { years: years(Math.max(1, Math.floor(heldFor(s, k) / TICKS_PER_YEAR))), n: house.reigns.findIndex((reign) => reign === k.reigns.at(-1)) + 1 }) });
  rows.push({ label: t('law'), value, why: t('law.why', { law: why, culture: s.cultures.of(s, k.id)?.name ?? '' }) });
  const next = claimants(s, k).find(({ i }) => s.animals.pool.handle(i) !== k.ruler?.handle);
  if (!next) return [...rows, { label: t('heir'), value: t('heir.none'), why: t('heir.none.why') }];
  return [...rows, { label: t('heir'), value: '', links: [linkTo(s.folk.of(s, next.i))], why: reasonsOf(next) }];
}

/** The place of somebody in the line to the throne of their kingdom, if it is one of the first. */
export function claimRows(s: Sim, i: number): InspectorRow[] {
  const { pool } = s.animals;
  const k = s.kingdoms.get(s.cities.get(pool.city[i])?.realm ?? 0);
  if (!k?.proclaimed || !k.ruler || k.ruler.handle === pool.handle(i)) return [];
  const list = claimants(s, k).filter((one) => pool.handle(one.i) !== k.ruler?.handle);
  const n = list.findIndex((one) => one.i === i);
  if (n < 0 || n >= LINE) return [];
  return [{ label: t('inspect.claim'), value: n === 0 ? t('inspect.claim.first') : t('inspect.claim.place', { n: n + 1 }), why: reasonsOf(list[n]) }];
}
