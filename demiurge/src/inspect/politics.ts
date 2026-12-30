import { CHOICES, CROWN_DEBT, ESTATES, FORMS, ORGAN, ORGANS, POLITICS, STATUTES } from '../engine/config';
import { yearOf } from '../engine/Calendar';
import type { Sim } from '../engine/Sim';
import { t, type StrKey } from '../engine/strings';
import type { City } from '../civ/City';
import type { Kingdom } from '../civ/Kingdoms';
import { lives, type Person } from '../folk/Person';
import { governorOf, handOf, officeOf } from '../politics/Bodies';
import { estateOf, weighMood, type MoodKey } from '../politics/Estates';
import { factsOf, weighForm } from '../politics/Forms';
import { authorityOf, loveOf, rightOf, weighAuthority, weighLove, weighRight, type StandingKey } from '../politics/Standing';
import { owedBy } from '../politics/CrownDebts';
import { formOf, type State, type Vote } from '../politics/State';
import { termLeft, weighPlot } from '../politics/Thrones';
import { billOf, hides, weighRate } from '../politics/Treasury';
import type { Reason } from '../realm/Opinions';
import { breakdown, type Breakdown } from './breakdown';
import { formName } from './laws';
import type { InspectorRow, PersonLink } from './model';
import { sumIn } from './money';
import { personLinks } from './names';
import { courtRows } from './court';
import { percent, tone } from './tile';

/** How a kingdom is ruled, for the panel of kingdoms. */
export interface GovernmentView {
  readonly rule: readonly InspectorRow[];
  readonly standing: readonly Breakdown[];
  readonly estates: ReadonlyArray<{ readonly row: InspectorRow; readonly mood: Breakdown }>;
  readonly laws: readonly InspectorRow[];
  readonly chest: readonly InspectorRow[];
  readonly rate: Breakdown;
  readonly votes: readonly InspectorRow[];
  readonly court: readonly InspectorRow[];
}

const inYear = (tick: number): string => t('law.since', { year: yearOf(tick) });
const estate = (e: number): string => t(`estate.${ESTATES[e]}`);

/** A share of one, told as a sum of a hundred points. */
function share<K extends string>(label: string, reasons: ReadonlyArray<Reason<K>>, word: (key: K) => StrKey, now: number): Breakdown {
  const view = breakdown(label, reasons.map(({ key, points }) => ({ key, points: points * 100 })), word);
  return { ...view, sum: percent(now), tone: tone(now) };
}

function linksOf(s: Sim, ids: readonly number[]): PersonLink[] {
  return ids.flatMap((id) => personLinks(s, id) ?? []);
}

/** How the state is ruled, since when, and what could become of it. */
function ruleRows(s: Sim, st: State): InspectorRow[] {
  const form = formOf(st);
  const last = st.past[st.past.length - 1];
  const rows: InspectorRow[] = [{
    label: t('state.form'), value: formName(FORMS[st.form].key),
    why: [t(`form.${FORMS[st.form].key}.why`), last ? `${inYear(st.since)} ${t(`state.how.${last.how as 'grown'}`)}` : ''].filter(Boolean).join(' '),
  }];
  if (last) rows.push({ label: t('state.past'), value: '', why: st.past.slice(-4).reverse().map((p) => t('state.past.value', { form: formName(FORMS[p.form].key), from: yearOf(p.from), to: yearOf(p.to) })).join('. ') });
  const left = termLeft(s, st);
  if (left >= 0) rows.push({ label: t('state.term'), value: left < 1 ? t('state.term.last') : t('state.term.value', { n: Math.ceil(left) }), why: t('state.term.why', { n: form.term }) });
  if (st.regent !== 0) rows.push({ label: t('state.regent'), value: '', links: personLinks(s, st.regent), why: t('state.regent.why') });
  for (const body of st.bodies) {
    const key = ORGANS[body.kind];
    if (body.seats.length === 0) continue;
    if (body.kind !== ORGAN.governors) rows.push({ label: t(`organ.${key}`), value: '', links: linksOf(s, body.seats), why: t(`organ.${key}.why`) });
    else body.seats.forEach((id, n) => {
      const town = s.cities.get(body.towns[n]);
      if (town && id !== 0) rows.push({ label: t('state.office.town', { town: town.name }), value: '', links: personLinks(s, id) });
    });
  }
  const { plot } = st;
  const head = plot ? s.folk.get(plot.head) : null;
  if (plot && head && lives(head)) rows.push({ label: t('state.plot'), value: '', links: personLinks(s, head.id), bar: Math.min(1, plot.strength), tone: 'bad', why: t('state.plot.why', { n: Math.round(Math.min(1, plot.strength) * 100) }) });
  return rows;
}

