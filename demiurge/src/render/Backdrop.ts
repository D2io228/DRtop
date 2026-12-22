import { INK, VOID } from '../engine/config';
import type { Gesture } from '../engine/Gesture';
import { Noise } from '../engine/Noise';
import type { Rng } from '../engine/Rng';
import { BAYER_4 } from './dither';
import { hexToPixel, ramp } from './Palette';
import type { FrameView, RenderLayer } from './Renderer';

const SIZE = VOID.textureSize;
const MASK = SIZE - 1;
const ROW_SHIFT = Math.log2(SIZE);

/** The field is 0..511 plus light; one shade covers 64 values and Bayer adds 0..60 of them. */
const SHADE_SHIFT = 6;
const BAYER_SHIFT = 2;
/** Everything below this is plain ink; sets how much of the void is empty. */
const FIELD_FLOOR = 150;

const TWINKLE_STEPS = 3;

/** Rotation of layer B in 8-bit fixed point: cos 45° at 0.78 scale. */
const TURN = 141;

/** Ink to misty violet-blue, dark → light. */
function voidShades(): Uint32Array {
  const mist = ramp('voidMist').pixels;
  const deep = ramp('deepOcean').pixels;
  return Uint32Array.of(hexToPixel(INK), mist[0], mist[1], mist[2], deep[2], deep[3], deep[4]);
}

/**
 * The void around the world. Two drifting noise layers, one bent by the other, are quantized to
 * a few shades with ordered dithering at a coarse pixel size. Light falls from the north-west,
 * and a faint glow follows the pointer: the player's presence before there is anything to touch.
 */
export class Backdrop implements RenderLayer {
  readonly id = 'backdrop';

  private readonly texture = new Uint8Array(SIZE * SIZE);
  private readonly shades = voidShades();
  private readonly starColors = [ramp('voidMist').pixels[4], ramp('foam').pixels[2], ramp('gold').pixels[3]];
  private readonly canvas = document.createElement('canvas');
  private readonly ctx = this.canvas.getContext('2d') as CanvasRenderingContext2D;

  private cols = 0;
  private rows = 0;
  private image = new ImageData(1, 1);
  private pixels = new Uint32Array(1);
  /** Static light per backdrop pixel, added to the noise field. */
  private light = new Int16Array(1);

  /** Star columns, rows, twinkle phase (0..1) and class (1 = bright). */
  private starCount = 0;
  private starX = new Uint16Array(0);
  private starY = new Uint16Array(0);
  private starPhase = new Float32Array(0);
  private starBright = new Uint8Array(0);

  /** After a resize every row is painted at once; otherwise one interleaved slice per frame. */
  private stale = true;
  private slice = 0;
  private time = 0;
  private glowX = 0;
  private glowY = 0;
  private glow = 0;

  constructor(
    private readonly fx: Rng,
    private readonly pointer: Gesture,
  ) {}

  begin(): void {
    this.weaveTexture(new Noise(this.fx));
    this.cols = 0;
  }

  draw(ctx: CanvasRenderingContext2D, view: FrameView): void {
    // Nothing of the void shows: save the work.
    if (view.x1 > 0 && view.ox <= 0 && view.oy <= 0 && view.ox + view.x1 * view.ppt >= view.width && view.oy + view.y1 * view.ppt >= view.height) return;
    const cell = Math.max(1, Math.round(VOID.cellPx * view.scale));
    const cols = Math.ceil(view.width / cell);
    const rows = Math.ceil(view.height / cell);
    if (cols !== this.cols || rows !== this.rows) this.resize(cols, rows);

    this.moveGlow(view, cell);
    if (!view.reduceMotion) this.time = view.time;
    if (this.stale) {
      for (let slice = 0; slice < VOID.slices; slice++) this.paint(slice);
      this.stale = false;
    } else {
      this.slice = (this.slice + 1) % VOID.slices;
      this.paint(this.slice);
    }
    this.paintStars();
    this.ctx.putImageData(this.image, 0, 0);
    ctx.drawImage(this.canvas, 0, 0, cols * cell, rows * cell);
  }

  /** Makes fBm tile by blending four shifted copies near the seams, at constant contrast. */
  private weaveTexture(noise: Noise): void {
    const { noiseScale, octaves } = VOID;
    const step = noiseScale / SIZE;
    for (let y = 0; y < SIZE; y++) {
      const v = y / SIZE;
      for (let x = 0; x < SIZE; x++) {
        const u = x / SIZE;
        const w00 = (1 - u) * (1 - v);
        const w10 = u * (1 - v);
        const w01 = (1 - u) * v;
        const w11 = u * v;
        const nx = x * step;
        const ny = y * step;
        const sum =
          w00 * noise.fbm(nx, ny, octaves) +
          w10 * noise.fbm(nx - noiseScale, ny, octaves) +
          w01 * noise.fbm(nx, ny - noiseScale, octaves) +
          w11 * noise.fbm(nx - noiseScale, ny - noiseScale, octaves);
        const norm = Math.sqrt(w00 * w00 + w10 * w10 + w01 * w01 + w11 * w11);
        this.texture[(y << ROW_SHIFT) | x] = Math.min(255, Math.max(0, 128 + (sum / norm) * 210));
      }
    }
  }

