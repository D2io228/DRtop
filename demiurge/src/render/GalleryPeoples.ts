import { ERAS, FIRST_RACE, GOOD, JOB, JOBS, RACES, type GoodKey, type JobKey } from '../engine/config';
import { t } from '../engine/strings';
import { HOLD } from './art/gear';
import { AGES, jointsOf, WORK } from './art/people';
import { FRAME } from './art/poses';
import { MOTIONS, sprite, type Cell } from './GalleryCells';
import { HANG } from './Gear';
import { LOOK, sprites } from './Sprites';

/** Colors of kingdoms shown side by side. */
const BANNERS = 8;
const SIZE = 18;

/** What each trade brings home, for the pictures. */
const HARVEST: Record<JobKey, GoodKey | null> = {
  none: null, gatherer: 'berries', farmer: 'grain', woodcutter: 'wood', builder: 'stone', hunter: 'meat', fisher: 'fish',
  miner: 'ore', smith: 'tools', trader: 'gold', scholar: null, priest: null, soldier: null, ruler: null,
  miller: 'flour', baker: 'bread', carpenter: 'boards', shepherd: 'wool', weaver: 'cloth', potter: 'pottery', vintner: 'wine', tanner: 'leather', banker: null, groom: 'grain', official: null,
};

/** Somebody at work, who carries the harvest home every few seconds. */
function trade(kind: number, job: number, metal = 0, label = t(`job.${JOBS[job]}`), drilled = -1): Cell {
  const { wardrobe, gear, atlas } = sprites();
  const key = JOBS[job];
  const race = RACES[kind - FIRST_RACE].key;
  const armed = key === 'soldier';
  const held = drilled >= 0 ? gear.drilled[drilled] : armed ? gear.weapon(kind - FIRST_RACE) : job;
  const aims = gear.holdsOut(held);
  return {
    w: SIZE + 6, h: SIZE + 4, label,
    draw: (ctx, left, top, scale, time) => {
      const hauls = time % 5 > 3.2;
      const down = time % 0.6 >= 0.33;
      const frame = hauls ? FRAME.walk + (Math.floor(time * 6) % 4) : aims ? WORK.aim : down ? WORK.strike : WORK.raise;
      const hold = hauls ? HOLD.carry : aims ? HOLD.aim : down ? HOLD.strike : HOLD.raise;
      const { hand, back, head } = jointsOf(race, 0, false, frame);
      const x = SIZE / 2 + 1;
      const y = SIZE;
      const tool = (): void => atlas.stamp(ctx, gear.tool(held, hold, metal), x + (aims && hauls ? back : hand)[0], y + (aims && hauls ? back : hand)[1], scale);
      ctx.save();
      ctx.translate(left, top);
      const good = HARVEST[key];
      if (hauls && good) atlas.stamp(ctx, gear.load(GOOD[good]), x + back[0] + HANG.x, y + back[1] + HANG.y, scale);
      if (aims && hauls) tool();
      atlas.stamp(ctx, wardrobe.person(kind, 0, 0, 0, 0, frame, 0, LOOK.plain), x, y, scale);
      if (armed) atlas.stamp(ctx, gear.helmet(kind - FIRST_RACE, metal), x + head[0], y + head[1], scale);
      if (key === 'ruler') atlas.stamp(ctx, gear.crown(kind - FIRST_RACE), x + head[0], y + head[1], scale);
      if (!aims || !hauls) tool();
      ctx.restore();
    },
  };
}

/** Every race: both sexes, all ages, skins and hair, what they do, and the colors they wear. */
export function peopleCells(): Cell[] {
  const { wardrobe } = sprites();
  const cells: Cell[] = [];
  for (const [k, race] of RACES.entries()) {
    const kind = FIRST_RACE + k;
    const name = t(`species.${race.key}`);
    const walk = (label: string, age: number, female: number, variant: number, color: number): void => {
      cells.push(sprite(label, SIZE, SIZE, (time) => wardrobe.person(kind, age, female, variant, color, FRAME.walk + (Math.floor(time * 6) % 4), 0, LOOK.plain)));
    };
    for (const [motion, from, count, rate] of MOTIONS) {
      cells.push(sprite(`${name} · ${t(`gallery.${motion}`)}`, SIZE, SIZE, (time) =>
        wardrobe.person(kind, 0, 0, 0, 0, from + (Math.floor(time * rate) % count), 0, LOOK.plain)));
    }
    cells.push(sprite(t('gallery.work'), SIZE, SIZE, (time) => wardrobe.person(kind, 0, 0, 0, 0, time % 0.6 < 0.33 ? WORK.raise : WORK.strike, 0, LOOK.plain)));
    cells.push(sprite(t('gallery.aim'), SIZE, SIZE, () => wardrobe.person(kind, 0, 0, 0, 0, WORK.aim, 0, LOOK.plain)));
    for (let job = 1; job < JOBS.length; job++) cells.push(trade(kind, job));
    for (const job of [JOB.builder, JOB.soldier]) for (const [metal, { key }] of ERAS.entries()) cells.push(trade(kind, job, metal, t(`era.${key}`)));
    cells.push(trade(kind, JOB.soldier, 3, t('gallery.pike'), 0), trade(kind, JOB.soldier, 4, t('gallery.gun'), 1));
    for (let female = 0; female < 2; female++) {
      for (let age = 0; age < AGES; age++) {
        walk(age === 0 ? t(female === 1 ? 'gallery.female' : 'gallery.male') : t(age === 1 ? 'gallery.young' : 'gallery.grey'), age, female, 0, 0);
      }
    }
    for (let v = 1; v < race.skins.length * race.hairs.length; v++) walk(v === 1 ? t('gallery.coat', { n: v + 1 }) : '', 0, v & 1, v, 0);
    for (let color = 1; color <= BANNERS; color++) walk(t('gallery.banner', { n: color }), 0, color & 1, color % 3, color);
    cells.push(sprite(t('gallery.sick'), SIZE, SIZE, (time) => wardrobe.person(kind, 0, 0, 0, 0, FRAME.walk + (Math.floor(time * 4) % 4), 0, LOOK.plain, 1)));
    for (let remains = 0; remains < 4; remains++) cells.push(sprite(t(remains < 2 ? 'gallery.risen' : 'gallery.bones'), SIZE, SIZE, (time) => wardrobe.risen(k * 2 + (remains >> 1), remains & 1, FRAME.walk + (Math.floor(time * 4) % 4), 0, LOOK.plain)));
    cells.push(sprite(t('gallery.hit'), SIZE, SIZE, (time) => wardrobe.person(kind, 0, 0, 0, 0, 0, 0, time % 1 < 0.15 ? LOOK.flash : LOOK.plain)));
    cells.push(sprite(t('gallery.hover'), SIZE, SIZE, () => wardrobe.person(kind, 0, 0, 0, 0, 0, 0, LOOK.halo)));
  }
  return cells;
}
