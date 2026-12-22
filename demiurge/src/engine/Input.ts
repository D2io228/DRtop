import { HOTKEYS, type Hotkey, type HotkeyAction } from './config';
import { Gesture } from './Gesture';

const HOTKEY_LIST: readonly Hotkey[] = Object.values(HOTKEYS);

const TYPING_INPUTS = new Set(['text', 'search', 'number', 'email', 'url', 'tel', 'password']);

function isTyping(target: Element | null): boolean {
  if (target instanceof HTMLInputElement) return TYPING_INPUTS.has(target.type);
  if (target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement) return true;
  return target instanceof HTMLElement && target.isContentEditable;
}

/** A control focused with the keyboard keeps Space and Enter for itself. */
function activates(target: Element | null, code: string): boolean {
  return (code === 'Space' || code === 'Enter') && target instanceof HTMLButtonElement;
}

/** Keyboard, mouse, wheel and touch. Listeners live as long as the engine. */
export class Input {
  readonly gesture = new Gesture();
  /** Codes of the keys held right now. */
  readonly held = new Set<string>();

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly onHotkey: (action: HotkeyAction) => void,
  ) {}

  listen(signal: AbortSignal): void {
    const { canvas, gesture } = this;
    window.addEventListener('keydown', this.onKeyDown, { signal });
    window.addEventListener('keyup', (e) => this.held.delete(e.code), { signal });
    window.addEventListener('blur', this.release, { signal });

    canvas.addEventListener('pointerdown', this.onPointerDown, { signal });
    canvas.addEventListener('pointermove', this.onPointerMove, { signal });
    canvas.addEventListener('pointerup', this.onPointerUp, { signal });
    canvas.addEventListener('pointercancel', this.onPointerUp, { signal });
    canvas.addEventListener('pointerenter', () => (gesture.inside = true), { signal });
    canvas.addEventListener('pointerleave', () => (gesture.inside = false), { signal });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault(), { signal });
    // Non-passive: the page itself must never scroll or zoom.
    canvas.addEventListener('wheel', this.onWheel, { signal, passive: false });
  }

  /** Keys released while the window was in the background never send keyup. */
  readonly release = (): void => {
    this.held.clear();
    this.gesture.reset();
  };

  private readonly onKeyDown = (event: KeyboardEvent): void => {
    const target = document.activeElement;
    const typing = isTyping(target);
    if (!typing) this.held.add(event.code);
    // Leave browser shortcuts such as Ctrl+1 alone.
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    for (const hotkey of HOTKEY_LIST) {
      if (hotkey.code !== event.code || (hotkey.shift ?? false) !== event.shiftKey) continue;
      if ((typing && !hotkey.whileTyping) || activates(target, event.code)) return;
      event.preventDefault();
      if (!event.repeat) this.onHotkey(hotkey.action);
      return;
    }
  };

  private readonly onPointerDown = (event: PointerEvent): void => {
    // The canvas takes the keyboard back from any focused control.
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    this.canvas.setPointerCapture(event.pointerId);
    this.gesture.inside = true;
    this.gesture.down(event.pointerId, event.offsetX, event.offsetY, event.buttons);
  };

  private readonly onPointerMove = (event: PointerEvent): void => {
    this.gesture.move(event.pointerId, event.offsetX, event.offsetY, event.buttons);
  };

  private readonly onPointerUp = (event: PointerEvent): void => {
    this.gesture.up(event.pointerId, event.buttons);
    if (event.pointerType === 'touch') this.gesture.inside = this.gesture.touches > 0;
  };

  private readonly onWheel = (event: WheelEvent): void => {
    event.preventDefault();
    this.gesture.scroll(event.deltaY, event.deltaMode, event.ctrlKey);
  };
}