function standingOf(s: Sim, k: Kingdom, st: State): Breakdown[] {
  const word = (key: StandingKey): StrKey => `standing.${key}`;
  const list = [
    share(t('state.right.why'), weighRight(s, k, st), word, rightOf(s, k, st)),
    share(t('state.authority.why'), weighAuthority(s, k, st), word, authorityOf(s, k, st)),
    share(t('state.love.why'), weighLove(s, k, st), word, loveOf(s, k, st)),
  ];
  if (st.next >= 0 && st.next !== st.form) {
    const reasons = weighForm(factsOf(s, k, st), st.next, st.form);
    list.push({ ...breakdown(t('state.form.next.why'), reasons, (key) => `form.reason.${key}`), label: `${t('state.form.next')}: ${formName(FORMS[st.next].key).toLowerCase()}` });
  }
  const head = st.plot ? s.folk.get(st.plot.head) : null;
  if (head && lives(head)) list.push(breakdown(t('state.plot.reasons'), weighPlot(s, k, st, head), (key) => `plot.${key}`, () => 'bad'));
  return list;
}

/** What a law does, and who likes it. */
function lawRows(st: State): InspectorRow[] {
  return STATUTES.map(({ key }, topic) => {
    const choice = CHOICES[topic][st.laws[topic]];
    const who = (sign: number): string => ESTATES.filter((_, e) => choice.likes[e] * sign >= 1).map((name) => t(`estate.${name}`).toLowerCase()).join(', ');
    const [liked, hated] = [who(1), who(-1)];
    return {
      label: t(`law.topic.${key}`), value: t(`law.${key}.${choice.key}` as StrKey),
      why: [t(`law.${key}.${choice.key}.why` as StrKey), st.passed[topic] > 0 && st.votes.some((v) => v.topic === topic && v.passed) ? inYear(st.passed[topic]) : '',
        liked && t('law.pleased', { list: liked }), hated && t('law.angry', { list: hated })].filter(Boolean).join(' '),
    };
  });
}

const feelingOf = (mood: number): 'good' | 'fair' | 'bad' => (mood >= 10 ? 'good' : mood > -15 ? 'fair' : 'bad');
const moodWord = (key: MoodKey): StrKey => (key.startsWith('law.') ? key : `mood.${key}`) as StrKey;

function voteRow(v: Vote): InspectorRow {
  const alone = v.yes + v.no === 0;
  const words = { yes: v.yes, no: v.no };
  return {
    label: v.war === '' ? t(`law.topic.${STATUTES[v.topic].key}`) : t('state.vote.war', { name: v.war }),
    value: v.war === '' ? t(`law.${STATUTES[v.topic].key}.${CHOICES[v.topic][v.choice].key}` as StrKey) : t(v.passed ? 'state.vote.yes' : 'state.vote.no', words),
    tone: v.passed ? 'good' : 'bad',
    why: [t('state.vote.year', { year: yearOf(v.tick) }), v.war === '' ? t(alone ? 'state.vote.alone' : v.decree ? 'state.vote.decree' : v.passed ? 'state.vote.yes' : 'state.vote.no', words) : ''].filter(Boolean).join(' '),
  };
}

const RATES = [[0.75, 'low'], [1.2, 'usual'], [1.7, 'high'], [Infinity, 'crushing']] as const;

/** What the crown owes, to whom, and what its word is worth. */
function debtRows(s: Sim, st: State, money: (sum: number) => string): InspectorRow[] {
  const rows: InspectorRow[] = [];
  const least = Math.round(CROWN_DEBT.believes * 100);
  if (st.debts.length > 0) {
    const names = st.debts.map(({ from }) => t('house.name', { name: s.families.line(s.families.get(from)?.line ?? 0)?.name ?? '' })).join(', ');
    const n = Math.round(Math.max(...st.debts.map(({ rate }) => rate)) * 100);
    const late = Math.max(...st.debts.map(({ missed }) => missed));
    rows.push({
      label: t('state.debts'), value: money(owedBy(st)), tone: late > 0 ? 'bad' : 'plain',
      why: late > 0 ? t('state.debts.late', { names, n, late, most: CROWN_DEBT.missed }) : t('state.debts.why', { names, n }),
    });
  }
  if (st.credit < 0.995 || st.debts.length > 0) {
    rows.push({
      label: t('state.credit'), value: percent(st.credit), bar: st.credit, tone: st.credit < CROWN_DEBT.believes ? 'bad' : 'plain',
      why: st.broke >= 0 ? t('state.credit.broke', { year: yearOf(st.broke), n: least }) : t('state.credit.why', { n: least }),
    });
  }
  return rows;
}

