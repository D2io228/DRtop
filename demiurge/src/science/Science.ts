import { BUILDING, ERAS, JOBS, LORE, LORES, LORE_DEFS, RELATION, SCIENCE, TICKS_PER_YEAR } from '../engine/config';
import type { System } from '../engine/Scheduler';
import type { Sim } from '../engine/Sim';
import { FAVORED } from '../civ/Commerce';
import { enter } from '../civ/Knowledge';
import type { City } from '../civ/City';
import type { Kingdom } from '../civ/Kingdoms';
import { countOf } from '../civ/Supply';
import { lettersOf } from '../culture/Schools';
import { honor } from '../folk/Deeds';
import { slotOf, type Person } from '../folk/Person';
import { paceOf } from '../folk/Skill';
import { STATE } from '../sim/Creatures';
import { costOf, eraOf, fieldKey, findName, ponder, type Find } from './Fields';
import { lacking, pressing } from './Needs';

/** What tore a hole into what a people knows. */
export type LapseKey = 'plague' | 'war' | 'hunger' | 'few';

/** What somebody is like when it comes to thinking: a clear head, and practice in their trade. */
const headOf = (s: Sim, i: number): number => s.animals.pool.wits[i] + paceOf(s, i, s.animals.pool.job[i]);

/** Discoveries are made by somebody, somewhere, when enough is known and something calls for it; and what too few still know is lost. */
export class Science implements System {
  readonly id = 'science';
  readonly every = SCIENCE.every;
  /** The first of the world, by field and level, whatever became of them. */
  readonly firsts = new Map<number, Find & { readonly realm: string }>();
  /** What the living know at most, by field: below it something is lost to the world. */
  readonly peak = new Uint8Array(LORES.length);
  readonly count = { made: 0, first: 0, learned: 0, lost: 0, gone: 0 };
  /** Kingdoms that could find out more if there were a school. */
  readonly pupils = new Set<number>();
  /** Kingdoms with a press at work. */
  readonly printing = new Set<number>();
  private turn = 0;

  init(): void {
    this.firsts.clear();
    this.pupils.clear();
    this.printing.clear();
    this.peak.fill(0);
    this.turn = 0;
    for (const key of Object.keys(this.count) as Array<keyof typeof this.count>) this.count[key] = 0;
  }

  tick(s: Sim): void {
    this.turn = (this.turn + 1) % SCIENCE.turns;
    for (const k of s.kingdoms.list) {
      if (k.id % SCIENCE.turns !== this.turn || k.people === 0) continue;
      if (k.cities.some((c) => countOf(c, BUILDING.press) > 0)) this.printing.add(k.id);
      else this.printing.delete(k.id);
      ponder(s, k);
      this.search(s, k);
      this.fade(s, k);
    }
    if (this.turn === 0) this.survey(s);
  }

  /** A town breaks away: here and there nobody in it knows the latest. */
  part(s: Sim, k: Kingdom, c: City): void {
    if (countOf(c, BUILDING.library) > 0) return;
    for (let f = 0; f < LORES.length; f++) if (k.ages[f] > 1 && s.rng.float() < SCIENCE.breaks) this.forget(k, f, s.tick);
  }

  /** Everything that is within reach is found at once: a god has shown it to them. */
  reveal(s: Sim, k: Kingdom): void {
    this.search(s, k, true);
  }

  private search(s: Sim, k: Kingdom, shown = false): void {
    this.pupils.delete(k.id);
    for (let f = 0; f < LORES.length; f++) {
      const next = k.ages[f] + 1;
      if (next >= ERAS.length || next > k.era + SCIENCE.ahead) continue;
      const cost = costOf(next);
      if (k.fields[f] < cost * SCIENCE.borrow.least) continue;
      const teacher = this.teacher(s, k, f, next);
      const need = teacher.n === 0 ? cost : cost * Math.max(SCIENCE.borrow.least, 1 - teacher.n * SCIENCE.borrow.each);
      if (k.fields[f] < need) continue;
      const mind = teacher.n > 0 ? -1 : this.thinker(s, k, f);
      let chance: number = teacher.n > 0 ? SCIENCE.borrow.chance : SCIENCE.chance * Math.max(0.3, 1 + SCIENCE.head * (mind < 0 ? -0.5 : headOf(s, mind)));
      const lack = lacking(s, k, f);
      if (lack) chance *= SCIENCE.lacks;
      if (lack === 'school') this.pupils.add(k.id);
      if (pressing(s, k, f)) chance *= SCIENCE.need;
      if (!shown && s.rng.float() >= chance) continue;
      this.find(s, k, f, next, mind < 0 ? null : s.folk.of(s, mind), teacher.name);
    }
    const era = eraOf(k.ages);
    if (era > k.era) enter(s, k, era);
  }

