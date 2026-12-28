import { isPerson } from '../engine/config';
import type { Sim } from '../engine/Sim';
import type { Ruin } from '../civ/Buildings';
import type { Building } from '../world/Building';
import { STAND } from '../world/Building';
import { STATE, type Cause } from './Creatures';

/** What one disaster has cost one city. */
export interface Loss {
  readonly city: number;
  readonly name: string;
  dead: number;
  ruined: number;
}

/** Keeps count of who dies and what falls while a disaster lasts. */
export class Toll {
  /** People and animals killed, houses in ruins, everywhere. */
  dead = 0;
  beasts = 0;
  ruined = 0;
  readonly cities: Loss[] = [];

  private of(s: Sim, id: number): Loss | null {
    const known = this.cities.find((loss) => loss.city === id);
    if (known) return known;
    const city = s.cities.get(id);
    if (!city) return null;
    const loss: Loss = { city: id, name: city.name, dead: 0, ruined: 0 };
    this.cities.push(loss);
    return loss;
  }

  /** Hurts somebody and remembers it if that was the end. */
  hurt(s: Sim, i: number, share: number, cause: Cause): void {
    const { pool } = s.animals;
    if (pool.state[i] === STATE.dead) return;
    const [person, city] = [isPerson(pool.species[i]), pool.city[i]];
    s.animals.hurt(s, i, share, cause);
    if (pool.state[i] !== STATE.dead) return;
    if (!person) {
      this.beasts++;
      return;
    }
    this.dead++;
    const loss = this.of(s, city);
    if (loss) loss.dead++;
  }

  /** Damages a building and remembers it if it fell. */
  damage(s: Sim, b: Building, amount: number, cause: Ruin): void {
    const [stood, city] = [b.stand !== STAND.ruin, b.city];
    s.buildings.damage(s, b, amount, cause);
    if (!stood || b.stand !== STAND.ruin) return;
    this.ruined++;
    const loss = this.of(s, city);
    if (loss) loss.ruined++;
  }

  /** The city that has lost most; nobody's land has none. */
  get worst(): Loss | null {
    let worst: Loss | null = null;
    for (const loss of this.cities) if (loss.dead + loss.ruined > 0 && (!worst || loss.dead * 2 + loss.ruined > worst.dead * 2 + worst.ruined)) worst = loss;
    return worst;
  }
}
