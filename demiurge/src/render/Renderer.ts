import { MAX_CANVAS_PIXELS } from '../engine/config';
import { Fault, type FaultReporter } from '../engine/Fault';
import type { Sim } from '../engine/Sim';
import type { Camera } from './Camera';

/** Everything a layer needs to draw. One object is reused for all frames. */
export interface FrameView {
  /** Canvas size in device pixels. */
  width: number;
  height: number;
  /** Device pixels per CSS pixel. */
  scale: number;
  /** Seconds of real time since the renderer started; drives ambient animation. */
  time: number;
  dtMs: number;
  /** Interpolation between the previous and the current tick. */
  alpha: number;
  reduceMotion: boolean;
  /** CSS pixels per tile, and device pixels per tile (including an impact's punch). */
  zoom: number;
  ppt: number;
  /** Device pixel of the world's origin; always whole, so nothing jitters. */
  ox: number;
  oy: number;
  /** Visible tiles, max exclusive, clamped to the world. */
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface RenderLayer {
  readonly id: string;
  /** A new world begins: drop everything derived from the old one. */
  begin?(sim: Sim | null): void;
  draw(ctx: CanvasRenderingContext2D, view: FrameView): void;
}

interface Entry {
  readonly layer: RenderLayer;
  readonly fault: Fault;
}

/** Owns the canvas and draws the layers in order, each inside its own fault boundary. */
export class Renderer {
  reduceMotion = false;

  private readonly ctx: CanvasRenderingContext2D;
  private readonly entries: Entry[] = [];
  private readonly view: FrameView = {
    width: 0,
    height: 0,
    scale: 1,
    time: 0,
    dtMs: 0,
    alpha: 0,
    reduceMotion: false,
    zoom: 1,
    ppt: 1,
    ox: 0,
    oy: 0,
    x0: 0,
    y0: 0,
    x1: 0,
    y1: 0,
  };
  private sim: Sim | null = null;
  private resizePending = true;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly report: FaultReporter,
  ) {
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('Canvas 2D is not available');
    this.ctx = ctx;
  }

  /** Layers are drawn in the order they are added. */
  add(layer: RenderLayer): void {
    this.entries.push({ layer, fault: new Fault(layer.id, 'layer') });
  }

  observe(signal: AbortSignal): void {
    const markStale = (): void => {
      this.resizePending = true;
    };
    const observer = new ResizeObserver(markStale);
    observer.observe(this.canvas);
    signal.addEventListener('abort', () => observer.disconnect());
    // Browser zoom and moving to another display change the pixel ratio, not always the size.
    window.addEventListener('resize', markStale, { signal });
  }

  begin(sim: Sim | null): void {
    this.sim = sim;
    for (const { layer, fault } of this.entries) {
      fault.reset();
      layer.begin?.(sim);
    }
  }

  /** Call before anything reads the view size in a frame. */
  prepare(camera: Camera): void {
    // Resizing clears the canvas, so it happens right before drawing and never flickers.
    if (this.resizePending) this.resize();
    const { view } = this;
    camera.resize(view.width / view.scale, view.height / view.scale, view.scale);
  }

  resume(id: string): void {
    for (const { layer, fault } of this.entries) if (layer.id === id) fault.reset();
  }

  faults(): Fault[] {
    return this.entries.map((entry) => entry.fault);
  }

  /** `shakeX`, `shakeY` in CSS pixels. */
  draw(alpha: number, dtMs: number, camera: Camera, shakeX = 0, shakeY = 0): void {
    const { ctx, view, entries } = this;
    if (view.width === 0 || view.height === 0) return;
    view.alpha = alpha;
    view.dtMs = dtMs;
    view.time += dtMs / 1000;
    view.reduceMotion = this.reduceMotion;
    this.aim(camera, shakeX, shakeY);
    for (let i = 0; i < entries.length; i++) {
      const { layer, fault } = entries[i];
      if (fault.suspended) continue;
      const start = performance.now();
      try {
        layer.draw(ctx, view);
        fault.succeed(performance.now() - start);
      } catch (error) {
        // The layer may have left a transform, clip or blend mode behind.
        ctx.reset();
        ctx.imageSmoothingEnabled = false;
        fault.fail();
        this.report(fault, error);
      }
    }
  }

  private aim(camera: Camera, shakeX: number, shakeY: number): void {
    const { view, sim } = this;
    view.zoom = camera.zoom * (1 + camera.punch);
    view.ppt = view.zoom * view.scale;
    view.ox = Math.round(view.width / 2 - camera.x * view.ppt + shakeX * view.scale);
    view.oy = Math.round(view.height / 2 - camera.y * view.ppt + shakeY * view.scale);
    const w = sim?.world.w ?? 0;
    const h = sim?.world.h ?? 0;
    view.x0 = Math.max(0, Math.floor(-view.ox / view.ppt));
    view.y0 = Math.max(0, Math.floor(-view.oy / view.ppt));
    view.x1 = Math.min(w, Math.ceil((view.width - view.ox) / view.ppt));
    view.y1 = Math.min(h, Math.ceil((view.height - view.oy) / view.ppt));
  }

  private resize(): void {
    this.resizePending = false;
    const { canvas, ctx, view } = this;
    const cssWidth = canvas.clientWidth;
    const cssHeight = canvas.clientHeight;
    const density = window.devicePixelRatio || 1;
    const area = cssWidth * cssHeight * density * density;
    view.scale = area > MAX_CANVAS_PIXELS ? density * Math.sqrt(MAX_CANVAS_PIXELS / area) : density;
    view.width = Math.round(cssWidth * view.scale);
    view.height = Math.round(cssHeight * view.scale);
    if (canvas.width !== view.width || canvas.height !== view.height) {
      canvas.width = view.width;
      canvas.height = view.height;
    }
    // Resizing a canvas silently turns smoothing back on.
    ctx.imageSmoothingEnabled = false;
  }
}
