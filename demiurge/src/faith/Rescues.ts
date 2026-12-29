import { ADULT, DANGERS, KINDS_OF_FAITH, RESCUE, SICKNESS, TICKS_PER_YEAR, type DangerKey } from '../engine/config';
import type { System } from '../engine/Scheduler';
import type { Sim } from '../engine/Sim';
import type { City } from '../civ/City';
import { STATE } from '../sim/Creatures';
import { chosenIn } from './Persuasion';

/** A town in danger over which a hand was seen. */
interface Hand {
  readonly city: number;
  readonly danger: DangerKey;
  readonly power: string;
  readonly tick: number;
  readonly crown: number;
}
/** What a town remembers: what threatened it, what came from above, and when. */
export interface Rescue {
  readonly danger: DangerKey;
  readonly power: string;
  readonly tick: number;
}
const NONE: readonly Rescue[] = [];
const SAVIOR = KINDS_OF_FAITH.indexOf('savior');

/** Is a town in this danger right now? */
function threatened(s: Sim, c: City, danger: DangerKey): boolean {
  switch (danger) {
    case 'fire': return c.flames.length > 0;
    case 'plague': return c.sick >= SICKNESS.known;
    case 'famine': return c.famine;
    case 'siege': return s.sieges.of(c.id) !== null;
  }
}

/** Towns that a god has saved, and those who begin to pray to whoever it was. */
export class Rescues implements System {
  readonly id = 'rescues';
  readonly every = RESCUE.every;
  private readonly hands: Hand[] = [];
  private readonly saved = new Map<number, Rescue[]>();

  init(): void {
    this.hands.length = 0;
    this.saved.clear();
  }

  of(city: number): readonly Rescue[] {
    return this.saved.get(city) ?? NONE;
  }

  /** A power works at a place. Whoever is in need nearby will remember it, if it helps. */
  felt(s: Sim, power: string, x: number, y: number, radius: number): void {
    for (const c of s.cities.list) {
      if (Math.hypot(c.x - x, c.y - y) > RESCUE.reach + radius) continue;
      for (const danger of DANGERS) {
        if (!(RESCUE.helps[danger] as readonly string[]).includes(power) || !threatened(s, c, danger)) continue;
        if (!this.hands.some((hand) => hand.city === c.id && hand.danger === danger)) this.hands.push({ city: c.id, danger, power, tick: s.tick, crown: c.realm });
      }
    }
  }

  tick(s: Sim): void {
    for (let n = this.hands.length - 1; n >= 0; n--) {
      const hand = this.hands[n];
      const c = s.cities.get(hand.city);
      const late = s.tick - hand.tick > RESCUE.within;
      if (c && !late && threatened(s, c, hand.danger)) continue;
      this.hands.splice(n, 1);
      // A town that fell, or is hungry still, was not saved.
      if (c && !late && c.realm === hand.crown && c.held === 0) this.remember(s, c, hand);
    }
  }

  private remember(s: Sim, c: City, { danger, power }: Hand): void {
    const list = this.saved.get(c.id) ?? [];
    const last = list.at(-1);
    if (last && s.tick - last.tick < RESCUE.rest) return;
    list.push({ danger, power, tick: s.tick });
    this.saved.set(c.id, list);
    s.effects.sound('songs', c.x, c.y, 0.7, 1.2);
    s.effects.burst('insight', c.x, c.y - 1, 1.6, 1.6);
    s.events.emit('city.rescued', 2, { city: c.id, name: c.name, danger, power, n: list.length }, c.x, c.y);
    if (list.length >= RESCUE.cult && c.members.length >= RESCUE.people && !s.faiths.all.some((faith) => faith !== null && faith.kind === SAVIOR && faith.city === c.id)) this.kneel(s, c);
  }

  /** The town has seen it too often to call it luck. */
  private kneel(s: Sim, c: City): void {
    const { pool } = s.animals;
    let i = chosenIn(s, c, [ADULT[c.race], 0.9], c.faith);
    if (i < 0) i = c.members.find((j) => pool.age[j] >= ADULT[c.race] && pool.state[j] !== STATE.dead) ?? -1;
    if (i < 0) return;
    const faith = s.faiths.arise(s, i, 'saved', null, '', SAVIOR);
    s.faiths.win(s, c, faith, RESCUE.share);
    c.rescueDay = s.tick % TICKS_PER_YEAR;
  }
}
