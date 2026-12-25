import { CAMERA } from '../engine/config';
import type { Gesture } from '../engine/Gesture';

const clamp = (v: number, low: number, high: number): number => Math.min(high, Math.max(low, v));
const easeInOut = (t: number): number => (t < 0.5 ? 4 * t * t * t : 1 - (2 - 2 * t) ** 3 / 2);
/** Share of the remaining distance covered in dt with time constant tau. */
const approach = (dtMs: number, tauMs: number): number => 1 - Math.exp(-dtMs / tauMs);

const PAN_KEYS = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight'];

interface Flight {
  fromX: number;
  fromY: number;
  fromZoom: number;
  toX: number;
  toY: number;
  toZoom: number;
  /** Extra zoom-out in the middle, as a power of e. */
  dip: number;
  elapsed: number;
  duration: number;
}

/** Where a followed thing is right now; returns false when it is gone. */
export type FollowTarget = (out: { x: number; y: number }) => boolean;

/** View onto the world. Positions in tiles, zoom in CSS pixels per tile. */
export class Camera {
  x = 0;
  y = 0;
  zoom = 4;
  reduceMotion = false;
  pixelPerfect = true;
  /** PointerEvent.buttons bits that drag the map. */
  panButtons = 7;
  /** Visual kick of an impact: multiplies the zoom while it eases back. */
  punch = 0;
  /** Size of the view in CSS pixels, set by `resize`. */
  width = 1;
  height = 1;

  private target = 4;
  private anchorX = 0;
  private anchorY = 0;
  private sinceZoomMs = Infinity;
  private velX = 0;
  private velY = 0;
  private dragging = false;
  private keyX = 0;
  private keyY = 0;
  private flight: Flight | null = null;
  private follow: FollowTarget | null = null;
  private readonly spot = { x: 0, y: 0 };
  private density = 1;
  private worldW = 1;
  private worldH = 1;

  resize(cssWidth: number, cssHeight: number, density: number): void {
    this.width = Math.max(1, cssWidth);
    this.height = Math.max(1, cssHeight);
    this.density = density;
  }

  enter(worldW: number, worldH: number): void {
    this.worldW = worldW;
    this.worldH = worldH;
    this.follow = null;
    this.home(true);
  }

  worldX(cssX: number): number {
    return this.x + (cssX - this.width / 2) / this.zoom;
  }

  worldY(cssY: number): number {
    return this.y + (cssY - this.height / 2) / this.zoom;
  }

  screenX(worldX: number): number {
    return (worldX - this.x) * this.zoom + this.width / 2;
  }

  screenY(worldY: number): number {
    return (worldY - this.y) * this.zoom + this.height / 2;
  }

  /** Width and height of the view in tiles at a zoom level. */
  tilesWide(zoom = this.zoom): number {
    return this.width / zoom;
  }

  tilesHigh(zoom = this.zoom): number {
    return this.height / zoom;
  }

  homeZoom(): number {
    const fit = Math.min(this.width / this.worldW, this.height / this.worldH) * CAMERA.homeMargin;
    return clamp(fit, CAMERA.minZoom, CAMERA.maxZoom);
  }

  /** Frames the whole world. */
  home(jump = false): void {
    this.flyTo(this.worldW / 2, this.worldH / 2, this.homeZoom(), jump ? 0 : CAMERA.flyMs);
  }

  flyTo(x: number, y: number, zoom = this.zoom, durationMs: number = CAMERA.flyMs): void {
    this.follow = null;
    this.stopDrift();
    const toZoom = clamp(zoom, CAMERA.minZoom, CAMERA.maxZoom);
    if (durationMs <= 0 || this.reduceMotion) {
      this.flight = null;
      this.x = x;
      this.y = y;
      this.zoom = this.target = toZoom;
      return;
    }
    const screens = Math.hypot(((x - this.x) * this.zoom) / this.width, ((y - this.y) * this.zoom) / this.height);
    this.flight = {
      fromX: this.x, fromY: this.y, fromZoom: this.zoom, toX: x, toY: y, toZoom,
      dip: toZoom > this.zoom * 1.6 ? 0 : clamp(Math.log(Math.max(1, screens)), 0, 1.4),
      elapsed: 0,
      duration: durationMs,
    };
  }

  startFollow(target: FollowTarget, zoom = this.target): void {
    this.flight = null;
    this.stopDrift();
    this.follow = target;
    this.target = clamp(zoom, CAMERA.minZoom, CAMERA.maxZoom);
    this.sinceZoomMs = 0;
  }

