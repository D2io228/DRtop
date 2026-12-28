import { AGES } from './config';
import type { Game } from './Game';

/** The question how many years shall go by, and the picture while they do. */
export class AgesControl {
  constructor(private readonly g: Game) {}

  toggle(): void {
    const { store } = this.g;
    store.patch('shell', { agesOpen: !store.get().shell.agesOpen });
  }

  /** Lets one of the spans of time go by. */
  pass(span: number): void {
    if (!this.g.sim || !AGES.spans[span]) return;
    this.g.store.patch('shell', { agesOpen: false });
    this.g.enqueue({ type: 'passAges', span });
  }

  /** The panel lends its canvas while the ages go by. */
  attach(canvas: HTMLCanvasElement | null): void {
    this.g.stage.ages.attach(canvas);
  }
}
