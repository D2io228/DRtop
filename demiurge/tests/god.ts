import { vi } from 'vitest';
import type { Game } from '../src/engine/Game';
import { Gesture } from '../src/engine/Gesture';
import type { Sim } from '../src/engine/Sim';
import { Selection } from '../src/inspect/Selection';
import { PowerControl } from '../src/powers/PowerControl';

vi.mock('../src/render/Cursors', () => ({ cursorStyle: (id: string) => id }));

const FRAME = 16;

/** The powers with a hand made of code: 1 tile = 1 pixel, the map begins at 0, 0. */
export function god(sim: Sim) {
  const gesture = new Gesture();
  const labels: string[] = [];
  const shell = { settingsOpen: true, populationOpen: false, mapMenuOpen: false };
  const loop = { paused: false, speed: 1 };
  const camera = {
    zoom: 16,
    panButtons: 0,
    following: false,
    worldX: (x: number) => x,
    worldY: (y: number) => y,
    startFollow: () => (camera.following = true),
    stopFollow: () => (camera.following = false),
    flyTo: () => undefined,
  };
  const g = {
    sim,
    input: { gesture },
    loop,
    forward: { active: false },
    stage: { camera, mapModes: { mode: 'terrain' }, fx: { labels: { add: (text: string) => labels.push(text) } } },
    store: { patch: (_: string, change: object) => Object.assign(shell, change) },
    publishSoon: () => undefined,
    selection: null as unknown,
    cmd: { flyTo: () => undefined },
    audio: { ui: () => undefined },
  };
  const canvas = { style: { cursor: '' } };
  const selection = new Selection(g as unknown as Game);
  g.selection = selection;
  const powers = new PowerControl(g as unknown as Game, canvas as unknown as HTMLCanvasElement);
  powers.begin(sim);

  /** Frames of real time; the world itself only moves with `ticks`. */
  const frames = (n = 1, ticks = 0): void => {
    for (let k = 0; k < n; k++) {
      powers.update(FRAME);
      sim.frame(FRAME);
      gesture.consume(FRAME);
      for (let t = 0; t < ticks; t++) sim.step();
    }
  };
  gesture.inside = true;
  const hover = (x: number, y: number): void => {
    gesture.move(1, x, y, gesture.buttons);
    frames();
  };
  /** One stroke through the points, a frame each, then `hold` frames at the end. */
  const stroke = (points: Array<[number, number]>, hold = 0): void => {
    const [[x0, y0], ...rest] = points;
    gesture.move(1, x0, y0, 0);
    gesture.down(1, x0, y0, 1);
    frames();
    for (const [x, y] of rest) {
      gesture.move(1, x, y, 1);
      frames();
    }
    frames(hold);
    gesture.up(1, 0);
    frames();
  };
  const use = (id: string, size = 6, shape: 'circle' | 'square' = 'circle'): void => {
    powers.select(id);
    powers.setSize(size);
    powers.setShape(shape);
  };
  return { powers, selection, gesture, camera, canvas, loop, labels, shell, frames, hover, stroke, use };
}

/** Water, land or whatever fits, with room of `r` tiles around it. */
export function clearing({ world }: Sim, r: number, fits: (i: number) => boolean): [x: number, y: number] {
  const { w, h } = world;
  for (let y = r + 2; y < h - r - 2; y += 3) {
    for (let x = r + 2; x < w - r - 2; x += 3) {
      let ok = true;
      for (let dy = -r; dy <= r && ok; dy++) for (let dx = -r; dx <= r && ok; dx++) ok = fits((y + dy) * w + x + dx);
      if (ok) return [x, y];
    }
  }
  throw new Error('no such place');
}
