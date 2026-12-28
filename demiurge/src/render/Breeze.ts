import { BIOME, BIOMES, MATERIALS, STAGE, SWAY, WATER } from '../engine/config';
import { hash2, type Rng } from '../engine/Rng';
import type { Sim } from '../engine/Sim';
import { snowOn } from '../sim/Seasons';
import { BIOME_INK, PAINT, stepCode } from './Codes';
import type { Fx } from './Fx';
import { Litter } from './Litter';
import type { FrameView, RenderLayer } from './Renderer';
import type { Terrain } from './Terrain';

const GRASSY = Uint8Array.from(BIOMES, (b, id) =>
  (MATERIALS.indexOf(b.material) === MATERIALS.indexOf('grass') && id !== BIOME.swamp ? 1 : 0));
/** Snow on the ground (0..1) from which no blade of grass looks out of it. */
const BURIED = 0.35;

/** Gusts made visible: blades of grass bend and shine in the front of the wave, and trees lose what is loose. */
export class Breeze implements RenderLayer {
  readonly id = 'breeze';
  private readonly litter: Litter;
  /** Colors of the blades by biome, and the version of the season they belong to. */
  private readonly blades: string[] = BIOMES.map(() => '');
  private season = -1;
  private sim: Sim | null = null;

  constructor(
    private readonly fx: Fx,
    private readonly terrain: Terrain,
    rng: Rng,
  ) {
    this.litter = new Litter(fx, terrain.foliage, rng);
    fx.onLeaves = (x, y, z, amount, dx, dy, species, stage) => this.litter.shake(x, y, z, amount, dx, dy, species, stage);
  }

  begin(sim: Sim | null): void {
    this.sim = sim;
    this.litter.begin(sim?.world ?? null);
  }

  draw(ctx: CanvasRenderingContext2D, view: FrameView): void {
    const { sim, fx } = this;
    const alpha = this.terrain.nearAlpha;
    if (!sim || alpha * fx.decoration < 0.05 || (view.x1 - view.x0) * (view.y1 - view.y0) > SWAY.bladeTiles) return;
    const { world, air } = sim;
    const { gusts } = fx;
    const { line } = this.terrain.look;
    const blades = this.colors();
    const p = Math.max(1, Math.round(view.ppt / 8));
    ctx.globalAlpha = alpha * fx.decoration * 0.5;
    for (let y = view.y0; y < view.y1; y++) {
      // One gust sample per two tiles is plenty: the wave is over forty tiles long.
      let gust = 0;
      let lean = p;
      for (let x = view.x0; x < view.x1; x++) {
        if ((x & 1) === 0 || x === view.x0) {
          gust = gusts.at(x, y);
          if (gust >= SWAY.bladesFrom) lean = air.along(x, y, 1, 0) >= 0 ? p : -p;
        }
        if (gust < SWAY.bladesFrom) continue;
        const i = y * world.w + x;
        const biome = world.biome[i];
        if (GRASSY[biome] === 0 || world.grass[i] < 90 || world.water[i] !== WATER.none || world.treeStage[i] !== STAGE.none) continue;
        const roll = hash2(x, y, 461);
        if ((roll & 255) / 256 > SWAY.blades * (gust + 0.3)) continue;
        if (snowOn(world, i, line) > BURIED) continue;
        ctx.fillStyle = blades[biome];
        const left = Math.round(view.ox + (x + ((roll >> 8) & 7) / 8) * view.ppt);
        const foot = Math.round(view.oy + (y + ((roll >> 12) & 7) / 8) * view.ppt);
        ctx.fillRect(left, foot - p, p, p);
        ctx.fillRect(left + lean, foot - p * 2, p, p);
        if ((roll & 0x10000) !== 0) ctx.fillRect(left + lean * 2, foot - p * 2, p, p);
      }
    }
    ctx.globalAlpha = 1;
    this.litter.shed(view);
  }

  /** Blades have the lightest color of the ground they grow on. */
  private colors(): readonly string[] {
    const { version } = this.terrain.look;
    if (version === this.season) return this.blades;
    this.season = version;
    for (let b = 0; b < BIOMES.length; b++) {
      const pixel = PAINT[stepCode(BIOME_INK[b], 4)];
      this.blades[b] = `rgb(${pixel & 255},${(pixel >> 8) & 255},${(pixel >> 16) & 255})`;
    }
    return this.blades;
  }
}
