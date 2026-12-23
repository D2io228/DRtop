import type { FrameView } from './Renderer';

/**
 * A drawing that is costly to make and rarely changes, kept as a picture a little larger than the
 * view: while the zoom rests, panning only moves the picture. During a zoom it is drawn directly.
 */
export class Snapshot {
  private readonly canvas = document.createElement('canvas');
  private readonly own = this.canvas.getContext('2d') as CanvasRenderingContext2D;
  /** The view of the picture, once it has one. */
  private shot: FrameView | null = null;
  private width = 0;
  private height = 0;
  private key = -1;
  private lastPpt = 0;

  constructor(
    /** CSS pixels the picture is larger on every side. */
    private readonly margin: number,
    private readonly paint: (ctx: CanvasRenderingContext2D, view: FrameView) => void,
  ) {}

  /** `key` changes whenever the drawing itself does. */
  draw(ctx: CanvasRenderingContext2D, view: FrameView, w: number, h: number, key: number): void {
    const pad = Math.round(this.margin * view.scale);
    const rests = view.ppt === this.lastPpt;
    this.lastPpt = view.ppt;
    if (!this.fits(view, pad, key)) {
      if (!rests) {
        this.paint(ctx, view);
        return;
      }
      this.take(view, w, h, pad, key);
    }
    const { shot } = this;
    if (shot) ctx.drawImage(this.canvas, view.ox - shot.ox, view.oy - shot.oy);
  }

  private fits(view: FrameView, pad: number, key: number): boolean {
    const { shot } = this;
    if (!shot || key !== this.key || view.ppt !== shot.ppt || view.width !== this.width || view.height !== this.height) return false;
    return Math.abs(view.ox + pad - shot.ox) <= pad && Math.abs(view.oy + pad - shot.oy) <= pad;
  }

  private take(view: FrameView, w: number, h: number, pad: number, key: number): void {
    const { canvas, own } = this;
    const width = view.width + pad * 2;
    const height = view.height + pad * 2;
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
      own.imageSmoothingEnabled = false;
    } else {
      own.clearRect(0, 0, width, height);
    }
    const ox = view.ox + pad;
    const oy = view.oy + pad;
    this.shot = {
      ...view, width, height, ox, oy,
      x0: Math.max(0, Math.floor(-ox / view.ppt)),
      y0: Math.max(0, Math.floor(-oy / view.ppt)),
      x1: Math.min(w, Math.ceil((width - ox) / view.ppt)),
      y1: Math.min(h, Math.ceil((height - oy) / view.ppt)),
    };
    this.width = view.width;
    this.height = view.height;
    this.key = key;
    this.paint(own, this.shot);
  }
}
