import { BASE_COLORS, HIGHLIGHT, INK, SPECIES, STAGE_KEYS, TREES, type RampId } from '../engine/config';
import { t } from '../engine/strings';
import { bakeAscii } from './ascii';
import { CURSORS } from './art/cursors';
import { FRAME } from './art/poses';
import { POSE } from './art/Easel';
import { RIPE, TREE_SLOTS, TREE_VARIANTS } from './art/trees';
import { PATCHES } from './GroundTextures';
import { ICONS } from './icons';
import { ramp } from './Palette';
import { COATS, LOOK, sprites } from './Sprites';

export const GALLERY_TABS = ['creatures', 'trees', 'small', 'icons', 'ramps'] as const;
export type GalleryTab = (typeof GALLERY_TABS)[number];
export const GALLERY_GROUNDS = ['grassland', 'beach', 'snow', 'shallow'] as const satisfies readonly RampId[];
export type GalleryGround = (typeof GALLERY_GROUNDS)[number];
export const GALLERY_SCALES = [1, 4, 8] as const;

/** One picture in the gallery; `sprite` picks the frame of its animation. */
interface Cell {
  /** Size in art pixels. */
  w: number;
  h: number;
  label: string;
  draw(ctx: CanvasRenderingContext2D, x: number, y: number, scale: number, time: number): void;
}

const PAD = 4;
const LABEL_PX = 18;

/** Shows every sprite, animation and ramp. Only the visible part is drawn, once per frame. */
export class Gallery {
  tab: GalleryTab = 'creatures';
  ground: GalleryGround = 'grassland';
  scale: number = 4;
  private canvas: HTMLCanvasElement | null = null;
  private time = 0;
  private cells: Cell[] = [];
  private shown: GalleryTab | null = null;
  private readonly tiles = new Map<GalleryGround, HTMLCanvasElement>();

  attach(canvas: HTMLCanvasElement | null): void {
    this.canvas = canvas;
  }

  draw(dtMs: number): void {
    const { canvas } = this;
    const scroller = canvas?.parentElement?.parentElement;
    const track = canvas?.parentElement;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !scroller || !track || !ctx) return;
    this.time += dtMs / 1000;
    if (this.shown !== this.tab) {
      this.shown = this.tab;
      this.cells = BUILD[this.tab]();
    }
    const density = Math.max(1, Math.round(window.devicePixelRatio || 1));
    const width = scroller.clientWidth;
    const height = scroller.clientHeight;
    if (canvas.width !== width * density || canvas.height !== height * density) {
      canvas.width = width * density;
      canvas.height = height * density;
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
    }
    ctx.setTransform(density, 0, 0, density, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = ctx.createPattern(this.tile(this.ground), 'repeat') ?? INK;
    ctx.fillRect(0, 0, width, height);
    const total = this.flow(ctx, width, height, scroller.scrollTop);
    const size = `${total}px`;
    if (track.style.height !== size) track.style.height = size;
  }

  /** Left to right, top to bottom, like text. Returns the height of everything. */
  private flow(ctx: CanvasRenderingContext2D, width: number, height: number, scroll: number): number {
    const { scale, time, cells } = this;
    ctx.font = '12px "Pixelify Sans", monospace';
    ctx.textBaseline = 'top';
    let x = PAD * 2;
    let y = PAD * 2;
    let line = 0;
    for (const cell of cells) {
      const w = Math.max(cell.w * scale, Math.ceil(ctx.measureText(cell.label).width)) + PAD * 3;
      const h = cell.h * scale + LABEL_PX + PAD * 2;
      if (x + w > width && x > PAD * 2) {
        x = PAD * 2;
        y += line;
        line = 0;
      }
      const top = y - scroll;
      if (top + h > 0 && top < height) {
        cell.draw(ctx, x, top, scale, time);
        ctx.lineWidth = 3;
        ctx.strokeStyle = INK;
        ctx.fillStyle = HIGHLIGHT;
        ctx.strokeText(cell.label, x, top + cell.h * scale + 3);
        ctx.fillText(cell.label, x, top + cell.h * scale + 3);
      }
      x += w;
      line = Math.max(line, h);
    }
    return y + line + PAD * 2;
  }

  private tile(ground: GalleryGround): HTMLCanvasElement {
    let tile = this.tiles.get(ground);
    if (tile) return tile;
    tile = document.createElement('canvas');
    tile.width = tile.height = 64;
    const image = new ImageData(64, 64);
    const pixels = new Uint32Array(image.data.buffer);
    const colors = ramp(ground).pixels;
    for (let i = 0; i < pixels.length; i++) pixels[i] = colors[PATCHES[((i >> 6) << 8) | (i & 63)] > 215 ? 3 : 2];
    tile.getContext('2d')?.putImageData(image, 0, 0);
    this.tiles.set(ground, tile);
    return tile;
  }
}

