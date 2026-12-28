import { CYCLONE_LOOK, SKY_LOOK } from '../../engine/config';
import { hash01 } from '../../engine/Rng';
import { densityOf, type Front, type FrontKind } from '../../sim/Fronts';
import { cloudInks, Tufts } from '../art/clouds';
import { newCanvas } from './pictures';
import { Whorl } from './Whorl';

const { tuft: TUFT, tuftSize: SIZE } = SKY_LOOK;
/** Room around the outermost tufts. */
const MARGIN = Math.ceil(SIZE[1] * 1.3) + 2;
const SPARE = 40;
/** Small tufts on every large one. */
const SPROUTS = 4;
/** Clouds thinner than this are not drawn. */
const THIN = 0.05;

/** The picture of one front from above, one pixel per tile. */
interface Deck {
  readonly front: Front;
  readonly ctx: CanvasRenderingContext2D;
  /** Where it is painted: large pictures are not allocated again and again. */
  tufts: Tufts;
  image: ImageData;
  /** A great storm has a painter of its own. */
  readonly whorl: Whorl | null;
  /** From the middle of the front to the corner of the picture. */
  left: number;
  top: number;
  ready: boolean;
  /** How often it has been painted. */
  painted: number;
  sinceMs: number;
}

/**
 * Paints the clouds of fronts anew all the time, a little per frame: tufts swell where showers grow
 * and shrink where they run dry. Between two paintings the picture just moves along.
 */
export class Decks {
  readonly list: Deck[] = [];
  /** The one that is being painted, its box in steps of the lattice, and the row that comes next. */
  private job: Deck | null = null;
  private inks: Uint32Array = new Uint32Array(5);
  private x0 = 0;
  private x1 = 0;
  private y0 = 0;
  private y1 = 0;
  private row = 0;

  clear(): void {
    this.list.length = 0;
    this.job = null;
  }

  update(fronts: readonly Front[], dtMs: number, deadline: number): void {
    const { list } = this;
    for (let k = list.length - 1; k >= 0; k--) if (!fronts.includes(list[k].front)) list.splice(k, 1);
    for (const front of fronts) if (!list.some((deck) => deck.front === front)) list.push({ front, ctx: newCanvas(1, 1), tufts: new Tufts(1, 1), image: new ImageData(1, 1), whorl: front.swirl ? new Whorl(front) : null, left: 0, top: 0, ready: false, painted: 0, sinceMs: Infinity });
    for (const deck of list) deck.sinceMs += dtMs;
    if (this.job && !list.includes(this.job)) this.job = null;
    do {
      this.job ??= this.next();
      if (!this.job) return;
      if (this.job.whorl) this.wind(this.job, this.job.whorl, deadline);
      else this.paint(this.job, deadline);
    } while (performance.now() < deadline);
  }

  /** The one that has waited longest. */
  private next(): Deck | null {
    let oldest: Deck | null = null;
    for (const deck of this.list) if (deck.sinceMs >= (deck.whorl ? CYCLONE_LOOK.deckMs : SKY_LOOK.deckMs) && deck.sinceMs > (oldest?.sinceMs ?? 0)) oldest = deck;
    if (!oldest || oldest.whorl) return oldest;
    this.frame(oldest);
    this.inks = inksOf(oldest.front.kind);
    return oldest;
  }

  /** The box around a bent band that lies across its way. */
  private frame(deck: Deck): void {
    const { cos, sin, length, depth, bow } = deck.front;
    let [left, right, top, bottom] = [0, 0, 0, 0];
    for (let k = -4; k <= 4; k++) {
      const aside = k / 4;
      for (const along of [depth - bow * aside * aside, -depth - bow * aside * aside]) {
        const x = along * cos - aside * length * sin;
        const y = along * sin + aside * length * cos;
        left = Math.min(left, x);
        right = Math.max(right, x);
        top = Math.min(top, y);
        bottom = Math.max(bottom, y);
      }
    }
    this.x0 = Math.floor(left / TUFT) - 1;
    this.x1 = Math.ceil(right / TUFT) + 1;
    this.y0 = Math.floor(top / TUFT) - 1;
    this.y1 = Math.ceil(bottom / TUFT) + 1;
    this.row = this.y0;
    const w = Math.ceil((this.x1 - this.x0) * TUFT) + MARGIN * 2;
    const h = Math.ceil((this.y1 - this.y0) * TUFT) + MARGIN * 2;
    if (deck.tufts.w < w || deck.tufts.h < h) {
      // A front that turns needs another shape: some room to spare saves the next allocation.
      deck.tufts = new Tufts(Math.max(deck.tufts.w, w + SPARE), Math.max(deck.tufts.h, h + SPARE));
      deck.image = new ImageData(deck.tufts.w, deck.tufts.h);
    } else deck.tufts.clear();
  }

  private wind(deck: Deck, whorl: Whorl, deadline: number): void {
    if (!whorl.paint(deadline)) return;
    const { canvas } = deck.ctx;
    if (canvas.width !== whorl.side) canvas.width = canvas.height = whorl.side;
    deck.left = deck.top = -(whorl.side - 1) / 2;
    this.show(deck, whorl.image);
  }

  private show(deck: Deck, image: ImageData): void {
    deck.ctx.putImageData(image, 0, 0);
    deck.ready = true;
    deck.painted++;
    deck.sinceMs = 0;
    this.job = null;
  }

  private paint(deck: Deck, deadline: number): void {
    const { front, tufts, image } = deck;
    const { inks, x0, x1, y0, y1 } = this;
    const salt = Math.floor(front.seed * 97);
    for (; this.row <= y1; this.row++) {
      if (performance.now() >= deadline) return;
      const gy = this.row;
      for (let gx = x0; gx <= x1; gx++) {
        const x = (gx + hash01(gx, gy, salt) - 0.5) * TUFT;
        const y = (gy + hash01(gx, gy, salt + 1) - 0.5) * TUFT;
        const density = densityOf(front, x, y);
        if (density < THIN) continue;
        const roll = hash01(gx, gy, salt + 2);
        const r = (SIZE[0] + (SIZE[1] - SIZE[0]) * Math.sqrt(density)) * (0.8 + roll * 0.45);
        const [cx, cy, lift] = [x - x0 * TUFT + MARGIN, y - y0 * TUFT + MARGIN, density * 5 + roll * 3];
        tufts.add(cx, cy, r, lift, inks);
        // Small ones swell out of the large one.
        for (let k = 0; k < SPROUTS; k++) {
          const angle = (roll + k / SPROUTS) * Math.PI * 2;
          const out = r * (0.35 + 0.45 * hash01(gx, gy, salt + 3 + k));
          tufts.add(cx + Math.cos(angle) * out, cy + Math.sin(angle) * out, r * (0.3 + 0.22 * hash01(gx, gy, salt + 9 + k)), lift + r * 0.52, inks);
        }
      }
    }
    const { canvas } = deck.ctx;
    if (canvas.width !== tufts.w || canvas.height !== tufts.h) {
      canvas.width = tufts.w;
      canvas.height = tufts.h;
    }
    new Uint32Array(image.data.buffer).set(tufts.pixels);
    deck.left = x0 * TUFT - MARGIN;
    deck.top = y0 * TUFT - MARGIN;
    this.show(deck, image);
  }
}

const inks = new Map<FrontKind, Uint32Array>();
function inksOf(kind: FrontKind): Uint32Array {
  const ready = inks.get(kind) ?? cloudInks[kind]();
  inks.set(kind, ready);
  return ready;
}
