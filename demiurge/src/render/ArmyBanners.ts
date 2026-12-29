import { ARMY_BANNER, SHIP_DEFS, HIGHLIGHT, INK, NP_NEAR } from '../engine/config';
import type { Sim } from '../engine/Sim';
import type { Army } from '../war/Army';
import { STATE } from '../sim/Creatures';
import { embarked, flagshipOf } from '../war/Voyage';
import { SLANT } from './art/shipwright';
import { drawFlameAt } from './FireLayer';
import { kingdomRamp, ramp } from './Palette';
import { fontReady, writeText } from './PixelText';
import type { FrameView, RenderLayer } from './Renderer';
import { newCanvas } from './sky/pictures';

/** A swallow-tailed banner: '1'-'4' the color of the kingdom, 'W' its sign. */
const CLOTH = ['2333333333', '3344444443', '3344W44433', '334WWW433.', '3344W44433', '3344444443', '1222222222'];
const POLE = 17;
/** Pictures of a cloth in one wave of the wind, and room around it for the outline and the waves. */
const WAVES = 20;
const MARGIN = 2;
const WIDE = CLOTH[0].length + 3 + MARGIN * 2;

/** Banners over armies: large enough to be found from far away, with the number of those who follow. */
export class ArmyBanners implements RenderLayer {
  readonly id = 'armyBanners';
  private sim: Sim | null = null;
  private readonly numbers = new Map<string, HTMLCanvasElement>();
  private readonly pictures = new Map<number, HTMLCanvasElement>();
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
    const stern = b < 0 ? 0 : SHIP_DEFS[fleet.model[b]].long * 0.42;
    const x = view.ox + (b >= 0 ? fleet.prevX[b] + (fleet.x[b] - fleet.prevX[b]) * view.alpha - Math.cos(fleet.dir[b]) * stern : led ? pool.prevX[i] + (pool.x[i] - pool.prevX[i]) * view.alpha : army.x) * view.ppt;
    const y = view.oy + (b >= 0 ? fleet.prevY[b] + (fleet.y[b] - fleet.prevY[b]) * view.alpha - Math.sin(fleet.dir[b]) * stern * SLANT - 0.5 : led ? pool.prevY[i] + (pool.y[i] - pool.prevY[i]) * view.alpha : army.y) * view.ppt;
    if (x < -80 || y < -20 || x > view.width + 80 || y > view.height + 120) return;
    // Pixels as large as those of the world when seen up close, and never too small to be seen.
    const dot = Math.max(Math.round(ARMY_BANNER.dot * view.scale), Math.round(view.ppt / NP_NEAR));
    const left = Math.round(x) + (view.zoom >= ARMY_BANNER.beside ? dot * 3 : 0);
    const top = Math.round(y) - POLE * dot;
    const wind = view.reduceMotion ? 0 : view.time * 5 + army.id;
    const picture = this.picture(army.color - 1, wind);
    ctx.drawImage(picture, left - (MARGIN + 1) * dot, top - (MARGIN + 1) * dot, picture.width * dot, picture.height * dot);
    if (view.zoom >= ARMY_BANNER.beside) return;
    const words = this.number(army.people, Math.round(ARMY_BANNER.size * view.scale), view.scale);
    ctx.drawImage(words, left - Math.round(words.width / 2), top + POLE * dot);
  }

  /** A banner of this color at one moment of the wind, with one pixel per dot: every frame needs all of them. */
  private picture(color: number, wind: number): HTMLCanvasElement {
    const turn = wind / (Math.PI * 2);
    const wave = Math.floor((turn - Math.floor(turn)) * WAVES);
    const key = color * WAVES + wave;
    const ready = this.pictures.get(key);
    if (ready) return ready;
    const ctx = newCanvas(WIDE, POLE + 1 + MARGIN * 2);
    const at = MARGIN + 1;
    const moment = (wave / WAVES) * Math.PI * 2;
    ctx.fillStyle = INK;
    ctx.fillRect(at - 1, at - 1, 3, POLE + 1);
    this.cloth(ctx, at + 2, at + 1, moment, null);
    ctx.fillStyle = ramp('bark').hex[3];
    ctx.fillRect(at, at, 1, POLE);
    ctx.fillStyle = ramp('gold').hex[4];
    ctx.fillRect(at, at - 1, 1, 1);
    this.cloth(ctx, at + 1, at + 1, moment, kingdomRamp(color).hex);
    this.pictures.set(key, ctx.canvas);
    return ctx.canvas;
  }

  /** The cloth in the wind: every column hangs a little higher or lower. As an outline first, then in color. */
  private cloth(ctx: CanvasRenderingContext2D, left: number, top: number, wind: number, hex: readonly string[] | null): void {
    for (let c = 0; c < CLOTH[0].length; c++) {
      const y = top + Math.round(Math.sin(wind - c * 0.7) * Math.min(1, c / 4));
      if (!hex) {
        ctx.fillStyle = INK;
        ctx.fillRect(left + c - 1, y - 1, 2, CLOTH.length + 2);
        continue;
      }
      for (let r = 0; r < CLOTH.length; r++) {
        const sign = CLOTH[r][c];
        if (sign === '.') continue;
        ctx.fillStyle = sign === 'W' ? HIGHLIGHT : hex[Number(sign)];
        ctx.fillRect(left + c, y + r, 1, 1);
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
