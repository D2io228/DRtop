import type { System } from '../engine/Scheduler';
import { Aquifers } from './Aquifers';
import { Crust } from './Crust';
import { Dust } from './Dust';
import { Glaciers } from './Glaciers';
import { Hail } from './Hail';
import { Hydrosphere } from './Hydrosphere';
import { Mist } from './Mist';
import { Pressure } from './Pressure';
import { Relief } from './Relief';
import { Dunes } from './Dunes';
import { Earth } from './Earth';
import { Veil } from './Veil';
import { Smoke } from './Smoke';
import { Warmth } from './Warmth';
import { Whirlpools } from './Whirlpools';

/** The slow forces of a world, in the order in which they work. */
export class Planet {
  readonly crust = new Crust();
  readonly relief = new Relief();
  readonly aquifers = new Aquifers();
  readonly glaciers = new Glaciers();
  readonly sea = new Hydrosphere();
  readonly whirlpools = new Whirlpools();
  readonly pressure = new Pressure();
  readonly dust = new Dust();
  readonly mist = new Mist();
  readonly hail = new Hail();
  readonly warmth = new Warmth();
  readonly smoke = new Smoke();
  readonly earth = new Earth();
  readonly dunes = new Dunes();
  readonly veil = new Veil();

  /** `pressure` works on its own: the wind has to know it from the first moment. */
  get systems(): System[] {
    return [this.crust, this.relief, this.aquifers, this.glaciers, this.sea, this.whirlpools, this.dust, this.mist, this.hail, this.warmth, this.smoke, this.earth, this.dunes, this.veil];
  }
}
