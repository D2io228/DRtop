import { AGE, AGE_POINTS, RACES, THEMES, TICKS_PER_YEAR, yearsToTicks, type ThemeKey } from '../engine/config';
import type { EventType } from '../engine/EventBus';
import type { Sim } from '../engine/Sim';
import type { Entry } from './Chronicle';
import type { FactType } from './Subjects';

const WINDOW = yearsToTicks(AGE.window);

/** Who or what a time is named after. `realm` and `person` are numbers, 0 = nobody. */
export interface Star {
  readonly name: string;
  readonly realm: number;
  readonly person: number;
}
const NOBODY: Star = { name: '', realm: 0, person: 0 };

/** What the world looks like at one moment, seen from far away. */
export interface Times {
  readonly tick: number;
  readonly people: number;
  readonly kingdoms: number;
  readonly wars: number;
  /** The largest kingdom: its share of all people, 0..1, and its cities. */
  readonly giant: Star & { readonly share: number; readonly cities: number };
  /** Whoever has worn a crown longest, compared with the life of their people, 0..1. */
  readonly elder: Star & { readonly share: number; readonly years: number };
  /** Share of the people who have died of sickness, and of those who have risen, within the years that count. */
  readonly plague: Star & { readonly share: number };
  readonly undead: Star & { readonly share: number };
  /** Degrees by which the whole world is colder than usual. */
  readonly cold: number;
}

/** One reason why a time is remembered for something: what, how often, and its points. */
export interface Trait {
  readonly key: FactType | 'share' | 'reign' | 'dead' | 'risen' | 'calm' | 'cold';
  readonly n: number;
  readonly points: number;
}

export interface Verdict {
  readonly theme: ThemeKey;
  readonly score: number;
  readonly star: Star;
  readonly why: readonly Trait[];
}

/** Takes stock of the world. */
export function survey(s: Sim): Times {
  const people = s.kingdoms.list.reduce((sum, k) => sum + k.people, 0);
  const realms = s.kingdoms.list.filter((k) => k.proclaimed);
  let giant: Times['giant'] = { ...NOBODY, share: 0, cities: 0 };
  let elder: Times['elder'] = { ...NOBODY, share: 0, years: 0 };
  for (const k of realms) {
    const share = people === 0 ? 0 : k.people / people;
    if (share > giant.share) giant = { name: k.name, realm: k.id, person: 0, share, cities: k.cities.length };
    if (!k.ruler || k.vacant > 0) continue;
    const years = (s.tick - k.ruler.since) / TICKS_PER_YEAR;
    const span = RACES[k.race].life[0];
    if (years / span > elder.share) elder = { name: k.ruler.name, realm: k.id, person: k.ruler.person, share: years / span, years };
  }
  const toll = [{ ...NOBODY, share: 0 }, { ...NOBODY, share: 0 }];
  for (const plague of s.plagues.all) {
    if (!plague || (plague.over >= 0 && plague.over < s.tick - WINDOW)) continue;
    const share = (plague.kind === 0 ? plague.dead : plague.risen) / Math.max(1, people);
    if (share > toll[plague.kind].share) toll[plague.kind] = { ...NOBODY, name: plague.name, share };
  }
  return { tick: s.tick, people, kingdoms: realms.length, wars: s.wars.list.length, giant, elder, plague: toll[0], undead: toll[1], cold: Math.max(0, -s.climes.offset) };
}

