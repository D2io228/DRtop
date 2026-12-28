import { FAIR, SKY_LOOK, TICKS_PER_SEASON, TICKS_PER_YEAR } from '../../engine/config';
import { hash01 } from '../../engine/Rng';
import type { Sim } from '../../engine/Sim';
import { reachOf, smooth } from '../../sim/Fronts';
import { FAIR_SIZES, FAIR_VARIANTS } from '../art/clouds';
import type { DayClock } from '../DayClock';
import type { Fx } from '../Fx';
import type { FrameView } from '../Renderer';

/** Light inside the clouds of a thunderstorm. */
export interface Sheet {
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  ageMs: number;
}

const PICTURES = FAIR_SIZES.length * FAIR_VARIANTS;

/**
 * What hangs in the sky right now: where fronts are between two runs of the weather, the clouds of
 * a fair day on their way with the wind, and flashes. Shadows and clouds are drawn from the same state.
 */
export class Heavens {
  /** Ticks since the maps of the weather were drawn, and the tiles by which the clouds in the middle of the view have moved since. */
  late = 0;
  dx = 0;
  dy = 0;
  readonly sheets: Sheet[] = [];
  /** Places for clouds: where they are, how much of each can be seen (0..1), and its picture. */
  count = 0;
  x = new Float32Array(0);
  y = new Float32Array(0);
  shown = new Float32Array(0);
  picture = new Uint8Array(0);
  private sim: Sim | null = null;
  private side = 0;
  private perRow = 0;
  private driftX = 0;
  private driftY = 0;
  private fresh = true;

  constructor(
    private readonly fx: Fx,
    private readonly day: DayClock,
  ) {}

  /** How dark the shadows of clouds are, 0..1: the moon throws hardly any. */
  get sunshine(): number {
    return 1 - this.day.night * SKY_LOOK.moonless;
  }


  begin(sim: Sim | null): void {
    this.sim = sim;
    this.sheets.length = 0;
    this.count = 0;
    if (!sim) return;
    this.side = sim.world.w + FAIR.margin * 2;
    this.perRow = Math.max(3, Math.round(this.side / FAIR.spacing));
    this.count = this.perRow ** 2;
    this.x = new Float32Array(this.count);
    this.y = new Float32Array(this.count);
    this.shown = new Float32Array(this.count);
    // Large clouds are rarer than small ones.
    this.picture = Uint8Array.from(this.x, (_, k) => Math.floor(hash01(k, 1, 7001) ** 1.35 * PICTURES));
    this.driftX = this.driftY = 0;
    this.fresh = true;
  }

  /** Once per frame, before anything of the sky is drawn. */
  update(view: FrameView): void {
    const { sim, fx } = this;
    if (!sim) return;
    const { weather, wind } = sim;
    this.late = Math.max(0, sim.tick - weather.at - 1 + view.alpha);
    this.drift(sim, (view.x0 + view.x1) / 2, (view.y0 + view.y1) / 2);
    const pace = (FAIR.drift[0] + (FAIR.drift[1] - FAIR.drift[0]) * wind.strength) * fx.dt * (view.reduceMotion ? 0.5 : 1);
    this.driftX += wind.x * pace;
    this.driftY += wind.y * pace;
    this.place(sim, this.fresh ? 1 : Math.min(1, fx.dt / FAIR.formS));
    this.fresh = false;
    this.flash(sim, view);
  }

  /** Every front has a pace of its own, but the maps are one picture: it goes with the fronts closest to the eye. */
  private drift({ weather }: Sim, x: number, y: number): void {
    let [sum, vx, vy] = [1e-4, weather.vx * 1e-4, weather.vy * 1e-4];
    for (const f of weather.fronts) {
      const near = Math.max(0, 1 - Math.hypot(f.x - x, f.y - y) / (reachOf(f) * 1.5)) ** 2 * f.grown;
      sum += near;
      vx += f.vx * near;
      vy += f.vy * near;
    }
    this.dx = (vx / sum) * this.late;
    this.dy = (vy / sum) * this.late;
  }

