import { INK, OVERLAY, type RampId } from '../engine/config';
import { ramp } from './Palette';
import type { FrameView } from './Renderer';

/** Dots of a ring or a line: drawn and left out in turn. */
const DASH = 6;
const GAP = 4;
const BEAT = DASH + GAP;

/** Size of a dot in device pixels, and how far the pattern has moved. */
const dotOf = (view: FrameView): number => Math.max(2, Math.round(2 * view.scale));
const turnOf = (view: FrameView, dot: number): number => (view.reduceMotion ? 0 : (view.time * OVERLAY.walk * view.scale) / dot);

/** A turning ring of square dots. */
export function ring(ctx: CanvasRenderingContext2D, view: FrameView, x: number, y: number, radius: number, color: RampId): void {
  const dot = dotOf(view);
  const n = Math.max(2, Math.round((radius * view.ppt * Math.PI * 2) / dot / BEAT)) * BEAT;
  const turn = turnOf(view, dot);
  for (let pass = 0; pass < 2; pass++) {
    ctx.fillStyle = pass === 0 ? INK : ramp(color).hex[3];
    ctx.globalAlpha = pass === 0 ? 0.6 : 1;
    const s = pass === 0 ? dot * 2 : dot;
    for (let k = 0; k < n; k++) {
      if (k % BEAT >= DASH) continue;
      const a = ((k + turn) / n) * Math.PI * 2;
      const px = view.ox + (x + Math.cos(a) * radius) * view.ppt;
      const py = view.oy + (y + Math.sin(a) * radius) * view.ppt;
      ctx.fillRect(Math.round((px - s / 2) / dot) * dot, Math.round((py - s / 2) / dot) * dot, s, s);
    }
  }
  ctx.globalAlpha = 1;
}

/** Dashes that walk from one place to another, with a head at the end. */
export function arrow(ctx: CanvasRenderingContext2D, view: FrameView, x0: number, y0: number, x1: number, y1: number, color: RampId): void {
  const dot = dotOf(view) * 1.5;
  const [ax, ay] = [view.ox + x0 * view.ppt, view.oy + y0 * view.ppt];
  const [bx, by] = [view.ox + x1 * view.ppt, view.oy + y1 * view.ppt];
  const length = Math.hypot(bx - ax, by - ay);
  if (length < dot * 4) return;
  const [ux, uy] = [(bx - ax) / length, (by - ay) / length];
  const n = Math.floor(length / dot);
  const turn = Math.floor(turnOf(view, dot)) % BEAT;
  for (let pass = 0; pass < 2; pass++) {
    ctx.fillStyle = pass === 0 ? INK : ramp(color).hex[3];
    ctx.globalAlpha = pass === 0 ? 0.6 : 1;
    const s = Math.round(pass === 0 ? dot * 2 : dot);
    const put = (px: number, py: number): void => ctx.fillRect(Math.round(px - s / 2), Math.round(py - s / 2), s, s);
    for (let k = 0; k < n; k++) if ((k - turn + BEAT) % BEAT < DASH) put(ax + ux * k * dot, ay + uy * k * dot);
    for (let k = 0; k < 7; k++) {
      put(bx - (ux + uy) * k * dot * 0.8, by - (uy - ux) * k * dot * 0.8);
      put(bx - (ux - uy) * k * dot * 0.8, by - (uy + ux) * k * dot * 0.8);
    }
  }
  ctx.globalAlpha = 1;
}

/** Four corners around a square of `side` tiles, with a dark edge. */
export function brackets(ctx: CanvasRenderingContext2D, view: FrameView, x: number, y: number, side: number, color: string, grow: number): void {
  const px = Math.max(1, Math.round(view.scale)) * 2;
  const half = Math.max(side * view.ppt, OVERLAY.smallest * view.scale) / 2 + px + grow;
  const cx = view.ox + x * view.ppt;
  const cy = view.oy + y * view.ppt;
  const x0 = Math.round(cx - half);
  const y0 = Math.round(cy - half);
  const x1 = Math.round(cx + half);
  const y1 = Math.round(cy + half);
  const arm = Math.max(px * 2, Math.round(half * 2 * OVERLAY.arm));
  for (let pass = 0; pass < 2; pass++) {
    const o = pass === 0 ? Math.round(px / 2) : 0;
    ctx.fillStyle = pass === 0 ? INK : color;
    ctx.globalAlpha = pass === 0 ? 0.7 : 1;
    for (let k = 0; k < 4; k++) {
      const right = (k & 1) === 1;
      const low = k > 1;
      ctx.fillRect((right ? x1 - arm : x0) - o, (low ? y1 - px : y0) - o, arm + o * 2, px + o * 2);
      ctx.fillRect((right ? x1 - px : x0) - o, (low ? y1 - arm : y0) - o, px + o * 2, arm + o * 2);
    }
  }
  ctx.globalAlpha = 1;
}
