import { FIRST_RACE, TALLY, UNDEAD, type SplitKey } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { CAUSES, STATE } from '../sim/Creatures';

/** Group, people, group, people …; group 0 = those who belong to none. */
export type Parts = readonly number[];

/** Everybody in the world, counted at one moment. */
export interface Count {
  readonly tick: number;
  readonly people: number;
  readonly parts: Readonly<Record<SplitKey, Parts>>;
  /** Since the beginning of the world: people born, and people who died of each of the CAUSES. */
  readonly born: number;
  readonly died: readonly number[];
}

/** One kingdom in a war, as it was called when the war began. */
export interface Foe {
  readonly id: number;
  readonly name: string;
  readonly color: number;
}

/** What is left of a war once nobody speaks of it any more. */
export interface WarRecord {
  readonly id: number;
  readonly since: number;
  /** Tick of its end, or -1. */
  until: number;
  /** Who declared it, and on whom. */
  readonly sides: readonly [Foe, Foe];
  /** Everybody who was slain by the enemy, on all sides. */
  fallen: number;
}

/** How many of a group there were. */
export function countOf(parts: Parts, id: number): number {
  for (let k = 0; k < parts.length; k += 2) if (parts[k] === id) return parts[k + 1];
  return 0;
}

const pairs = (map: ReadonlyMap<number, number>): Parts => [...map].sort(([a], [b]) => a - b).flat();

/** Counts everybody who is alive right now. */
export function take(s: Sim): Count {
  const { pool } = s.animals;
  const { ecology } = s;
  const maps: Record<SplitKey, Map<number, number>> = { realms: new Map(), peoples: new Map(), faiths: new Map(), cultures: new Map() };
  const add = (map: Map<number, number>, id: number): Map<number, number> => map.set(id, (map.get(id) ?? 0) + 1);
  const { count, alive, state, species, city, who } = pool;
  let people = 0;
  for (let i = 0; i < count; i++) {
    const race = species[i] - FIRST_RACE;
    if (alive[i] === 0 || state[i] === STATE.dead || race < 0 || species[i] === UNDEAD) continue;
    people++;
    // Whoever has no name yet gets none from being counted: people look at statistics while the world stands still.
    const p = s.folk.get(who[i]);
    add(maps.realms, s.cities.get(city[i])?.realm ?? 0);
    add(maps.peoples, race + 1);
    add(maps.faiths, p?.faith ?? 0);
    add(maps.cultures, p?.culture ?? 0);
  }
  let born = 0;
  const died: number[] = CAUSES.map(() => 0);
  for (let kind = FIRST_RACE; kind < UNDEAD; kind++) {
    born += ecology.births[kind];
    for (let c = 0; c < died.length; c++) died[c] += ecology.deaths[kind * CAUSES.length + c];
  }
  return { tick: s.tick, people, born, died, parts: { realms: pairs(maps.realms), peoples: pairs(maps.peoples), faiths: pairs(maps.faiths), cultures: pairs(maps.cultures) } };
}

/** The numbers of the past: who lived where, what they believed, what they died of, and every war there ever was. */
export class Tally {
  /** Oldest first. */
  counts: Count[] = [];
  readonly wars: WarRecord[] = [];

  init(s: Sim): void {
    this.counts = [take(s)];
    this.wars.length = 0;
    s.events.on('war.declared', ({ data, tick }) => {
      const war = s.wars.get(Number(data?.war));
      const foe = (id: unknown, name: unknown): Foe => ({ id: Number(id), name: String(name), color: war?.parties.find(({ kingdom }) => kingdom === id)?.color ?? s.kingdoms.colorOf(Number(id)) + 1 });
      this.wars.push({ id: Number(data?.war), since: tick, until: -1, sides: [foe(data?.fromId, data?.from), foe(data?.toId, data?.to)], fallen: 0 });
    });
    s.events.on('war.ended', () => this.refresh(s));
  }

  /** How many have fallen in the wars that go on, and which of them are over. */
  refresh(s: Sim): void {
    for (const record of this.wars) {
      if (record.until >= 0) continue;
      const war = s.wars.get(record.id) ?? s.wars.past.find(({ id }) => id === record.id);
      if (war) record.fallen = war.fallen;
      if (!war || war.ended > 0) record.until = war?.ended ?? s.tick;
    }
  }

  look(s: Sim): void {
    this.refresh(s);
    this.counts.push(take(s));
    if (this.counts.length > TALLY.most) this.counts = this.counts.filter((_, k) => k >= TALLY.most / 2 || k % 2 === 0);
  }
}