  stopFollow(): void {
    this.follow = null;
  }

  get following(): boolean {
    return this.follow !== null;
  }

  get flying(): boolean {
    return this.flight !== null;
  }

  moveTo(x: number, y: number): void {
    this.flight = null;
    this.follow = null;
    this.stopDrift();
    this.x = x;
    this.y = y;
  }

  zoomBy(factor: number, cssX: number, cssY: number): void {
    this.flight = null;
    this.target = clamp(this.target * factor, CAMERA.minZoom, CAMERA.maxZoom);
    this.anchorX = cssX;
    this.anchorY = cssY;
    this.sinceZoomMs = 0;
  }

  update(dtMs: number, gesture: Gesture, held: ReadonlySet<string>): void {
    const dt = dtMs / 1000;
    if (dt <= 0) return;
    this.readZoom(dt, gesture, held);
    if (this.flight && this.wantsPan(gesture, held)) this.flight = null;
    if (this.flight) this.fly(dtMs);
    else {
      this.easeZoom(dtMs);
      this.pan(dt, dtMs, gesture, held);
      if (this.follow) this.chase(dtMs);
      else this.springBack(dtMs);
    }
    if (this.punch > 0.0005) this.punch *= Math.exp(-dtMs / 80);
    else this.punch = 0;
  }

  private wantsPan(gesture: Gesture, held: ReadonlySet<string>): boolean {
    if (gesture.touches >= 2) return true;
    if ((gesture.buttons & this.panButtons) !== 0) return Math.abs(gesture.dragX) + Math.abs(gesture.dragY) > 0;
    for (const key of PAN_KEYS) if (held.has(key)) return true;
    return false;
  }

  private readZoom(dt: number, gesture: Gesture, held: ReadonlySet<string>): void {
    if (gesture.wheel !== 0) {
      this.zoomBy(CAMERA.wheelStep ** (-gesture.wheel / CAMERA.notchPx), gesture.x, gesture.y);
    }
    if (gesture.pinch !== 1) this.zoomBy(gesture.pinch, gesture.x, gesture.y);
    const keys = (held.has('Equal') ? 1 : 0) - (held.has('Minus') ? 1 : 0);
    if (keys !== 0) this.zoomBy(CAMERA.keyZoomRate ** (keys * dt), this.width / 2, this.height / 2);
  }

  /** The point under the cursor stays under the cursor. */
  private easeZoom(dtMs: number): void {
    this.sinceZoomMs += dtMs;
    this.settle();
    if (this.zoom === this.target) return;
    const settling = this.sinceZoomMs > CAMERA.settleDelayMs;
    const tau = settling ? CAMERA.settleEaseMs : CAMERA.zoomEaseMs;
    const k = this.reduceMotion ? 1 : approach(dtMs, tau);
    let next = this.zoom * (this.target / this.zoom) ** k;
    if (Math.abs(next / this.target - 1) < 0.0008) next = this.target;
    const shift = 1 / this.zoom - 1 / next;
    // While following, the target stays in the middle instead.
    if (!this.follow) {
      this.x += (this.anchorX - this.width / 2) * shift;
      this.y += (this.anchorY - this.height / 2) * shift;
    }
    this.zoom = next;
  }

  /** At rest, slides to a zoom where one native pixel is a whole number of device pixels. */
  private settle(): void {
    if (!this.pixelPerfect || this.sinceZoomMs < CAMERA.settleDelayMs || this.target < 8) return;
    const crisp = (Math.max(1, Math.round((this.target * this.density) / 8)) * 8) / this.density;
    if (crisp >= CAMERA.minZoom && crisp <= CAMERA.maxZoom && Math.abs(crisp / this.target - 1) <= CAMERA.settleRange) {
      this.target = crisp;
    }
  }

