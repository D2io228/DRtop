import { ARMY_BANNER, BOAT_DEFS, HIGHLIGHT, INK, NP_NEAR } from '../engine/config';
import type { Sim } from '../engine/Sim';
import type { Army } from '../war/Army';
import { STATE } from '../sim/Creatures';
import { embarked, flagshipOf } from '../war/Voyage';
import { SLANT } from './art/shipwright';
import { drawFlameAt } from './FireLayer';
import { kingdomRamp, ramp } from './Palette';
import { fontReady, writeText } from './PixelText';
import type { FrameView, RenderLayer } from './Renderer';

/** A swallow-tailed banner: '1'-'4' the color of the kingdom, 'W' its sign. */
const CLOTH = ['2333333333', '3344444443', '3344W44433', '334WWW433.', '3344W44433', '3344444443', '1222222222'];
const POLE = 17;

/** Banners over armies: large enough to be found from far away, with the number of those who follow. */
export class ArmyBanners implements RenderLayer {
  readonly id = 'armyBanners';
  private sim: Sim | null = null;
  private readonly numbers = new Map<string, HTMLCanvasElement>();
  private font = false;

  begin(sim: Sim | null): void {
    this.sim = sim;
    this.numbers.clear();
  }

  draw(ctx: CanvasRenderingContext2D, view: FrameView): void {
    const { sim } = this;
    if (!sim || sim.armies.list.length === 0) return;
    if (!this.font && fontReady()) {
      this.font = true;
      this.numbers.clear();
    }
    for (const army of sim.armies.list) {
      if (army.camps) drawFlameAt(ctx, view, army.x, army.y + 0.4, army.id);
      this.banner(ctx, sim, view, army);
    }
  }

  private banner(ctx: CanvasRenderingContext2D, sim: Sim, view: FrameView, army: Army): void {
    const { pool } = sim.animals;
    const i = pool.resolve(army.general);
    // Until the general has come, the banner stands where the others gather.
    const led = i >= 0 && pool.state[i] !== STATE.indoors && Math.hypot(pool.x[i] - army.x, pool.y[i] - army.y) < ARMY_BANNER.near;
    const { fleet } = sim.boats;
    // At sea it stands at the stern of the first boat.
    const b = embarked(army) ? flagshipOf(fleet, army) : -1;
    const stern = b < 0 ? 0 : BOAT_DEFS[fleet.kind[b]].long * 0.42;
    const x = view.ox + (b >= 0 ? fleet.prevX[b] + (fleet.x[b] - fleet.prevX[b]) * view.alpha - Math.cos(fleet.dir[b]) * stern : led ? pool.prevX[i] + (pool.x[i] - pool.prevX[i]) * view.alpha : army.x) * view.ppt;
    const y = view.oy + (b >= 0 ? fleet.prevY[b] + (fleet.y[b] - fleet.prevY[b]) * view.alpha - Math.sin(fleet.dir[b]) * stern * SLANT - 0.5 : led ? pool.prevY[i] + (pool.y[i] - pool.prevY[i]) * view.alpha : army.y) * view.ppt;
    if (x < -80 || y < -20 || x > view.width + 80 || y > view.height + 120) return;
    // Pixels as large as those of the world when seen up close, and never too small to be seen.
    const dot = Math.max(Math.round(ARMY_BANNER.dot * view.scale), Math.round(view.ppt / NP_NEAR));
    const left = Math.round(x) + (view.zoom >= ARMY_BANNER.beside ? dot * 3 : 0);
    const top = Math.round(y) - POLE * dot;
    const { hex } = kingdomRamp(army.color - 1);
    const wind = view.reduceMotion ? 0 : view.time * 5 + army.id;
    ctx.fillStyle = INK;
    ctx.fillRect(left - dot, top - dot, dot * 3, (POLE + 1) * dot);
    this.cloth(ctx, left + dot * 2, top + dot, dot, wind, null, INK);
    ctx.fillStyle = ramp('bark').hex[3];
    ctx.fillRect(left, top, dot, POLE * dot);
    ctx.fillStyle = ramp('gold').hex[4];
    ctx.fillRect(left, top - dot, dot, dot);
    this.cloth(ctx, left + dot, top + dot, dot, wind, hex, '');
    if (view.zoom >= ARMY_BANNER.beside) return;
    const words = this.number(army.people, Math.round(ARMY_BANNER.size * view.scale), view.scale);
    ctx.drawImage(words, left - Math.round(words.width / 2), top + POLE * dot);
  }

  /** The cloth in the wind: every column hangs a little higher or lower. As an outline first, then in color. */
  private cloth(ctx: CanvasRenderingContext2D, left: number, top: number, dot: number, wind: number, hex: readonly string[] | null, ink: string): void {
    for (let c = 0; c < CLOTH[0].length; c++) {
      const y = top + Math.round(Math.sin(wind - c * 0.7) * Math.min(1, c / 4)) * dot;
      if (!hex) {
        ctx.fillStyle = ink;
        ctx.fillRect(left + (c - 1) * dot, y - dot, dot * 2, (CLOTH.length + 2) * dot);
        continue;
      }
      for (let r = 0; r < CLOTH.length; r++) {
        const sign = CLOTH[r][c];
        if (sign === '.') continue;
        ctx.fillStyle = sign === 'W' ? HIGHLIGHT : hex[Number(sign)];
        ctx.fillRect(left + c * dot, y + r * dot, dot, dot);
      }
    }
  }

  private number(n: number, size: number, scale: number): HTMLCanvasElement {
    const key = `${n} ${size}`;
    let picture = this.numbers.get(key);
    if (!picture) {
      if (this.numbers.size > 200) this.numbers.clear();
      picture = writeText(String(n), size, HIGHLIGHT, scale);
      this.numbers.set(key, picture);
    }
    return picture;
  }
}
