import { BUILDING } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { SHUT } from '../sim/Ground';
import { STAND, type Building } from '../world/Building';

/** Shuts a gate, or opens it again. Ways through it are looked for anew. */
export function bar(s: Sim, b: Building, shut: boolean): void {
  if (b.type !== BUILDING.gate || b.stand !== STAND.whole || b.shut === shut) return;
  b.shut = shut;
  s.buildings.eachTile(s.world, b, (i) => (s.world.solid[i] = shut ? SHUT : 0));
  s.buildings.redraw(s.world, b);
  s.animals.paths.forget();
  s.effects.burst('dust', b.x + 0.5, b.y + 0.8, 0.5);
}

/** Closes a gate to strangers, or opens it: those who live here still pass through the wicket. An enemy before the wall is another matter. */
export function latch(s: Sim, b: Building, shut: boolean): void {
  if (b.type !== BUILDING.gate || b.stand !== STAND.whole || b.shut === shut || s.sieges.shut(b.city)) return;
  b.shut = shut;
  s.buildings.redraw(s.world, b);
}
