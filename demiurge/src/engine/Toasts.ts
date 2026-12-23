import { TOAST_EXIT_MS, TOAST_LIFE_MS, TOAST_MAX } from './config';
import type { IconId } from '../render/icons';

export type ToastTone = 'info' | 'success' | 'warning' | 'danger';
/** What the button of a toast does: open the console, or fly to a place. */
export type ToastAction = 'openConsole' | { readonly x: number; readonly y: number };

export interface ToastSpec {
  /** Toasts with the same key merge into one and count up. */
  key: string;
  icon: IconId;
  tone: ToastTone;
  /** Receives how many similar events the toast stands for. */
  text: (count: number) => string;
  action?: ToastAction;
}

export interface ToastView {
  readonly id: number;
  readonly icon: IconId;
  readonly tone: ToastTone;
  readonly text: string;
  readonly count: number;
  readonly action: ToastAction | null;
  readonly leaving: boolean;
}

interface Live {
  id: number;
  spec: ToastSpec;
  count: number;
  /** Real milliseconds left; once it is up the toast slides out and is removed. */
  lifeMs: number;
  leaving: boolean;
}

/** Bad news stays on screen while good news makes room. */
const WEIGHT: Record<ToastTone, number> = { info: 0, success: 0, warning: 1, danger: 2 };

/** Notifications. Lifetimes run on frame time, so there are no timers to leak. */
export class Toasts {
  private live: Live[] = [];
  private nextId = 1;
  private hovered = false;
  private dirty = false;

  constructor(private readonly publish: (views: readonly ToastView[]) => void) {}

  push(spec: ToastSpec): void {
    this.dirty = true;
    const same = this.live.find((t) => t.spec.key === spec.key && !t.leaving);
    if (same) {
      same.spec = spec;
      same.count++;
      same.lifeMs = TOAST_LIFE_MS;
      return;
    }
    this.live.push({ id: this.nextId++, spec, count: 1, lifeMs: TOAST_LIFE_MS, leaving: false });
    const staying = this.live.filter((t) => !t.leaving);
    if (staying.length > TOAST_MAX) this.leave(staying.reduce((a, b) => (WEIGHT[b.spec.tone] < WEIGHT[a.spec.tone] ? b : a)));
  }

  /** Is a toast with this key on screen? */
  shows(key: string): boolean {
    return this.live.some((t) => t.spec.key === key && !t.leaving);
  }

  dismiss(id: number): void {
    const toast = this.live.find((t) => t.id === id);
    if (toast && !toast.leaving) this.leave(toast);
  }

  action(id: number): ToastAction | null {
    return this.live.find((t) => t.id === id)?.spec.action ?? null;
  }

  setHovered(hovered: boolean): void {
    this.hovered = hovered;
  }

  update(dtMs: number): void {
    let gone = false;
    for (const toast of this.live) {
      if (this.hovered && !toast.leaving) continue;
      toast.lifeMs -= dtMs;
      if (toast.lifeMs > 0) continue;
      if (toast.leaving) gone = true;
      else this.leave(toast);
    }
    if (gone) {
      this.live = this.live.filter((t) => !t.leaving || t.lifeMs > 0);
      this.dirty = true;
      // The hovered toast may be the one that left; no pointerleave arrives for removed nodes.
      if (this.live.length === 0) this.hovered = false;
    }
    if (!this.dirty) return;
    this.dirty = false;
    this.publish(
      this.live.map((t) => ({
        id: t.id,
        icon: t.spec.icon,
        tone: t.spec.tone,
        text: t.spec.text(t.count),
        count: t.count,
        action: t.spec.action ?? null,
        leaving: t.leaving,
      })),
    );
  }

  private leave(toast: Live): void {
    toast.leaving = true;
    toast.lifeMs = TOAST_EXIT_MS;
    this.dirty = true;
  }
}
