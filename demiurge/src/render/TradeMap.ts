import { HIGHLIGHT, INK, TRADE_MAP } from '../engine/config';
import type { Sim } from '../engine/Sim';
import type { TradeRoute } from '../trade/Route';
import { TREK } from '../trade/Caravan';
import type { MapModes } from './MapModes';
import { ramp } from './Palette';
import { fontReady, writeText } from './PixelText';
import type { FrameView, RenderLayer } from './Renderer';
import { drawSign, LOCK, SAIL, SWORDS, WALKER } from './Signs';
import { TradeLines, widthOf, type TradeLine } from './TradeLines';

/** Is a point of a line so far outside that nothing of it can be seen? Points lie closer together than this margin. */
const beyond = (view: FrameView, x: number, y: number): boolean => x < view.x0 - 5 || y < view.y0 - 5 || x > view.x1 + 5 || y > view.y1 + 5;

/** The color of a good on the map and in its legend. */
export const goodColor = (good: number, step = 3): string => (good < 0 ? ramp('bone').hex[1] : ramp(TRADE_MAP.colors[good]).hex[step]);
export const CLOSED_COLOR = ramp('furGrey').hex[1];

/**
 * What goes where, and what it is worth: every standing route as a curve along its real way, as wide
 * as it is rich, in the color of its best good. Darts run the way the goods go.
 */
export class TradeMap implements RenderLayer {
  readonly id = 'tradeMap';
  readonly lines = new TradeLines();
  /** The route in the Inspector. */
  chosen: () => TradeRoute | null = () => null;
  private sim: Sim | null = null;
  private strength = 0;
  /** Numbers that have been written: worth → picture. */
  private readonly labels = new Map<string, HTMLCanvasElement>();
  private font = false;
  /** Boxes of the notes of this frame, four numbers each: none covers another. */
  private readonly boxes: number[] = [];
  private scale = 0;

  constructor(private readonly modes: MapModes) {}

  begin(sim: Sim | null): void {
    this.sim = sim;
    this.lines.clear();
    this.strength = 0;
  }

  draw(ctx: CanvasRenderingContext2D, view: FrameView): void {
    const { sim, modes, lines } = this;
    const on = modes.mode === 'trade';
    if (!sim || (!on && this.strength === 0)) return;
    const step = view.reduceMotion ? 1 : view.dtMs / TRADE_MAP.opens;
    this.strength = Math.max(0, Math.min(1, this.strength + (on ? step : -step)));
    lines.update(sim, view.dtMs, view.reduceMotion);
    if (this.strength === 0) return;
    const chosen = this.chosen();
    ctx.save();
    ctx.lineCap = ctx.lineJoin = 'round';
    for (const line of lines.list) if (line.route !== chosen) this.drawLine(ctx, view, line, false);
    for (const line of lines.list) if (line.route === chosen) this.drawLine(ctx, view, line, true);
    this.drawTowns(ctx, view, sim);
    this.drawTravellers(ctx, view, sim);
    ctx.globalAlpha = this.strength;
    this.boxes.length = 0;
    // The richest first: the others look for a free place.
    for (const line of lines.list) this.drawNote(ctx, view, line);
    ctx.restore();
  }

  private outside(view: FrameView, { x0, y0, x1, y1 }: TradeLine): boolean {
    return x1 < view.x0 - 4 || y1 < view.y0 - 4 || x0 > view.x1 + 4 || y0 > view.y1 + 4;
  }

