import { CONSOLE_MAX_HISTORY, CONSOLE_MAX_LINES } from '../config';

export type LineTone = 'input' | 'output' | 'info' | 'error';

export interface ConsoleLine {
  readonly id: number;
  readonly tone: LineTone;
  readonly text: string;
}

export class ConsoleLog {
  /** Commands typed so far, oldest first. */
  readonly history: string[] = [];
  private lines: readonly ConsoleLine[] = [];
  private nextId = 1;

  constructor(private readonly publish: (lines: readonly ConsoleLine[]) => void) {}

  print(text: string, tone: LineTone = 'output'): void {
    this.lines = [...this.lines, { id: this.nextId++, tone, text }].slice(-CONSOLE_MAX_LINES);
    this.publish(this.lines);
  }

  remember(command: string): void {
    if (this.history.at(-1) === command) return;
    this.history.push(command);
    if (this.history.length > CONSOLE_MAX_HISTORY) this.history.shift();
  }

  clear(): void {
    this.lines = [];
    this.publish(this.lines);
  }
}
