import { CAMERA, WHEEL_LINE_PX, WHEEL_PAGE_PX } from './config';

const MAX_TOUCHES = 2;
const PINCH_RATE = CAMERA.pinchRate;

/**
 * Pointer state in CSS pixels relative to the canvas. Motion is accumulated until the frame
 * consumes it, so nothing is lost when several events arrive between two frames.
 */
export class Gesture {
  x = 0;
  y = 0;
  inside = false;
  /** Bit mask of pressed buttons, as in PointerEvent.buttons. */
  buttons = 0;
  /** Movement while a button or finger is down. */
  dragX = 0;
  dragY = 0;
  /** Wheel travel in pixels; positive scrolls down. */
  wheel = 0;
  /** Two-finger scale factor since the last frame; 1 = unchanged. */
  pinch = 1;
  touches = 0;
  /** Buttons that went down or up since the last frame; a quick click sets both. */
  pressed = 0;
  released = 0;
  /** Where the last press began, how far it has strayed from there, and for how long it lasts. */
  pressX = 0;
  pressY = 0;
  travel = 0;
  heldMs = 0;
  /** A finger instead of a mouse or pen. */
  touch = false;
  /** A second finger has joined this touch: it moves the map and nothing else. */
  shared = false;

  private readonly ids = new Int32Array(MAX_TOUCHES);
  private readonly tx = new Float32Array(MAX_TOUCHES);
  private readonly ty = new Float32Array(MAX_TOUCHES);

  /** Call at the end of a frame. */
  consume(dtMs = 0): void {
    this.heldMs += dtMs;
    this.pressed = this.released = 0;
    this.dragX = 0;
    this.dragY = 0;
    this.wheel = 0;
    this.pinch = 1;
  }

  down(id: number, x: number, y: number, buttons: number, touch = false): void {
    if (this.touches === 0) this.shared = false;
    this.touch = touch;
    if (this.touches < MAX_TOUCHES && this.slot(id) < 0) {
      this.ids[this.touches] = id;
      this.tx[this.touches] = x;
      this.ty[this.touches] = y;
      this.touches++;
    }
    if (this.touches > 1) this.shared = true;
    this.moveCenter();
    if (this.touches <= 1) this.place(x, y);
    this.press(buttons);
  }

  move(id: number, x: number, y: number, buttons: number): void {
    const slot = this.slot(id);
    if (slot < 0) {
      // Hovering mouse, or a third finger, which is ignored.
      if (this.touches === 0) this.place(x, y);
      return;
    }
    const beforeX = this.x;
    const beforeY = this.y;
    const beforeSpan = this.span();
    this.tx[slot] = x;
    this.ty[slot] = y;
    this.moveCenter();
    this.dragX += this.x - beforeX;
    this.dragY += this.y - beforeY;
    const span = this.span();
    if (beforeSpan > 0 && span > 0) this.pinch *= span / beforeSpan;
    this.travel = Math.max(this.travel, Math.hypot(this.x - this.pressX, this.y - this.pressY));
    this.press(buttons);
  }

  up(id: number, buttons: number): void {
    this.press(buttons);
    const slot = this.slot(id);
    if (slot < 0) return;
    this.touches--;
    if (slot === 0) {
      this.ids[0] = this.ids[1];
      this.tx[0] = this.tx[1];
      this.ty[0] = this.ty[1];
    }
    // Continue from the remaining finger without counting the jump as a drag.
    this.moveCenter();
  }

  /** Trackpad pinches arrive as ctrl + wheel. */
  scroll(delta: number, mode: number, pinching = false): void {
    if (pinching) {
      this.pinch *= Math.exp(-delta * PINCH_RATE);
      return;
    }
    const unit = mode === 1 ? WHEEL_LINE_PX : mode === 2 ? WHEEL_PAGE_PX : 1;
    this.wheel += delta * unit;
  }

  reset(): void {
    this.touches = 0;
    this.press(0);
    this.inside = false;
    this.dragX = this.dragY = this.wheel = 0;
    this.pinch = 1;
  }

  /** Further mouse buttons arrive as moves, so changes are read from the mask itself. */
  private press(buttons: number): void {
    const down = buttons & ~this.buttons;
    this.released |= this.buttons & ~buttons;
    this.buttons = buttons;
    if (down === 0) return;
    this.pressed |= down;
    this.pressX = this.x;
    this.pressY = this.y;
    this.travel = this.heldMs = 0;
  }

  private slot(id: number): number {
    for (let i = 0; i < this.touches; i++) if (this.ids[i] === id) return i;
    return -1;
  }

  private span(): number {
    return this.touches < 2 ? 0 : Math.hypot(this.tx[1] - this.tx[0], this.ty[1] - this.ty[0]);
  }

  private moveCenter(): void {
    if (this.touches === 1) this.place(this.tx[0], this.ty[0]);
    if (this.touches === 2) {
      this.place((this.tx[0] + this.tx[1]) / 2, (this.ty[0] + this.ty[1]) / 2);
    }
  }

  private place(x: number, y: number): void {
    this.x = x;
    this.y = y;
  }
}