  private drawLine(ctx: CanvasRenderingContext2D, view: FrameView, line: TradeLine, chosen: boolean): void {
    if (this.outside(view, line)) return;
    const { route, points, along } = line;
    const { ppt, ox, oy, scale } = view;
    // Both ends of a long line are far outside when one looks closely.
    let [from, to] = [0, points.length - 2];
    while (from < to - 4 && beyond(view, points[from + 2], points[from + 3])) from += 2;
    while (to > from + 4 && beyond(view, points[to - 2], points[to - 1])) to -= 2;
    const closed = route.halt !== null;
    const width = widthOf(line.worth) * scale;
    ctx.beginPath();
    ctx.moveTo(ox + points[from] * ppt, oy + points[from + 1] * ppt);
    // From middle to middle: a line without corners.
    for (let k = from + 2; k < to; k += 2) {
      const x = ox + points[k] * ppt;
      const y = oy + points[k + 1] * ppt;
      ctx.quadraticCurveTo(x, y, (x + ox + points[k + 2] * ppt) / 2, (y + oy + points[k + 3] * ppt) / 2);
    }
    ctx.lineTo(ox + points[to] * ppt, oy + points[to + 1] * ppt);
    const alpha = this.strength * line.shown;
    if (chosen) {
      ctx.globalAlpha = alpha * 0.9;
      ctx.strokeStyle = HIGHLIGHT;
      ctx.lineWidth = width + 6 * scale;
      ctx.stroke();
    }
    ctx.globalAlpha = alpha * (chosen ? 1 : 0.8);
    ctx.strokeStyle = INK;
    ctx.lineWidth = width + 2.6 * scale;
    ctx.stroke();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = closed ? CLOSED_COLOR : goodColor(line.best, 2);
    ctx.lineWidth = width;
    if (closed) {
      ctx.setLineDash([width * 1.4, width * 1.6 + 2 * scale]);
      ctx.lineDashOffset = along[from / 2] * ppt;
    }
    ctx.stroke();
    ctx.setLineDash([]);
    if (closed) return;
    // The lit edge.
    ctx.globalAlpha = alpha * 0.8;
    ctx.strokeStyle = goodColor(line.best, 3);
    ctx.lineWidth = width * 0.55;
    ctx.stroke();
    ctx.globalAlpha = alpha;
    const both = line.there >= 0 && line.back >= 0;
    if (line.there >= 0) this.drawDarts(ctx, view, line, 1, goodColor(line.there, 4), both ? width * TRADE_MAP.lane : 0, width);
    if (line.back >= 0) this.drawDarts(ctx, view, line, -1, goodColor(line.back, 4), both ? width * TRADE_MAP.lane : 0, width);
  }

  /** Small arrowheads that walk along the line, on the right side of the way like carts on a road. */
  private drawDarts(ctx: CanvasRenderingContext2D, view: FrameView, line: TradeLine, sense: 1 | -1, color: string, lane: number, width: number): void {
    const { points, along } = line;
    const { ppt, ox, oy, scale } = view;
    const every = (TRADE_MAP.dash[0] + TRADE_MAP.dash[1]) * scale;
    const total = along[along.length - 1] * ppt;
    const turn = view.reduceMotion ? every / 2 : (view.time * TRADE_MAP.pace * scale) % every;
    const wide = Math.max(1.5 * scale, width * 0.36);
    const long = Math.max(TRADE_MAP.dash[0] * scale, wide * 1.7);
    ctx.fillStyle = color;
    ctx.beginPath();
    let k = 1;
    for (let at = sense === 1 ? turn : every - turn; at < total; at += every) {
      const tile = at / ppt;
      while (k < along.length - 1 && along[k] < tile) k++;
      const span = along[k] - along[k - 1] || 1;
      const t = (tile - along[k - 1]) / span;
      const [ax, ay] = [points[k * 2 - 2], points[k * 2 - 1]];
      const [ux, uy] = [((points[k * 2] - ax) / span) * sense, ((points[k * 2 + 1] - ay) / span) * sense];
      const x = ox + (ax + (points[k * 2] - ax) * t) * ppt - uy * lane;
      const y = oy + (ay + (points[k * 2 + 1] - ay) * t) * ppt + ux * lane;
      if (x < -20 || y < -20 || x > view.width + 20 || y > view.height + 20) continue;
      ctx.moveTo(x + ux * long * 0.6, y + uy * long * 0.6);
      ctx.lineTo(x - ux * long * 0.4 - uy * wide, y - uy * long * 0.4 + ux * wide);
      ctx.lineTo(x - ux * long * 0.12, y - uy * long * 0.12);
      ctx.lineTo(x - ux * long * 0.4 + uy * wide, y - uy * long * 0.4 - ux * wide);
      ctx.closePath();
    }
    ctx.fill();
  }

