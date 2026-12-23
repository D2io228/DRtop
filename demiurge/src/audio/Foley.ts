import type { UiSnapshot } from '../engine/snapshot';
import { CATEGORIES } from '../powers/types';
import type { AudioEngine } from './AudioEngine';

/** Things on the page that answer to the pointer. */
const LIVE = 'button:not(:disabled), .slider';
/** Two notes up for each category, so the ear learns where it is. */
const CATEGORY_PITCH = [0.84, 0.94, 1, 1.12, 1.26];

/**
 * Sounds of the interface. It listens to the page for touches and to the snapshots for what they
 * caused, so a key and a click on a button sound the same, and new buttons need no code.
 */
export class Foley {
  private was: UiSnapshot | null = null;
  private lastToast = 0;

  constructor(private readonly audio: AudioEngine) {}

  listen(root: HTMLElement, signal: AbortSignal): void {
    root.addEventListener('pointerover', ({ target, relatedTarget, pointerType }) => {
      if (pointerType !== 'mouse' || !(target instanceof Element)) return;
      const live = target.closest(LIVE);
      if (live && !(relatedTarget instanceof Node && live.contains(relatedTarget))) this.audio.ui('hover');
    }, { signal, passive: true });
    root.addEventListener('click', ({ target }) => {
      if (target instanceof Element && target.closest('button')) this.audio.ui('click');
    }, { signal });
    root.addEventListener('input', ({ target }) => {
      if (!(target instanceof HTMLInputElement) || target.type !== 'range') return;
      const share = (target.valueAsNumber - Number(target.min)) / (Number(target.max) - Number(target.min));
      this.audio.ui('tick', 0.7 + 0.7 * share);
    }, { signal });
  }

  /** Compares with the snapshot of the last frame. Unchanged slices are the same objects. */
  update(now: UiSnapshot): void {
    const { was, audio } = this;
    this.was = now;
    if (!was || was === now) return;
    if (now.toasts !== was.toasts) this.toast(now);
    if (now.flow.screen !== was.flow.screen && now.flow.screen === 'playing') audio.ui('begin');
    if (now.shell !== was.shell) this.panels(now.shell, was.shell);
    if (now.time.paused !== was.time.paused && was.flow.screen === 'playing') audio.ui(now.time.paused ? 'pause' : 'resume');
    if (now.time.speedIndex !== was.time.speedIndex) audio.ui('tick', 0.8 + now.time.speedIndex * 0.14);
    if (now.view.mapMode !== was.view.mapMode) audio.ui('pick', 0.8);
    if (now.power !== was.power) this.power(now.power, was.power);
    if (!now.inspector && was.inspector) audio.ui('close');
  }

  private power(now: UiSnapshot['power'], was: UiSnapshot['power']): void {
    const pitch = CATEGORY_PITCH[CATEGORIES.findIndex(({ id }) => id === now.category)] ?? 1;
    if (now.power !== was.power) this.audio.ui('select', pitch);
    else if (now.category !== was.category) this.audio.ui('pick', pitch);
    else if (now.shape !== was.shape) this.audio.ui('tick', now.shape === 'circle' ? 1.2 : 0.9);
    else if (now.size !== was.size) this.audio.ui('tick', 0.7 + now.size * 0.035);
    else if (now.strength !== was.strength) this.audio.ui('tick', 0.8 + now.strength * 0.12);
  }

  private panels(now: UiSnapshot['shell'], was: UiSnapshot['shell']): void {
    const count = (shell: UiSnapshot['shell']): number => Object.values(shell).filter((open) => open === true).length;
    const change = count(now) - count(was);
    if (change !== 0) this.audio.ui(change > 0 ? 'open' : 'close');
  }

  private toast({ toasts }: UiSnapshot): void {
    const newest = toasts.at(-1);
    if (!newest || newest.id <= this.lastToast) return;
    this.lastToast = newest.id;
    this.audio.ui(newest.tone === 'danger' || newest.tone === 'warning' ? 'alert' : 'note');
  }
}
