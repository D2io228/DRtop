import { describe, expect, it, vi } from 'vitest';
import { seasonOf, seasonProgress, yearOf } from '../src/engine/Calendar';
import { HOTKEYS, QUALITY, TOAST_EXIT_MS, TOAST_LEAST_MS, TOAST_LIFE_MS, TOAST_MAX, TOAST_WAIT_MS } from '../src/engine/config';
import { EventBus } from '../src/engine/EventBus';
import type { Fault } from '../src/engine/Fault';
import type { Sim } from '../src/engine/Sim';
import { Gesture } from '../src/engine/Gesture';
import { PerfMonitor } from '../src/engine/PerfMonitor';
import { Quality } from '../src/engine/Quality';
import { Scheduler, type System } from '../src/engine/Scheduler';
import { Store } from '../src/engine/Store';
import { t } from '../src/engine/strings';
import { roomAbove, Toasts, type ToastSpec, type ToastView } from '../src/engine/Toasts';

describe('Calendar', () => {
  it('has 600-tick years with four seasons, starting in the spring of year 1', () => {
    expect([yearOf(0), seasonOf(0)]).toEqual([1, 'spring']);
    expect(seasonOf(149)).toBe('spring');
    expect([seasonOf(150), seasonOf(300), seasonOf(599)]).toEqual(['summer', 'autumn', 'winter']);
    expect([yearOf(599), yearOf(600), seasonOf(600)]).toEqual([1, 2, 'spring']);
    expect(seasonProgress(225)).toBe(0.5);
  });
});

describe('Scheduler', () => {
  const setup = () => {
    const reports: Array<[string, boolean]> = [];
    const scheduler = new Scheduler((fault: Fault) => reports.push([fault.id, fault.suspended]), () => 0);
    const g = { tick: 0 } as Sim;
    const run = (n: number): void => {
      for (let i = 0; i < n; i++) {
        g.tick++;
        scheduler.tick(g);
      }
    };
    const add = (id: string, every: number, tick: () => void): void => {
      scheduler.add({ id, every, init: () => {}, tick } satisfies System);
    };
    return { scheduler, reports, run, add, g };
  };

  it('keeps the order and spreads slow systems over different ticks', () => {
    const { run, add, g } = setup();
    const log: string[] = [];
    add('a', 1, () => log.push('a'));
    add('slow1', 20, () => log.push(`slow1@${g.tick}`));
    add('slow2', 20, () => log.push(`slow2@${g.tick}`));
    run(40);
    expect(log.filter((entry) => entry === 'a')).toHaveLength(40);
    expect(log.filter((e) => e !== 'a')).toEqual(['slow2@18', 'slow1@19', 'slow2@38', 'slow1@39']);
  });

  it('suspends a system after three failures in a row and leaves the others alone', () => {
    const { scheduler, reports, run, add } = setup();
    let healthy = 0;
    add('bad', 1, () => {
      throw new Error('no');
    });
    add('good', 1, () => healthy++);
    run(10);
    expect(reports).toEqual([['bad', false], ['bad', false], ['bad', true]]);
    expect(healthy).toBe(10);
    scheduler.resume('bad');
    run(10);
    expect(reports).toHaveLength(6);
  });

  it('forgives occasional failures', () => {
    const { reports, run, add, g } = setup();
    add('flaky', 1, () => {
      if (g.tick % 3 !== 0) throw new Error('sometimes');
    });
    run(30);
    expect(reports).toHaveLength(20);
    expect(reports.every(([, suspended]) => !suspended)).toBe(true);
  });
});

describe('EventBus', () => {
  it('delivers on flush, isolates handler errors and supports unsubscribing', () => {
    const errors: unknown[] = [];
    const bus = new EventBus(() => 7, (error) => errors.push(error));
    const seen = vi.fn();
    bus.on('year.changed', () => {
      throw new Error('bad handler');
    });
    const off = bus.on('year.changed', seen);
    bus.emit('year.changed', 1, { year: 2 });
    expect(seen).not.toHaveBeenCalled();
    bus.flush();
    expect(seen).toHaveBeenCalledWith(expect.objectContaining({ tick: 7, data: { year: 2 } }));
    expect(errors).toHaveLength(1);
    off();
    bus.emit('year.changed', 1);
    bus.flush();
    expect(seen).toHaveBeenCalledTimes(1);
  });

  it('cannot be locked up by handlers that keep emitting', () => {
    const bus = new EventBus(() => 0, () => {});
    bus.on('season.changed', () => bus.emit('season.changed', 0));
    bus.emit('season.changed', 0);
    bus.flush();
    expect(bus.history.length).toBeLessThanOrEqual(512);
  });
});

