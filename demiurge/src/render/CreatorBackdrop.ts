import { CREATOR, INK } from '../engine/config';
import type { Sim } from '../engine/Sim';
import type { FrameView, RenderLayer } from './Renderer';
import type { WorldPreview } from './WorldPreview';

/** Behind the World Creator: the world to be, enlarged, out of focus and dark. */
export class CreatorBackdrop implements RenderLayer {
  readonly id = 'creator';
  private active = true;
  private readonly soft = document.createElement('canvas');
  private readonly ctx = this.soft.getContext('2d') as CanvasRenderingContext2D;

  constructor(private readonly preview: WorldPreview) {}

  begin(sim: Sim | null): void {
    this.active = sim === null;
  }

  draw(ctx: CanvasRenderingContext2D, view: FrameView): void {
    const { preview, soft } = this;
    if (!this.active) return;
    preview.draw(view.time, view.dtMs);
    if (!preview.ready) return;
    const w = CREATOR.blurWidth;
    const h = Math.max(1, Math.round((w * view.height) / view.width));
    if (soft.width !== w || soft.height !== h) {
      soft.width = w;
      soft.height = h;
      this.ctx.imageSmoothingEnabled = true;
      this.ctx.imageSmoothingQuality = 'high';
    }
    // A wide cut through the middle of the map, drifting slowly.
    const drift = view.reduceMotion ? 0 : Math.sin(view.time * 0.05) * 0.04;
    this.place(preview.previous, w, h, preview.progress < 1 ? 1 : 0, drift);
    this.place(preview.picture, w, h, preview.progress, drift);
    // Enlarging a tiny picture with smoothing is a cheap, very soft blur.
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(soft, 0, 0, view.width, view.height);
    ctx.imageSmoothingEnabled = false;
    ctx.globalAlpha = CREATOR.veil;
    ctx.fillStyle = INK;
    ctx.fillRect(0, 0, view.width, view.height);
    ctx.globalAlpha = 1;
  }

  private place(picture: HTMLCanvasElement, w: number, h: number, alpha: number, drift: number): void {
    if (alpha <= 0 || picture.width === 0) return;
    const side = picture.width * 0.78;
    const cut = (side * h) / w;
    this.ctx.globalAlpha = alpha;
    this.ctx.drawImage(
      picture, picture.width * (0.11 + drift), (picture.height - cut) / 2, side, cut, 0, 0, w, h,
    );
  }
}
