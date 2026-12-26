import { CITY_NAMES, UPHEAVAL_LOOK as LOOK } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { t } from '../engine/strings';
import { MOOD_OF_FIRE } from '../sim/Volcanoes';
import { ramp } from './Palette';
import { fontReady, writeText } from './PixelText';
import type { FrameView, RenderLayer } from './Renderer';

/** The names of volcanoes under their peaks: grey while they sleep, glowing while they do not. */
export class MountNames implements RenderLayer {
  readonly id = 'mountNames';
  private sim: Sim | null = null;
  private readonly plates = new Map<string, HTMLCanvasElement>();
  private font = false;

  begin(sim: Sim | null): void {
    this.sim = sim;
    this.plates.clear();
  }

  draw(ctx: CanvasRenderingContext2D, view: FrameView): void {
    const { sim, plates } = this;
    if (!sim || sim.volcanoes.list.length === 0) return;
    if (!this.font && fontReady()) {
      this.font = true;
      plates.clear();
    }
    const strength = Math.min(1, Math.max(0, (view.zoom - LOOK.nameZoom) * 3))
      * (1 - (1 - CITY_NAMES.faint) * Math.min(1, Math.max(0, (view.zoom - CITY_NAMES.fadeFrom) / (CITY_NAMES.fadeTo - CITY_NAMES.fadeFrom))));
    if (strength <= 0) return;
    for (const v of sim.volcanoes.list) {
      if (v.mood === MOOD_OF_FIRE.rising) continue;
      const awake = v.mood !== MOOD_OF_FIRE.asleep;
      const key = `${v.name} ${awake} ${view.scale}`;
      let plate = plates.get(key);
      if (!plate) {
        plate = writeText(t('label.volcano', { name: v.name }), Math.round(LOOK.nameSize * view.scale), ramp(awake ? 'ember' : 'bone').hex[4], view.scale);
        plates.set(key, plate);
      }
      const x = Math.round(view.ox + v.x * view.ppt - plate.width / 2);
      const y = Math.round(view.oy + (v.y + v.radius * 0.55) * view.ppt);
      if (x > view.width || y > view.height || x + plate.width < 0 || y + plate.height < 0) continue;
      ctx.globalAlpha = strength * Math.min(1, (sim.tick - v.since) / 20 + (v.eruptions > 1 ? 1 : 0));
      ctx.drawImage(plate, x, y);
    }
    ctx.globalAlpha = 1;
  }
}
