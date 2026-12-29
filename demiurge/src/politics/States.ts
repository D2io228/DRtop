import { POLITICS, STATUTES, CHOICES, FORMS, TICKS_PER_YEAR } from '../engine/config';
import type { Kingdom } from '../civ/Kingdoms';
import type { System } from '../engine/Scheduler';
import type { Sim } from '../engine/Sim';
import { rulerOf } from '../realm/Rulers';
import { convene } from './Bodies';
import { moodIn, settleMoods, weighPower } from './Estates';
import { changeForm, factsOf, firstForm, howOf, ripen } from './Forms';
import { askForWar, propose, wanted } from './Laws';
import { authorityOf } from './Standing';
import { formOf, newState, tune, type State } from './State';
import { abdicate, endTerm, regency, scheme } from './Thrones';
import { adjust, keepBooks } from './Treasury';

const PAUSE = (POLITICS.every * POLITICS.turns) / TICKS_PER_YEAR;

/** How every kingdom is ruled: its form, its laws, those who sit together, its chest, and those who want the throne. */
export class States implements System {
  readonly id = 'states';
  readonly every = POLITICS.every;
  readonly count = { forms: 0, laws: 0, refused: 0, decrees: 0, warsRefused: 0, plots: 0, coups: 0, helped: 0 };
  /** By number of the kingdom. */
  private readonly byId = new Map<number, State>();

  init(): void {
    this.byId.clear();
    for (const key of Object.keys(this.count) as Array<keyof typeof this.count>) this.count[key] = 0;
  }

  of(id: number): State | null {
    return this.byId.get(id) ?? null;
  }

  /** A new kingdom takes the laws of the one it comes from along. */
  found(s: Sim, k: Kingdom, from: Kingdom | null): State {
    const st = newState(s, k, from ? this.of(from.id) : null);
    this.byId.set(k.id, st);
    if (!from) {
      weighPower(s, k, st);
      st.form = firstForm(factsOf(s, k, st));
    }
    return st;
  }

  tick(s: Sim): void {
    for (const id of this.byId.keys()) if (!s.kingdoms.get(id)) this.byId.delete(id);
    const turn = Math.floor(s.tick / this.every) % POLITICS.turns;
    const list = s.kingdoms.list.slice();
    for (const k of list) {
      const st = this.of(k.id) ?? this.found(s, k, null);
      if (k.id % POLITICS.turns === turn) this.look(s, k, st);
    }
  }

  /** Those who have a say are asked for men and money. A war they refuse is not asked for again for a while. */
  allows(s: Sim, k: Kingdom, o: Kingdom): boolean {
    const st = this.of(k.id);
    if (!st) return true;
    if (s.tick < st.barred) return false;
    const vote = askForWar(s, k, o, authorityOf(s, k, st));
    if (!vote || vote.passed) return true;
    st.barred = s.tick + POLITICS.barred * TICKS_PER_YEAR;
    this.count.warsRefused++;
    const seat = s.cities.get(k.capital);
    s.events.emit('war.blocked', 2, { kingdom: k.id, realm: k.name, foe: o.name, foeId: o.id, yes: vote.yes, no: vote.no, body: formOf(st).body, ruler: k.ruler?.name ?? '', person: k.ruler?.person ?? 0 }, seat?.x, seat?.y);
    return false;
  }

  private look(s: Sim, k: Kingdom, st: State): void {
    weighPower(s, k, st);
    convene(s, k, st);
    settleMoods(s, k, st, PAUSE);
    if (keepBooks(s, k, st, PAUSE)) this.count.helped++;
    regency(s, k, st);
    const facts = factsOf(s, k, st);
    this.reform(s, k, st, facts);
    if (k.proclaimed && rulerOf(s, k) >= 0 && s.tick - st.asked >= POLITICS.law.every * TICKS_PER_YEAR) this.legislate(s, k, st, facts);
    tune(st);
    adjust(s, st);
    for (const c of k.cities) {
      c.knobs = st.knobs;
      c.mood = moodIn(s, c, st);
    }
    if (!k.proclaimed) return;
    const had = st.plot;
    scheme(s, k, st);
    if (!had && st.plot) this.count.plots++;
    endTerm(s, k, st);
    abdicate(s, k, st);
  }

  private reform(s: Sim, k: Kingdom, st: State, facts: ReturnType<typeof factsOf>): void {
    const form = ripen(s, facts, st, PAUSE);
    if (form < 0) return;
    const how = howOf(st, form, facts.hand);
    const from = st.form;
    changeForm(s, st, form, how);
    this.count.forms++;
    // What was wrung from a ruler, or taken from the others, leaves its mark.
    if (how === 'seized') for (let e = 1; e < st.mood.length; e++) st.mood[e] -= 6;
    const seat = s.cities.get(k.capital);
    if (k.proclaimed) s.events.emit('state.formed', 2, { kingdom: k.id, realm: k.name, form: FORMS[form].key, from: FORMS[from].key, how, ruler: k.ruler?.name ?? '', person: k.ruler?.person ?? 0 }, seat?.x, seat?.y);
  }

  private legislate(s: Sim, k: Kingdom, st: State, facts: ReturnType<typeof factsOf>): void {
    const change = wanted(s, k, st, facts);
    if (!change) return;
    const { topic, choice } = change;
    const vote = propose(s, st, facts, topic, choice);
    this.count[vote.passed ? 'laws' : 'refused']++;
    if (vote.decree) this.count.decrees++;
    const seat = s.cities.get(k.capital);
    s.events.emit(vote.passed ? 'law.passed' : 'law.refused', 1, {
      kingdom: k.id, realm: k.name, law: STATUTES[topic].key, choice: CHOICES[topic][choice].key, yes: vote.yes, no: vote.no, decree: vote.decree ? 1 : 0, ruler: k.ruler?.name ?? '', person: k.ruler?.person ?? 0,
    }, seat?.x, seat?.y);
  }
}
