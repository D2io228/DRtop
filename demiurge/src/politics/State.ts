import { ESTATES, FORM_DEFS, KNOBS, KNOB, PLAIN, CHOICES, POLITICS, STATUTES, type FormDef, type FormKey, type KnobKey, type StatuteKey, STATUTE } from '../engine/config';
import type { CrownDebt } from './CrownDebts';
import type { City } from '../civ/City';
import type { Kingdom } from '../civ/Kingdoms';
import type { Sim } from '../engine/Sim';

/** People who sit together, or hold an office. */
export interface Body {
  readonly kind: number;
  readonly since: number;
  /** Numbers of persons; for governors one per town, by the order of `towns`. */
  readonly seats: number[];
  readonly towns: number[];
}

/** Somebody works at a throne that is not theirs. */
export interface Plot {
  readonly head: number;
  readonly line: number;
  readonly since: number;
  readonly estate: number;
  strength: number;
  /** Everything that drove them to it. */
  readonly why: string;
}

/** What was asked, how the seats voted, and whether it was done. */
export interface Vote {
  readonly tick: number;
  readonly topic: number;
  readonly choice: number;
  /** Against whom a war was asked for, '' = it was a law. */
  readonly war: string;
  readonly yes: number;
  readonly no: number;
  readonly passed: boolean;
  /** The ruler did it against the votes, or alone. */
  readonly decree: boolean;
}

/** How a kingdom is ruled. */
export interface State {
  readonly id: number;
  form: number;
  since: number;
  /** The form that would suit it better now, and for how many years that has been so. */
  next: number;
  ripe: number;
  /** By law: which choice, and since when. */
  readonly laws: Uint8Array;
  readonly passed: Int32Array;
  /** What the laws change, shared with all towns of the state. */
  readonly knobs: Float32Array;
  /** By estate: share of the power, 0..1, and what they think of their state, -100..100. */
  readonly power: Float32Array;
  readonly mood: Float32Array;
  readonly bodies: Body[];
  /** The chest of the state, the rate of its taxes, and what came in and went out in the last year. */
  chest: number;
  rate: number;
  income: number;
  spent: number;
  /** The same since the last look. */
  got: number;
  gave: number;
  hidden: number;
  /** What it owes to rich houses, its name with them (0..1), and the tick on which it broke its word, -1 = never. */
  readonly debts: CrownDebt[];
  credit: number;
  broke: number;
  /** Share of the pay that soldiers and officials did not get. */
  unpaid: number;
  /** Tick of the last law that was asked for, and of the last crown that was given for a term. */
  asked: number;
  /** Until then nobody wants to hear of a war again. */
  barred: number;
  term: number;
  /** Rules for a child, 0 = nobody has to. */
  regent: number;
  plot: Plot | null;
  readonly votes: Vote[];
  /** Forms it has had: which, since when, and how it came to the next one. */
  readonly past: Array<{ readonly form: number; readonly from: number; readonly to: number; readonly how: string }>;
}

export function newState(s: Sim, k: Kingdom, from: State | null): State {
  const st: State = {
    id: k.id, form: from?.form ?? 0, since: s.tick, next: -1, ripe: 0,
    laws: from ? from.laws.slice() : new Uint8Array(STATUTES.length), passed: new Int32Array(STATUTES.length).fill(s.tick),
    knobs: Float32Array.from(PLAIN), power: new Float32Array(ESTATES.length), mood: new Float32Array(ESTATES.length), bodies: [],
    chest: 0, rate: 1, income: 0, spent: 0, got: 0, gave: 0, hidden: 0, debts: [], credit: 1, broke: -1, unpaid: 0, asked: s.tick, barred: 0, term: s.tick, regent: 0, plot: null, votes: [], past: [],
  };
  st.power[0] = 1;
  tune(st);
  return st;
}

export const formOf = (st: State): FormDef => FORM_DEFS[st.form];
export const isForm = (st: State, key: FormKey): boolean => FORM_DEFS[st.form].key === key;
export const lawIn = (st: State, topic: StatuteKey): string => CHOICES[STATUTE[topic]][st.laws[STATUTE[topic]]].key;

/** Multiplies what all laws change; judges and tax men add to it later. */
export function tune(st: State): void {
  const { knobs } = st;
  knobs.set(PLAIN);
  for (let topic = 0; topic < CHOICES.length; topic++) {
    const { does } = CHOICES[topic][st.laws[topic]];
    if (!does) continue;
    for (const key of KNOBS) {
      const by = does[key];
      if (by === undefined) continue;
      if (key === 'toll') knobs[KNOB.toll] += by;
      else knobs[KNOB[key]] *= by;
    }
  }
}

/** What the law of the land makes of something in a town. */
export const knob = (c: City, key: KnobKey): number => c.knobs[KNOB[key]];

export const bodyOf = (st: State, kind: number): Body | null => st.bodies.find((b) => b.kind === kind) ?? null;

export function remember(st: State, vote: Vote): void {
  st.votes.push(vote);
  if (st.votes.length > POLITICS.kept) st.votes.shift();
}
