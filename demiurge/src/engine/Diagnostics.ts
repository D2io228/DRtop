import { ERROR_HISTORY } from './config';

export interface ErrorEntry {
  readonly id: number;
  /** System, layer or panel that failed. */
  readonly source: string;
  readonly message: string;
  readonly stack: string;
  readonly tick: number;
  /** Identical errors are counted, not repeated. */
  readonly count: number;
}

function describe(error: unknown): { message: string; stack: string } {
  if (error instanceof Error) {
    return { message: `${error.name}: ${error.message}`, stack: error.stack ?? '' };
  }
  return { message: String(error), stack: '' };
}

/** Collects every error of the game, including uncaught ones, for the Dev Console. */
export class Diagnostics {
  private entries: readonly ErrorEntry[] = [];
  private nextId = 1;

  constructor(
    private readonly tick: () => number,
    private readonly onChange: (entries: readonly ErrorEntry[], latest: ErrorEntry | null) => void,
  ) {}

  report(source: string, error: unknown): void {
    const { message, stack } = describe(error);
    const known = this.entries.find((e) => e.source === source && e.message === message);
    const entry: ErrorEntry = known
      ? { ...known, tick: this.tick(), count: known.count + 1 }
      : { id: this.nextId++, source, message, stack, tick: this.tick(), count: 1 };
    this.entries = known
      ? this.entries.map((e) => (e.id === entry.id ? entry : e))
      : [...this.entries, entry].slice(-ERROR_HISTORY);
    // The original object keeps its source-mapped stack in the browser's own console.
    if (!known) console.error(`[${source}]`, error);
    this.onChange(this.entries, known ? null : entry);
  }

  clear(): void {
    this.entries = [];
    this.onChange(this.entries, null);
  }

  /** Text for the clipboard. */
  format(id: number): string | null {
    const e = this.entries.find((entry) => entry.id === id);
    if (!e) return null;
    const head = `[${e.source}] ${e.message} (tick ${e.tick}, x${e.count})`;
    return `${head}\n${e.stack}\n${navigator.userAgent}`;
  }

  /** Catches what escaped every boundary. */
  listen(signal: AbortSignal): void {
    window.addEventListener(
      'error',
      (event) => {
        this.report('window', event.error ?? event.message);
        event.preventDefault();
      },
      { signal },
    );
    window.addEventListener(
      'unhandledrejection',
      (event) => {
        this.report('promise', event.reason);
        event.preventDefault();
      },
      { signal },
    );
  }
}
