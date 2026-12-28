import { SENT } from '../engine/config';
import { t } from '../engine/strings';
import type { Stroke } from './Stroke';
import type { PowerDef } from './types';

/** Force of the wind that a line of so many tiles asks for, 0..1. */
export const sentForce = (long: number): number => Math.max(SENT.least, Math.min(1, long / SENT.reach));
/** Is the button down, and how far has the hand come since? */
const drawn = ({ startX, startY }: Stroke, x: number, y: number): number => (Number.isNaN(startX) ? 0 : Math.hypot(x - startX, y - startY));

/** A line over the land, and the wind goes that way. Without a line it goes to sleep. */
export const WIND_POWER: PowerDef = {
  id: 'wind', category: 'nature', icon: 'wind', nameKey: 'power.wind', descKey: 'power.wind.desc',
  input: 'paint', cursor: 'paint',
  canApply: ({ s, stroke }, x, y) => s.world.at(x, y) >= 0 || !Number.isNaN(stroke.startX),
  preview({ s, stroke, x, y, out }) {
    out.tint = 'info';
    const long = drawn(stroke, x, y);
    if (long >= SENT.click) {
      out.shape = 'target';
      [out.x, out.y] = [stroke.startX, stroke.startY];
      [out.toX, out.toY] = [x, y];
      out.radius = 0.8 + sentForce(long) * 2.4;
      return;
    }
    // Before the first touch: how it blows here now.
    const force = s.air.at(x, y, here);
    out.shape = 'target';
    out.radius = 0.6;
    if (force < 0.05) return;
    out.toX = x + (here.x / force) * (1.5 + force * 5);
    out.toY = y + (here.y / force) * (1.5 + force * 5);
  },
  apply({ stroke }, { x, y, first }) {
    if (first) [stroke.startX, stroke.startY] = [x, y];
    [stroke.lastX, stroke.lastY] = [x, y];
  },
  end({ s, stroke, paused, say }) {
    const { startX, startY, lastX, lastY } = stroke;
    if (Number.isNaN(startX)) return;
    stroke.startX = Number.NaN;
    const [dx, dy] = [lastX - startX, lastY - startY];
    const long = Math.hypot(dx, dy);
    const sleeps = long < SENT.click;
    const force = sleeps ? 0 : sentForce(long);
    if (sleeps) s.wind.send(s, s.wind.x, s.wind.y, 0);
    else s.wind.send(s, dx, dy, force);
    s.effects.sound('gust', lastX, lastY, 0.5 + force * 0.8, 1.15 - force * 0.35);
    if (!sleeps) for (let k = 0; k < 3; k++) s.effects.burst('leaves', startX + (dx * k) / 3, startY + (dy * k) / 3, 0.6, 0.6, (dx / long) * 4 * force, (dy / long) * 4 * force);
    say(t(paused ? 'label.paused' : `label.wind.${sleeps ? 0 : force < 0.35 ? 1 : force < 0.6 ? 2 : force < 0.85 ? 3 : 4}`), lastX, lastY - 0.6, paused ? 'gold' : 'info');
  },
};

const here = { x: 0, y: 0 };
