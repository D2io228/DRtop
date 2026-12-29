import { CARAVAN, INK, NP_NEAR, RACES, WATER, CREATURE_LOOK } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { placeAt, slotOf, TREK, type Caravan } from '../trade/Caravan';
import { BEAST_COATS, beastOf, PACE } from './art/packs';
import type { Fx } from './Fx';
import { ramp } from './Palette';
import type { FrameView } from './Renderer';
import { sprites } from './Sprites';

/** Tiles around the view in which animals are still drawn. */
const MARGIN = 3;
/** Pictures per tile walked. */
const STRIDES = 2.6;
/** Animals drawn in one frame, at most. */
const MOST = 512;
const DOT = ramp('furBrown').hex[3];

/** The pack animals of the caravans: they walk in the trail of whoever leads them, with the goods on their backs. */
export class PackTrain {
  /** Animals in view in the last frame. */
  drawn = 0;
  /** How dark it is, 0..1. */
  night = 0;
  private readonly trains: Caravan[] = [];
  private readonly px = new Float32Array(MOST);
  private readonly py = new Float32Array(MOST);
  /** Number of the animal in its caravan, whether it looks west, and how much of it is there. */
  private readonly nth = new Uint8Array(MOST);
  private readonly left = new Uint8Array(MOST);
  private readonly shown = new Float32Array(MOST);
  private readonly here = { x: 0, y: 0 };
  private readonly ahead = { x: 0, y: 0 };
  /** Which way every animal looks: it turns only when it clearly walks the other way. */
  private readonly looks = new Map<number, number>();

  constructor(private readonly fx: Fx) {}

  begin(): void {
    this.drawn = 0;
    this.trains.length = 0;
    this.looks.clear();
  }

  /** Finds the animals in view, between two ticks. */
  collect(sim: Sim, view: FrameView): void {
    const { px, py, nth, left, shown, here, ahead, looks, trains } = this;
    const { list } = sim.trade.caravans;
    if (list.length === 0 && looks.size > 0) looks.clear();
    trains.length = 0;
    let n = 0;
    const now = sim.tick + view.alpha;
    for (const caravan of list) {
      const { beasts, born, since, stage } = caravan;
      const fade = Math.min(1, ((now - born) * 50) / CARAVAN.fades) * (stage === TREK.over ? Math.max(0, 1 - ((now - since) * 50) / CARAVAN.fades) : 1);
      for (let k = 0; k < beasts && n < MOST; k++) {
        const back = slotOf(caravan, k, true);
        placeAt(caravan, back, view.alpha, here);
        if (here.x < view.x0 - MARGIN || here.x > view.x1 + MARGIN || here.y < view.y0 - MARGIN || here.y > view.y1 + MARGIN) continue;
        placeAt(caravan, back - 0.6, view.alpha, ahead);
        const key = caravan.id * 8 + k;
        const dx = ahead.x - here.x;
        if (Math.abs(dx) > 0.12 || !looks.has(key)) looks.set(key, dx < 0 ? 1 : 0);
        trains[n] = caravan;
        px[n] = here.x;
        py[n] = here.y;
        nth[n] = k;
        left[n] = looks.get(key) ?? 0;
        shown[n++] = fade;
      }
    }
    this.drawn = n;
  }

  /** From above: a brown dot for every animal. */
  drawMarks(ctx: CanvasRenderingContext2D, view: FrameView, outline: number): void {
    const { px, py, drawn } = this;
    const { ppt, ox, oy } = view;
    const size = Math.max(1, Math.round(ppt / 2));
    const edge = Math.max(1, Math.round(ppt / 4));
    const solid = ctx.globalAlpha;
    for (const line of [true, false]) {
      ctx.globalAlpha = solid * (line ? outline : 1);
      ctx.fillStyle = line ? INK : DOT;
      const more = line ? edge : 0;
      for (let n = 0; n < drawn; n++) ctx.fillRect(Math.round(ox + px[n] * ppt) - more, Math.round(oy + py[n] * ppt) - size - more, size + more * 2, size + more * 2);
    }
    ctx.globalAlpha = solid;
  }

  /** All animals whose feet are in one half row of tiles. */
  drawRow(ctx: CanvasRenderingContext2D, sim: Sim, view: FrameView, half: number): void {
    const { px, py, nth, left, shown, trains, drawn } = this;
    const { atlas, stable } = sprites();
    const solid = ctx.globalAlpha;
    for (let n = 0; n < drawn; n++) {
      if (Math.floor(py[n] * 2) !== half) continue;
      const caravan = trains[n];
      const kind = beastOf(RACES[caravan.race].key, caravan.vehicle);
      const walks = caravan.gone !== caravan.before;
      const phase = (caravan.before + (caravan.gone - caravan.before) * view.alpha) * STRIDES + nth[n] * 1.7;
      const breath = Math.floor((sim.tick + view.alpha) / 17 + nth[n] * 0.6 + caravan.id) & 1;
      const frame = walks ? PACE.walk + (Math.floor(phase) & 3) : breath ? PACE.breathe : PACE.stand;
      const coat = (caravan.id * 7 + nth[n] * 5) % BEAST_COATS;
      const tile = sim.world.at(px[n], py[n]);
      const wades = tile >= 0 && sim.world.water[tile] !== WATER.none;
      ctx.globalAlpha = solid * shown[n];
      if (!wades) atlas.draw(ctx, view, sprites().shadow(2), px[n], py[n]);
      const lift = frame === PACE.breathe || (walks && (Math.floor(phase) & 1) === 1) ? 1 / NP_NEAR : 0;
      const beast = stable.beast(kind, coat, frame, left[n]);
      const pack = stable.pack(kind, caravan.stage === TREK.stall ? -1 : caravan.good, caravan.color, left[n]);
      if (wades) atlas.drawSunk(ctx, view, beast, px[n], py[n], CREATURE_LOOK.wadeDepth);
      else atlas.draw(ctx, view, beast, px[n], py[n]);
      atlas.draw(ctx, view, pack, px[n], py[n] + lift);
    }
    ctx.globalAlpha = solid;
  }

  /** By night a lantern hangs on the first animal and on the last one. */
  drawLights(ctx: CanvasRenderingContext2D, view: FrameView, alpha: number): void {
    if (this.drawn === 0 || this.night <= 0) return;
    const { glow } = this.fx;
    glow.open(ctx);
    for (let n = 0; n < this.drawn; n++) {
      const caravan = this.trains[n];
      if (this.nth[n] !== 0 && this.nth[n] !== caravan.beasts - 1) continue;
      const flicker = view.reduceMotion ? 1 : 0.88 + 0.12 * Math.sin(view.time * 6 + n * 2.3);
      glow.draw(ctx, view, 'glow', this.px[n] + (this.left[n] ? -0.5 : 0.5), this.py[n] - 0.8, CARAVAN.lantern, CARAVAN.shine * flicker * this.night * alpha * this.shown[n]);
    }
    glow.close(ctx);
  }
}
