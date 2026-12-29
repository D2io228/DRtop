import { CLASS_DEFS, DOMAINS } from '../engine/config';
import { yearOf } from '../engine/Calendar';
import type { Sim } from '../engine/Sim';
import { t, type StrKey } from '../engine/strings';
import type { City } from '../civ/City';
import type { Kingdom } from '../civ/Kingdoms';
import type { Family } from '../family/Families';
import type { Person } from '../folk/Person';
import type { Reason } from '../realm/Opinions';
import { allied, type Clan, type Pact } from '../society/Clan';
import { rankOf, weighHonor } from '../society/Honor';
import type { InspectorRow, PersonLink } from './model';
import { sumIn } from './money';
import { personLinks } from './names';
import { percent, tone } from './tile';

const signed = (points: number): string => `${points < 0 ? '−' : '+'}${Math.abs(Math.round(points))}`;
const told = (reasons: ReadonlyArray<Reason>, word: (key: string) => StrKey, by = 1): string =>
  [...reasons].sort((a, b) => Math.abs(b.points) - Math.abs(a.points)).slice(0, 5).map(({ key, points }) => `${t(word(key))} ${signed(points * by)}`).join(', ');

const classWord = (rank: number): string => t(`class.${CLASS_DEFS[rank].key}`);

/** The way of a family through the classes. */
function pastOf({ past }: Family): string {
  if (past.length < 2) return t('inspect.class.always');
  const list = past.slice(0, -1).map(({ rank }, n) => t('inspect.class.step', { name: classWord(rank).toLowerCase(), n: yearOf(past[n + 1].tick) }));
  return t('inspect.class.past', { list: list.join(', ') });
}

/** Where somebody stands among the others. */
export function classRows(s: Sim, p: Person): InspectorRow[] {
  const f = s.families.of(p);
  if (!f) return [];
  return [
    { label: t('inspect.class'), value: classWord(rankOf(s, p)), why: pastOf(f) },
    { label: t('inspect.honor'), value: percent(f.honor), bar: f.honor, tone: tone(f.honor), why: told(weighHonor(s, f), (key) => `honor.${key}` as StrKey, 100) },
  ];
}

const clanLink = (s: Sim, clan: Clan): PersonLink => ({ id: clan.line, name: clan.name, gone: s.clans.of(clan.line) === null, to: 'line' });

/** The people of a town by class, and its great families. */
export function societyRows(s: Sim, c: City): InspectorRow[] {
  const counts = new Uint16Array(CLASS_DEFS.length);
  let all = 0;
  for (const f of s.families.living(c.id)) {
    counts[f.rank] += f.members.length;
    all += f.members.length;
  }
  const rows: InspectorRow[] = [];
  for (let n = counts.length - 1; n >= 0; n--) if (counts[n] > 0) rows.push({ label: classWord(n), value: String(counts[n]), bar: counts[n] / all });
  const clans = [...s.clans.living()].filter(({ seat }) => seat === c.id).sort((a, b) => b.power - a.power).slice(0, 5);
  if (clans.length > 0) rows.push({ label: t('inspect.clans'), value: '', links: clans.map((clan) => clanLink(s, clan)) });
  return rows;
}

/** The great families of a kingdom. */
export function clansOf(s: Sim, k: Kingdom): InspectorRow[] {
  const clans = [...s.clans.living()].filter(({ seat }) => s.cities.get(seat)?.realm === k.id).sort((a, b) => b.power - a.power).slice(0, 6);
  return clans.length === 0 ? [] : [{ label: t('inspect.clans'), value: '', links: clans.map((clan) => clanLink(s, clan)) }];
}

const stateOf = (pact: Pact): string =>
  pact.feud >= 0 ? t('clan.state.feud', { n: yearOf(pact.feud) }) : t(allied(pact) ? 'clan.state.allied' : pact.warmth > 10 ? 'clan.state.warm' : pact.warmth > -15 ? 'clan.state.cool' : 'clan.state.cold');

/** What makes a clan of a line: who leads it, what it is after, and whom it likes. */
export function clanSections(s: Sim, line: number): Array<{ label: string; rows: InspectorRow[] }> {
  const clan = s.clans.of(line);
  if (!clan) return [];
  const c = s.cities.get(clan.seat);
  const other = s.clans.get(clan.whom);
  const before = clan.heads.slice(0, -1).map(({ name }) => name);
  const rows: InspectorRow[] = [
    { label: t('inspect.clan.power'), value: String(Math.round(clan.power)), bar: clan.power / 100, why: t('inspect.clan.power.why') },
    {
      label: t('inspect.clan.head'), value: '', links: personLinks(s, clan.head),
      why: t('inspect.clan.head.why', { n: yearOf(clan.heads.at(-1)?.since ?? 0), before: before.length > 0 ? t('inspect.clan.before', { list: before.join(', ') }) : '' }).trim(),
    },
    { label: t('inspect.clan.rank'), value: classWord(CLASS_DEFS.findIndex(({ key }) => key === (clan.crowned ? 'royal' : clan.noble ? 'nobles' : 'peasants'))) },
    { label: t('inspect.clan.seat'), value: '', links: c ? [{ id: c.id, name: c.name, to: 'city', gone: false }] : [] },
    {
      label: t('inspect.clan.domain'), value: clan.domain < 0 ? t('inspect.clan.none') : t(`domain.${DOMAINS[clan.domain].key}`),
      why: clan.domain < 0 || !c ? undefined : t('inspect.clan.domain.why', { share: percent(clan.share[clan.domain]), city: c.name }),
    },
    { label: t('inspect.clan.chest'), value: sumIn(s, c, clan.chest), why: t('inspect.clan.chest.why') },
    { label: t('inspect.clan.aim'), value: t(`clan.aim.${clan.aim}`, { name: other?.name ?? '' }), why: told(clan.why, (key) => `clan.why.${key}` as StrKey, 10) || undefined },
  ];
  if (!clan.noble && !clan.crowned) rows.splice(2, 1);
  const sections = [{ label: t('inspect.clan'), rows }];
  const pacts = [...s.clans.pacts.values()].filter(({ a, b, warmth, feud }) => (a === clan.id || b === clan.id) && (Math.abs(warmth) > 8 || feud >= 0));
  pacts.sort((x, y) => Number(y.feud >= 0) - Number(x.feud >= 0) || Math.abs(y.warmth) - Math.abs(x.warmth));
  const known: InspectorRow[] = [];
  for (const pact of pacts.slice(0, 6)) {
    const to = s.clans.get(pact.a === clan.id ? pact.b : pact.a);
    if (!to) continue;
    const roots = pact.roots.map(({ key, points }) => ({ key: `root.${key}`, points }));
    const bonds = pact.bonds.map(({ key, points }) => ({ key: `bond.${key}`, points }));
    known.push({ label: stateOf(pact), value: signed(pact.warmth), tone: pact.warmth > 10 ? 'good' : pact.warmth > -15 ? undefined : 'bad', links: [clanLink(s, to)], why: told([...bonds, ...roots], (key) => key as StrKey) || undefined });
  }
  if (known.length > 0) sections.push({ label: t('inspect.clan.friends'), rows: known });
  return sections;
}
