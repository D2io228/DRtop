import { TOAST_EXIT_MS, TOAST_LEAST_MS, TOAST_LIFE_MS, TOAST_LIGHT, TOAST_LOW, TOAST_MAX, TOAST_PACE_MS, TOAST_PLACES, TOAST_REST_MS, TOAST_RUSH, TOAST_SHEET, TOAST_WAIT_MS } from './config';
import type { Item } from '../inspect/breakdown';
import type { IconId } from '../render/icons';

export type ToastTone = 'info' | 'success' | 'warning' | 'danger';
interface Place {
  readonly x: number;
  readonly y: number;
}
/** What the button of a toast does: open the console, or fly to a place. */
export type ToastAction = 'openConsole' | 'openChronicle' | Place;

export interface ToastSpec {
  /** Toasts with the same key merge into one and count up. */
  key: string;
  icon: IconId;
  tone: ToastTone;
  /** Small news: makes room for everything else, whatever its tone, and does not come again and again. */
  light?: boolean;
  /** Happens once in a generation: nothing else pushes it aside. */
  grand?: boolean;
  /** Receives how many similar events the toast stands for. */
  text: (count: number) => string;
  /** What spoke most for it. */
  why?: readonly Item[];
  action?: ToastAction;
}

export interface ToastView {
  readonly id: number;
  readonly icon: IconId;
  readonly tone: ToastTone;
  readonly text: string;
  readonly why: readonly Item[];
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
  /** For how long it has been on screen, or has waited for its turn. */
  sinceMs: number;
  leaving: boolean;
  /** What it says as soon as the graver thing it says now could be read. */
  next: ToastSpec | null;
}

/** A kind of small news that has been told lately, and what has happened since. */
interface Rest {
  leftMs: number;
  spec: ToastSpec | null;
  count: number;
}

const NONE: readonly Item[] = [];
/** Bad news stays on screen while good news makes room. */
const WEIGHT: Record<ToastTone, number> = { info: 0, success: 0, warning: 1, danger: 2 };
const heft = ({ light, grand, tone }: ToastSpec): number => (light ? 0 : grand ? 3 : WEIGHT[tone]);
const weightOf = ({ spec }: Live): number => heft(spec);
/** The first of the lightest, or of the weightiest. */
const lightest = (list: readonly Live[]): Live => list.reduce((a, b) => (weightOf(b) < weightOf(a) ? b : a));
const weightiest = (list: readonly Live[]): Live => list.reduce((a, b) => (weightOf(b) > weightOf(a) ? b : a));

/** How many messages fit above a sheet at the bottom edge of a small screen. */
export function roomAbove(width: number, height: number, story = false): number {
  const { width: narrow, bar, each } = TOAST_SHEET;
  const free = story ? TOAST_SHEET.story : TOAST_SHEET.free;
  return width > narrow ? TOAST_MAX : Math.max(1, Math.min(TOAST_MAX, Math.floor((height * free - bar) / each)));
}

/** How many messages have room: fewer in a low window, above a sheet, and while years rush by. */
export function roomFor(width: number, height: number, speed: number, sheet: boolean, story: boolean): number {
  const free = sheet ? roomAbove(width, height, story) : TOAST_MAX;
  const tall = Math.max(1, Math.floor((height - TOAST_SHEET.bar) / TOAST_SHEET.each));
  return Math.min(free, tall, height < TOAST_LOW.height ? TOAST_LOW.room : TOAST_MAX, speed >= TOAST_RUSH.speed ? TOAST_RUSH.room : TOAST_MAX);
}

/**
 * Notifications. Whoever finds no room waits until somebody else has been read, and what was pushed
 * aside too early comes back. Small news rest after they have been told. Lifetimes run on frame time, so there are no timers to leak.
 */
export class Toasts {
  private live: Live[] = [];
  private waiting: Live[] = [];
  private readonly rests = new Map<string, Rest>();
  /** Time until the next small news may be told. */
  private paceMs = 0;
  /** Where things have happened, the latest first, and how many of them have been visited. */
  private places: Array<Place & { readonly key: string }> = [];
  private visited = 0;
  private nextId = 1;
  private hovered = false;
  private dirty = false;
  /** Messages on screen at the same time. */
  private room: number = TOAST_MAX;

  constructor(private readonly publish: (views: readonly ToastView[]) => void) {}

  push(spec: ToastSpec): void {
    this.dirty = true;
    this.note(spec);
    const same = this.live.find((t) => t.spec.key === spec.key && !t.leaving) ?? this.waiting.find((t) => t.spec.key === spec.key);
    if (same) {
      same.count++;
      // Small news do not stay for as long as there are more of them.
      if (!spec.light) same.lifeMs = TOAST_LIFE_MS;
      if (heft(spec) < weightOf(same) && same.sinceMs < TOAST_LEAST_MS) same.next = spec;
      else this.say(same, spec);
      return;
    }
    const rest = this.rests.get(spec.key);
    if (rest) {
      rest.spec = spec.light ? spec : null;
      rest.count = spec.light ? rest.count + 1 : 0;
      if (spec.light) return;
    }
    this.queue(spec, 1);
    this.settle();
  }

