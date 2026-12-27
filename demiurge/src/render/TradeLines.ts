import { TRADE_MAP } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { bestGood, goodsOn, worthOf, type TradeRoute } from '../trade/Route';

/** Tiles between two points of a drawn line. */
const STRIDE = 1.5;
/** Rounds of smoothing: corners of the grid vanish, bends of the way stay. */
const ROUNDS = 5;
/** Ticks between two looks at what travels on a route. */
const LOOK = 20;

/** A route as it is drawn: a soft curve along its real way. */
export interface TradeLine {
  readonly id: number;
  route: TradeRoute;
  version: number;
  /** x and y in tiles, and the way walked up to every point. */
  points: Float32Array;
  along: Float32Array;
  /** Bounding box in tiles. */
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  /** How far it has appeared, 0..1. */
  shown: number;
  gone: boolean;
  /** What it is worth, eased, so that a line never jumps from thin to thick. */
  worth: number;
  /** The most valuable good of the route, and of each direction; -1 = nothing goes there. */
  best: number;
  there: number;
  back: number;
}

/** Points in even steps along a line. */
function resample(way: Float32Array, step: number): Float32Array {
  let length = 0;
  for (let k = 2; k < way.length; k += 2) length += Math.hypot(way[k] - way[k - 2], way[k + 1] - way[k - 1]);
  const count = Math.max(2, Math.round(length / step) + 1);
  const out = new Float32Array(count * 2);
  let k = 2;
  let begun = 0;
  for (let n = 0; n < count; n++) {
    const want = (length * n) / (count - 1);
    for (; k < way.length - 2; k += 2) {
      const piece = Math.hypot(way[k] - way[k - 2], way[k + 1] - way[k - 1]);
      if (begun + piece >= want) break;
      begun += piece;
    }
    const piece = Math.hypot(way[k] - way[k - 2], way[k + 1] - way[k - 1]) || 1;
    const t = Math.min(1, Math.max(0, (want - begun) / piece));
    out[n * 2] = way[k - 2] + (way[k] - way[k - 2]) * t;
    out[n * 2 + 1] = way[k - 1] + (way[k + 1] - way[k - 1]) * t;
  }
  return out;
}

/** The way without the corners of the grid. Routes on the same road part a little, each in its own curve. */
export function curveOf(way: Float32Array, id: number): Float32Array {
  let line = resample(way, STRIDE);
  const last = line.length / 2 - 1;
  for (let round = 0; round < ROUNDS; round++) {
    const next = line.slice();
    for (let n = 1; n < last; n++) {
      for (let axis = 0; axis < 2; axis++) next[n * 2 + axis] = (line[n * 2 - 2 + axis] + line[n * 2 + axis] * 2 + line[n * 2 + 2 + axis]) / 4;
    }
    line = next;
  }
  const bend = (((id * 7) % 5) - 2) * TRADE_MAP.bend;
  const out = line.slice();
  for (let n = 1; n < last; n++) {
    const dx = line[n * 2 + 2] - line[n * 2 - 2];
    const dy = line[n * 2 + 3] - line[n * 2 - 1];
    const d = Math.hypot(dx, dy) || 1;
    const swing = Math.sin((Math.PI * n) / last) * bend;
    out[n * 2] -= (dy / d) * swing;
    out[n * 2 + 1] += (dx / d) * swing;
  }
  return out;
}

/** All lines of the map of trade. The map draws them, and a click asks them for the route nearby. */
export class TradeLines {
  readonly list: TradeLine[] = [];
  private looked = 0;

  clear(): void {
    this.list.length = 0;
  }

  /** Follows the routes of the world: new ones fade in, old ones fade out, the richest are drawn first. */
  update(s: Sim, dtMs: number, still: boolean): void {
    const step = still ? 1 : dtMs / TRADE_MAP.fades;
    const { list } = this;
    for (const line of list) line.gone = true;
    // What goes there changes with every trade, but nobody sees that within a second.
    const fresh = s.tick < this.looked || s.tick - this.looked >= LOOK;
    if (fresh) this.looked = s.tick;
    for (const route of s.trade.list) {
      if (route.way.length < 4) continue;
      let line = list.find((other) => other.id === route.id);
      const known = line !== undefined;
      if (!line) list.push((line = { id: route.id, route, version: -1, points: route.way, along: route.way, x0: 0, y0: 0, x1: 0, y1: 0, shown: 0, gone: false, worth: worthOf(route), best: -1, there: -1, back: -1 }));
      line.route = route;
      line.gone = false;
      if (line.version !== route.version) this.trace(line);
      line.worth += (worthOf(route) - line.worth) * Math.min(1, still ? 1 : dtMs / 800);
      if (known && !fresh) continue;
      line.best = bestGood(route);
      line.there = goodsOn(route, route.there)[0] ?? -1;
      line.back = goodsOn(route, route.back)[0] ?? -1;
    }
    for (let n = list.length - 1; n >= 0; n--) {
      const line = list[n];
      line.shown = Math.max(0, Math.min(1, line.shown + (line.gone ? -step : step)));
      if (line.gone && line.shown === 0) list.splice(n, 1);
    }
    // Hardly anything ever changes places.
    for (let n = 1; n < list.length; n++) {
      const line = list[n];
      let k = n;
      for (; k > 0 && list[k - 1].worth + 0.5 < line.worth; k--) list[k] = list[k - 1];
      list[k] = line;
    }
  }

  private trace(line: TradeLine): void {
    const { route } = line;
    const points = curveOf(route.way, route.id);
    const along = new Float32Array(points.length / 2);
    line.x0 = line.y0 = Infinity;
    line.x1 = line.y1 = -Infinity;
    for (let n = 0; n < along.length; n++) {
      const [x, y] = [points[n * 2], points[n * 2 + 1]];
      if (n > 0) along[n] = along[n - 1] + Math.hypot(x - points[n * 2 - 2], y - points[n * 2 - 1]);
      line.x0 = Math.min(line.x0, x);
      line.y0 = Math.min(line.y0, y);
      line.x1 = Math.max(line.x1, x);
      line.y1 = Math.max(line.y1, y);
    }
    line.points = points;
    line.along = along;
    line.version = route.version;
  }

  /** The route whose line passes within so many tiles of a point, or null. */
  at(x: number, y: number, reach: number): TradeRoute | null {
    let best: TradeRoute | null = null;
    let least = reach;
    for (const { points, route, gone, x0, y0, x1, y1 } of this.list) {
      if (gone || x < x0 - reach || y < y0 - reach || x > x1 + reach || y > y1 + reach) continue;
      for (let k = 2; k < points.length; k += 2) {
        const [ax, ay] = [points[k - 2], points[k - 1]];
        const [dx, dy] = [points[k] - ax, points[k + 1] - ay];
        const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
        const d = Math.hypot(ax + dx * t - x, ay + dy * t - y);
        if (d >= least) continue;
        least = d;
        best = route;
      }
    }
    return best;
  }
}

/** Width of a line in CSS pixels. */
export const widthOf = (worth: number): number => TRADE_MAP.width[0] + (TRADE_MAP.width[1] - TRADE_MAP.width[0]) * Math.sqrt(Math.min(1, worth / TRADE_MAP.rich));

/** The middle of a route on its real way, in tiles. */
export function middleOf(route: TradeRoute): { x: number; y: number } {
  const k = Math.floor(route.way.length / 4) * 2;
  return { x: route.way[k], y: route.way[k + 1] };
}

