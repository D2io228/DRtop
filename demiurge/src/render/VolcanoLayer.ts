import { BODY, HIGHLIGHT, INK, TICKS_PER_SECOND, UPHEAVAL_LOOK as LOOK } from '../engine/config';
import type { Sim } from '../engine/Sim';
import type { Bomb, Eruption, Puff } from '../sim/Eruption';
import type { Fx } from './Fx';
import type { LightSource } from './Glow';
import { blob, disc } from './MeteorLayer';
import { ramp } from './Palette';
import { TYPE } from './Particles';
import { Plumes } from './Plumes';
import type { FrameView, RenderLayer } from './Renderer';
import { PLUME_SHADES } from './art/plumes';

const EMBER = ramp('ember').hex;
const LAVA = ramp('lava').hex;
const ASH = ramp('ash').hex;
/** Pictures of a bomb's trail, and the seconds between them. */
const TRAIL = 9;
const LAG = 0.055;
const DT = 1 / TICKS_PER_SECOND;

/** Everything that a volcano throws into the air: its fountain, its bombs, and the cloud of ash with its shadow. */
export class VolcanoLayer implements RenderLayer, LightSource {
  readonly id = 'volcanoes';
  private sim: Sim | null = null;
  private readonly plumes = new Plumes();
  /** Puffs of all volcanoes from back to front. */
  private readonly order: Puff[] = [];
  private owed = 0;

  constructor(private readonly fx: Fx) {}

  begin(sim: Sim | null): void {
    this.sim = sim;
    this.order.length = 0;
    this.owed = 0;
  }

  draw(ctx: CanvasRenderingContext2D, view: FrameView): void {
    const { sim } = this;
    if (!sim || sim.volcanoes.list.length === 0) return;
    const { eruptions, list } = sim.volcanoes;
    this.sort(eruptions);
    for (const puff of this.order) this.drawShade(ctx, view, puff);
    for (const eruption of eruptions) for (const bomb of eruption.bombs) drawShadow(ctx, view, bomb);
    this.drawLights(ctx, view);
    for (const puff of this.order) this.drawPuff(ctx, view, puff);
    for (const eruption of eruptions) for (const bomb of eruption.bombs) this.drawBomb(ctx, view, bomb);
    ctx.globalAlpha = 1;
    if (this.fx.dt <= 0) return;
    for (const eruption of eruptions) if (eruption.erupting) this.spout(view, eruption);
    for (const v of list) {
      const smoke = sim.volcanoes.smokeOf(sim, v);
      if (smoke > 0) this.fume(view, v.x, v.y, v.crater, smoke);
    }
  }

  /** Its glow is a part of its picture; here it turns the night around it into day. */
  shine(ctx: CanvasRenderingContext2D, view: FrameView): void {
    if (this.fx.glow.falls) this.drawLights(ctx, view);
  }

  /** The glare of the crater on its flanks and on the belly of the cloud, and of every bomb. */
  private drawLights(ctx: CanvasRenderingContext2D, view: FrameView): void {
    const { sim, fx } = this;
    if (!sim) return;
    fx.glow.open(ctx);
    for (const eruption of sim.volcanoes.eruptions) {
      const { x, y, crater, radius } = eruption.volcano;
      const { power } = eruption;
      if (power > 0) {
        fx.glow.draw(ctx, view, 'lava', x, y, radius * (0.75 + power * 0.65), 0.16 + 0.34 * power);
        fx.glow.draw(ctx, view, 'ember', x, y - crater * 0.6, crater * (2.2 + power * 2.2), 0.3 + 0.5 * power);
      }
      for (const bomb of eruption.bombs) {
        const t = view.alpha;
        const z = bomb.prevZ + (bomb.z - bomb.prevZ) * t;
        fx.glow.draw(ctx, view, 'ember', bomb.prevX + (bomb.x - bomb.prevX) * t, bomb.prevY + (bomb.y - bomb.prevY) * t - z, Math.max(bomb.size * 4.5, 5 / view.zoom), 0.55);
      }
    }
    // Fire in a crater that only smokes is seen from afar at night.
    if (fx.glow.falls) for (const v of sim.volcanoes.list) fx.glow.draw(ctx, view, 'lava', v.x, v.y, v.crater * 1.4, 0.3 * sim.volcanoes.smokeOf(sim, v));
    fx.glow.close(ctx);
  }

  private sort(eruptions: readonly Eruption[]): void {
    const { order } = this;
    order.length = 0;
    for (const { puffs } of eruptions) {
      for (const puff of puffs) {
        let k = order.length;
        for (; k > 0 && order[k - 1].y > puff.y; k--) order[k] = order[k - 1];
        order[k] = puff;
      }
    }
  }

  private drawShade(ctx: CanvasRenderingContext2D, view: FrameView, puff: Puff): void {
    const t = view.alpha;
    const [x, y] = [puff.prevX + (puff.x - puff.prevX) * t, puff.prevY + (puff.y - puff.prevY) * t];
    this.plumes.shade(ctx, view, x, y + 0.4, sizeOf(puff) * 1.25, 0.13 * thickness(puff) * Math.min(1, puff.z / 3));
  }

