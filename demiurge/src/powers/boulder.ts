import { LOOSE, THING } from '../engine/config';
import { t } from '../engine/strings';
import { forecast } from '../physics/Rolling';
import type { PowerDef } from './types';

const { most, sizes, height, pull, fastest, lift, drag } = LOOSE.power;
const NAMES = ['small', 'middle', 'large'] as const;
/** Which of the three sizes a brush stands for. */
const step = (size: number): number => (size < sizes[0] ? 0 : size < sizes[1] ? 1 : 2);

/** Where the button went down, and where the hand is now. */
const aim = { x: 0, y: 0, toX: 0, toY: 0, down: false };

/** Speed that the stretch from the first point to the hand gives, or null as long as it is no throw. */
function throwing(): [vx: number, vy: number] | null {
  const dx = aim.toX - aim.x;
  const dy = aim.toY - aim.y;
  const far = Math.hypot(dx, dy);
  if (!aim.down || far < drag) return null;
  const speed = Math.min(fastest, far * pull);
  return [(dx / far) * speed, (dy / far) * speed];
}

/** A click drops a boulder from the sky; whoever holds and draws hurls it that way. */
export const BOULDER: PowerDef = {
  id: 'boulder', category: 'nature', icon: 'boulder', nameKey: 'power.boulder', descKey: 'power.boulder.desc',
  input: 'hold', brush: { min: 1, max: most, shapes: ['circle'] }, cursor: 'paint',
  gauge: (size) => ({ labelKey: 'brush.boulder', descKey: 'brush.boulder.desc', readout: t(`brush.boulder.${NAMES[step(size)]}`) }),
  canApply: ({ s }, x, y) => s.world.at(x, y) >= 0,
  preview({ s, brush, out }) {
    const size = LOOSE.boulder[step(brush.size)];
    out.shape = 'target';
    out.tint = 'foam';
    out.radius = 0.5 * size + 0.35;
    const hurled = throwing();
    if (!hurled) return;
    out.x = aim.x;
    out.y = aim.y;
    out.way = forecast(s.world, aim.x, aim.y, 1, hurled[0], hurled[1], Math.hypot(...hurled) * lift, THING.boulder, out.path);
  },
  apply(_, { x, y, first }) {
    if (first) {
      aim.x = x;
      aim.y = y;
      aim.down = true;
    }
    aim.toX = x;
    aim.toY = y;
  },
  end({ s, brush }) {
    const hurled = throwing();
    const { x, y, down } = aim;
    aim.down = false;
    if (!down || s.world.at(x, y) < 0) return;
    const size = LOOSE.boulder[step(brush.size)];
    s.effects.sound('whoosh', x, y, 0.9, 0.8 - size * 0.15);
    if (hurled) s.things.drop(s, 'boulder', x, y, 1, hurled[0], hurled[1], Math.hypot(...hurled) * lift, { size });
    else s.things.drop(s, 'boulder', x, y, height, 0, 0, 0, { size });
  },
};