/** What a time is like, theme by theme, the strongest first. */
export function judge(now: Times, entries: readonly Entry[]): Verdict[] {
  const recent = new Map<FactType, Entry[]>();
  for (let n = entries.length - 1; n >= 0 && entries[n].tick > now.tick - WINDOW; n--) {
    const { [n]: entry } = entries;
    const list = recent.get(entry.type);
    if (list) list.push(entry);
    else recent.set(entry.type, [entry]);
  }
  const scale = Math.min(1.6, Math.max(0.35, now.kingdoms / AGE.usual));
  const verdicts: Verdict[] = [];
  const add = (theme: ThemeKey, star: Star, why: Trait[]): void => {
    const list = why.filter(({ points }) => Math.abs(points) >= 1).sort((a, b) => b.points - a.points);
    verdicts.push({ theme, score: Math.min(AGE.most, list.reduce((sum, { points }) => sum + points, 0)), star, why: list });
  };
  for (const theme of THEMES) {
    const { [theme]: points }: Partial<Record<ThemeKey, Partial<Record<EventType, number>>>> = AGE_POINTS;
    if (!points) continue;
    const why: Trait[] = [];
    for (const [type, each] of Object.entries(points) as Array<[FactType, number]>) {
      const list = recent.get(type) ?? [];
      const sum = list.reduce((all, e) => all + (type === 'era.reached' && e.data.first === 1 ? AGE.pioneer : each), 0);
      why.push({ key: type, n: list.length, points: theme === 'dragon' ? sum : sum / scale });
    }
    add(theme, starOf(theme, recent), why);
  }
  add('plague', now.plague, [{ key: 'dead', n: Math.round(now.plague.share * now.people), points: now.plague.share * AGE.toll }]);
  add('undead', now.undead, [{ key: 'risen', n: Math.round(now.undead.share * now.people), points: now.undead.share * AGE.toll }]);
  if (now.kingdoms >= AGE.realms && now.giant.cities >= AGE.realms) add('empire', now.giant, [{ key: 'share', n: Math.round(now.giant.share * 100), points: (now.giant.share - AGE.empire[0]) * AGE.empire[1] }]);
  add('ruler', now.elder, [{ key: 'reign', n: Math.floor(now.elder.years), points: (now.elder.share - AGE.reign[0]) * AGE.reign[1] }]);
  add('frost', NOBODY, [{ key: 'cold', n: Math.round(now.cold), points: (now.cold - AGE.cold[0]) * AGE.cold[1] }]);
  const noise = (['war.declared', 'battle.ended', 'city.captured', 'city.razed', 'raid.struck', 'city.revolted', 'dragon.raid', 'dragon.came'] as const).reduce((sum, type) => sum + (recent.get(type)?.length ?? 0), now.wars);
  if (now.kingdoms >= AGE.realms) add('peace', NOBODY, [{ key: 'calm', n: noise, points: AGE.calm[0] - (noise * AGE.calm[1]) / scale }]);
  return verdicts.sort((a, b) => b.score - a.score);
}

/** The name that is heard most when people speak of a time. */
function starOf(theme: ThemeKey, recent: ReadonlyMap<FactType, Entry[]>): Star {
  const last = (type: FactType): Entry | undefined => recent.get(type)?.[0];
  const from = (entry: Entry | undefined, name: string, realm = '', person = ''): Star =>
    entry ? { name: String(entry.data[name] ?? ''), realm: Number(entry.data[realm] ?? 0), person: Number(entry.data[person] ?? 0) } : NOBODY;
  switch (theme) {
    case 'war': {
      // Whoever has taken most cities; else the place of the largest battle has to do.
      const wins = new Map<string, number>();
      let best = NOBODY;
      for (const e of [...(recent.get('city.captured') ?? []), ...(recent.get('city.razed') ?? [])]) {
        const name = String(e.data.by);
        const n = (wins.get(name) ?? 0) + 1;
        wins.set(name, n);
        if (n >= 2 && n > (wins.get(best.name) ?? 0)) best = from(e, 'by', 'byId');
        else if (name === best.name) best = from(e, 'by', 'byId');
      }
      return best;
    }
    case 'dragon':
      return from(last('dragon.raid') ?? last('dragon.came') ?? last('dragon.slain'), 'name');
    case 'faith':
      return from(last('faith.split') ?? last('faith.founded'), 'name', '', 'person');
    case 'learning':
      return from(recent.get('era.reached')?.find(({ data }) => data.first === 1), 'name', 'kingdom');
    case 'ruin':
      return from(last('kingdom.split') ?? last('kingdom.fallen'), 'name', 'kingdom');
    default:
      return NOBODY;
  }
}
