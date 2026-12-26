import { BIOME, CREATOR } from '../engine/config';
import { hash01 } from '../engine/Rng';
import type { World } from '../world/World';
import { CODE_MASK, SUMMER } from './Codes';
import { farCode } from './FarTerrain';
import { ramp } from './Palette';

const GLINT = ramp('foam').hex[2];

/** A small world as one picture, one pixel per tile, in the light of midsummer. */
export function paintWorld(world: World, canvas: HTMLCanvasElement): void {
  canvas.width = world.w;
  canvas.height = world.h;
  const image = new ImageData(world.w, world.h);
  const pixels = new Uint32Array(image.data.buffer);
  for (let y = 0; y < world.h; y++) for (let x = 0; x < world.w; x++) pixels[y * world.w + x] = SUMMER[farCode(world, x, y) & CODE_MASK];
  canvas.getContext('2d')?.putImageData(image, 0, 0);
}

/** The live picture in the World Creator: crossfades between worlds and glitters on open water. */
export class WorldPreview {
  /** Finished picture of the latest world, without glints. */
  readonly picture = document.createElement('canvas');
  private readonly former = document.createElement('canvas');
  private world: World | null = null;
  private target: CanvasRenderingContext2D | null = null;
  private fade = 1;

  get ready(): boolean {
    return this.world !== null;
  }

  /** 0 → 1 while the newest picture replaces the one before. */
  get progress(): number {
    return this.fade;
  }

  get previous(): HTMLCanvasElement {
    return this.former;
  }

  attach(canvas: HTMLCanvasElement | null): void {
    this.target = canvas?.getContext('2d') ?? null;
  }

  show(world: World): void {
    if (this.world) {
      this.former.width = this.picture.width;
      this.former.height = this.picture.height;
      this.former.getContext('2d')?.drawImage(this.picture, 0, 0);
    }
    this.fade = this.world ? 0 : 1;
    this.world = world;
    paintWorld(world, this.picture);
  }

  draw(time: number, dtMs: number): void {
    const { world, target: ctx } = this;
    if (!world) return;
    this.fade = Math.min(1, this.fade + dtMs / CREATOR.fadeMs);
    if (!ctx) return;
    if (ctx.canvas.width !== world.w) ctx.canvas.width = ctx.canvas.height = world.w;
    ctx.globalAlpha = 1;
    if (this.fade < 1) ctx.drawImage(this.former, 0, 0, world.w, world.h);
    ctx.globalAlpha = this.fade;
    ctx.drawImage(this.picture, 0, 0);
    ctx.fillStyle = GLINT;
    for (let k = 0; k < CREATOR.glints; k++) {
      const age = time / CREATOR.glintLife + hash01(k, 0, 211);
      const round = Math.floor(age);
      const x = Math.floor(hash01(k, round, 223) * world.w);
      const y = Math.floor(hash01(k, round, 227) * world.h);
      const biome = world.biome[y * world.w + x];
      if (biome !== BIOME.deepOcean && biome !== BIOME.ocean) continue;
      ctx.globalAlpha = Math.round(Math.sin((age - round) * Math.PI) * 3) / 4;
      ctx.fillRect(x, y, 1 + (k & 1), 1);
    }
    ctx.globalAlpha = 1;
  }
}
