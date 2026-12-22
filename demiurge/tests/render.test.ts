import { describe, expect, it } from 'vitest';
import { CAMERA, CHUNK, NP_NEAR } from '../src/engine/config';
import { Gesture } from '../src/engine/Gesture';
import { parseSeed } from '../src/engine/Seed';
import { defaultParams } from '../src/engine/WorldFlow';
import { Camera } from '../src/render/Camera';
import { ChunkBaker } from '../src/render/ChunkBaker';
import { buildMasks, MASK_VARIANTS } from '../src/render/GroundTextures';
import { WorldGen } from '../src/world/WorldGen';

const NONE: ReadonlySet<string> = new Set();

function camera(): Camera {
  const c = new Camera();
  c.resize(1280, 720, 1);
  c.enter(512, 512);
  return c;
}

/** Runs frames without input. */
function rest(c: Camera, ms: number): void {
  const g = new Gesture();
  for (let t = 0; t < ms; t += 16) c.update(16, g, NONE);
}

describe('Camera', () => {
  it('keeps the point under the cursor while zooming', () => {
    const c = camera();
    c.flyTo(200, 220, 10, 0);
    const x = c.worldX(900);
    const y = c.worldY(200);
    const g = new Gesture();
    g.move(1, 900, 200, 0);
    g.scroll(-300, 0);
    c.update(16, g, NONE);
    g.consume();
    for (let k = 0; k < 6; k++) {
      c.update(16, g, NONE);
      expect(c.worldX(900)).toBeCloseTo(x, 6);
      expect(c.worldY(200)).toBeCloseTo(y, 6);
    }
    expect(c.zoom).toBeGreaterThan(12);
  });

  it('settles on whole native pixels, only when that is close', () => {
    const c = camera();
    c.flyTo(256, 256, 15, 0);
    c.zoomBy(1.01, 640, 360);
    rest(c, 1200);
    expect(c.zoom).toBe(16);
    c.flyTo(256, 256, 11.8, 0);
    c.zoomBy(1.001, 640, 360);
    rest(c, 1200);
    expect(c.zoom % 8).not.toBe(0);
  });

  it('springs back when the void takes too much of the view', () => {
    const c = camera();
    c.flyTo(0, 256, 10, 0);
    rest(c, 1500);
    expect(c.x).toBeCloseTo(((0.5 - CAMERA.overshoot) * 1280) / 10, 1);
  });

  it('glides on after a drag and stops', () => {
    const c = camera();
    c.flyTo(256, 256, 10, 0);
    const g = new Gesture();
    g.down(1, 600, 300, 2);
    for (let k = 1; k <= 10; k++) {
      g.move(1, 600 - k * 20, 300, 2);
      c.update(16, g, NONE);
      g.consume();
    }
    g.up(1, 0);
    const released = c.x;
    rest(c, 2000);
    const stopped = c.x;
    expect(stopped).toBeGreaterThan(released + 5);
    rest(c, 200);
    expect(c.x - stopped).toBeLessThan(0.01);
  });

  it('flies to the exact target', () => {
    const c = camera();
    c.flyTo(100, 400, 16);
    rest(c, CAMERA.flyMs + 40);
    expect([c.x, c.y, c.zoom]).toEqual([100, 400, 16]);
  });
});

describe('Chunk baking', () => {
  it('has full and empty masks for uniform corners', () => {
    const np = NP_NEAR;
    const masks = buildMasks(np);
    const cell = MASK_VARIANTS * np * np;
    expect(masks.subarray(0, cell).every((v) => v === 0)).toBe(true);
    expect(masks.subarray(15 * cell).every((v) => v === 1)).toBe(true);
  });

  it('paints every pixel, the same way every time', () => {
    const { world } = new WorldGen({ ...defaultParams(parseSeed('coast')!), size: 256 }).finish();
    const cx = Math.floor(world.beautyX / CHUNK);
    const cy = Math.floor(world.beautyY / CHUNK);
    const one = new ChunkBaker(NP_NEAR);
    const two = new ChunkBaker(NP_NEAR);
    for (const _ of one.bake(world, cx, cy));
    // Another chunk in between must not leave traces.
    for (const _ of two.bake(world, cx + 1, cy));
    for (const _ of two.bake(world, cx, cy));
    expect(one.pixels.every((p) => p >>> 24 === 255)).toBe(true);
    expect(one.pixels).toEqual(two.pixels);
  });
});