function sprite(label: string, w: number, h: number, pick: (time: number) => number): Cell {
  return {
    w, h, label,
    draw: (ctx, x, y, scale, time) => {
      ctx.save();
      ctx.translate(x, y);
      sprites().atlas.stamp(ctx, pick(time), w / 2, h - 3, scale);
      ctx.restore();
    },
  };
}

const MOTIONS = [
  ['idle', FRAME.idle, 2, 1.7], ['walk', FRAME.walk, 4, 6], ['run', FRAME.run, 4, 10], ['eat', FRAME.eat, 2, 3],
  ['sleep', FRAME.sleep, 1, 1], ['tumble', FRAME.tipped, 3, 5],
] as const;

const BUILD: Record<GalleryTab, () => Cell[]> = {
  creatures: () => {
    const store = sprites();
    const cells: Cell[] = [];
    for (let s = 0; s < SPECIES.length; s++) {
      const name = t(`species.${SPECIES[s].key}`);
      for (const [motion, from, count, rate] of MOTIONS) {
        cells.push(sprite(`${name} · ${t(`gallery.${motion}`)}`, 16, 16, (time) =>
          store.creature(s, 0, 0, from + (Math.floor(time * rate) % count), 0, LOOK.plain)));
      }
      for (let coat = 1; coat < COATS; coat++) {
        cells.push(sprite(t('gallery.coat', { n: coat + 1 }), 16, 16, (time) =>
          store.creature(s, 0, coat, FRAME.walk + (Math.floor(time * 6) % 4), 1, LOOK.plain)));
      }
      cells.push(sprite(t('gallery.young'), 16, 16, (time) => store.creature(s, 1, 0, FRAME.walk + (Math.floor(time * 7) % 4), 0, LOOK.plain)));
      cells.push(sprite(t('gallery.hit'), 16, 16, (time) => store.creature(s, 0, 0, 0, 0, time % 1 < 0.15 ? LOOK.flash : LOOK.plain)));
      cells.push(sprite(t('gallery.hover'), 16, 16, () => store.creature(s, 0, 0, 0, 0, LOOK.halo)));
    }
    return cells;
  },
  trees: () => {
    const store = sprites();
    const cells: Cell[] = [];
    for (let species = 1; species < TREES.length; species++) {
      const name = t(`tree.${TREES[species].key}`);
      for (let slot = 1; slot < TREE_SLOTS; slot++) {
        if (store.tree(species, slot, 0, 0) < 0) continue;
        const stage = slot === RIPE ? t('gallery.ripe') : t(`treeStage.${STAGE_KEYS[slot]}`);
        for (let v = 0; v < TREE_VARIANTS; v++) {
          cells.push(sprite(v === 0 ? `${name} · ${stage}` : '', 24, 26, (time) =>
            store.tree(species, slot, v, Math.sin(time * 1.6 + v) > 0.35 ? POSE.east : POSE.rest)));
        }
      }
      cells.push(sprite(t('gallery.fall'), 38, 26, (time) => {
        const step = Math.floor((time * 2) % 4);
        return step === 3 ? store.tree(species, 5, 0, 0) : store.tree(species, 2, 0, step === 0 ? 0 : POSE.fallEast + step - 1);
      }));
    }
    return cells;
  },
  small: () => {
    const store = sprites();
    const cells: Cell[] = [sprite(t('gallery.bird'), 12, 12, (time) => store.bird(Math.floor(time * 8) % 4, 0))];
    cells.push(sprite(t('gallery.perched'), 12, 12, () => store.bird(4, 0)));
    for (let k = 0; k < 3; k++) cells.push(sprite(t('gallery.butterfly'), 8, 8, (time) => store.butterfly(k, Math.floor(time * 7) % 2)));
    for (let size = 0; size < 3; size++) for (let v = 0; v < 4; v++) cells.push(sprite(v === 0 ? t('gallery.puff') : '', 26, 28, () => store.puff(size, v)));
    for (let size = 0; size < 3; size++) cells.push(sprite(t('gallery.shadow'), 18, 10, () => store.shadow(size)));
    return cells;
  },
  icons: () => {
    const cells: Cell[] = [];
    for (const [id, frame] of [...Object.entries(ICONS), ...Object.entries(CURSORS)]) {
      const { w, h, pixels } = bakeAscii(frame, 0);
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const image = new ImageData(w, h);
      new Uint32Array(image.data.buffer).set(pixels);
      canvas.getContext('2d')?.putImageData(image, 0, 0);
      cells.push({ w: 18, h: 18, label: id, draw: (ctx, x, y, scale) => ctx.drawImage(canvas, x, y, w * scale, h * scale) });
    }
    return cells;
  },
  ramps: () =>
    (Object.keys(BASE_COLORS) as RampId[]).map((id) => ({
      w: 32, h: 8, label: id,
      draw: (ctx, x, y, scale) => {
        const { hex } = ramp(id);
        for (let k = 0; k < hex.length; k++) {
          ctx.fillStyle = hex[k];
          ctx.fillRect(x + k * 6 * scale, y, 6 * scale, 8 * scale);
        }
      },
    })),
};
