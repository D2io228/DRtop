import { STAGE, TREE, TREES, TURNING } from '../engine/config';
import { POSE, TREE_POSES } from './art/Easel';
import { CROWN, crownFor, CROWNS, RIPE, TREE_SLOTS, TREE_VARIANTS, TreeArt } from './art/trees';
import type { SpriteAtlas } from './SpriteAtlas';

/** In which order the looks are baked in the background: the first world begins in spring, and a zoom may lead into snow. */
const ORDER = [CROWN.spring, CROWN.snowy, CROWN.dusted, CROWN.bare, CROWN.turning, CROWN.autumn];

const plantAt = (species: number, slot: number, variant: number, look: number): number => ((species * TREE_SLOTS + slot) * TREE_VARIANTS + variant) * CROWNS + look;

/** A plant that is being baked, and the sprites of its poses so far. */
interface Work {
  readonly plant: number;
  readonly poses: number;
  readonly art: TreeArt;
  readonly done: number[];
}

/**
 * Pictures of all plants in all looks of the year. Those of summer are there from the start; the others
 * are baked in small slices while nobody waits for them, and at once when one is needed sooner.
 */
export class Grove {
  /** Numbers of the sprites: for each plant in a look, one per pose. */
  private readonly ids = new Int32Array(TREES.length * TREE_SLOTS * TREE_VARIANTS * CROWNS * TREE_POSES).fill(-1);
  /** Plants in a look that are still to be baked, last one first. */
  private readonly queue: number[] = [];
  private begun: Work | null = null;
  /** Plants that are baked but not on the sheet yet, and their sprites. */
  private readonly fresh: Work[] = [];
  private waiting = 0;
  /** Time left in this frame for what is needed at once. */
  private spareMs = 0;

  constructor(private readonly atlas: SpriteAtlas) {}

  /** Bakes summer and plans the rest. The caller packs the atlas. */
  summer(): void {
    for (const look of [CROWN.summer, ...ORDER]) {
      for (let species = 1; species < TREES.length; species++) {
        for (let slot: number = STAGE.sapling; slot < TREE_SLOTS; slot++) {
          if ((slot === RIPE && species !== TREE.berry) || crownFor(species, slot, look) !== look) continue;
          for (let v = 0; v < TREE_VARIANTS; v++) {
            const plant = plantAt(species, slot, v, look);
            if (look === CROWN.summer) this.finish(this.begin(plant));
            else this.queue.push(plant);
          }
        }
      }
    }
    this.queue.reverse();
    this.show();
  }

  /** Call once per frame. True when every look is ready. */
  warm(): boolean {
    this.spareMs = TURNING.urgentMs;
    const { queue } = this;
    if (queue.length === 0) return true;
    const end = performance.now() + TURNING.warmMs;
    do {
      const plant = queue[queue.length - 1];
      // It may have been needed in the meantime.
      if (this.ids[plant * TREE_POSES] >= 0) this.begun = null;
      else if (!this.next((this.begun ??= this.begin(plant)))) continue;
      this.begun = null;
      queue.pop();
    } while (queue.length > 0 && performance.now() < end);
    // Every change of a sheet that is in use costs a copy of it: many sprites go there at once.
    if (this.waiting >= TURNING.batch || queue.length === 0) this.publish();
    return queue.length === 0;
  }

  /** The sprite of a plant. `look` from CROWN; one that a species does not have means summer. */
  tree(species: number, slot: number, variant: number, pose: number, look: number = CROWN.summer): number {
    const plant = plantAt(species, slot, variant, crownFor(species, slot, look));
    const id = this.ids[plant * TREE_POSES + pose];
    return id >= 0 ? id : this.fetch(plant, pose);
  }

  /** Not ready yet: bakes it if this frame has time for it, else summer has to do for a moment. */
  private fetch(plant: number, pose: number): number {
    const summer = plant - (plant % CROWNS);
    if (this.spareMs > 0 && this.ids[summer * TREE_POSES] >= 0) {
      const start = performance.now();
      if (!this.fresh.some((work) => work.plant === plant)) this.finish(this.begin(plant));
      this.publish();
      this.spareMs -= performance.now() - start;
      return this.ids[plant * TREE_POSES + pose];
    }
    return this.ids[summer * TREE_POSES + pose];
  }

  private finish(work: Work): void {
    while (!this.next(work));
  }

  private publish(): void {
    this.atlas.pack();
    this.show();
  }

  /** From now on these plants are drawn. */
  private show(): void {
    for (const { plant, poses, done } of this.fresh) for (let pose = 0; pose < TREE_POSES; pose++) this.ids[plant * TREE_POSES + pose] = done[pose < poses ? pose : pose < POSE.galeWest || poses === 1 ? 0 : pose - POSE.galeWest + POSE.west];
    this.fresh.length = this.waiting = 0;
  }

  private begin(plant: number): Work {
    const look = plant % CROWNS;
    const variant = Math.floor(plant / CROWNS) % TREE_VARIANTS;
    const slot = Math.floor(plant / (CROWNS * TREE_VARIANTS)) % TREE_SLOTS;
    const species = Math.floor(plant / (CROWNS * TREE_VARIANTS * TREE_SLOTS));
    // Only grown trees fall slowly enough to see it, and only living ones sway.
    const living = slot <= STAGE.old || slot === RIPE;
    const poses = slot === STAGE.mature || slot === STAGE.old ? TREE_POSES : living ? POSE.fallWest : 1;
    return { plant, poses, art: new TreeArt(species, slot, variant, 1, look), done: [] };
  }

  /** Bakes one more pose; a whole tree at once would be felt. True when all are there. */
  private next(work: Work): boolean {
    const image = work.art.pose(work.done.length);
    work.done.push(this.atlas.add(image, image.ax, image.ay));
    this.waiting++;
    if (work.done.length < work.poses) return false;
    this.fresh.push(work);
    return true;
  }
}
