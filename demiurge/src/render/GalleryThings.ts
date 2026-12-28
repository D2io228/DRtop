import { LOOSE, STRAYS, THING, THINGS, TREE } from '../engine/config';
import { t, type StrKey } from '../engine/strings';
import { AXES, VARIANTS } from './art/things';
import type { Cell } from './GalleryCells';
import { sprites } from './Sprites';
import { LIES_FLAT } from './Yard';

const SIDE = 26;
const ROCKS = ['grey', 'basalt', 'sand'] as const;

interface Body {
  readonly name: string;
  readonly kind: number;
  readonly size: number;
  readonly look: number;
  readonly variant: number;
}

/** One thing, turning slowly or rolling over the ground. */
function cell(label: string, { kind, size, look, variant }: Body, turn: (time: number) => number, roll: (time: number) => number, extra: 'plain' | 'snow' | 'afloat' = 'plain'): Cell {
  return {
    w: SIDE, h: SIDE, label,
    draw: (ctx, x, y, scale, time) => {
      const { atlas, yard } = sprites();
      yard.spare = Infinity;
      const [angle, spin] = [turn(time), roll(time)];
      const flat = spin === 0 && (LIES_FLAT[kind] === 1 || kind === THING.wheel);
      ctx.save();
      ctx.translate(x, y);
      const foot = SIDE - 9;
      atlas.stamp(ctx, yard.cast(kind, size, look, variant, angle, flat), SIDE / 2, foot, scale);
      const id = yard.thing(kind, size, look, variant, angle, spin, flat, extra === 'snow');
      const deep = extra === 'afloat' ? STRAYS.draft[THINGS[kind]] + (Math.sin(time * 2.1) > 0.35 ? 1 : 0) : 0;
      atlas.stamp(ctx, id, SIDE / 2, foot, scale, deep);
      ctx.restore();
    },
  };
}

const turning = (time: number): number => (Math.floor(time * 1.5) * Math.PI) / AXES;
const still = (): number => 0;

/** Every kind of loose body from all sides, rolling, afloat and in snow. */
export function thingCells(): Cell[] {
  const bodies: Body[] = [];
  for (const [look, rock] of ROCKS.entries()) for (const size of LOOSE.boulder) bodies.push({ name: t(`thing.name.boulder.${rock}`), kind: THING.boulder, size, look, variant: look });
  for (const tree of ['oak', 'birch', 'palm', 'cactus'] as const) bodies.push({ name: t(`tree.${tree}`), kind: THING.log, size: 1, look: TREE[tree], variant: 0 });
  for (const key of THINGS) {
    if (key === 'boulder' || key === 'log') continue;
    for (let variant = 0; variant < (key === 'wheel' || key === 'hay' ? 1 : VARIANTS[THING[key]]); variant++) bodies.push({ name: t(`thing.name.${key}` as StrKey), kind: THING[key], size: 1, look: 0, variant });
  }
  const cells: Cell[] = [];
  for (const body of bodies) {
    cells.push(cell(body.name, body, turning, still));
    cells.push(cell(t('gallery.thing.rolling'), body, still, (time) => 0.01 + time * 4));
    if (body.kind !== THING.boulder) cells.push(cell(t('gallery.thing.afloat'), body, turning, still, 'afloat'));
    if (body.kind !== THING.floe) cells.push(cell(t('gallery.thing.snow'), body, still, still, 'snow'));
  }
  return cells;
}