describe('Store', () => {
  it('keeps the identity of unchanged slices and stays silent when nothing changed', () => {
    const store = new Store({ time: { year: 1 }, shell: { open: false }, list: [1, 2] });
    const listener = vi.fn();
    store.subscribe(listener);
    const before = store.get();
    store.publish({ time: { year: 1 }, list: [1, 2] });
    expect(store.get()).toBe(before);
    expect(listener).not.toHaveBeenCalled();
    store.patch('shell', { open: true });
    expect(listener).toHaveBeenCalledTimes(1);
    expect(store.get().time).toBe(before.time);
    expect(store.get().shell).toEqual({ open: true });
  });
});

describe('Toasts', () => {
  const setup = () => {
    let views: readonly ToastView[] = [];
    const toasts = new Toasts((next) => (views = next));
    const push = (key: string): void =>
      toasts.push({ key, icon: 'warning', tone: 'info', text: (n) => `${key} ×${n}` });
    return { toasts, push, views: () => views.map((v) => [v.text, v.leaving]) };
  };

  it('merges similar events and expires after its life plus the exit animation', () => {
    const { toasts, push, views } = setup();
    push('meteor');
    push('meteor');
    toasts.update(0);
    expect(views()).toEqual([['meteor ×2', false]]);
    toasts.update(TOAST_LIFE_MS);
    expect(views()).toEqual([['meteor ×2', true]]);
    toasts.update(TOAST_EXIT_MS);
    expect(views()).toEqual([]);
  });

  it('shows at most four and waits while hovered', () => {
    const { toasts, push, views } = setup();
    for (let i = 0; i <= TOAST_MAX; i++) push(`e${i}`);
    toasts.setHovered(true);
    toasts.update(TOAST_EXIT_MS);
    toasts.update(TOAST_LIFE_MS * 3);
    expect(views()).toHaveLength(TOAST_MAX);
    expect(views()[0]).toEqual(['e0 ×1', false]);
  });

  it('leaves the head of a panel free on a phone, and shows the rest later', () => {
    const { toasts, push, views } = setup();
    const room = roomAbove(390, 667);
    expect([roomAbove(1280, 720), roomAbove(390, 844), room]).toEqual([TOAST_MAX, 2, 2]);
    for (let i = 0; i < TOAST_MAX; i++) push(`e${i}`);
    toasts.update(100);
    expect(views()).toHaveLength(TOAST_MAX);
    toasts.update(100, room);
    toasts.update(TOAST_EXIT_MS, room);
    expect(views()).toHaveLength(room);
    toasts.update(100);
    toasts.update(100);
    expect(views()).toHaveLength(TOAST_MAX);
  });
});

describe('News', () => {
  it('lets good news make room for bad news, not the other way round', () => {
    let views: readonly ToastView[] = [];
    const toasts = new Toasts((next) => (views = next));
    const push = (key: string, tone: 'success' | 'danger' | 'warning'): void => toasts.push({ key, icon: 'warning', tone, text: () => key });
    push('famine', 'danger');
    push('founded', 'success');
    push('fire', 'warning');
    push('grown', 'success');
    push('raid', 'danger');
    toasts.update(TOAST_EXIT_MS);
    expect(views.map(({ text }) => text)).toEqual(['famine', 'fire', 'grown', 'raid']);
    push('extinct', 'danger');
    push('plague', 'danger');
    toasts.update(TOAST_EXIT_MS);
    expect(views.map(({ text }) => text)).toEqual(['famine', 'raid', 'extinct', 'plague']);
  });

  const board = () => {
    let views: readonly ToastView[] = [];
    const toasts = new Toasts((next) => (views = next));
    const push = (key: string, more: Partial<ToastSpec> = {}): void => toasts.push({ key, icon: 'warning', tone: 'success', text: () => key, ...more });
    return { toasts, push, shown: () => views.filter(({ leaving }) => !leaving).map(({ text }) => text) };
  };

  it('leaves everything on screen long enough to be read, and lets the others wait', () => {
    const { toasts, push, shown } = board();
    for (const key of ['a', 'b', 'c', 'd', 'e']) push(key);
    toasts.update(TOAST_LEAST_MS / 2);
    expect(shown()).toEqual(['a', 'b', 'c', 'd']);
    toasts.update(TOAST_LEAST_MS / 2);
    toasts.update(1);
    expect(shown()).toEqual(['b', 'c', 'd', 'e']);
  });

  it('brings back what bad news has pushed aside too early', () => {
    const { toasts, push, shown } = board();
    for (const key of ['a', 'b', 'c', 'd']) push(key);
    push('war', { tone: 'danger' });
    toasts.update(1);
    expect(shown()).toEqual(['b', 'c', 'd', 'war']);
    toasts.update(TOAST_LEAST_MS);
    toasts.update(1);
    expect(shown()).toEqual(['c', 'd', 'war', 'a']);
  });

  it('forgets what has waited for too long, and moves nothing under the pointer', () => {
    const { toasts, push, shown } = board();
    for (const key of ['a', 'b', 'c', 'd', 'e']) push(key);
    toasts.setHovered(true);
    toasts.update(TOAST_WAIT_MS);
    expect(shown()).toEqual(['a', 'b', 'c', 'd']);
    toasts.setHovered(false);
    toasts.update(TOAST_LEAST_MS);
    toasts.update(1);
    expect(shown()).toEqual(['a', 'b', 'c', 'd']);
  });

  it('gives way to everything when it is light, whatever its tone', () => {
    const { toasts, push, shown } = board();
    push('fire', { tone: 'warning', light: true });
    for (const key of ['a', 'b', 'c']) push(key, { tone: 'warning' });
    push('march', { tone: 'warning' });
    toasts.update(1);
    expect(shown()).toEqual(['a', 'b', 'c', 'march']);
  });

  it('knows where things have happened, the latest first', () => {
    const { toasts, push } = board();
    expect(toasts.nextPlace()).toBeNull();
    push('a', { action: { x: 1, y: 1 } });
    push('b', { action: { x: 2, y: 2 } });
    push('c', { action: 'openConsole' });
    push('a', { action: { x: 3, y: 3 } });
    expect([toasts.nextPlace(), toasts.nextPlace(), toasts.nextPlace()]).toMatchObject([{ x: 3 }, { x: 2 }, { x: 3 }]);
    push('d', { action: { x: 4, y: 4 } });
    expect(toasts.nextPlace()).toMatchObject({ x: 4 });
    toasts.forget();
    expect(toasts.nextPlace()).toBeNull();
  });
});

