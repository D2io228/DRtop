import type { RenderLayer } from '../render/Renderer';
import type { Game } from './Game';
import type { System } from './Scheduler';

const SYSTEM_ID = 'crashtest';
const LAYER_ID = 'crashtest-layer';

/**
 * Throws real errors on demand through the same boundaries every system and layer runs in.
 * Unarmed it does nothing.
 */
export class CrashTest {
  private systemArmed = false;
  private layerArmed = false;

  readonly system: System = {
    id: SYSTEM_ID,
    every: 1,
    init: () => {
      this.systemArmed = false;
    },
    tick: () => {
      if (this.systemArmed) throw new Error('Deliberate failure inside a simulation system');
    },
  };

  readonly layer: RenderLayer = {
    id: LAYER_ID,
    begin: () => {
      this.layerArmed = false;
    },
    draw: () => {
      if (this.layerArmed) throw new Error('Deliberate failure inside a render layer');
    },
  };

  armSystem(g: Game): void {
    g.sim?.scheduler.resume(SYSTEM_ID);
    this.systemArmed = true;
  }

  armLayer(g: Game): void {
    g.stage.renderer.resume(LAYER_ID);
    this.layerArmed = true;
  }
}
