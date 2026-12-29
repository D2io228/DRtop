import { BUILDINGS, JOBS, RACES } from '../engine/config';
import { yearOf } from '../engine/Calendar';
import type { Sim } from '../engine/Sim';
import { t } from '../engine/strings';
import { toOne } from '../family/Estate';
import type { Family, Line } from '../family/Families';
import { lives, slotOf, type Person } from '../folk/Person';
import { familyTree } from './house';
import type { InspectorModel, InspectorRow, PersonLink } from './model';
import { incomeRows, sumIn } from './money';
import { clanSections } from './society';
import { shareRows } from './court';
import { fullName, personLinks } from './names';

export const lineLink = ({ id, name, ended }: Line): PersonLink => ({ id, name: t('line.name', { name }), gone: ended >= 0, to: 'line' });

/** "2 houses, smithy": buildings by kind. */
function owned(s: Sim, families: readonly Family[]): string {
  const counts = new Map<number, number>();
  for (const { estate } of families) for (const id of estate) {
    const b = s.world.buildings[id];
    if (b) counts.set(b.type, (counts.get(b.type) ?? 0) + 1);
  }
  return [...counts].map(([type, n]) => (n > 1 ? `${n} × ` : '') + t(`building.${BUILDINGS[type].key}`).toLowerCase()).join(', ');
}

/** What somebody shares with the people they live with, and whose name they bear. */
export function householdRows(s: Sim, p: Person): InspectorRow[] {
  const line = s.families.line(p.line);
  const rows: InspectorRow[] = line ? [{ label: t('family.line'), value: '', links: [lineLink(line)], arms: { seed: line.arms, race: line.race }, why: t('family.line.why', { name: line.name, n: line.living, families: line.families }) }] : [];
  const f = lives(p) ? s.families.of(p) : null;
  if (!f) return rows;
  const head = s.folk.get(f.head);
  const n = f.members.length;
  rows.push(
    { label: t('family.home'), value: n === 1 ? t('family.home.one') : t('family.home.many', { n }), why: t('family.home.why', { head: head?.name ?? p.name, trade: t(`job.${JOBS[f.trade]}`) }) },
    { label: t('family.purse'), value: sumIn(s, s.cities.get(f.city), f.purse), why: t('family.purse.why', { custom: t(toOne(s, p) ? 'family.custom.one' : 'family.custom.all') }) },
    ...shareRows(s, f),
    ...incomeRows(s, f),
    { label: t('family.owns'), value: owned(s, [f]) || t('family.owns.none') },
  );
  if (p.affair) rows.push({ label: t('family.affair'), value: '', links: personLinks(s, p.affair.with), why: t('family.affair.why', { name: s.folk.get(p.affair.with)?.name ?? '' }) });
  return rows;
}

/** A family over the generations. */
export function describeLine(s: Sim, line: Line): InspectorModel {
  const homes = s.families.all.filter((f): f is Family => f !== null && f.line === line.id && f.ended < 0);
  const alive = line.members.map((id) => s.folk.get(id)).filter((p): p is Person => p !== null && lives(p));
  const trades = new Map<number, number>();
  for (const f of homes) if (f.trade !== 0) trades.set(f.trade, (trades.get(f.trade) ?? 0) + 1);
  const towns = new Map<number, number>();
  for (const p of alive) {
    const { [slotOf(s, p)]: city } = s.animals.pool.city;
    if (city) towns.set(city, (towns.get(city) ?? 0) + 1);
  }
  const known = line.members.map((id) => s.folk.get(id)).filter((p): p is Person => p !== null && p.renown > 0).sort((a, b) => b.renown - a.renown).slice(0, 5);
  const race = t(`adjective.${RACES[line.race].key}`);
  const rows: InspectorRow[] = [
    { label: t('line.founder'), value: '', links: personLinks(s, line.founder) },
    { label: t('line.living'), value: String(alive.length), why: line.ended >= 0 ? t('line.ended', { n: yearOf(line.ended) }) : t('line.living.why', { all: line.members.length }) },
    { label: t('line.wealth'), value: sumIn(s, s.cities.get(homes[0]?.city ?? 0), homes.reduce((sum, f) => sum + f.purse, 0)), why: t('line.wealth.why', { n: homes.length }) },
    { label: t('line.estate'), value: owned(s, homes) || t('family.owns.none') },
  ];
  if (trades.size > 0) rows.push({ label: t('line.trades'), value: [...trades].sort((a, b) => b[1] - a[1]).map(([job, n]) => `${t(`job.${JOBS[job]}`)}${n > 1 ? ` × ${n}` : ''}`).join(', ') });
  if (towns.size > 0) rows.push({ label: t('line.towns'), value: '', links: [...towns].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([id]) => ({ id, name: s.cities.get(id)?.name ?? '', gone: false, to: 'city' })) });
  if (known.length > 0) rows.push({ label: t('line.known'), value: '', links: known.map((p) => ({ id: p.id, name: fullName(p), gone: !lives(p) })) });
  return {
    key: `line ${line.id}`,
    title: t('line.title', { name: line.name }),
    subtitle: line.since <= 0 ? t('line.subtitle.old', { race }) : t('line.subtitle', { race, n: yearOf(line.since) }),
    arms: { seed: line.arms, race: line.race },
    sections: [...clanSections(s, line.id), { label: t('line.about'), rows }, { label: t('line.tree'), rows: [], tree: familyTree(s, { members: line.members, reigns: [] }) }],
    actions: [],
  };
}
