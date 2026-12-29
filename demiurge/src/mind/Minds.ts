import { ADULT, isPerson, MIND_OF, TICKS_PER_YEAR, type MemoryKey } from '../engine/config';
import type { EventType } from '../engine/EventBus';
import type { System } from '../engine/Scheduler';
import type { Sim } from '../engine/Sim';
import { bestow } from '../folk/Nature';
import { STATE } from '../sim/Creatures';
import { choose, feel } from './Needs';
import { fade, feelingFor, recallAll, settle } from './Recall';
import { raise } from './Temper';

/** What a town remembers of an event, and where the event says which town it was. */
const LIVED: ReadonlyArray<readonly [EventType, MemoryKey, string]> = [
  ['city.famine', 'hunger', 'city'], ['city.quaked', 'quake', 'city'], ['city.scorched', 'eruption', 'city'], ['wave.over', 'flood', 'city'],
  ['water.watch', 'flood', 'city'], ['tempest.landed', 'storm', 'city'], ['tornado.over', 'storm', 'city'], ['plague.reached', 'plague', 'city'],
  ['dragon.raid', 'dragon', 'cityId'], ['raid.struck', 'raid', 'toId'], ['city.captured', 'conquest', 'city'], ['slide.fell', 'slide', 'city'],
];
/** Years between two thoughts of one person. */
const PAUSE = (MIND_OF.every * MIND_OF.turns) / TICKS_PER_YEAR;

/** What goes on in people beside the work of the day: what they feel the lack of, what they want, what they remember. */
export class Minds implements System {
  readonly id = 'minds';
  readonly every = MIND_OF.every;

  init(s: Sim): void {
    for (const [type, key, field] of LIVED) {
      s.events.on(type, ({ data }) => {
        const c = s.cities.get(Number(data?.[field] ?? 0));
        if (!c) return;
        // Whoever starves knows who sits on the throne.
        const k = key === 'hunger' ? s.kingdoms.get(c.realm) : null;
        recallAll(s, c, key, c.name, k?.vacant === 0 ? k.ruler?.person ?? 0 : 0);
      });
    }
  }

  tick(s: Sim): void {
    const { pool } = s.animals;
    const round = Math.floor(s.tick / MIND_OF.every);
    const turn = round % MIND_OF.turns;
    for (let i = turn; i < pool.count; i += MIND_OF.turns) {
      if (pool.alive[i] === 1 && isPerson(pool.species[i]) && pool.state[i] !== STATE.dead) this.ponder(s, i);
    }
    // One town after the other asks itself what it thinks of the one on the throne.
    const c = s.cities.list[round % Math.max(1, s.cities.list.length)];
    if (!c) return;
    const k = s.kingdoms.get(c.realm);
    const who = k?.vacant === 0 ? k.ruler?.person ?? 0 : 0;
    let sum = 0;
    if (who !== 0) for (const i of c.members) if (pool.alive[i] === 1 && pool.city[i] === c.id) sum += feelingFor(s.folk.of(s, i), who);
    c.remembers = c.members.length > 0 ? sum / c.members.length : 0;
  }

  private ponder(s: Sim, i: number): void {
    const { pool } = s.animals;
    const p = s.folk.of(s, i);
    fade(p, PAUSE);
    if (p.memories.length > 0) settle(s, p);
    if (pool.age[i] < ADULT[p.race]) raise(p, p.foster !== 0 ? [s.folk.get(p.foster)] : [s.folk.get(p.mother), s.folk.get(p.father)], MIND_OF.raised * PAUSE);
    bestow(s, i, p);
    feel(s, i, p, s.cities.get(pool.city[i]));
    choose(s, i, p);
  }
}
