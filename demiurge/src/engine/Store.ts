type Listener = () => void;

/** True when both values are equal, or are objects/arrays with identical members. */
export function shallowEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
  const left = a as Record<string, unknown>;
  const right = b as Record<string, unknown>;
  const keys = Object.keys(left);
  if (keys.length !== Object.keys(right).length) return false;
  for (const key of keys) {
    if (!Object.hasOwn(right, key) || !Object.is(left[key], right[key])) return false;
  }
  return true;
}

/**
 * The only bridge from the engine to React. A slice keeps its identity while its content is
 * unchanged, so `useSyncExternalStore` selectors skip re-rendering without any extra work.
 */
export class Store<S extends object> {
  private snapshot: S;
  private readonly listeners = new Set<Listener>();

  constructor(initial: S) {
    this.snapshot = initial;
  }

  /** Stable references: both are passed straight to useSyncExternalStore. */
  readonly get = (): S => this.snapshot;

  readonly subscribe = (listener: Listener): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  /** Replaces one or more slices and notifies React once, or not at all if nothing changed. */
  publish(slices: Partial<S>): void {
    let next: S | null = null;
    for (const key of Object.keys(slices) as Array<keyof S>) {
      const value = slices[key] as S[keyof S];
      if (shallowEqual(this.snapshot[key], value)) continue;
      next ??= { ...this.snapshot };
      next[key] = value;
    }
    if (!next) return;
    this.snapshot = next;
    for (const listener of this.listeners) listener();
  }

  /** Changes some fields of one object slice. */
  patch<K extends keyof S>(key: K, fields: Partial<S[K]>): void {
    this.publish({ [key]: { ...this.snapshot[key], ...fields } } as unknown as Partial<S>);
  }
}
