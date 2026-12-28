import type { Sim } from '../engine/Sim';
import { ramp } from './Palette';
import type { FrameView } from './Renderer';

const FOAM = ramp('foam').hex;
const DEEP = ramp('ocean').hex[0];
const ARMS = 3;
/** Pieces of foam along each arm, turns of an arm from the rim to the eye, and turns per second. */
const PIECES = 22;
const WINDS = 1.35;
const SPIN = 0.22;

/** Whirlpools: arms of foam that wind down into a dark eye. */
export function drawWhirls(ctx: CanvasRenderingContext2D, sim: Sim, view: FrameView, solid: number): void {
  for (const { x, y, radius, force, turns } of sim.planet.whirlpools.list) {
    if (force === 0 || x + radius < view.x0 || x - radius > view.x1 || y + radius < view.y0 || y - radius > view.y1) continue;
    const dot = Math.max(1, Math.round(view.scale));
    const px = view.ox + x * view.ppt;
    const py = view.oy + y * view.ppt;
    const time = view.reduceMotion ? 0 : view.time * SPIN;
    ctx.fillStyle = DEEP;
    // The eye: a hole in the sea, in steps of whole pixels.
    const eye = radius * 0.24 * view.ppt;
    for (let r = 3; r > 0; r--) {
      ctx.globalAlpha = solid * force * 0.22;
      const half = Math.round((eye * r) / 2.2 / dot) * dot;
      for (let dy = -half; dy <= half; dy += dot) {
        const wide = Math.round(Math.sqrt(half * half - dy * dy) / dot) * dot;
        ctx.fillRect(Math.round(px / dot) * dot - wide, Math.round((py + dy * 0.8) / dot) * dot, wide * 2 + dot, dot);
      }
    }
    for (let arm = 0; arm < ARMS; arm++) {
      for (let k = 0; k < PIECES; k++) {
        // Pieces slide down the arm and are born again at the rim.
        const t = (k / PIECES + time * 0.6) % 1;
        const far = radius * (1 - t * 0.86);
        const angle = turns * ((arm / ARMS + t * WINDS + time) * Math.PI * 2);
        const size = dot * (t > 0.15 && t < 0.75 && k % 3 !== 0 ? 2 : 1);
        ctx.globalAlpha = solid * force * Math.min(1, t * 5, (1 - t) * 4) * (0.55 + 0.4 * t);
        ctx.fillStyle = FOAM[k % 2 === 0 ? 3 : 2];
        ctx.fillRect(Math.round((px + Math.cos(angle) * far * view.ppt) / dot) * dot, Math.round((py + Math.sin(angle) * far * 0.85 * view.ppt) / dot) * dot, size, dot);
      }
    }
  }
  ctx.globalAlpha = solid;
}
