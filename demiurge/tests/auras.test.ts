import { describe, expect, it } from 'vitest';
import { ERA, AURA, AURA_KIND, AURAS, ERAS, FATE, FIRST_RACE, GOOD, LESSON, SPECIE, STAGE, STEP, TICKS_PER_YEAR, TREE, yearsToTicks } from '../src/engine/config';
import type { Sim } from '../src/engine/Sim';
import { t } from '../src/engine/strings';
import { giftFor, learn } from '../src/civ/Knowledge';
import { work } from '../src/civ/Work';
import { describeCity } from '../src/inspect/city';
import { describePerson } from '../src/inspect/person';
import { describeTile } from '../src/inspect/tile';
import { Brush } from '../src/powers/Brush';
import { powerById, powersOf } from '../src/powers/PowerRegistry';
import type { PowerCtx } from '../src/powers/types';
import { FLAG } from '../src/sim/Creatures';
import { DEFS } from '../src/sim/Kinds';
import { setTree } from '../src/sim/Trees';
import { flat, run, town } from './worlds';

const { fertility: FERTILITY, bless: BLESS, curse: CURSE } = AURA_KIND;
const at = (s: Sim, x: number, y: number): number => s.world.aura[Math.floor(y) * s.world.w + Math.floor(x)];

describe('circles on the land', () => {
  it('cover their tiles, last for their years, and vanish without a trace', () => {
    const s = flat();
    const news: string[] = [];
    s.events.on('aura.faded', ({ data }) => news.push(String(data?.city)));
    s.auras.cast(s, BLESS, 100, 100, 6);
    let tiles = 0;
    for (const mask of s.world.aura) if (mask === 1 << BLESS) tiles++;
    expect(Math.abs(tiles - Math.PI * 36)).toBeLessThan(12);
    expect(at(s, 105, 100)).toBe(1 << BLESS);
    expect(at(s, 107, 100)).toBe(0);
    s.tick = yearsToTicks(AURAS[BLESS].years) - 30;
    run(s, 20);
    expect(s.auras.list).toHaveLength(1);
    run(s, 40);
    expect(s.auras.list).toHaveLength(0);
    expect(s.world.aura.every((mask) => mask === 0)).toBe(true);
    expect(news).toEqual(['']);
  });

  it('are renewed, not piled up', () => {
    const s = flat();
    s.auras.cast(s, FERTILITY, 100, 100, 8);
    const { until, stamp } = s.auras.list[0];
    s.tick += 900;
    s.auras.cast(s, FERTILITY, 101, 100, 5);
    expect(s.auras.list).toHaveLength(1);
    expect(s.auras.list[0].radius).toBe(8);
    expect(s.auras.list[0].until).toBe(until + 900);
    expect(s.auras.list[0].stamp).not.toBe(stamp);
    s.auras.cast(s, FERTILITY, 100, 100, 12);
    expect(s.auras.list.map(({ radius }) => radius)).toEqual([12]);
    for (let k = 0; k < AURA.most + 5; k++) s.auras.cast(s, FERTILITY, 10 + (k % 12) * 14, 10 + Math.floor(k / 12) * 14, 4);
    expect(s.auras.list.length).toBeLessThanOrEqual(AURA.most);
  });

  it('lift their opposite, or cancel out where they only touch', () => {
    const s = flat();
    s.auras.cast(s, CURSE, 100, 100, 8);
    expect(s.auras.cast(s, BLESS, 102, 100, 8)).toBe(1);
    expect(s.auras.list.map(({ kind }) => kind)).toEqual([BLESS]);
    // Too small to break it: only its own tiles are free.
    expect(s.auras.cast(s, CURSE, 100, 100, 4)).toBe(0);
    expect(at(s, 100, 100)).toBe(0);
    expect(at(s, 108, 100)).toBe(1 << BLESS);
    expect(s.auras.cast(s, FERTILITY, 100, 100, 4)).toBe(0);
    expect(at(s, 100, 100)).toBe(1 << FERTILITY);
  });
});

