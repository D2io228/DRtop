import { BUILDING, NP_NEAR, SMOKE, STAGE } from '../engine/config';
import { hash01 } from '../engine/Rng';
import type { Sim } from '../engine/Sim';
import { STAND, type Building } from '../world/Building';
import type { World } from '../world/World';
import { FLAG_FRAMES } from './art/flags';
import { BLANKET } from './art/snowfall';
import { type Foliage, overOf, shareOf, underOf } from './Foliage';
import type { Fx } from './Fx';
import type { Picture } from './Masonry';
import { bannerOf } from './MindMap';
import { TYPE } from './Particles';
import type { FrameView } from './Renderer';
import { sprites } from './Sprites';

/** Tiles a building can reach above its foot. */
const TALL = 8;

/** Buildings of the current view, sorted by the row of their foot, and what moves on them. */
export class Structures {
  /** Number of the building with a halo, 0 = none. */
  halo = 0;
  private readonly rows: Building[][] = [];
  /** Camp fires that burn in this frame. */
  private readonly hearths: Building[] = [];
  private top = 0;
  private shown = 0;

  constructor(
    private readonly fx: Fx,
    private readonly foliage: Foliage,
  ) {}

  collect({ world }: Sim, view: FrameView): void {
    const { rows } = this;
    for (const row of rows) row.length = 0;
    this.top = view.y0;
    this.shown = this.hearths.length = 0;
    const { buildings } = world;
    for (let k = 1; k < buildings.length; k++) {
      const b = buildings[k];
      if (!b) continue;
      const foot = b.y + b.h - 1;
      if (b.x > view.x1 || b.x + b.w < view.x0 || foot < view.y0 || foot - TALL > view.y1) continue;
      while (rows.length <= foot - view.y0) rows.push([]);
      rows[foot - view.y0].push(b);
      this.shown++;
    }
  }

  drawRow(ctx: CanvasRenderingContext2D, sim: Sim, view: FrameView, y: number): void {
    const row = this.shown === 0 ? undefined : this.rows[y - this.top];
    if (!row) return;
    const { world, fire } = sim;
    const { atlas, masonry } = sprites();
    for (const b of row) {
      const picture = masonry.picture(b);
      const { id, smoke, flag } = picture;
      atlas.draw(ctx, view, b.id === this.halo ? id + 1 : id, b.x, b.y + b.h);
      this.drawSnow(ctx, view, world, b, picture);
      if (flag) this.drawFlag(ctx, sim, view, b, b.x + flag[0], b.y + b.h - flag[1]);
      if (b.type === BUILDING.hearth && b.stand === STAND.whole) this.burn(ctx, view, b);
      if (smoke && b.inside > 0) this.smoke(b, b.x + smoke[0], b.y + b.h - smoke[1]);
      if (b.stand === STAND.whole && b.health < SMOKE.hurtBelow) this.smolder(b);
      if (fire.tiles.length > 0) this.drawFlames(ctx, view, world, b);
    }
  }

  /** The snow on the roofs. A thicker blanket fades in above a thinner one. The fire of a camp keeps its place clear. */
  private drawSnow(ctx: CanvasRenderingContext2D, view: FrameView, world: World, b: Building, picture: Picture): void {
    if (b.type === BUILDING.hearth) return;
    const seen = this.foliage.roof(world, b);
    if (seen === BLANKET.none) return;
    const { atlas, masonry } = sprites();
    const under = underOf(seen);
    if (under !== BLANKET.none) atlas.draw(ctx, view, masonry.snow(picture, under), b.x, b.y + b.h);
    const share = shareOf(seen);
    if (share === 0) return;
    const alpha = ctx.globalAlpha;
    ctx.globalAlpha = alpha * share;
    atlas.draw(ctx, view, masonry.snow(picture, overOf(seen)), b.x, b.y + b.h);
    ctx.globalAlpha = alpha;
  }

