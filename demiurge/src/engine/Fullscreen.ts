export type FullscreenMode = 'off' | 'native' | 'maximized';

/**
 * Real fullscreen where the browser allows it. In a sandboxed iframe the request is refused,
 * so the game switches to an in-page mode with a slim interface instead.
 */
export class Fullscreen {
  mode: FullscreenMode = 'off';

  constructor(
    private readonly root: HTMLElement,
    private readonly onChange: (mode: FullscreenMode, refused: boolean) => void,
  ) {}

  listen(signal: AbortSignal): void {
    document.addEventListener(
      'fullscreenchange',
      () => {
        const native = document.fullscreenElement !== null;
        if (native) this.set('native');
        else if (this.mode === 'native') this.set('off');
      },
      { signal },
    );
  }

  async toggle(): Promise<void> {
    if (document.fullscreenElement) {
      await document.exitFullscreen();
      return;
    }
    if (this.mode === 'maximized') {
      this.set('off');
      return;
    }
    // Not allowed here at all (iframe without the permission), or not supported (iPhone).
    if (!document.fullscreenEnabled) {
      this.set('maximized', true);
      return;
    }
    try {
      await this.root.requestFullscreen({ navigationUI: 'hide' });
    } catch {
      this.set('maximized', true);
    }
  }

  /** Returns true if there was an in-page mode to leave. Native fullscreen handles Esc itself. */
  leaveMaximized(): boolean {
    if (this.mode !== 'maximized') return false;
    this.set('off');
    return true;
  }

  private set(mode: FullscreenMode, refused = false): void {
    if (mode === this.mode) return;
    this.mode = mode;
    this.onChange(mode, refused);
  }
}