describe('Gesture', () => {
  it('pans with one finger, pinches with two and never jumps when one lifts', () => {
    const g = new Gesture();
    g.down(1, 100, 100, 1);
    g.move(1, 110, 105, 1);
    expect([g.dragX, g.dragY, g.pinch]).toEqual([10, 5, 1]);
    g.consume();
    g.down(2, 210, 105, 1);
    expect([g.dragX, g.dragY]).toEqual([0, 0]);
    g.move(2, 310, 105, 1);
    expect(g.pinch).toBeCloseTo(2);
    expect(g.dragX).toBeCloseTo(50);
    g.consume();
    g.up(1, 1);
    expect([g.dragX, g.touches, g.x]).toEqual([0, 1, 310]);
    g.move(2, 311, 105, 1);
    expect(g.dragX).toBeCloseTo(1);
  });

  it('normalizes wheel units', () => {
    const g = new Gesture();
    g.scroll(3, 1);
    expect(g.wheel).toBe(96);
  });
});

describe('PerfMonitor', () => {
  it('averages recent frames and finds the slowest one percent', () => {
    const perf = new PerfMonitor();
    for (let i = 0; i < 600; i++) {
      perf.record({ intervalMs: i % 100 === 0 ? 50 : 10, simMs: 2, renderMs: 3, ticks: 1 });
    }
    expect(perf.fpsLow()).toBeCloseTo(20);
    expect(perf.simMs()).toBeCloseTo(2);
    expect(perf.fps()).toBeGreaterThan(90);
  });
});

describe('config and strings', () => {
  it('binds every key once', () => {
    const codes = Object.values(HOTKEYS).map((key) => `${key.code} ${'shift' in key}`);
    expect(new Set(codes).size).toBe(codes.length);
  });

  it('fills placeholders', () => {
    expect(t('time.year', { year: 12 })).toBe('Year 12');
    expect(t('time.speed')).toBe('{speed}×');
  });
});

describe('Adaptive quality', () => {
  const best = QUALITY.levels.length - 1;
  /** Seconds of equal frames; returns the levels that were passed. */
  const seconds = (q: Quality, s: number, fps: number): number[] => {
    const seen: number[] = [];
    for (let k = 0; k < s * fps; k++) if (q.update(1000 / fps)) seen.push(q.level);
    return seen;
  };

  it('steps down one level for every three slow seconds, and not for a single hitch', () => {
    const q = new Quality();
    q.update(180);
    expect(seconds(q, 10, 60)).toEqual([]);
    expect(q.frost).toBe(true);
    expect(seconds(q, 3.2, 40)).toEqual([best - 1]);
    expect(q.frost).toBe(false);
    expect(seconds(q, 20, 40)).toEqual([best - 2, best - 3]);
  });

  it('comes back when there is headroom, more patiently after every failed attempt', () => {
    const q = new Quality();
    /** Seconds of equal frames until the level changes. */
    const until = (fps: number): number => {
      let s = 0;
      while (!q.update(1000 / fps)) s += 1 / fps;
      return s;
    };
    const waits: number[] = [];
    for (let k = 0; k < 4; k++) {
      expect(until(40)).toBeCloseTo(3, 0);
      expect(q.level).toBe(best - 1);
      waits.push(until(60));
      expect(q.level).toBe(best);
    }
    expect(waits[0]).toBeGreaterThan(5);
    expect(waits[0]).toBeLessThan(10);
    // The higher level is too much again and again.
    for (let k = 1; k < waits.length; k++) expect(waits[k]).toBeGreaterThan(waits[k - 1] * 1.4);
  });
});
