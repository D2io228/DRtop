import { LITTER, STAGE, SWAY, TREES } from '../engine/config';
import type { Rng } from '../engine/Rng';
import type { World } from '../world/World';
import { CROWN, TREE_VARIANTS } from './art/trees';
import { type Foliage, mainOf, overOf, shareOf, underOf } from './Foliage';
import type { Fx } from './Fx';
import { TYPE } from './Particles';
import type { FrameView } from './Renderer';
import { variantAt } from './TreeSpot';

/** Color track of a green leaf per tree: oak, birch, pine. */
const GREEN = TREES.map((t) => (t.key === 'birch' ? 1 : t.key === 'pine' || t.key === 'snowyPine' ? 2 : 0));
/** Color track of a red one, by variant like the crowns: oaks have all four, birches stay golden. */
const OAK = [0, 1, 2, 3];
const BIRCH = [2, 1, 2, 1];
const RED = TREES.map((t) => (t.key === 'birch' ? BIRCH : OAK));
/** Trees and variants whose spring is a cloud of blossoms: their color track, or -1. */
const BLOSSOM = TREES.flatMap((t) => Array.from({ length: TREE_VARIANTS }, (_, v) => (t.key === 'oak' && (v & 1) === 1 ? v >> 1 : -1)));

/** What comes loose from trees through the year: petals, leaves in all colors, and snow that a gust blows off. */
export class Litter {
  private world: World | null = null;

  constructor(
    private readonly fx: Fx,
    private readonly foliage: Foliage,
    private readonly rng: Rng,
  ) {}

  begin(world: World | null): void {
    this.world = world;
  }

  /** Once per frame, close to the camera: a few trees of the picture lose something. */
  shed(view: FrameView): void {
    const { world, fx, rng } = this;
    if (!world || view.reduceMotion) return;
    const tiles = (view.x1 - view.x0) * (view.y1 - view.y0);
    const wanted = Math.min(LITTER.most, LITTER.tries * tiles) * fx.dt * fx.particles.density * fx.decoration;
    for (let n = Math.floor(wanted) + (rng.float() < wanted % 1 ? 1 : 0); n > 0; n--) {
      const x = rng.int(view.x0, view.x1 - 1);
      const y = rng.int(view.y0, view.y1 - 1);
      const i = world.at(x, y);
      const stage = i < 0 ? STAGE.none : world.treeStage[i];
      if (stage === STAGE.mature || stage === STAGE.old) this.drop(world, i, x, y);
    }
  }

  private drop(world: World, i: number, x: number, y: number): void {
    const { fx, rng, foliage } = this;
    const seen = foliage.tree(world, i, x, y);
    const species = world.treeSpecies[i];
    const variant = variantAt(x, y);
    const gust = fx.gusts.at(x, y);
    // While a crown changes, what it had comes down.
    const changing = shareOf(seen) > 0;
    const look = changing && overOf(seen) === CROWN.autumn ? CROWN.autumn : underOf(seen);
    const left = x + 0.5 + rng.range(-0.4, 0.4);
    const height = rng.range(0.7, 1.6);
    const petals = BLOSSOM[species * TREE_VARIANTS + variant];
    if (look === CROWN.spring && petals >= 0) {
      if (this.happens(LITTER.blossom, gust, changing)) fx.particles.spawn(TYPE.blossom, left, y + 0.6, height, 0, 0, 0, petals);
    } else if (look === CROWN.autumn || look === CROWN.turning) {
      if (this.happens(look === CROWN.autumn ? LITTER.autumn : LITTER.turning, gust, changing && look === CROWN.autumn)) {
        fx.particles.spawn(TYPE.litter, left, y + 0.6, height, 0, 0, 0, RED[species][variant]);
      }
    } else if (gust < SWAY.lean) {
      return;
    } else if (look >= CROWN.dusted) {
      if (this.happens(LITTER.snow, gust, false)) fx.burst('powder', left, y + 0.6, height);
    } else if (look !== CROWN.bare && this.happens(LITTER.green, gust, false)) {
      fx.particles.spawn(TYPE.leaf, left, y + 0.5, 1.4, 0, 0, 0.4, GREEN[species]);
    }
  }

  private happens([calm, storm]: readonly [number, number], gust: number, always: boolean): boolean {
    return always || this.rng.float() < calm + (storm - calm) * gust;
  }

  /** Something shook a plant: what flies off depends on its season. Without a plant it is grass. */
  shake(x: number, y: number, z: number, amount: number, dx: number, dy: number, species = 0, stage: number = STAGE.none): void {
    const { world, fx, foliage } = this;
    const tx = Math.floor(x);
    const ty = Math.floor(y);
    const i = world ? world.at(tx, ty) : -1;
    if (!world || i < 0) return;
    const kind = species || (world.treeStage[i] === STAGE.none ? 0 : world.treeSpecies[i]);
    // Grass has no leaves to shed, but snow can lie on it.
    const look = mainOf(foliage.tree(world, i, tx, ty, kind, stage || world.treeStage[i]));
    const variant = variantAt(tx, ty);
    const petals = BLOSSOM[kind * TREE_VARIANTS + variant];
    if (look >= CROWN.dusted) fx.burst('snow', x, y, z, amount, dx, dy);
    else if (look === CROWN.bare) fx.burst('chips', x, y, z, amount * 0.6, dx, dy, 2);
    else if (look === CROWN.autumn || look === CROWN.turning) fx.burst('litter', x, y, z, amount, dx, dy, RED[kind][variant]);
    else if (look === CROWN.spring && petals >= 0) fx.burst('blossoms', x, y, z, amount, dx, dy, petals);
    else fx.burst('leaves', x, y, z, amount, dx, dy);
  }
}