export function governmentView(s: Sim, k: Kingdom): GovernmentView | null {
  const st = s.states.of(k.id);
  if (!st || !k.proclaimed) return null;
  const seat = s.cities.get(k.capital);
  const money = (sum: number): string => sumIn(s, seat, sum);
  const bill = billOf(k, st);
  const chest: InspectorRow[] = [
    { label: t('state.chest'), value: money(st.chest) },
    { label: t('state.income'), value: money(st.income) },
    { label: t('state.spent'), value: money(st.spent), why: t('state.bill', { soldiers: money(bill.soldiers), offices: money(bill.offices), court: money(bill.court), schools: money(bill.schools) }) },
  ];
  if (hides(st) >= 0.02) chest.push({ label: t('state.hidden'), value: percent(hides(st)), tone: 'bad' });
  chest.push(...debtRows(s, st, money));
  if (st.unpaid > 0.05) chest.push({ label: t('state.unpaid'), value: percent(st.unpaid), tone: 'bad', why: t('state.unpaid.why') });
  const rate = RATES.find(([most]) => st.rate < most)?.[1] ?? 'usual';
  return {
    rule: ruleRows(s, st),
    standing: standingOf(s, k, st),
    estates: ESTATES.map((_, e) => {
      const mood = Math.round(st.mood[e]);
      const feeling = feelingOf(mood);
      return { row: { label: estate(e), value: t('state.estate.value', { power: Math.round(st.power[e] * 100) }), bar: st.power[e], tone: feeling }, mood: breakdown(t('state.estate.mood'), weighMood(s, k, st, e), moodWord) };
    }).filter((_, e) => e > 0 && st.power[e] >= 0.005),
    laws: lawRows(st),
    chest,
    rate: { ...breakdown(t('state.rate'), weighRate(s, k, st).map(({ key, points }) => ({ key, points: points * 100 })), (key) => `rate.${key}`), label: `${t('state.rate')}: ${t(`state.rate.${rate}`)}. ${t('state.rate.why', { n: Math.round(st.rate * 100) })}` },
    court: courtRows(s, k),
    votes: st.votes.slice(-POLITICS.told).reverse().map((v) => voteRow(v)),
  };
}

/** Who speaks for the crown in a town, and what people think of the state. */
export function governorRows(s: Sim, c: City): InspectorRow[] {
  const p = governorOf(s, c);
  return p ? [{ label: t('state.governor'), value: '', links: personLinks(s, p.id), why: t('state.governor.why', { n: Math.round((handOf(p) + 1) * 50) }) }] : [];
}

/** The office somebody holds. */
/** Which estate somebody belongs to, and what it thinks of the crown. */
export function standsRow(s: Sim, p: Person): InspectorRow[] {
  const f = s.families.of(p);
  const k = s.kingdoms.get(s.cities.get(f?.city ?? 0)?.realm ?? 0);
  const st = k?.proclaimed ? s.states.of(k.id) : null;
  if (!k || !st) return [];
  const e = estateOf(s, p.id);
  const feeling = feelingOf(st.mood[e]);
  const [most] = weighMood(s, k, st, e).sort((a, b) => Math.abs(b.points) - Math.abs(a.points));
  const why = t('person.stands.why', { who: estate(e), mood: t(`person.stands.${feeling}`) });
  return [{ label: t('person.stands'), value: estate(e), tone: feeling, why: e === 0 ? undefined : most ? `${why} ${t('person.stands.reason', { reason: t(moodWord(most.key)).toLowerCase() })}` : why }];
}

export function officeRow(s: Sim, p: Person): InspectorRow[] {
  const held = officeOf(s, p);
  const k = held ? s.kingdoms.get(held.state.id) : null;
  if (!held || !k) return [];
  const town = held.body.kind === ORGAN.governors ? s.cities.get(held.body.towns[held.body.seats.indexOf(p.id)]) : null;
  return [{ label: t('state.office'), value: town ? t('state.office.town', { town: town.name }) : t('state.office.value', { office: t(`organ.${ORGANS[held.body.kind]}`), realm: k.name }) }];
}
