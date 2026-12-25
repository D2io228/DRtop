import { radiusOf } from '../civ/City';
import type { Sim } from '../engine/Sim';
import type { Preview } from '../powers/types';
import { ramp } from './Palette';
import type { FrameView } from './Renderer';
import { arrow, brackets, ring } from './Rings';

/** Smallest ring in CSS pixels, so that a village can be seen from far away. */
const LEAST = 9;

/** Rings around all cities of the kingdom a power is about, and an arrow from the one that is to act. */
export function drawRealm(ctx: CanvasRenderingContext2D, sim: Sim, view: FrameView, { realm, from, x, y, tint, valid }: Preview): void {
  const color = valid ? tint : 'danger';
  const k = sim.kingdoms.get(realm);
  const [first, seat] = [sim.cities.get(sim.kingdoms.get(from)?.capital ?? 0), sim.cities.get(k?.capital ?? 0)];
  const rim = (LEAST * view.scale) / view.ppt;
  if (k) for (const c of k.cities) ring(ctx, view, c.x, c.y, Math.max(rim, radiusOf(c) + 1), color);
  if (first) ring(ctx, view, first.x, first.y, Math.max(rim, radiusOf(first) + 1), 'ember');
  if (first && first !== seat) arrow(ctx, view, first.x, first.y, seat?.x ?? x, seat?.y ?? y, color);
  if (seat) brackets(ctx, view, seat.x, seat.y, 3, ramp(color).hex[3], 0);
  else brackets(ctx, view, x, y, 1, ramp(color).hex[3], 0);
}