  private drawPuff(ctx: CanvasRenderingContext2D, view: FrameView, puff: Puff): void {
    const t = view.alpha;
    const x = puff.prevX + (puff.x - puff.prevX) * t;
    const y = puff.prevY + (puff.y - puff.prevY) * t - (puff.prevZ + (puff.z - puff.prevZ) * t);
    const alpha = 0.94 * thickness(puff);
    // From the glow of the crater to dark ash, and at last to a thin grey veil.
    const age = puff.age / puff.life;
    const mood = puff.z < 4.5 ? Math.max(0, (puff.z - 2) / 2.5) : 1 + Math.min(0.999, Math.max(0, (age - 0.35) / 0.4));
    const first = Math.min(PLUME_SHADES.length - 1, Math.floor(mood));
    const blend = mood - first;
    const radius = sizeOf(puff);
    this.plumes.draw(ctx, view, x, y, radius, puff.seed, PLUME_SHADES[first], alpha);
    if (blend > 0.04 && first + 1 < PLUME_SHADES.length) this.plumes.draw(ctx, view, x, y, radius, puff.seed, PLUME_SHADES[first + 1], alpha * blend);
  }

  private drawBomb(ctx: CanvasRenderingContext2D, view: FrameView, bomb: Bomb): void {
    const back = (1 - view.alpha) * DT;
    const size = Math.max(bomb.size, 1.3 / view.zoom);
    for (let k = TRAIL; k >= 0; k--) {
      const ago = back + k * LAG;
      const z = bomb.z - bomb.vz * ago - 0.5 * BODY.gravity * ago * ago;
      if (z < 0) continue;
      const share = 1 - k / (TRAIL + 1);
      ctx.globalAlpha = k === 0 ? 1 : 0.2 + 0.6 * share;
      ctx.fillStyle = k === 0 ? LAVA[1] : share > 0.75 ? EMBER[2] : share > 0.5 ? LAVA[2] : share > 0.25 ? LAVA[0] : ASH[3];
      blob(ctx, view, bomb.x - bomb.vx * ago, bomb.y - bomb.vy * ago - z, size * (k === 0 ? 1 : 0.4 + 0.5 * share), k);
      if (k > 0) continue;
      ctx.fillStyle = EMBER[3];
      blob(ctx, view, bomb.x - bomb.vx * ago - size * 0.15, bomb.y - bomb.vy * ago - z - size * 0.15, size * 0.6, 5);
      ctx.fillStyle = HIGHLIGHT;
      blob(ctx, view, bomb.x - bomb.vx * ago - size * 0.3, bomb.y - bomb.vy * ago - z - size * 0.3, size * 0.25, 7);
    }
  }

  /** Drops of lava shoot up and fall back around the rim. */
  private spout(view: FrameView, { volcano, power }: Eruption): void {
    const { fx } = this;
    const { x, y, crater } = volcano;
    if (x < view.x0 - 9 || x > view.x1 + 9 || y < view.y0 - 6 || y > view.y1 + 22) return;
    const calm = view.reduceMotion ? 0.45 : 1;
    this.owed += LOOK.fountain * crater * (0.15 + power) * fx.dt * fx.particles.density * calm;
    for (; this.owed >= 1; this.owed--) {
      const a = fx.random() * Math.PI * 2;
      const off = Math.sqrt(fx.random()) * crater * 0.5;
      const high = (5 + fx.random() * 13) * (0.45 + 0.75 * power);
      const wide = (0.4 + fx.random() * 2.6) * (0.6 + power * 0.7);
      const roll = fx.random();
      if (roll < 0.82) fx.particles.spawn(TYPE.magma, x + Math.cos(a) * off, y + Math.sin(a) * off * 0.7, 0.2, Math.cos(a) * wide, Math.sin(a) * wide * 0.7, high);
      else if (roll < 0.93) fx.particles.spawn(TYPE.ember, x + Math.cos(a) * off, y + Math.sin(a) * off, 1, Math.cos(a) * wide, 0, high * 0.6);
      else fx.particles.spawn(TYPE.smoke, x + Math.cos(a) * off, y + Math.sin(a) * off, 0.5, 0, 0, 2 + power * 3);
    }
  }

  /** A volcano that sleeps lightly smokes from its crater. */
  private fume(view: FrameView, x: number, y: number, crater: number, strength: number): void {
    const { fx } = this;
    if (x < view.x0 - 4 || x > view.x1 + 4 || y < view.y0 - 4 || y > view.y1 + 8) return;
    if (fx.random() >= 7 * strength * fx.dt * fx.particles.density) return;
    const a = fx.random() * Math.PI * 2;
    const off = fx.random() * crater * 0.5;
    fx.particles.spawn(TYPE.fume, x + Math.cos(a) * off, y + Math.sin(a) * off, 0.3, 0, 0, 1 + strength + fx.random());
  }
}

/** A puff swells quickly at first and goes on growing as it thins out. */
const sizeOf = ({ age, life, size }: Puff): number => size * (0.3 + 0.7 * Math.min(1, (age / life) * 2.4) ** 0.6);
const thickness = ({ age, life }: Puff): number => Math.min(1, age / 6) * Math.min(1, (1 - age / life) * 2.6);

/** Where a bomb will not be long before it lands. */
function drawShadow(ctx: CanvasRenderingContext2D, view: FrameView, bomb: Bomb): void {
  const t = view.alpha;
  const z = bomb.prevZ + (bomb.z - bomb.prevZ) * t;
  ctx.fillStyle = INK;
  ctx.globalAlpha = 0.34 / (1 + z * 0.12);
  disc(ctx, view, bomb.prevX + (bomb.x - bomb.prevX) * t, bomb.prevY + (bomb.y - bomb.prevY) * t, Math.max(bomb.size * 1.2, 1.2 / view.zoom));
}
