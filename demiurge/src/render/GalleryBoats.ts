import { BOAT, FIRST_RACE, GOOD, GOODS, NP_NEAR, RACES, SHIPS } from '../engine/config';
import { t, type StrKey } from '../engine/strings';
import { HORSE } from '../transport/Herd';
import { FURLED, SINKING } from './art/boats';
import { STROKES } from './art/boats/rigs';
import { SEATS, standAt } from './art/boats/seats';
import { NET_SIZES } from './art/boats/waters';
import { beastOf, PACE } from './art/packs';
import { FRAME } from './art/poses';
import { HEADINGS, SLANT } from './art/shipwright';
import type { Cell } from './GalleryCells';
import { SADDLE } from './Herds';
import { ramp } from './Palette';
import { LOOK, sprites } from './Sprites';

/** Kingdom colors, one per race here. */
const COLORS = [1, 3, 2, 5];
/** Sides of the cells of each kind, and the hands shown on board. */
const SIDES = [46, 72, 80, 82, 42, 84, 84, 100, 104, 118];
const HANDS = [2, 3, 13, 28, 1, 4, 5, 28, 13, 18];
const DEEP = 0.62;
const EAST = 1;
const SEA = [ramp('ocean').hex[2], ramp('ocean').hex[3]] as const;

interface Pose {
  readonly heading: (time: number) => number;
  /** As in `drawSail`; below 0 = none. */
  readonly sail: (time: number) => number;
  readonly extra?: (ctx: CanvasRenderingContext2D, time: number, x: number, y: number, heading: number, scale: number) => void;
  readonly under?: (ctx: CanvasRenderingContext2D, time: number, x: number, y: number, heading: number, scale: number) => void;
  readonly worn?: boolean;
  readonly hands?: number;
}

function water(ctx: CanvasRenderingContext2D, side: number, scale: number, time: number): void {
  ctx.fillStyle = SEA[0];
  ctx.fillRect(0, 0, side * scale, side * scale);
  ctx.fillStyle = SEA[1];
  for (let k = 0; k < side >> 2; k++) if ((k + Math.floor(time * 1.4)) % 5 !== 0) ctx.fillRect(((k * 29) % (side - 3)) * scale, ((k * 17) % side) * scale, 3 * scale, scale);
}

/** A boat on the water with everything that belongs to it. */
function afloat(label: string, kind: number, race: number, pose: Pose): Cell {
  const side = SIDES[kind];
  const color = COLORS[race];
  return {
    w: side, h: side, label,
    draw: (ctx, left, top, scale, time) => {
      const { atlas, boathouse, wardrobe } = sprites();
      // Here every picture is shown as it is, whatever it takes.
      boathouse.spare = Infinity;
      const heading = pose.heading(time);
      const sail = pose.sail(time);
      const [x, y] = [side >> 1, Math.round(side * DEEP)];
      ctx.save();
      ctx.beginPath();
      ctx.rect(left, top, side * scale, side * scale);
      ctx.clip();
      ctx.translate(left, top);
      water(ctx, side, scale, time);
      atlas.stamp(ctx, boathouse.mirror(kind, race, color, heading, sail < FURLED), x, y, scale);
      atlas.stamp(ctx, boathouse.foam(kind, race, heading, (sail >= 0 && sail < FURLED ? 0 : 2) + (Math.floor(time * 4) & 1)), x, y, scale);
      pose.under?.(ctx, time, x, y, heading, scale);
      const wave = Math.round(Math.sin(time * 2 + kind + race));
      atlas.stamp(ctx, boathouse.hull(kind, race, color, heading, pose.worn ?? false), x, y + wave, scale);
      const angle = (heading * Math.PI * 2) / HEADINGS;
      const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
      for (const front of [false, true]) {
        for (let seat = 0; seat < Math.min(SEATS[kind].length, pose.hands ?? HANDS[kind]); seat++) {
          const [u, v] = SEATS[kind][seat];
          const deep = u * sin + v * cos;
          if (deep >= sin !== front) continue;
          const id = wardrobe.person(FIRST_RACE + race, 0, seat & 1, (seat * 5) % 12, color, Math.floor(time * 1.2 + seat * 0.4) & 1 ? FRAME.breathe : FRAME.idle, cos < -0.05 ? 1 : 0, LOOK.plain);
          atlas.stamp(ctx, id, x + Math.round(u * cos - v * sin), y + wave + Math.round(deep * SLANT - standAt(kind, seat)), scale, 4);
        }
        if (!front && sail >= 0) atlas.stamp(ctx, boathouse.sail(kind, race, color, heading, sail), x, y + wave, scale);
      }
      pose.extra?.(ctx, time, x, y + wave, heading, scale);
      ctx.restore();
    },
  };
}

const turning = (time: number): number => Math.floor(time * 1.6) % HEADINGS;
const fullSail = (time: number): number => (Math.floor(time * 5) % 7 < 5 ? 0 : 1 + (Math.floor(time * 5) % 2));
const furled = (time: number): number => FURLED + (Math.floor(time * 3) & 1);
const side = (): number => EAST;