  private pan(dt: number, dtMs: number, gesture: Gesture, held: ReadonlySet<string>): void {
    const right = (held.has('KeyD') || held.has('ArrowRight') ? 1 : 0) - (held.has('KeyA') || held.has('ArrowLeft') ? 1 : 0);
    const down = (held.has('KeyS') || held.has('ArrowDown') ? 1 : 0) - (held.has('KeyW') || held.has('ArrowUp') ? 1 : 0);
    const ease = approach(dtMs, CAMERA.panEaseMs / 3);
    this.keyX += (right - this.keyX) * ease;
    this.keyY += (down - this.keyY) * ease;
    if (Math.abs(this.keyX) + Math.abs(this.keyY) > 0.01) {
      const speed = (CAMERA.panSpeed * Math.max(this.width, this.height)) / this.zoom;
      this.x += this.keyX * speed * dt;
      this.y += this.keyY * speed * dt;
      if (right !== 0 || down !== 0) this.follow = null;
    }

    const dragging = gesture.touches >= 2 || (gesture.buttons & this.panButtons) !== 0;
    if (dragging) {
      if (!this.dragging) this.stopDrift();
      const dx = -gesture.dragX / this.zoom;
      const dy = -gesture.dragY / this.zoom;
      if (Math.abs(gesture.dragX) + Math.abs(gesture.dragY) > 0) this.follow = null;
      this.x += dx * this.resist(this.x, dx, this.limit(this.width, this.worldW), this.worldW);
      this.y += dy * this.resist(this.y, dy, this.limit(this.height, this.worldH), this.worldH);
      const k = approach(dtMs, CAMERA.dragMemoryMs);
      this.velX += (dx / dt - this.velX) * k;
      this.velY += (dy / dt - this.velY) * k;
    } else {
      this.x += this.velX * dt;
      this.y += this.velY * dt;
      const keep = this.reduceMotion ? 0 : Math.exp(-CAMERA.friction * dt);
      this.velX *= keep;
      this.velY *= keep;
    }
    this.dragging = dragging;
  }

  /** Smallest distance the center keeps from the edge of the world, in tiles. */
  private limit(viewPx: number, worldTiles: number): number {
    return Math.min(worldTiles / 2, ((0.5 - CAMERA.overshoot) * viewPx) / this.zoom);
  }

  /** Dragging further out gets heavier. */
  private resist(at: number, move: number, limit: number, size: number): number {
    return (at < limit && move < 0) || (at > size - limit && move > 0) ? 0.35 : 1;
  }

  private springBack(dtMs: number): void {
    if (this.dragging) return;
    const lx = this.limit(this.width, this.worldW);
    const ly = this.limit(this.height, this.worldH);
    const k = this.reduceMotion ? 1 : approach(dtMs, CAMERA.springMs);
    const goalX = clamp(this.x, lx, this.worldW - lx);
    const goalY = clamp(this.y, ly, this.worldH - ly);
    if (goalX !== this.x) {
      this.x += (goalX - this.x) * k;
      this.velX *= 1 - k;
    }
    if (goalY !== this.y) {
      this.y += (goalY - this.y) * k;
      this.velY *= 1 - k;
    }
  }

  private fly(dtMs: number): void {
    const f = this.flight;
    if (!f) return;
    f.elapsed += dtMs;
    const t = Math.min(1, f.elapsed / f.duration);
    const e = easeInOut(t);
    const zoom = f.fromZoom * (f.toZoom / f.fromZoom) ** e;
    // Zooming in: move so that the goal travels evenly across the screen.
    const deep = f.toZoom > f.fromZoom * 1.6;
    const k = deep ? (1 - f.fromZoom / zoom) / (1 - f.fromZoom / f.toZoom) : e;
    this.x = f.fromX + (f.toX - f.fromX) * k;
    this.y = f.fromY + (f.toY - f.fromY) * k;
    this.zoom = Math.max(CAMERA.minZoom, zoom * Math.exp(-f.dip * Math.sin(Math.PI * t)));
    this.target = this.zoom;
    if (t < 1) return;
    this.flight = null;
    this.zoom = this.target = f.toZoom;
    this.anchorX = this.width / 2;
    this.anchorY = this.height / 2;
    this.sinceZoomMs = 0;
  }

  /** Critically damped spring (Game Programming Gems 4, 1.10). */
  private chase(dtMs: number): void {
    if (!this.follow || !this.follow(this.spot)) {
      this.follow = null;
      return;
    }
    const dt = dtMs / 1000;
    const omega = 2 / (CAMERA.followMs / 1000);
    const x = omega * dt;
    const decay = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
    const dx = this.x - this.spot.x;
    const dy = this.y - this.spot.y;
    const tx = (this.velX + omega * dx) * dt;
    const ty = (this.velY + omega * dy) * dt;
    this.velX = (this.velX - omega * tx) * decay;
    this.velY = (this.velY - omega * ty) * decay;
    this.x = this.spot.x + (dx + tx) * decay;
    this.y = this.spot.y + (dy + ty) * decay;
  }

  private stopDrift(): void {
    this.velX = 0;
    this.velY = 0;
  }
}
