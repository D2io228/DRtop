import { INK, HIGHLIGHT, MINIMAP } from '../engine/config';
import type { Sim } from '../engine/Sim';
import type { Camera } from './Camera';
import type { FarTerrain } from './FarTerrain';
import { isAlive } from '../dragon/Dragon';
import { AFLOAT } from '../sea/Fleet';
import { inField } from '../war/Army';
import { kingdomRamp, ramp } from './Palette';
import { drawSign, SWORDS } from './Signs';

/** Draws the whole world and the current view into a canvas that belongs to the interface. */
export class Minimap {
  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  private readonly base = document.createElement('canvas');
  private readonly baseCtx = this.base.getContext('2d') as CanvasRenderingContext2D;
  private version = -1;
  private sinceMs = Infinity;
  /** Survey of the land whose cities are shown. */
  private realms = -1;
  /** What moves on it: dragons, armies and battles, as one number. */
  private moved = 0;
  /** Last drawn view, to skip frames in which nothing moved. */
  private readonly drawn = new Float64Array(4);

  constructor(private readonly far: FarTerrain) {}

  attach(canvas: HTMLCanvasElement | null): void {
    this.canvas = canvas;
    this.ctx = canvas?.getContext('2d') ?? null;
    this.reset();
  }

  reset(): void {
    this.version = -1;
    this.sinceMs = Infinity;
    this.drawn.fill(NaN);
  }

  draw(sim: Sim | null, camera: Camera, dtMs: number): void {
    const { canvas, ctx, far, base, baseCtx, drawn } = this;
    if (!canvas || !ctx || !sim) return;
    const { world } = sim;
    const side = Math.round(MINIMAP.size * Math.min(4, (window.devicePixelRatio || 1) * (canvas.currentCSSZoom ?? 1)));
    if (canvas.width !== side) {
      canvas.width = canvas.height = side;
      base.width = base.height = side;
      this.reset();
    }
    this.sinceMs += dtMs;
    let dirty = false;
    if (this.version !== far.version && this.sinceMs >= MINIMAP.refreshMs) {
      this.version = far.version;
      this.sinceMs = 0;
      baseCtx.imageSmoothingEnabled = side < world.w;
      baseCtx.imageSmoothingQuality = 'high';
      baseCtx.drawImage(far.canvas, 0, 0, side, side);
      dirty = true;
    }
    if (this.realms !== sim.territory.version) {
      this.realms = sim.territory.version;
      dirty = true;
    }
    const k = side / world.w;
    const moved = this.movement(sim, k);
    if (this.moved !== moved) {
      this.moved = moved;
      dirty = true;
    }
    const w = camera.tilesWide() * k;
    const h = camera.tilesHigh() * k;
    const x = camera.x * k - w / 2;
    const y = camera.y * k - h / 2;
    if (!dirty && drawn[0] === x && drawn[1] === y && drawn[2] === w && drawn[3] === h) return;
    drawn[0] = x;
    drawn[1] = y;
    drawn[2] = w;
    drawn[3] = h;
    ctx.drawImage(base, 0, 0);
    this.drawLava(ctx, sim, k, side);
    this.drawBoats(ctx, sim, k, side);
    this.drawCities(ctx, sim, k, side);
    this.drawWars(ctx, sim, k, side);
    this.drawDragons(ctx, sim, k, side);
    this.drawFrame(ctx, side, x, y, w, h);
  }

  /** Changes when a dragon or an army has moved by a pixel, or a battle or a siege begins or ends. */
  private movement({ dragons, armies, battles, sieges, lava, boats: { fleet } }: Sim, k: number): number {
    let sum = 0;
    const add = (n: number): void => {
      sum = (Math.imul(sum, 31) + n + 1) | 0;
    };
    for (const d of dragons.list) if (isAlive(d)) add(Math.round(d.x * k) * 4096 + Math.round(d.y * k));
    for (const { x, y } of armies.list) add(Math.round(x * k) * 4096 + Math.round(y * k));
    for (let b = 0; b < fleet.count; b++) if (fleet.alive[b] === 1) add(Math.round(fleet.x[b] * k) * 4096 + Math.round(fleet.y[b] * k));
    for (const { id } of battles.list) add(id);
    if (lava.tiles.length > 0) add(lava.version);
    for (const { id, begun } of sieges.list) if (begun > 0) add(id);
    return sum;
  }

  /** Lava glows from its dark crust to its white heat. */
  private drawLava(ctx: CanvasRenderingContext2D, { lava, world }: Sim, k: number, side: number): void {
    const wide = Math.max(1, Math.ceil(k), Math.round(side / MINIMAP.size));
    for (const i of lava.tiles) {
      const heat = world.lava[i];
      ctx.fillStyle = heat > 215 ? ramp('ember').hex[3] : heat > 150 ? ramp('lava').hex[3] : heat > 87 ? ramp('lava').hex[1] : ramp('basalt').hex[0];
      ctx.fillRect(Math.floor((i % world.w) * k), Math.floor(((i / world.w) | 0) * k), wide, wide);
    }
  }