describe('what people and animals feel', () => {
  it('soil and grass follow fertility and curse', () => {
    const s = flat();
    const { world } = s;
    const i = 100 * world.w + 100;
    world.fertility[i] = 0.5;
    const limit = world.grassLimit(i);
    s.auras.cast(s, FERTILITY, 100.5, 100.5, 4);
    expect(world.fertilityAt(i)).toBeCloseTo(0.8);
    expect(world.grassLimit(i)).toBeGreaterThan(limit);
    s.auras.cast(s, CURSE, 160.5, 100.5, 4);
    world.fertility[i + 60] = 0.2;
    expect(world.fertilityAt(i + 60)).toBe(0);
  });

  it('blessed bodies heal and bear more, cursed ones wane but do not die of it', () => {
    const s = flat();
    const { pool } = s.animals;
    const one = (x: number): number => {
      const i = s.animals.spawn(s, SPECIE.bear, x, 100, 0);
      pool.health[i] = 0.5;
      pool.life[i] = 80;
      return i;
    };
    const [plain, blessed, cursed] = [one(40), one(100), one(160)];
    s.auras.cast(s, BLESS, 100, 100, 20);
    s.auras.cast(s, CURSE, 160, 100, 20);
    expect(pool.health[blessed]).toBeCloseTo(0.5 + AURA.relief);
    s.animals.hurt(s, plain, 0.2, 'slain');
    s.animals.hurt(s, blessed, 0.2, 'slain');
    s.animals.hurt(s, cursed, 0.1, 'slain');
    expect(pool.health[plain]).toBeCloseTo(0.3);
    expect(pool.health[blessed]).toBeCloseTo(0.75);
    expect(pool.health[cursed]).toBeCloseTo(0.35);
    pool.health[cursed] = 0.9;
    for (let k = 0; k < TICKS_PER_YEAR * 4; k++) {
      pool.hunger[cursed] = 0;
      pool.x[cursed] = 160;
      pool.y[cursed] = 100;
      s.step();
    }
    expect(pool.alive[cursed]).toBe(1);
    expect(pool.health[cursed]).toBeGreaterThanOrEqual(AURA.floor - 1e-4);
    expect(pool.health[cursed]).toBeLessThan(0.5);
  });

  it('children come sooner in fertile years, and rarely under a curse', () => {
    const born = (kind: number): number => {
      const s = flat();
      const c = town(s, 24, 100, 100);
      if (kind >= 0) s.auras.cast(s, kind, 100, 100, 22);
      for (let year = 0; year < 5; year++) {
        c.stock[GOOD.grain] = 400;
        c.beds = 400;
        for (let k = 0; k < TICKS_PER_YEAR; k += 20) {
          run(s, 20);
          c.beds = 400;
        }
      }
      return c.births;
    };
    const [plain, fertile, cursed] = [born(-1), born(FERTILITY), born(CURSE)];
    expect(fertile).toBeGreaterThan(plain * 1.3);
    expect(cursed).toBeLessThan(plain * 0.8);
  }, 30_000);

  it('light work and heavy work: the same tree takes a different time', () => {
    const strokes = (kind: number): number => {
      const s = flat();
      const c = town(s, 6, 100, 100);
      const i = c.members[0];
      const { pool } = s.animals;
      if (kind >= 0) s.auras.cast(s, kind, 112, 100, 6);
      let n = 0;
      for (let tree = 0; tree < 30; tree++) {
        const tile = 100 * s.world.w + 112;
        setTree(s.world, tile, TREE.oak, STAGE.mature);
        for (; s.world.treeStage[tile] === STAGE.mature; n++) {
          pool.x[i] = 111.9;
          pool.y[i] = 100.6;
          pool.job[i] = pool.task[i] = 3;
          pool.spot[i] = tile;
          pool.step[i] = STEP.labor;
          work(s, i, c);
        }
      }
      return n;
    };
    const [plain, blessed, cursed] = [strokes(-1), strokes(BLESS), strokes(CURSE)];
    expect(blessed).toBeLessThan(plain * 0.9);
    expect(cursed).toBeGreaterThan(plain * 1.35);
  });
});

describe('gift of knowledge', () => {
  it('four gifts open the next age, and nobody can learn more than everything', () => {
    const s = flat();
    const c = town(s, 8, 100, 100);
    const k = s.kingdoms.get(c.realm);
    if (!k) throw new Error('no kingdom');
    k.knowledge = ERAS[k.era].knowledge;
    for (let era = k.era; era + 1 < ERAS.length; era++) {
      for (let n = 0; n < 4; n++) {
        learn(s, k, LESSON.gift, giftFor(k));
        s.science.reveal(s, k);
      }
      expect(k.era).toBe(era + 1);
      expect(c.era).toBe(era + 1);
    }
    expect(giftFor(k)).toBe(0);
  });
});

