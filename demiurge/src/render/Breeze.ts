import { BIOME, BIOMES, MATERIALS, STAGE, SWAY, TREE_DRAW, TREES, WATER } from '../engine/config';
import { hash2, type Rng } from '../engine/Rng';
import type { Sim } from '../engine/Sim';
import type { Fx } from './Fx';
import { ramp } from './Palette';
import { TYPE } from './Particles';
import type { FrameView, RenderLayer } from './Renderer';
import type { Terrain } from './Terrain';

const GRASSY = Uint8Array.from(BIOMES, (b, id) =>
  (MATERIALS.indexOf(b.material) === MATERIALS.indexOf('grass') && id !== BIOME.swamp ? 1 : 0));
const BLADE = BIOMES.map((b) => ramp(b.ramp).hex[4]);
/** Leaves torn off per second in a strong gust, over the whole screen. */
const LEAVES = 5;
/** Color track of the leaf particle per tree: oak, birch, pine green, golden. */
const LEAF_TRACK = TREES.map((t) => (t.key === 'birch' ? 1 : t.key === 'pine' || t.key === 'snowyPine' ? 2 : 0));

/** Gusts made visible: blades of grass bend and shine in the front of the wave, leaves come loose. */
export class Breeze implements RenderLayer {
  readonly id = 'breeze';
  private sim: Sim | null = null;

  constructor(
    private readonly fx: Fx,
    private readonly terrain: Terrain,
    private readonly rng: Rng,
  ) {}

  begin(sim: Sim | null): void {
    this.sim = sim;
  }

  draw(ctx: CanvasRenderingContext2D, view: FrameView): void {
    const { sim, fx } = this;
    const alpha = this.terrain.nearAlpha(view.zoom);
    if (!sim || alpha * fx.decoration < 0.05 || (view.x1 - view.x0) * (view.y1 - view.y0) > TREE_DRAW.singleTiles) return;
    const { world, wind } = sim;
    const { gusts } = fx;
    const p = Math.max(1, Math.round(view.ppt / 8));
    const lean = wind.x >= 0 ? p : -p;
    ctx.globalAlpha = alpha * fx.decoration * 0.5;
    for (let y = view.y0; y < view.y1; y++) {
      // One gust sample per two tiles is plenty: the wave is over forty tiles long.
      let gust = 0;
      for (let x = view.x0; x < view.x1; x++) {
        if ((x & 1) === 0 || x === view.x0) gust = gusts.at(x, y);
        if (gust < SWAY.bladesFrom) continue;
        const i = y * world.w + x;
        const biome = world.biome[i];
        if (GRASSY[biome] === 0 || world.grass[i] < 90 || world.water[i] !== WATER.none || world.treeStage[i] !== STAGE.none) continue;
        const roll = hash2(x, y, 461);
        if ((roll & 255) / 256 > SWAY.blades * (gust + 0.3)) continue;
        ctx.fillStyle = BLADE[biome];
        const left = Math.round(view.ox + (x + ((roll >> 8) & 7) / 8) * view.ppt);
        const foot = Math.round(view.oy + (y + ((roll >> 12) & 7) / 8) * view.ppt);
        ctx.fillRect(left, foot - p, p, p);
        ctx.fillRect(left + lean, foot - p * 2, p, p);
        if ((roll & 0x10000) !== 0) ctx.fillRect(left + lean * 2, foot - p * 2, p, p);
      }
    }
    ctx.globalAlpha = 1;
    this.shed(view);
  }

  private shed(view: FrameView): void {
    const { sim, fx, rng } = this;
    if (!sim || rng.float() > LEAVES * fx.dt * fx.particles.density) return;
    const x = rng.int(view.x0, view.x1 - 1);
    const y = rng.int(view.y0, view.y1 - 1);
    const i = sim.world.at(x, y);
    const stage = i < 0 ? STAGE.none : sim.world.treeStage[i];
    if ((stage !== STAGE.mature && stage !== STAGE.old) || fx.gusts.at(x, y) < SWAY.lean) return;
    fx.particles.spawn(TYPE.leaf, x + 0.5, y + 0.5, 1.4, 0, 0, 0.4, LEAF_TRACK[sim.world.treeSpecies[i]]);
  }
}
