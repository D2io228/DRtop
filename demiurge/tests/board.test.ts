import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { FrameView } from '../src/render/Renderer';
import { Board, over, toRuns } from '../src/render/Board';

const RED = 0xff0000ff | 0;
const BLUE = 0xffff0000 | 0;
/** Black at half strength, as in shadows. */
const SHADE = 0x80000000 | 0;

const sprite = (w: number, pixels: number[]) => toRuns({ w, h: pixels.length / w, pixels: Uint32Array.from(pixels, (p) => p >>> 0) });
const view = { width: 8, height: 6, ppt: 8, ox: 0, oy: 0 } as FrameView;

/** What was last handed to the canvas. */
let shown: ImageData;

beforeAll(() => {
  class Picture {
    readonly data: Uint8ClampedArray;
    constructor(readonly width: number, readonly height: number) {
      this.data = new Uint8ClampedArray(width * height * 4);
    }
  }
  vi.stubGlobal('ImageData', Picture);
  vi.stubGlobal('document', {
    createElement: () => ({ width: 0, height: 0, getContext: () => ({ putImageData: (image: ImageData) => (shown = image) }) }),
  });
});

const target = { drawImage: () => undefined } as unknown as CanvasRenderingContext2D;
const pixel = (board: Board, x: number, y: number): number => {
  board.show(target, view);
  return new Int32Array(shown.data.buffer)[y * shown.width + x];
};

describe('runs of a sprite', () => {
  it('skip empty pixels and keep opaque and translucent ones apart', () => {
    const { runs } = sprite(4, [0, RED, RED, SHADE, 0, 0, 0, 0, BLUE, 0, 0, RED]);
    expect([...runs]).toEqual([0, 1, 3, 1, 0, 3, 4, 2, 2, 0, 1, 1, 2, 3, 4, 1]);
  });
});

describe('one pixel over another', () => {
  it('covers it, tints it, or lies on nothing', () => {
    expect(over(RED, 256, BLUE)).toBe(RED);
    expect(over(SHADE, 256, 0)).toBe(SHADE);
    const shaded = over(SHADE, 256, RED);
    expect(shaded >>> 24).toBe(255);
    expect(shaded & 255).toBeGreaterThan(120);
    expect(shaded & 255).toBeLessThan(135);
    expect(shaded & 0xffff00).toBe(0);
  });

  it('never leaves its channel, whatever the strength', () => {
    for (let strength = 0; strength <= 256; strength += 16) {
      const mixed = over(0xff10f020 | 0, strength, 0xfff010e0 | 0);
      expect(mixed >>> 24).toBeGreaterThanOrEqual(254);
      for (const [shift, a, b] of [[0, 0x20, 0xe0], [8, 0xf0, 0x10], [16, 0x10, 0xf0]]) {
        const c = (mixed >>> shift) & 255;
        expect(c).toBeGreaterThanOrEqual(Math.min(a, b) - 1);
        expect(c).toBeLessThanOrEqual(Math.max(a, b) + 1);
      }
    }
  });
});

describe('the board', () => {
  it('cuts sprites at its edges and forgets the last picture', () => {
    const board = new Board();
    board.open(view);
    const square = sprite(2, [RED, BLUE, BLUE, RED]);
    board.lay(square, -1, -1, 2, 1);
    expect(pixel(board, 0, 0)).toBe(RED);
    expect(pixel(board, 1, 0)).toBe(0);
    board.lay(square, 8, 6, 2, 1);
    expect(pixel(board, 8, 6)).toBe(RED);
    expect(pixel(board, 9, 6)).toBe(0);
    for (const [x, y] of [[-2, 0], [9, 0], [0, 7], [0, -2]]) board.lay(square, x, y, 2, 1);
    expect(pixel(board, 0, 1)).toBe(0);
    board.open(view);
    expect(pixel(board, 0, 0)).toBe(0);
  });

  it('leaves out the rows below the water line and weakens the rest', () => {
    const board = new Board();
    board.open(view);
    board.lay(sprite(1, [RED, RED, RED]), 3, 1, 2, 0.5);
    expect(pixel(board, 3, 1) >>> 24).toBe(127);
    expect(pixel(board, 3, 2) >>> 24).toBe(127);
    expect(pixel(board, 3, 3)).toBe(0);
  });
});