/** Something from the slip, or on its way down: the picture changes with time. */
function changing(label: string, frames: number, pick: (frame: number) => number, wet: boolean): Cell {
  const size = SIDES[0];
  return {
    w: size, h: size, label,
    draw: (ctx, x, y, scale, time) => {
      ctx.save();
      ctx.translate(x, y);
      if (wet) water(ctx, size, scale, time);
      const frame = Math.floor(time * 1.4) % (frames + 1);
      sprites().boathouse.spare = Infinity;
      if (frame < frames) sprites().atlas.stamp(ctx, pick(frame), size >> 1, Math.round(size * DEEP), scale);
      ctx.restore();
    },
  };
}

/** An animal of a caravan with its load, or a rider, on the way from left to right. */
function onTheRoad(label: string, paint: (ctx: CanvasRenderingContext2D, x: number, y: number, step: number, scale: number) => void): Cell {
  return {
    w: 40, h: 30, label,
    draw: (ctx, x, y, scale, time) => {
      ctx.save();
      ctx.translate(x, y);
      paint(ctx, 20, 26, Math.floor(time * 7) & 3, scale);
      ctx.restore();
    },
  };
}

/** What carries goods and people over land. */
function roadCells(): Cell[] {
  const store = sprites();
  const { atlas, stable, wardrobe } = store;
  const loads = [-1, GOOD.grain, GOOD.wood, GOOD.cloth, GOOD.pottery];
  const cells: Cell[] = [];
  for (const [key, race, vehicle] of [['mule', 0, 0], ['ox', 3, 0], ['horse', 0, 1], ['cart', 0, 2]] as const) {
    const kind = beastOf(RACES[race].key, vehicle);
    for (const [n, good] of loads.entries()) {
      cells.push(onTheRoad(`${t(`gallery.road.${key}`)} · ${good < 0 ? t('gallery.road.empty') : t(`good.${GOODS[good].key}`)}`, (ctx, x, y, step, scale) => {
        atlas.stamp(ctx, stable.beast(kind, n % 3, PACE.walk + step, n & 1), x, y, scale);
        atlas.stamp(ctx, stable.pack(kind, good, COLORS[race], n & 1), x, y - (step & 1), scale);
      }));
    }
  }
  for (let race = 0; race < RACES.length; race++) {
    cells.push(onTheRoad(`${t(`adjective.${RACES[race].key}`)} · ${t('gallery.road.rider')}`, (ctx, x, y, step, scale) => {
      atlas.stamp(ctx, wardrobe.person(FIRST_RACE + race, 0, race & 1, 0, COLORS[race], FRAME.idle, 0, LOOK.plain), x, y - SADDLE, scale);
      atlas.stamp(ctx, store.creature(HORSE, 0, race % 3, FRAME.walk + step, 0, LOOK.plain), x, y, scale);
    }));
  }
  return cells;
}

/** Every kind of boat of every people from all sides, and the life of a fishing boat. */
export function boatCells(): Cell[] {
  const store = sprites();
  const { boathouse } = store;
  const cells = roadCells();
  for (let race = 0; race < RACES.length; race++) {
    const people = t(`adjective.${RACES[race].key}`);
    for (let kind = 0; kind < SHIPS.length; kind++) cells.push(afloat(`${people} · ${t(`ship.${SHIPS[kind].key}`)}`, kind, race, { heading: turning, sail: fullSail }));
  }
  for (let race = 0; race < RACES.length; race++) {
    const people = t(`adjective.${RACES[race].key}`);
    const name = (what: string): string => `${people} · ${t(`gallery.boat.${what}` as StrKey)}`;
    const color = COLORS[race];
    cells.push(
      changing(name('slip'), 3, (f) => boathouse.slip(BOAT.fisher, race, color, 4, f * 0.35 + 0.1, false), false),
      afloat(name('moored'), BOAT.fisher, race, { heading: side, sail: furled, hands: 0 }),
      afloat(name('port'), BOAT.fisher, race, { heading: side, sail: (time) => 6 + fullSail(time) }),
      afloat(name('starboard'), BOAT.fisher, race, { heading: side, sail: (time) => 3 + fullSail(time) }),
      afloat(name('oars'), BOAT.fisher, race, {
        heading: side, sail: furled,
        extra: (ctx, time, x, y, heading, scale) => store.atlas.stamp(ctx, boathouse.oars(BOAT.fisher, race, heading, Math.floor(time * 3) % STROKES), x, y, scale),
      }),
      afloat(name('nets'), BOAT.fisher, race, {
        heading: side, sail: furled,
        under: (ctx, time, x, y, _, scale) => store.atlas.stamp(ctx, boathouse.net(Math.min(NET_SIZES - 1, Math.floor(time) % 5), Math.floor(time * 2)), x - NP_NEAR - 6, y - 4, scale),
        extra: (ctx, time, x, y, heading, scale) => {
          store.atlas.stamp(ctx, boathouse.load(race, heading, 1), x, y, scale);
          for (let k = 0; k < 2; k++) store.atlas.stamp(ctx, boathouse.gull(Math.floor(time * 7 + k) & 3, k), x - 8 + Math.round(Math.cos(time + k * 3) * 10), y - 22 + Math.round(Math.sin(time * 1.3 + k * 2) * 4), scale);
        },
      }),
      afloat(name('worn'), BOAT.fisher, race, { heading: side, sail: furled, worn: true, hands: 0 }),
      changing(name('sinking'), SINKING, (f) => boathouse.sinking(BOAT.fisher, race, color, EAST, f), true),
    );
  }
  return cells;
}