describe('the powers', () => {
  const ctx = (s: Sim): PowerCtx & { said: string[] } => {
    const brush = new Brush();
    brush.size = 6;
    const said: string[] = [];
    return { s, brush, said, say: (text: string) => said.push(text) } as unknown as PowerCtx & { said: string[] };
  };
  const sample = (x: number, y: number) => ({ x, y, dt: 0.1, first: true, moved: false });

  it('are all in the bar of the peoples, and promise the right number of years', () => {
    expect(powersOf('peoples').map(({ id }) => id)).toEqual(['human', 'elf', 'dwarf', 'orc', 'fertility', 'bless', 'curse', 'gift', 'revelation']);
    const words: Record<number, string> = { 10: 'Ten years', 12: 'Twelve years' };
    for (const { key, years } of AURAS) expect(t(`power.${key}.desc`)).toContain(words[years]);
  });

  it('change what the Inspector says about a city, its people and its land', () => {
    const s = flat();
    const c = town(s, 16, 100, 100);
    run(s, 40);
    const sections = (): string[] => describeCity(s, c).sections.map(({ label }) => label);
    expect(sections()).not.toContain(t('inspect.fate'));
    const use = ctx(s);
    powerById('bless').apply(use, sample(c.x, c.y));
    const fate = describeCity(s, c).sections.find(({ label }) => label === t('inspect.fate'));
    expect(fate?.rows[0]).toMatchObject({ label: 'Blessing', value: '100 % of the people', tone: 'good' });
    expect(fate?.rows[0].why).toContain('Work +40 %');
    expect(describePerson(s, c.members[0], false).sections.map(({ label }) => label)).toContain(t('inspect.fate'));
    const tile = Math.floor(c.y) * s.world.w + Math.floor(c.x);
    expect(describeTile(s, tile).sections.map(({ label }) => label)).toContain(t('inspect.fate'));
    powerById('curse').apply(use, sample(c.x, c.y));
    expect(use.said).toContain('The blessing is broken');
    expect(s.auras.list).toHaveLength(1);
  });

  it('give knowledge to whom the land belongs, and refuse where nobody lives', () => {
    const s = flat();
    const c = town(s, 10, 100, 100);
    run(s, 40);
    const k = s.kingdoms.get(c.realm);
    if (!k) throw new Error('no kingdom');
    const gift = powerById('gift');
    const use = ctx(s);
    expect(gift.canApply?.(use, 20, 20)).toBe(false);
    expect(gift.canApply?.(use, c.x + 3, c.y)).toBe(true);
    const before = k.knowledge;
    gift.apply(use, sample(c.x + 3, c.y));
    expect(k.era).toBe(ERA.bronze);
    expect(k.knowledge).toBe(before + Math.ceil((ERAS[k.era + 1].knowledge - ERAS[k.era].knowledge) / 4));
    const lore = describeCity(s, c).sections.find(({ label }) => label === t('inspect.lore'));
    expect(lore?.rows.some(({ why }) => why?.includes('A god has given 49'))).toBe(true);
    expect(use.said[0]).toContain('+49');
  });

  it('nobody is touched where no god has been', () => {
    for (const table of Object.values(FATE)) expect(table[0]).toBe(table === FATE.soil || table === FATE.ebb ? 0 : 1);
    const s = flat();
    expect(s.auras.at(s.world, 50, 50)).toBe(0);
    const i = s.animals.spawn(s, FIRST_RACE, 50, 50, 0);
    s.auras.cast(s, FERTILITY, 50, 50, 5);
    const { pool } = s.animals;
    pool.flags[i] |= FLAG.female;
    pool.cooldown[i] = s.tick + yearsToTicks(DEFS[FIRST_RACE].cooldown);
    s.auras.cast(s, FERTILITY, 50, 50, 5);
    expect(pool.cooldown[i] - s.tick).toBeLessThan(yearsToTicks(DEFS[FIRST_RACE].cooldown) * 0.3);
  });
});