  /** Is there a message with this key, on screen or about to be, that another event would join? */
  shows(key: string): boolean {
    return this.live.some((t) => t.spec.key === key && !t.leaving) || this.waiting.some((t) => t.spec.key === key) || Boolean(this.rests.get(key)?.spec);
  }

  dismiss(id: number): void {
    const toast = this.live.find((t) => t.id === id);
    if (toast && !toast.leaving) this.leave(toast);
  }

  action(id: number): ToastAction | null {
    return this.live.find((t) => t.id === id)?.spec.action ?? null;
  }

  /** The place of the latest news, then of the one before it, and so on; null when nothing has happened yet. */
  nextPlace(): Place | null {
    const { places } = this;
    if (places.length === 0) return null;
    return places[this.visited++ % places.length];
  }

  /** Another world: what has happened here is of no interest there. */
  forget(): void {
    this.places = [];
    this.visited = 0;
    this.rests.clear();
    this.paceMs = 0;
  }

  setHovered(hovered: boolean): void {
    this.hovered = hovered;
  }

  update(dtMs: number, room: number = TOAST_MAX): void {
    let gone = false;
    this.room = room;
    if (this.live.length > room) this.thin();
    this.wake(dtMs);
    for (const toast of this.waiting) toast.sinceMs += dtMs;
    for (const toast of this.live) {
      if (this.hovered && !toast.leaving) continue;
      toast.lifeMs -= dtMs;
      toast.sinceMs += dtMs;
      if (toast.next && toast.sinceMs >= TOAST_LEAST_MS) this.say(toast, toast.next);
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
    if (this.waiting.length > 0) this.settle();
    if (!this.dirty) return;
    this.dirty = false;
    this.publish(
      this.live.map((t) => ({
        id: t.id,
        icon: t.spec.icon,
        tone: t.spec.tone,
        text: t.spec.text(t.count),
        why: t.spec.why ?? NONE,
        count: t.count,
        action: t.spec.action ?? null,
        leaving: t.leaving,
      })),
    );
  }

  /** Lets in whoever waits, as far as there is room or somebody of less weight. */
  private settle(): void {
    this.waiting = this.waiting.filter((t) => t.sinceMs < TOAST_WAIT_MS);
    while (this.waiting.length > 0) {
      const next = weightiest(this.waiting);
      const all = this.live.filter((t) => !t.leaving);
      const small = all.filter((t) => t.spec.light);
      // The heaviest one waiting is a light one: so are all others.
      if (next.spec.light && this.paceMs > 0) return;
      const crowded = Boolean(next.spec.light) && small.length >= TOAST_LIGHT;
      const staying = crowded ? small : all;
      if (crowded || staying.length >= this.room) {
        const light = lightest(staying);
        const read = staying.filter((t) => t.sinceMs >= TOAST_LEAST_MS && weightOf(t) <= weightOf(next));
        const out = weightOf(light) < weightOf(next) ? light : !this.hovered && read.length > 0 ? lightest(read) : null;
        if (!out) return;
        this.yield(out);
      }
      this.waiting.splice(this.waiting.indexOf(next), 1);
      this.live.push({ ...next, id: this.nextId++, sinceMs: 0 });
      if (next.spec.light) {
        this.paceMs = TOAST_PACE_MS;
        this.rests.set(next.spec.key, { leftMs: TOAST_REST_MS, spec: null, count: 0 });
      }
      this.dirty = true;
    }
  }

  private queue(spec: ToastSpec, count: number): void {
    this.waiting.push({ id: 0, spec, count, lifeMs: TOAST_LIFE_MS, sinceMs: 0, leaving: false, next: null });
  }

  /** The same message with other words. */
  private say(toast: Live, spec: ToastSpec): void {
    toast.spec = spec;
    toast.next = null;
    this.dirty = true;
  }

  /** Small news that have rested tell what has happened since. */
  private wake(dtMs: number): void {
    this.paceMs = Math.max(0, this.paceMs - dtMs);
    for (const [key, rest] of this.rests) {
      rest.leftMs -= dtMs;
      if (rest.leftMs > 0) continue;
      this.rests.delete(key);
      if (rest.spec) this.queue(rest.spec, rest.count);
    }
  }

  private note({ key, action }: ToastSpec): void {
    if (!action || typeof action === 'string') return;
    this.places = [{ key, x: action.x, y: action.y }, ...this.places.filter((p) => p.key !== key)].slice(0, TOAST_PLACES);
    this.visited = 0;
  }

  /** A panel has opened over them: the lightest ones wait. */
  private thin(): void {
    for (let left = this.live.filter((t) => !t.leaving); left.length > this.room; left = left.filter((t) => !t.leaving)) this.yield(lightest(left));
  }

  /** Makes room for another one, and comes back if nobody had the time to read it. */
  private yield(toast: Live): void {
    if (toast.sinceMs < TOAST_LEAST_MS) this.waiting.push({ ...toast, id: 0, lifeMs: TOAST_LIFE_MS, sinceMs: 0 });
    this.leave(toast);
  }

  private leave(toast: Live): void {
    toast.leaving = true;
    toast.lifeMs = TOAST_EXIT_MS;
    this.dirty = true;
  }
}