  /** How many of those they know have it already, and one who shows it to them. */
  private teacher(s: Sim, k: Kingdom, field: number, level: number): { n: number; name: string } {
    let n = 0;
    let name = '';
    for (const id of k.met) {
      const o = s.kingdoms.get(id);
      if (!o || o.ages[field] < level) continue;
      const kind = s.diplomacy.relation(k.id, id);
      if (kind === RELATION.war && field !== LORE.war) continue;
      const close = kind === RELATION.war || FAVORED.has(kind);
      n += close ? 1 : SCIENCE.borrow.stranger;
      if (name === '' || close) name = o.name;
    }
    return { n, name };
  }

  /** Whoever works at it, the brighter the sooner; -1 = nobody does. */
  private thinker(s: Sim, k: Kingdom, field: number): number {
    const { pool } = s.animals;
    const { jobs } = LORE_DEFS[fieldKey(field)];
    let best = -1;
    let most = 0;
    for (const c of k.cities) for (const i of c.members) {
      const weight = jobs[JOBS[pool.job[i]]] ?? 0;
      if (weight === 0 || pool.state[i] === STATE.dead || pool.captive[i] !== 0) continue;
      const mark = Math.max(0.1, 0.4 + headOf(s, i)) * weight * s.rng.range(0.5, 1);
      if (mark > most) [best, most] = [i, mark];
    }
    return best;
  }

  private find(s: Sim, k: Kingdom, field: number, level: number, who: Person | null, from: string): void {
    k.ages[field] = level;
    const one: Find = { field, level, tick: s.tick, who: who?.id ?? 0, name: who?.name ?? '', from };
    k.finds.push(one);
    if (from !== '') {
      this.count.learned++;
      return;
    }
    const key = findName(field, level);
    const first = !this.firsts.has(field * ERAS.length + level);
    this.count.made++;
    if (first) {
      this.count.first++;
      this.firsts.set(field * ERAS.length + level, { ...one, realm: k.name });
    }
    if (who) honor(s, who, first ? 'discovery' : 'insight', key);
    const at = slotOf(s, who);
    const seat = s.cities.get(k.capital);
    const [x, y] = at >= 0 ? [s.animals.pool.x[at], s.animals.pool.y[at]] : [seat?.x, seat?.y];
    s.events.emit('discovery.made', first ? 2 : 1, {
      kingdom: k.id, name: k.name, field, level, find: key, first: first ? 1 : 0, who: one.name, person: one.who,
    }, x, y);
  }

  /** Fewer and fewer remember how it was done. */
  private fade(s: Sim, k: Kingdom): void {
    const { forgets } = SCIENCE;
    const letters = lettersOf(k);
    const keepers = k.people * (0.3 + letters);
    k.crest = Math.max(k.crest * forgets.fades, keepers);
    if (keepers >= k.crest * forgets.below || s.tick - k.lapse < forgets.rest * TICKS_PER_YEAR) return;
    let chance = forgets.chance * (1 - forgets.readers * letters);
    if (k.cities.some((c) => countOf(c, BUILDING.library) > 0)) chance *= 1 - forgets.library;
    if (this.printing.has(k.id)) chance *= 1 - forgets.press;
    if (s.rng.float() >= chance) return;
    let field = -1;
    for (let f = 0; f < LORES.length; f++) if (k.ages[f] > 1 && k.ages[f] >= k.era && (field < 0 || k.mindful[f] / k.ages[f] < k.mindful[field] / k.ages[field])) field = f;
    if (field < 0) return;
    const level = k.ages[field];
    const why = this.cause(s, k);
    this.forget(k, field, s.tick);
    k.crest = keepers;
    const seat = s.cities.get(k.capital);
    s.events.emit('knowledge.lost', 2, { kingdom: k.id, name: k.name, field, level, find: findName(field, level), why, world: 0 }, seat?.x, seat?.y);
  }

  /** One level back; most of the way there is still remembered. */
  forget(k: Kingdom, field: number, tick: number): void {
    k.fields[field] = Math.min(k.fields[field], costOf(k.ages[field]) * SCIENCE.forgets.keeps);
    k.ages[field]--;
    k.lapse = tick;
    this.count.lost++;
  }

  private cause(s: Sim, k: Kingdom): LapseKey {
    if (k.cities.some((c) => c.sick * 10 > c.members.length)) return 'plague';
    if (s.wars.of(k.id).length > 0 || k.weary > 25) return 'war';
    return k.cities.some((c) => c.famine) ? 'hunger' : 'few';
  }

  /** What nobody alive knows any more has left the world. */
  private survey(s: Sim): void {
    for (let f = 0; f < LORES.length; f++) {
      let most = 0;
      for (const k of s.kingdoms.list) most = Math.max(most, k.ages[f]);
      if (most < this.peak[f]) {
        const first = this.firsts.get(f * ERAS.length + this.peak[f]);
        this.count.gone++;
        s.events.emit('knowledge.lost', 2, { kingdom: 0, name: first?.realm ?? '', field: f, level: this.peak[f], find: findName(f, this.peak[f]), why: 'few', world: 1 });
      }
      this.peak[f] = most;
    }
  }
}
