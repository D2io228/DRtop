import type { WorldKit } from '../world/WorldGen';
import { Fire } from '../sim/Fire';
import { Grass } from '../sim/Grass';
import { Rain } from '../sim/Rain';
import { Storms } from '../sim/Storms';
import { Vegetation } from '../sim/Vegetation';
import { Wind } from '../sim/Wind';
import type { World } from '../world/World';
import { Calendar } from './Calendar';
import { Effects } from './Effects';
import { EventBus, type EventType } from './EventBus';
import type { FaultReporter } from './Fault';
import { RngStreams, type Rng } from './Rng';
import { Scheduler } from './Scheduler';

export interface SimHooks {
  onFault: FaultReporter;
  onEventError: (error: unknown, type: EventType) => void;
}

/**
 * One living world and everything that changes it. No DOM, no drawing, no clock: the game, `ff`,
 * `ecotest` and the unit tests all run exactly this object.
 */
export class Sim {
  tick = 0;
  readonly world: World;
  readonly rng: Rng;
  readonly events: EventBus;
  readonly scheduler: Scheduler;
  readonly effects = new Effects();
  readonly wind = new Wind();
  readonly vegetation = new Vegetation();
  readonly grass = new Grass();
  readonly fire = new Fire();
  readonly rain = new Rain();
  readonly storms = new Storms();

  constructor(
    readonly kit: WorldKit,
    hooks: SimHooks,
  ) {
    this.world = kit.world;
    this.rng = new RngStreams(kit.world.params.seed.value).sim;
    this.events = new EventBus(() => this.tick, hooks.onEventError);
    this.scheduler = new Scheduler(hooks.onFault);
    for (const system of [this.wind, this.vegetation, this.grass, this.fire, this.rain, this.storms, new Calendar()]) {
      this.scheduler.add(system);
    }
  }

  /** Call once, after the last system was added. */
  begin(): void {
    this.scheduler.init(this);
  }

  step(): void {
    this.tick++;
    this.scheduler.tick(this);
    this.events.flush();
  }
}