  /** A pennant for every army in the field, and crossed swords where people fight or a city is besieged. */
  private drawWars(ctx: CanvasRenderingContext2D, { armies, battles, sieges, cities }: Sim, k: number, side: number): void {
    const unit = Math.max(1, Math.round(side / MINIMAP.size));
    for (const army of armies.list) {
      if (!inField(army)) continue;
      const [x, y] = [Math.round(army.x * k), Math.round(army.y * k)];
      ctx.fillStyle = INK;
      ctx.fillRect(x - unit, y - unit * 6, unit * 6, unit * 7);
      ctx.fillStyle = HIGHLIGHT;
      ctx.fillRect(x, y - unit * 5, unit, unit * 5);
      ctx.fillStyle = kingdomRamp(army.color - 1).hex[3];
      ctx.fillRect(x + unit, y - unit * 5, unit * 3, unit * 3);
    }
    const red = ramp('danger').hex[3];
    const mark = (x: number, y: number): void => drawSign(ctx, SWORDS, Math.round(x * k - unit * 3.5), Math.round(y * k - unit * 3.5), unit, red);
    for (const { city, begun } of sieges.list) {
      const c = begun > 0 ? cities.get(city) : null;
      if (c) mark(c.x, c.y);
    }
    for (const { x, y } of battles.list) mark(x, y);
  }

  /** A sail in the sun for every boat that is out. */
  private drawBoats(ctx: CanvasRenderingContext2D, { boats: { fleet } }: Sim, k: number, side: number): void {
    const unit = Math.max(1, Math.round(side / MINIMAP.size));
    ctx.fillStyle = HIGHLIGHT;
    for (let b = 0; b < fleet.count; b++) if (fleet.alive[b] === 1 && fleet.state[b] > AFLOAT.boarding) ctx.fillRect(Math.round(fleet.x[b] * k), Math.round(fleet.y[b] * k), unit, unit);
  }

  /** A dot in the color of the kingdom for every settlement, larger with its rank. */
  private drawCities(ctx: CanvasRenderingContext2D, { cities }: Sim, k: number, side: number): void {
    const unit = Math.max(1, Math.round(side / MINIMAP.size));
    for (const c of cities.list) {
      const wide = unit * (c.rank < 2 ? 2 : 3);
      const x = Math.round(c.x * k - wide / 2);
      const y = Math.round(c.y * k - wide / 2);
      ctx.fillStyle = INK;
      ctx.fillRect(x - unit, y - unit, wide + unit * 2, wide + unit * 2);
      ctx.fillStyle = kingdomRamp(c.color - 1).hex[3];
      ctx.fillRect(x, y, wide, wide);
    }
  }

  /** A burning cross where a dragon is. */
  private drawDragons(ctx: CanvasRenderingContext2D, { dragons }: Sim, k: number, side: number): void {
    const unit = Math.max(1, Math.round(side / MINIMAP.size));
    for (const d of dragons.list) {
      if (!isAlive(d)) continue;
      const [x, y] = [Math.round(d.x * k), Math.round(d.y * k)];
      for (const [grow, color] of [[unit, INK], [0, ramp('ember').hex[2]]] as const) {
        ctx.fillStyle = color;
        ctx.fillRect(x - unit * 3 - grow, y - grow, unit * 7 + grow * 2, unit + grow * 2);
        ctx.fillRect(x - grow, y - unit * 2 - grow, unit + grow * 2, unit * 5 + grow * 2);
      }
    }
  }

  private drawFrame(ctx: CanvasRenderingContext2D, side: number, x: number, y: number, w: number, h: number): void {
    const line = Math.max(1, Math.round(side / MINIMAP.size));
    const x0 = Math.max(0, Math.round(x));
    const y0 = Math.max(0, Math.round(y));
    const x1 = Math.min(side, Math.round(x + w));
    const y1 = Math.min(side, Math.round(y + h));
    const bw = Math.max(line * 4, x1 - x0);
    const bh = Math.max(line * 4, y1 - y0);
    ctx.lineWidth = line * 3;
    ctx.globalAlpha = 0.6;
    ctx.strokeStyle = INK;
    ctx.strokeRect(x0 + line / 2, y0 + line / 2, bw - line, bh - line);
    ctx.globalAlpha = 1;
    ctx.lineWidth = line;
    ctx.strokeStyle = HIGHLIGHT;
    ctx.strokeRect(x0 + line / 2, y0 + line / 2, bw - line, bh - line);
  }
}