  /** The banner of who rules here, or of who has taken the city. */
  private drawFlag(ctx: CanvasRenderingContext2D, sim: Sim, view: FrameView, b: Building, x: number, y: number): void {
    const { atlas } = sprites();
    const city = sim.cities.get(b.city);
    const temple = b.type === BUILDING.temple;
    // A temple flies the color of a faith, if there is one.
    if (temple && (city?.faith ?? 0) === 0) return;
    const holder = city?.held ?? 0;
    const color = temple ? bannerOf(city?.faith ?? 0) + 1 : (holder !== 0 && sim.kingdoms.get(holder)?.color) || b.color;
    const frame = Math.floor(view.time * 5 + b.id * 1.7) % FLAG_FRAMES;
    atlas.draw(ctx, view, sprites().masonry.flag(color, frame), x + 1 / NP_NEAR, y);
  }

  /** The fire of a camp never goes out while somebody lives there. */
  private burn(ctx: CanvasRenderingContext2D, view: FrameView, b: Building): void {
    const store = sprites();
    const x = b.x + 1;
    const y = b.y + 1.25;
    const beat = Math.floor(view.time * 9) + b.id;
    store.atlas.draw(ctx, view, store.flame(1, beat), x, y);
    store.atlas.draw(ctx, view, store.flame(0, beat + 3), x + 0.2, y + 0.1);
    this.hearths.push(b);
    if (this.chance(SMOKE.hearth)) this.puff(x, y, 0.8, 1.6);
  }

  /** The light of the camp fires lies on everything around them. */
  drawLights(ctx: CanvasRenderingContext2D, view: FrameView): void {
    if (this.hearths.length === 0) return;
    const alpha = ctx.globalAlpha;
    ctx.globalCompositeOperation = 'lighter';
    for (const { x, y, id } of this.hearths) {
      const flicker = 0.85 + 0.15 * Math.sin(view.time * 8 + id);
      this.fx.glow.draw(ctx, view, 'lava', x + 1, y + 1.05, SMOKE.hearthGlow, 0.22 * flicker * alpha);
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = alpha;
  }

  /** Somebody is at home, and cooking. */
  private smoke(b: Building, x: number, y: number): void {
    if (this.chance(SMOKE.chimney * Math.min(1, 0.6 + b.inside * 0.2))) this.puff(x, y, 0, 1.1);
  }

  private smolder(b: Building): void {
    if (this.chance(SMOKE.hurt)) this.puff(b.x + this.fx.random() * b.w, b.y + b.h - 0.5, 1 + this.fx.random(), 1.4);
  }

  private chance(perSecond: number): boolean {
    const { fx } = this;
    return fx.dt > 0 && fx.random() < perSecond * fx.dt * fx.particles.density;
  }

  private puff(x: number, y: number, z: number, up: number): void {
    this.fx.particles.spawn(TYPE.hearthSmoke, x, y, z, 0, 0, up);
  }

  /** Burning houses burn on the outside: flames sit on the picture, not behind it. */
  private drawFlames(ctx: CanvasRenderingContext2D, view: FrameView, world: World, b: Building): void {
    const store = sprites();
    const beat = Math.floor(view.time * 11);
    for (let y = b.y; y < b.y + b.h; y++) {
      for (let x = b.x; x < b.x + b.w; x++) {
        const i = y * world.w + x;
        const heat = world.fire[i] / 255;
        if (heat === 0 || world.treeStage[i] !== STAGE.none) continue;
        const lift = (b.y + b.h - 1 - y) * 0.75 + 0.35 + hash01(x, y, 439) * 0.4;
        const size = heat > 0.6 ? 2 : heat > 0.3 ? 1 : 0;
        const foot = b.y + b.h;
        store.atlas.draw(ctx, view, store.flame(size, beat + x * 3 + y), x + 0.3 + hash01(x, y, 443) * 0.3, foot - lift);
        store.atlas.draw(ctx, view, store.flame(Math.min(1, size), beat + x + y * 5), x + 0.75, foot - lift * 0.5);
      }
    }
  }
}
