import { AGE, TICKS_PER_YEAR, yearsToTicks, type ThemeKey } from '../engine/config';
import { hash2 } from '../engine/Rng';
import type { Sim } from '../engine/Sim';
import { AGE_NAMES } from '../engine/strings/names';
import type { Entry } from './Chronicle';
import { judge, survey, type Star, type Times, type Trait, type Verdict } from './Times';

/** A time that people will speak of. */
export interface Age {
  readonly id: number;
  readonly theme: ThemeKey;
  readonly name: string;
  readonly since: number;
  /** Tick at which the next one began, -1 = it lasts. */
  until: number;
  /** What it is remembered for, from the day on which it got its name. */
  readonly why: readonly Trait[];
  /** Whom it is named after. */
  readonly star: Star;
  /** How strong its theme was on that day. */
  readonly score: number;
}

const LEAST = yearsToTicks(AGE.least);

/** Divides time into ages. Nobody decides about them: they are read from what has happened. */
export class Ages {
  /** Oldest first; the last one is now. */
  readonly list: Age[] = [];
  private seed = 0;

  begin(s: Sim): void {
    this.list.length = 0;
    this.seed = s.world.params.seed.value;
    this.start(s.tick, { theme: 'silence', score: 0, star: { name: '', realm: 0, person: 0 }, why: [] });
  }

  get now(): Age {
    return this.list[this.list.length - 1];
  }

  /** The age in which something happened. */
  at(tick: number): Age {
    return this.list.findLast(({ since }) => since <= tick) ?? this.list[0];
  }

  look(s: Sim, entries: readonly Entry[]): void {
    const next = this.turn(survey(s), entries);
    if (!next) return;
    const { x, y } = s.cities.get(s.kingdoms.get(next.star.realm)?.capital ?? 0) ?? { x: undefined, y: undefined };
    s.events.emit('age.begun', 3, { age: next.id, name: next.name, of: next.star.realm === 0 ? '' : next.star.name, realmId: next.star.realm, who: next.star.person === 0 ? '' : next.star.name, person: next.star.person }, x, y);
  }

  /** Has another time begun? */
  turn(times: Times, entries: readonly Entry[]): Age | null {
    const { now } = this;
    if (now.theme === 'silence') {
      const first = entries.find(({ type }) => type === 'city.founded');
      return first ? this.start(times.tick, { theme: 'dawn', score: 0, star: { name: '', realm: 0, person: 0 }, why: [] }) : null;
    }
    const lasted = times.tick - now.since;
    if (lasted < LEAST) return null;
    const verdicts = judge(times, entries);
    const tired = Math.max(0, lasted / TICKS_PER_YEAR - AGE.tires[0]) * AGE.tires[1];
    const own = (verdicts.find(({ theme }) => theme === now.theme)?.score ?? 0) - tired;
    let best: Verdict | null = null;
    // Only a peace is over as soon as somebody breaks it.
    const held = now.theme === 'peace' ? 0 : now.score * (1 - (lasted - LEAST) / yearsToTicks(AGE.fades));
    let most = Math.max(AGE.begins - tired / 2, own + AGE.ahead, held);
    for (const verdict of verdicts) {
      if (verdict.theme === now.theme) continue;
      const ago = this.list.toReversed().findIndex(({ theme }) => theme === verdict.theme) - 1;
      const score = verdict.score - (AGE.worn[ago] ?? 0);
      if (score < most) continue;
      most = score;
      best = verdict;
    }
    return best && this.start(times.tick, best);
  }

  private start(tick: number, { theme, star, why, score }: Verdict): Age {
    const last = this.list.at(-1);
    if (last) last.until = tick;
    const age: Age = { id: this.list.length + 1, theme, name: this.nameFor(theme, star), since: tick, until: -1, why: why.slice(0, 4), star, score };
    this.list.push(age);
    return age;
  }

  /** A name no other age has. Those with somebody's name in them only fit if there is somebody. */
  private nameFor(theme: ThemeKey, { name }: Star): string {
    const all = AGE_NAMES[theme].filter((form) => name !== '' || !form.includes('{'));
    const start = hash2(this.list.length, this.seed, 0x2f61) >>> 0;
    const known = /^\S+( \S+)? of /.test(name) ? `the ${name}` : name;
    const names = all.map((_, n) => all[(start + n) % all.length]).map((form) => form.replace('{}', /\bthe \{\}/i.test(form) ? name : known));
    const free = names.find((one) => !this.list.some((age) => age.name === one));
    if (free) return free;
    // Every name has been used: people begin to count.
    const [first] = names;
    let n = 2;
    while (this.list.some((age) => age.name === `${first} ${ROMAN[n]}`) && n < ROMAN.length - 1) n++;
    return `${first} ${ROMAN[n]}`;
  }
}

const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'] as const;
