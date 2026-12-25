import { CITY_NAMES, HIGHLIGHT, INK, RANKS, UNREST } from '../engine/config';
import type { City } from '../civ/City';
import type { Sim } from '../engine/Sim';
import { kingdomRamp, ramp, type Ramp } from './Palette';
import { fontReady, writeText } from './PixelText';
import type { FrameView, RenderLayer } from './Renderer';

interface Plate {
  picture: HTMLCanvasElement;
  key: string;
  /** 0..1: names that have no room fade away. */
  shown: number;
  room: boolean;
  /** Where it lies on the canvas in this frame. */
  x: number;
  y: number;
}
const FADE_MS = 160;
/** A crown for the seat of a kingdom, in units of a sixth of the letter size. */
const CROWN = ['#..#..#', '##.#.##', '#######', '#######'];
/** Crossed swords over a city that is under attack. */
const SWORDS = ['#.....#', '##...##', '.##.##.', '..###..', '#.###.#', '.##.##.', '##...##'];

/** The banner of an enemy over a city that they hold. */
const PENNANT = ['#......', '####...', '#######', '####...', '#......', '#......'];

/** Raised fists over a city that has had enough of its crown. */
const FIST = ['.#.#.#.', '######.', '#######', '#######', '.#####.', '..###..', '..###..'];

/** Names of the settlements over their plazas. The larger ones come first; who has no room waits. */
export class CityNames implements RenderLayer {
  readonly id = 'cityNames';
  private sim: Sim | null = null;
  private readonly plates = new Map<number, Plate>();
  private order: City[] = [];
  private font = false;

  begin(sim: Sim | null): void {
    this.sim = sim;
    this.plates.clear();
    this.order = [];
  }

  draw(ctx: CanvasRenderingContext2D, view: FrameView): void {
    const { sim, plates } = this;
    if (!sim) return;
    if (!this.font && fontReady()) {
      this.font = true;
      plates.clear();
    }
    this.sort(sim);
    const strength = view.zoom <= CITY_NAMES.fadeFrom ? 1
      : 1 - (1 - CITY_NAMES.faint) * Math.min(1, (view.zoom - CITY_NAMES.fadeFrom) / (CITY_NAMES.fadeTo - CITY_NAMES.fadeFrom));
    const step = view.reduceMotion ? 1 : view.dtMs / FADE_MS;
    for (let n = 0; n < this.order.length; n++) {
      const c = this.order[n];
      const plate = this.plate(sim, c, view);
      plate.x = Math.round(view.ox + c.x * view.ppt - plate.picture.width / 2);
      plate.y = Math.round(view.oy + c.y * view.ppt - Math.max(CITY_NAMES.above * view.ppt, 9 * view.scale) - plate.picture.height);
      plate.room = view.zoom >= CITY_NAMES.leastZoom[c.rank] && this.fits(n, plate, view);
      plate.shown = plate.room ? Math.min(1, plate.shown + step) : Math.max(0, plate.shown - step);
      if (plate.shown === 0 || plate.x > view.width || plate.y > view.height || plate.x + plate.picture.width < 0 || plate.y + plate.picture.height < 0) continue;
      ctx.globalAlpha = plate.shown * strength;
      ctx.drawImage(plate.picture, plate.x, plate.y);
    }
    ctx.globalAlpha = 1;
  }

  /** Capitals first, then by size: the same names win at every place on the map. */
  private sort(sim: Sim): void {
    const { list } = sim.cities;
    if (this.order.length !== list.length || this.order.some((c) => sim.cities.get(c.id) !== c)) {
      this.order = [...list];
      for (const id of this.plates.keys()) if (!sim.cities.get(id)) this.plates.delete(id);
    }
    const weight = (c: City): number => c.rank * 1000 + c.members.length + (sim.kingdoms.isCapital(c) ? 500 : 0);
    // Insertion sort: from one frame to the next hardly anything changes.
    const { order } = this;
    for (let n = 1; n < order.length; n++) {
      const c = order[n];
      const w = weight(c);
      let k = n;
      for (; k > 0 && weight(order[k - 1]) + 4 < w; k--) order[k] = order[k - 1];
      order[k] = c;
    }
  }

  private fits(n: number, plate: Plate, view: FrameView): boolean {
    const apart = CITY_NAMES.apart * view.scale;
    for (let k = 0; k < n; k++) {
      const other = this.plates.get(this.order[k].id);
      if (!other?.room) continue;
      if (plate.x < other.x + other.picture.width + apart && other.x < plate.x + plate.picture.width + apart
        && plate.y < other.y + other.picture.height && other.y < plate.y + plate.picture.height) return false;
    }
    return true;
  }

  private plate(sim: Sim, c: City, view: FrameView): Plate {
    const capital = sim.kingdoms.isCapital(c) && c.rank > 0;
    const old = this.plates.get(c.id);
    const fight = sim.raids.under(c.id) !== null || (sim.sieges.of(c.id)?.begun ?? 0) > 0;
    const holder = c.held === 0 ? 0 : sim.kingdoms.get(c.held)?.color ?? 0;
    const angry = c.loyalty < UNREST.murmur && c.rank > 0;
    const key = `${c.name} ${c.rank} ${c.color} ${capital} ${fight} ${holder} ${angry} ${view.scale}`;
    if (old?.key === key) return old;
    const plate: Plate = { picture: picture(c, fight ? SWORDS : holder ? PENNANT : angry ? FIST : capital ? CROWN : null, fight ? ramp('danger') : holder ? kingdomRamp(holder - 1) : ramp(angry ? 'ember' : 'gold'), view.scale), key, shown: old?.shown ?? 0, room: false, x: 0, y: 0 };
    this.plates.set(c.id, plate);
    return plate;
  }
}

function picture(c: City, sign: readonly string[] | null, color: Ramp, scale: number): HTMLCanvasElement {
  const size = Math.round(CITY_NAMES.size[Math.min(c.rank, RANKS.length - 1)] * scale);
  const words = writeText(c.name, size, c.color === 0 ? HIGHLIGHT : kingdomRamp(c.color - 1).hex[4], scale);
  if (!sign) return words;
  const dot = Math.max(1, Math.round(size / 8));
  const wide = sign[0].length * dot;
  const canvas = document.createElement('canvas');
  canvas.width = words.width;
  canvas.height = words.height + sign.length * dot + dot;
  const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
  const left = Math.round((canvas.width - wide) / 2);
  for (let pass = 0; pass < 2; pass++) {
    ctx.fillStyle = pass === 0 ? INK : color.hex[3];
    for (let y = 0; y < sign.length; y++) {
      for (let x = 0; x < sign[y].length; x++) {
        if (sign[y][x] !== '#') continue;
        if (pass === 0) ctx.fillRect(left + (x - 1) * dot, y * dot, dot * 3, dot * 3);
        else ctx.fillRect(left + x * dot, (y + 1) * dot, dot, dot);
      }
    }
  }
  ctx.drawImage(words, 0, canvas.height - words.height);
  return canvas;
}
