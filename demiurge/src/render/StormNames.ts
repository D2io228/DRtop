import { CYCLONE_LOOK as LOOK, INK } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { ramp } from './Palette';
import { fontReady, writeText } from './PixelText';
import type { FrameView, RenderLayer } from './Renderer';

/** From far away: the names of great storms below their eyes, and marks along the way they have come. */
export class StormNames implements RenderLayer {
  readonly id = 'stormNames';
  private sim: Sim | null = null;
  private readonly plates = new Map<string, HTMLCanvasElement>();
  private font = false;

  begin(sim: Sim | null): void {
    this.sim = sim;
    this.plates.clear();
  }

  draw(ctx: CanvasRenderingContext2D, view: FrameView): void {
    const { sim, plates } = this;
    const [gone, full] = LOOK.zooms;
    const shown = Math.min(1, Math.max(0, (gone - view.zoom) / (gone - full)));
    if (!sim || shown <= 0 || sim.cyclones.list.length === 0) return;
    if (!this.font && fontReady()) {
      this.font = true;
      plates.clear();
    }
    const colors = ramp('ember').hex;
    const side = Math.max(2, Math.round(LOOK.mark * view.scale));
    for (const { name, front, track, radius } of sim.cyclones.list) {
      const strength = shown * Math.min(1, front.grown * 2);
      for (let k = 0; k < track.length; k += 3) {
        const x = Math.round(view.ox + track[k] * view.ppt - side / 2);
        const y = Math.round(view.oy + track[k + 1] * view.ppt - side / 2);
        if (x < -side || y < -side || x > view.width || y > view.height) continue;
        ctx.globalAlpha = strength * (0.35 + (0.5 * k) / track.length);
        ctx.fillStyle = INK;
        ctx.fillRect(x - 1, y - 1, side + 2, side + 2);
        ctx.fillStyle = colors[Math.min(4, 1 + Math.floor(track[k + 2] * 2))];
        ctx.fillRect(x, y, side, side);
      }
      const key = `${name} ${view.scale}`;
      let plate = plates.get(key);
      if (!plate) {
        plate = writeText(name, Math.round(LOOK.nameSize * view.scale), ramp('bone').hex[4], view.scale);
        plates.set(key, plate);
      }
      const late = Math.max(0, sim.tick - sim.weather.at - 1 + view.alpha);
      const x = Math.round(view.ox + (front.x + front.vx * late) * view.ppt - plate.width / 2);
      const y = Math.round(view.oy + (front.y + front.vy * late + radius * 0.5) * view.ppt);
      if (x > view.width || y > view.height || x + plate.width < 0 || y + plate.height < 0) continue;
      ctx.globalAlpha = strength;
      ctx.drawImage(plate, x, y);
    }
    ctx.globalAlpha = 1;
  }
}
