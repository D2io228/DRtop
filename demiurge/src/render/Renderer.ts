import { MAX_CANVAS_PIXELS } from '../engine/config';
import { Fault, type FaultReporter } from '../engine/Fault';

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
}

export interface RenderLayer {
  readonly id: string;
  /** A new world begins: drop everything derived from the old one. */
  begin?(): void;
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
  };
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

  begin(): void {
    for (const { layer, fault } of this.entries) {
      fault.reset();
      layer.begin?.();
    }
  }

  resume(id: string): void {
    for (const { layer, fault } of this.entries) if (layer.id === id) fault.reset();
  }

  faults(): Fault[] {
    return this.entries.map((entry) => entry.fault);
  }

  draw(alpha: number, dtMs: number): void {
    const { ctx, view, entries } = this;
    // Resizing clears the canvas, so it happens right before drawing and never flickers.
    if (this.resizePending) this.resize();
    if (view.width === 0 || view.height === 0) return;
    view.alpha = alpha;
    view.dtMs = dtMs;
    view.time += dtMs / 1000;
    view.reduceMotion = this.reduceMotion;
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