  /** A round mark for every town that trades: the more it earns, the larger. */
  private drawTowns(ctx: CanvasRenderingContext2D, view: FrameView, sim: Sim): void {
    const { scale, ppt, ox, oy } = view;
    ctx.globalAlpha = this.strength;
    for (const c of sim.cities.list) {
      let worth = 0;
      let n = 0;
      for (const { route, worth: own } of this.lines.list) {
        if (route.a !== c.id && route.b !== c.id) continue;
        worth += own;
        n++;
      }
      if (n === 0) continue;
      const radius = (2.6 + 3.4 * Math.sqrt(Math.min(1, worth / (TRADE_MAP.rich * 2)))) * scale;
      const [x, y] = [ox + c.x * ppt, oy + c.y * ppt];
      for (const [size, color] of [[radius + 1.5 * scale, INK], [radius, HIGHLIGHT], [radius * 0.5, ramp('gold').hex[2]]] as const) {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(x, y, size, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  /** Caravans and ships that are on their way right now. */
  private drawTravellers(ctx: CanvasRenderingContext2D, view: FrameView, sim: Sim): void {
    if (view.zoom >= TRADE_MAP.signs) return;
    const { pool } = sim.animals;
    for (const caravan of sim.trade.caravans.list) {
      if (caravan.stage === TREK.load || caravan.stage === TREK.over) continue;
      const i = pool.resolve(caravan.leader);
      if (i >= 0) this.drawTraveller(ctx, view, pool.prevX[i] + (pool.x[i] - pool.prevX[i]) * view.alpha, pool.prevY[i] + (pool.y[i] - pool.prevY[i]) * view.alpha, WALKER);
    }
    const { fleet } = sim.boats;
    for (const handle of sim.trade.merchants.voyages.keys()) {
      const b = fleet.resolve(handle);
      if (b >= 0 && fleet.left[b] > fleet.launched[b]) this.drawTraveller(ctx, view, fleet.prevX[b] + (fleet.x[b] - fleet.prevX[b]) * view.alpha, fleet.prevY[b] + (fleet.y[b] - fleet.prevY[b]) * view.alpha, SAIL);
    }
  }

  private drawTraveller(ctx: CanvasRenderingContext2D, view: FrameView, x: number, y: number, sign: typeof SAIL): void {
    const dot = Math.max(1, Math.round(TRADE_MAP.dot * view.scale));
    drawSign(ctx, sign, Math.round(view.ox + x * view.ppt - sign[0].length * dot * 0.5), Math.round(view.oy + y * view.ppt - sign.length * dot * 0.5), dot, HIGHLIGHT);
  }

  /** What it is worth per year, or why nobody travels, in the middle of a line that is long enough on the screen. */
  private drawNote(ctx: CanvasRenderingContext2D, view: FrameView, line: TradeLine): void {
    const { points, along, route } = line;
    const { scale, ppt } = view;
    if (this.outside(view, line) || along[along.length - 1] * ppt < TRADE_MAP.room * scale) return;
    ctx.globalAlpha = this.strength * line.shown;
    const dot = Math.max(1, Math.round(1.5 * scale));
    const note = route.halt === null ? this.write(String(Math.round(line.worth)), scale) : null;
    const [w, h] = note ? [note.width, note.height] : [dot * 9, dot * 9];
    const at = TRADE_MAP.places.find((share) => {
      const k = Math.floor(along.length * share) * 2;
      return this.isFree(view.ox + points[k] * ppt - w / 2, view.oy + points[k + 1] * ppt - h / 2, w, h);
    });
    if (at === undefined) return;
    const k = Math.floor(along.length * at) * 2;
    const [x, y] = [Math.round(view.ox + points[k] * ppt), Math.round(view.oy + points[k + 1] * ppt)];
    this.boxes.push(x - w / 2, y - h / 2, w, h);
    if (note) ctx.drawImage(note, x - (note.width >> 1), y - (note.height >> 1));
    else {
      const sign = route.halt === 'plague' ? LOCK : SWORDS;
      drawSign(ctx, sign, x - Math.round(dot * 3.5), y - Math.round(dot * 3.5), dot, ramp(route.halt === 'plague' ? 'success' : 'danger').hex[3]);
    }
  }

  private isFree(x: number, y: number, w: number, h: number): boolean {
    const { boxes } = this;
    for (let n = 0; n < boxes.length; n += 4) if (x < boxes[n] + boxes[n + 2] && x + w > boxes[n] && y < boxes[n + 1] + boxes[n + 3] && y + h > boxes[n + 1]) return false;
    return true;
  }

  private write(text: string, scale: number): HTMLCanvasElement {
    if ((!this.font && fontReady()) || this.scale !== scale || this.labels.size > 200) {
      this.font = fontReady();
      this.scale = scale;
      this.labels.clear();
    }
    let note = this.labels.get(text);
    if (!note) this.labels.set(text, (note = writeText(text, Math.round(TRADE_MAP.text * scale), HIGHLIGHT, scale)));
    return note;
  }
}
