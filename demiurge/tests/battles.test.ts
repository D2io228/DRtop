import { describe, expect, it } from 'vitest';
import { FIRST_RACE, BATTLE, HOSTS, JOB, SHOT, SHOTS } from '../src/engine/config';
import type { Sim } from '../src/engine/Sim';
import type { GameEvent } from '../src/engine/EventBus';
import { moraleView } from '../src/inspect/army';
import { NONE, STATE } from '../src/sim/Creatures';
import { STAGE, type Army } from '../src/war/Army';
import { PHASE } from '../src/war/Battles';
import { moraleOf } from '../src/war/Morale';
import { planOf } from '../src/war/Strategy';
import { courts, flat, run } from './worlds';

const [HUMAN, ELF, DWARF, ORC] = [0, 1, 2, 3];

/** Two armies on their way to each other; runs until they fight. */
function field(one = HUMAN, two = ORC, people = 60): { s: Sim; armies: [Army, Army]; news: GameEvent[] } & ReturnType<typeof courts> {
  const world = courts(one, two, 90, people);
  const { s, a, b, from, to } = world;
  // Without bread nobody marches.
  for (const c of [from, to]) c.stock.fill(900);
  const news: GameEvent[] = [];
  for (const type of ['battle.begun', 'battle.ended', 'army.routed', 'general.fell'] as const) s.events.on(type, (e) => news.push({ ...e }));
  s.wars.declare(s, a, b);
  for (const k of [a, b]) {
    const plan = planOf(s, k);
    if (plan) s.armies.raise(s, k, plan);
  }
  const [first, second] = [s.armies.of(a.id)[0], s.armies.of(b.id)[0]];
  if (!first || !second) throw new Error('no armies');
  for (let n = 0; n < 2400 && s.battles.list.length === 0; n++) run(s, 1);
  expect(s.battles.list).toHaveLength(1);
  return { ...world, armies: [first, second], news };
}

describe('an arrow', () => {
  const shot = (dx: number, miss = 0): { s: Sim; i: number; foe: number; high: number; ticks: number } => {
    const s = flat();
    const { pool } = s.animals;
    const i = s.animals.spawn(s, FIRST_RACE + 1, 100, 100, 0);
    const foe = s.animals.spawn(s, 0, 100 + dx, 100, 0);
    pool.state[foe] = STATE.dizzy;
    pool.until[foe] = 1e6;
    s.projectiles.fire(s, SHOT.arrow, i, 100 + dx, 100 + miss, foe, 1, 'hunted');
    let [high, ticks] = [0, 0];
    while (s.projectiles.count > 0 && s.projectiles.left[0] > 0) {
      s.projectiles.tick(s);
      high = Math.max(high, s.projectiles.z[0]);
      ticks++;
    }
    return { s, i, foe, high, ticks };
  };

  it('takes its time, rises in an arc and hits whom it was meant for', () => {
    const near = shot(3);
    const far = shot(8);
    expect(far.high).toBeGreaterThan(near.high * 1.5);
    expect(far.ticks / 20).toBeCloseTo(8 / SHOTS[SHOT.arrow].speed, 1);
    for (const { s, foe } of [near, far]) {
      expect(s.projectiles.count).toBe(0);
      expect(s.animals.pool.health[foe]).toBeLessThan(1);
    }
  });

  it('sticks in the ground for a while when it goes astray', () => {
    const { s, foe } = shot(6, 3);
    expect(s.animals.pool.health[foe]).toBe(1);
    expect(s.projectiles.count).toBe(1);
    expect([s.projectiles.x[0], s.projectiles.y[0], s.projectiles.z[0]].map((v) => Math.round(v * 10) / 10)).toEqual([106, 103, 0]);
    for (let n = 0; n < SHOTS[SHOT.arrow].sticks * 20 + 1; n++) s.projectiles.tick(s);
    expect(s.projectiles.count).toBe(0);
  });

  it('flies on when the one who shot it is gone, and never leaves gaps in the list', () => {
    const s = flat();
    const { pool } = s.animals;
    const i = s.animals.spawn(s, FIRST_RACE + 1, 100, 100, 0);
    for (let n = 0; n < 5; n++) s.projectiles.fire(s, SHOT.arrow, i, 104 + n, 100, NONE, 1, 'slain');
    s.animals.kill(s, i, 'erased');
    pool.alive[i] = 0;
    for (let n = 0; n < 30; n++) s.projectiles.tick(s);
    expect(s.projectiles.count).toBe(5);
    expect([...s.projectiles.x.slice(0, 5)].map(Math.round).sort()).toEqual([104, 105, 106, 107, 108]);
  });
});