  private resize(cols: number, rows: number): void {
    this.cols = cols;
    this.rows = rows;
    this.canvas.width = cols;
    this.canvas.height = rows;
    this.image = new ImageData(cols, rows);
    this.pixels = new Uint32Array(this.image.data.buffer);
    this.light = new Int16Array(cols * rows);
    for (let y = 0; y < rows; y++) {
      const v = y / rows;
      for (let x = 0; x < cols; x++) {
        const u = x / cols;
        const dawn = Math.max(0, 1 - Math.hypot(u * 1.1, v * 1.3));
        const dusk = Math.max(0, (u + v) / 2 - 0.35);
        this.light[y * cols + x] = VOID.dawn * dawn * dawn - VOID.dusk * dusk;
      }
    }
    this.scatterStars();
    this.stale = true;
  }

  /** Jittered grid (blue-noise-like): stars never clump and never line up. */
  private scatterStars(): void {
    const spacing = VOID.starSpacing;
    const across = Math.floor(this.cols / spacing);
    const down = Math.floor(this.rows / spacing);
    const capacity = across * down;
    this.starX = new Uint16Array(capacity);
    this.starY = new Uint16Array(capacity);
    this.starPhase = new Float32Array(capacity);
    this.starBright = new Uint8Array(capacity);
    this.starCount = 0;
    for (let gy = 0; gy < down; gy++) {
      for (let gx = 0; gx < across; gx++) {
        if (!this.fx.chance(VOID.starChance)) continue;
        const i = this.starCount++;
        // One pixel of margin keeps crosses inside the image.
        this.starX[i] = gx * spacing + this.fx.int(1, spacing - 2);
        this.starY[i] = gy * spacing + this.fx.int(1, spacing - 2);
        this.starPhase[i] = this.fx.float();
        this.starBright[i] = this.fx.chance(VOID.brightStarChance) ? 1 : 0;
      }
    }
  }

  private moveGlow(view: FrameView, cell: number): void {
    const { pointer } = this;
    const targetX = (pointer.x * view.scale) / cell;
    const targetY = (pointer.y * view.scale) / cell;
    // Appear where the pointer is instead of flying in from the old place.
    if (this.glow < 0.02) {
      this.glowX = targetX;
      this.glowY = targetY;
    }
    const ease = view.reduceMotion ? 1 : 1 - Math.exp(-view.dtMs / VOID.glowEaseMs);
    this.glowX += (targetX - this.glowX) * ease;
    this.glowY += (targetY - this.glowY) * ease;
    this.glow += ((pointer.inside ? 1 : 0) - this.glow) * ease;
  }

  private paint(slice: number): void {
    const { cols, rows, texture, light, pixels, shades, time } = this;
    const ax = Math.floor(time * VOID.driftA[0]);
    const ay = Math.floor(time * VOID.driftA[1]);
    const bx = Math.floor(time * VOID.driftB[0]);
    const by = Math.floor(time * VOID.driftB[1]);
    const top = shades.length - 1;
    const radius = VOID.glowRadius;
    const strength = VOID.glowStrength * this.glow;
    for (let y = slice; y < rows; y += VOID.slices) {
      const rowA = ((y + ay) & MASK) << ROW_SHIFT;
      const bayerRow = (y & 3) << 2;
      const dy = y - this.glowY;
      const reach = strength > 1 && Math.abs(dy) < radius ? radius : 0;
      const glowFrom = this.glowX - reach;
      const glowTo = this.glowX + reach;
      let i = y * cols;
      for (let x = 0; x < cols; x++, i++) {
        const a = texture[rowA | ((x + ax) & MASK)];
        // Layer A bends the lookup into layer B: cheap domain warping. B is turned by 45° and
        // magnified, so the two never line up again and the texture's period stays invisible.
        const turnedX = ((x + y) * TURN) >> 8;
        const turnedY = ((y - x) * TURN) >> 8;
        const b =
          texture[
            (((turnedY + by + (a >> 2)) & MASK) << ROW_SHIFT) |
              ((turnedX + bx + (a >> VOID.warpShift)) & MASK)
          ];
        // Integers only: a float here makes the whole loop about 1.4 times slower.
        let field = a + b - FIELD_FLOOR + light[i];
        if (x > glowFrom && x < glowTo) {
          const dx = x - this.glowX;
          const near = 1 - (dx * dx + dy * dy) / (radius * radius);
          if (near > 0) field += (strength * near * near) | 0;
        }
        const shade = (field + (BAYER_4[bayerRow | (x & 3)] << BAYER_SHIFT)) >> SHADE_SHIFT;
        pixels[i] = shades[shade < 0 ? 0 : shade > top ? top : shade];
      }
    }
  }

  private paintStars(): void {
    const { cols, pixels, starColors, time } = this;
    for (let i = 0; i < this.starCount; i++) {
      const phase = this.starPhase[i];
      const wave = 0.5 + 0.5 * Math.sin(time * (0.5 + phase) + phase * 40);
      const at = this.starY[i] * cols + this.starX[i];
      const bright = this.starBright[i] === 1;
      const step = Math.min(TWINKLE_STEPS - 1, Math.floor(wave * TWINKLE_STEPS));
      pixels[at] = bright ? starColors[2] : starColors[step > 0 ? 1 : 0];
      if (!bright || step === 0) continue;
      const arm = starColors[step - 1];
      pixels[at - 1] = arm;
      pixels[at + 1] = arm;
      pixels[at - cols] = arm;
      pixels[at + cols] = arm;
    }
  }
}