  /** How bright the clouds and the ground are lit by lightning near a place, 0..1. */
  lightAt(x: number, y: number, calm: boolean): number {
    let light = 0;
    for (const { x: sx, y: sy, radius, ageMs } of this.sheets) {
      const near = 1 - Math.hypot(sx - x, sy - y) / (radius * 2);
      if (near > 0) light = Math.max(light, near * glowOf(ageMs, calm));
    }
    return light;
  }

  private place({ world, weather, tick }: Sim, follow: number): void {
    const { side, perRow, count, x, y, shown } = this;
    const cell = side / perRow;
    const season = (tick % TICKS_PER_YEAR) / TICKS_PER_SEASON - 0.5;
    const now = (Math.floor(season) + 4) % 4;
    const between = season - Math.floor(season);
    const share = FAIR.season[now] * (1 - between) + FAIR.season[(now + 1) % 4] * between;
    for (let k = 0; k < count; k++) {
      const u = ((k % perRow) + 0.15 + hash01(k, 2, 7001) * 0.7) * cell + this.driftX;
      const v = (Math.floor(k / perRow) + 0.15 + hash01(k, 3, 7001) * 0.7) * cell + this.driftY;
      // Whoever leaves on one side comes back on the other, far outside of the map.
      const cx = u - Math.floor(u / side) * side - FAIR.margin;
      const cy = v - Math.floor(v / side) * side - FAIR.margin;
      x[k] = cx;
      y[k] = cy;
      const i = world.at(cx, cy);
      let wanted = 0;
      if (i >= 0) {
        const damp = world.isDeep(i) ? FAIR.sea : weather.dampAt(cx, cy);
        const cover = (FAIR.cover[0] + (FAIR.cover[1] - FAIR.cover[0]) * damp) * share * (1 - weather.dryness * 0.8);
        wanted = smooth((cover - hash01(k, 5, 7001)) / 0.12) * (1 - weather.cloudAt(cx - this.dx, cy - this.dy)) * smooth(world.borderFade(cx, cy) * 1.4);
      }
      shown[k] += (wanted - shown[k]) * follow;
    }
  }

  /** Thunderstorms glow from inside, now here, now there. */
  private flash({ weather }: Sim, view: FrameView): void {
    const { sheets, fx } = this;
    for (let k = sheets.length - 1; k >= 0; k--) {
      sheets[k].ageMs += view.dtMs;
      if (sheets[k].ageMs > SKY_LOOK.sheetMs * (view.reduceMotion ? 3 : 1)) sheets.splice(k, 1);
    }
    if (fx.dt === 0) return;
    for (const f of weather.fronts) {
      if ((f.kind !== 'storm' && !f.swirl) || fx.random() > SKY_LOOK.sheet * f.grown * fx.dt * (view.reduceMotion ? 0.4 : 1)) continue;
      const aside = (fx.random() * 2 - 1) * 0.8;
      const along = (fx.random() - 0.5) * f.depth - f.bow * aside * aside;
      const x = f.x + f.vx * this.late + along * f.cos - aside * f.length * f.sin;
      const y = f.y + f.vy * this.late + along * f.sin + aside * f.length * f.cos;
      sheets.push({ x, y, radius: SKY_LOOK.sheetRadius * (0.6 + fx.random() * 0.6), ageMs: 0 });
    }
  }
}

/** Two pulses in the same cloud, then it fades. Calm eyes see one slow swell. */
export function glowOf(ageMs: number, calm: boolean): number {
  if (calm) return Math.sin(Math.min(1, ageMs / (SKY_LOOK.sheetMs * 3)) * Math.PI) * 0.45;
  const t = ageMs / SKY_LOOK.sheetMs;
  return t < 0.18 ? 1 : t < 0.32 ? 0.3 : t < 0.5 ? 0.85 : Math.max(0, 1 - (t - 0.5) * 2) * 0.7;
}