describe('a battle', () => {
  it('begins with lines and ends with one army running', () => {
    const { s, armies, news } = field();
    const [battle] = s.battles.list;
    const { pool } = s.animals;
    expect(battle.phase).toBe(PHASE.deploy);
    run(s, BATTLE.deploy * 20);
    // Blades stand in front of bows.
    for (const army of armies) {
      const posts = [...pool.post.slice(0, pool.count)].map((post, i) => ({ post, bow: pool.arm[i] & 1, in: pool.army[i] === army.id })).filter((one) => one.in && one.post > 1);
      const front = Math.max(...posts.filter(({ bow }) => bow === 0).map(({ post }) => post));
      expect(Math.min(...posts.filter(({ bow }) => bow === 1).map(({ post }) => post))).toBeGreaterThan(front);
    }
    for (let n = 0; n < 2000 && s.battles.list.length > 0; n++) run(s, 1);
    expect(news.map(({ type }) => type)).toEqual(expect.arrayContaining(['battle.begun', 'army.routed', 'battle.ended']));
    const beaten = armies.find((army) => army.stage === STAGE.rout || army.stage >= STAGE.home || s.armies.get(army.id) === null);
    expect(beaten).toBeDefined();
    const [war] = s.wars.list;
    expect(Math.abs(war.marks[0])).toBeGreaterThan(3);
    const end = news.find(({ type }) => type === 'battle.ended');
    expect(Number(end?.data?.fallen)).toBeGreaterThan(0);
    expect(end?.data?.winner).not.toBe(end?.data?.loser);
  }, 60000);

  it('shows the losers running away from it', () => {
    const { s, armies } = field(DWARF, HUMAN);
    const { pool } = s.animals;
    let ran = 0;
    for (let n = 0; n < 2400 && ran === 0; n++) {
      run(s, 1);
      for (const army of armies) {
        if (army.stage !== STAGE.rout) continue;
        const crowd = [...pool.state.slice(0, pool.count).keys()].filter((i) => pool.army[i] === army.id && pool.post[i] > 0);
        const from = crowd.map((i) => [pool.x[i], pool.y[i]]);
        run(s, 60);
        ran = crowd.filter((i, k) => pool.alive[i] === 1 && pool.state[i] !== STATE.dead && Math.hypot(pool.x[i] - from[k][0], pool.y[i] - from[k][1]) > 4).length;
        // Those who were struck down on the way ran as well, but not far.
        expect(ran).toBeGreaterThan(crowd.filter((i) => pool.state[i] !== STATE.dead).length * 0.6);
        break;
      }
    }
    expect(ran).toBeGreaterThan(0);
  }, 60000);

  it('counts what gives heart and what takes it', () => {
    const { s, armies } = field();
    const [humans, orcs] = armies;
    const points = (army: Army, key: string): number => moraleOf(s, army).find((r) => r.key === key)?.points ?? 0;
    expect(points(humans, 'spirit')).toBe(HOSTS[HUMAN].spirit * 100);
    const [more, fewer] = humans.people > orcs.people ? [humans, orcs] : [orcs, humans];
    if (more.people > fewer.people) expect([points(more, 'more') > 0, points(fewer, 'fewer') < 0]).toEqual([true, true]);
    // Half of the others are gone.
    const { pool } = s.animals;
    let left = Math.floor(orcs.people / 2);
    for (let i = 0; i < pool.count && left > 0; i++) if (pool.army[i] === orcs.id && pool.post[i] > 1) {
      s.animals.kill(s, i, 'slain');
      left--;
    }
    run(s, 10);
    expect(points(orcs, 'fallen')).toBeLessThan(-30);
    expect(points(humans, 'gains')).toBeGreaterThan(20);
    const view = moraleView(s, orcs);
    expect(view.items.length).toBeGreaterThan(1);
    expect(view.items.every(({ label }) => !label.startsWith('morale.'))).toBe(true);
  }, 60000);

  it('lets elves shoot from afar while others come closer', () => {
    const { s } = field(ELF, DWARF, 90);
    const [battle] = s.battles.list;
    expect(battle.charges).toBe(1);
    let most = 0;
    for (let n = 0; n < 600 && battle.phase < PHASE.melee; n++) {
      run(s, 1);
      most = Math.max(most, s.projectiles.count);
    }
    expect(most).toBeGreaterThan(4);
  }, 60000);
});

describe('a city in danger', () => {
  it('sends its people out against an army that is not too strong', () => {
    const world = courts(HUMAN, ORC, 90, 70);
    const { s, a, b, from, to } = world;
    to.stock.fill(900);
    const { pool } = s.animals;
    s.wars.declare(s, b, a);
    const plan = planOf(s, b);
    const army = plan && s.armies.raise(s, b, plan);
    if (!army) throw new Error('no army');
    // Its own people have not been called yet.
    s.armies.of(a.id).length = 0;
    expect(from.jobs[JOB.soldier]).toBeGreaterThanOrEqual(0);
    army.stage = STAGE.march;
    army.along = army.way.length / 2 - 20;
    army.x = army.way[army.way.length - 40];
    army.y = army.way[army.way.length - 39];
    for (let i = 0; i < pool.count; i++) if (pool.army[i] === army.id) [pool.x[i], pool.y[i]] = [army.x, army.y];
    const help = planOf(s, a);
    expect(help?.foe?.id).toBe(army.id);
    expect(help?.goal.realm).toBe(a.id);
    const own = help && s.armies.raise(s, a, help);
    expect(own?.foe).toBe(army.id);
    for (let n = 0; n < 1200 && s.battles.list.length === 0; n++) run(s, 1);
    expect(s.battles.list).toHaveLength(1);
  }, 60000);
});
