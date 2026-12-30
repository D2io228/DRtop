import { BREAD_AID, BUILDING, GOOD, INN, POST, PRINT, RUMOR, TICKS_PER_YEAR, type TidingKey } from '../engine/config';
import type { System } from '../engine/Scheduler';
import type { Sim } from '../engine/Sim';
import { foodOf, radiusOf, type City } from '../civ/City';
import type { Kingdom } from '../civ/Kingdoms';
import { meet } from '../civ/Knowledge';
import { remember } from '../realm/Memory';
import type { Errand } from '../realm/Envoys';
import { inField, STAGE } from '../war/Army';
import { STAND, type Building } from '../world/Building';

/** How word came to a court. */
export type WordKey = 'rider' | 'rumor' | 'ship' | 'letters' | 'sight';

/** Something a crown does not know until somebody tells it. */
export interface Tiding {
  readonly id: number;
  readonly kind: TidingKey;
  /** Where it happened, and the crown it is meant for. */
  readonly city: number;
  readonly name: string;
  readonly realm: number;
  /** The other crown it is about, or 0. */
  readonly about: number;
  readonly foe: string;
  readonly since: number;
  /** By then somebody has heard of it at the market at the latest. */
  readonly rumor: number;
  readonly sea: boolean;
  /** Handle of whoever rides with it; 0 = nobody could, or they never arrived. */
  rider: number;
  lost: boolean;
  /** Tick at which the crown was told, -1 = it does not know. */
  heard: number;
  by: WordKey | '';
}

/** News is as fast as whoever carries it: riders with fresh horses, or talk from market to market. */
export class Tidings implements System {
  readonly id = 'tidings';
  readonly every = RUMOR.every;
  readonly list: Tiding[] = [];
  readonly count = { told: 0, riders: 0, rumors: 0, lost: 0, days: 0, aid: 0, nights: 0 };
  /** Stations with fresh horses, and inns with a free bed. */
  readonly posts: Building[] = [];
  readonly inns: Building[] = [];
  /** Hosts whose coming has been told of, by army, and the last cry for bread, by town. */
  private readonly hosts = new Set<number>();
  private readonly cries = new Map<number, number>();
  private last = 0;

  init(s: Sim): void {
    this.list.length = 0;
    this.last = 0;
    this.hosts.clear();
    this.cries.clear();
    for (const key of Object.keys(this.count) as Array<keyof typeof this.count>) this.count[key] = 0;
    this.look(s);
  }

  tick(s: Sim): void {
    this.look(s);
    this.watch(s);
    for (let n = this.list.length - 1; n >= 0; n--) {
      const one = this.list[n];
      const k = s.kingdoms.get(one.realm);
      if (!k || s.tick - one.since > RUMOR.keeps * TICKS_PER_YEAR) this.list.splice(n, 1);
      else if (one.heard < 0) this.follow(s, k, one);
    }
  }

  /** A rider who is still on the way, or talk that has come around at last. */
  private follow(s: Sim, k: Kingdom, one: Tiding): void {
    if (one.rider !== 0) {
      const i = s.animals.pool.resolve(one.rider);
      const errand = i < 0 ? null : s.envoys.get(s.animals.pool.errand[i]);
      if (!errand || errand.tiding !== one.id) this.lose(one);
      else {
        const host = this.catcher(s, k, i);
        if (host !== '' && s.rng.float() < RUMOR.catches) {
          s.animals.pool.errand[i] = 0;
          this.lose(one);
          s.effects.sound('spurn', s.animals.pool.x[i], s.animals.pool.y[i], 0.6);
          s.events.emit('news.caught', 1, { news: one.kind, city: one.city, name: one.name, realm: k.name, realmId: k.id, by: host }, s.animals.pool.x[i], s.animals.pool.y[i]);
        }
      }
    }
    if (s.tick >= one.rumor) this.arrive(s, k, one, one.sea ? 'ship' : 'rumor');
  }

  private lose(one: Tiding): void {
    one.rider = 0;
    one.lost = true;
    this.count.lost++;
  }

  /** The host of an enemy that is close to a rider, or ''. */
  private catcher(s: Sim, k: Kingdom, i: number): string {
    const { x, y } = s.animals.pool;
    for (const army of s.armies.list) if (inField(army) && s.wars.between(army.kingdom, k.id) && Math.hypot(army.x - x[i], army.y - y[i]) < RUMOR.caught) return army.name;
    return '';
  }

  private look(s: Sim): void {
    this.posts.length = this.inns.length = 0;
    for (const c of s.cities.list) {
      for (const b of c.buildings) {
        if (b.stand !== STAND.whole) continue;
        if (b.type === BUILDING.post && c.stock[GOOD.horses] >= POST.horses) this.posts.push(b);
        else if (b.type === BUILDING.inn && c.locked === 0) this.inns.push(b);
      }
    }
  }

  /** Whoever is on the way and comes by an inn eats and sleeps there, and pays for it. */
  lodge(s: Sim, i: number): void {
    const { pool } = s.animals;
    if (pool.hunger[i] < INN.hunger * 1.6 && pool.energy[i] > INN.energy * 0.8) return;
    for (const b of this.inns) {
      if (Math.abs(b.x - pool.x[i]) > INN.reach || Math.abs(b.y - pool.y[i]) > INN.reach || b.city === pool.city[i]) continue;
      pool.hunger[i] = Math.min(pool.hunger[i], INN.hunger);
      pool.energy[i] = Math.max(pool.energy[i], INN.energy);
      const c = s.cities.get(b.city);
      if (c) c.coffer += INN.pays;
      this.count.nights++;
      return;
    }
  }

  /** Is there a station that changes horses near this place? */
  fresh(x: number, y: number): boolean {
    for (const b of this.posts) if (Math.abs(b.x - x) < POST.reach && Math.abs(b.y - y) < POST.reach) return true;
    return false;
  }

  /** Do both ends of the way to a town have a station? Then it lies closer to its crown. */
  linked(c: City, seat: City): boolean {
    let [here, there] = [false, false];
    for (const b of this.posts) {
      if (b.city === c.id) here = true;
      if (b.city === seat.id) there = true;
    }
    return here && there;
  }

  /** Hosts that march on a town, and towns that starve, are news. */
  private watch(s: Sim): void {
    for (const id of this.hosts) if (!s.armies.list.some((army) => army.id === id)) this.hosts.delete(id);
    for (const army of s.armies.list) {
      if (this.hosts.has(army.id) || (army.stage !== STAGE.march && army.stage !== STAGE.stand)) continue;
      const goal = s.cities.get(army.goal);
      const k = goal && s.kingdoms.get(goal.realm);
      if (!goal || !k || !s.wars.between(k.id, army.kingdom) || Math.hypot(goal.x - army.x, goal.y - army.y) > RUMOR.sight + radiusOf(goal)) continue;
      this.hosts.add(army.id);
      this.tell(s, 'host', goal, k, s.kingdoms.get(army.kingdom));
    }
    for (const c of s.cities.list) {
      if (!c.famine || s.tick < (this.cries.get(c.id) ?? 0)) continue;
      const k = s.kingdoms.get(c.realm);
      if (!k || c.id === k.capital) continue;
      this.cries.set(c.id, s.tick + RUMOR.again * TICKS_PER_YEAR);
      this.tell(s, 'famine', c, k, null);
    }
  }

  /** Something has happened in `c` that `k` should know. Whoever sees it from the walls of the capital knows it at once. */
  tell(s: Sim, kind: TidingKey, c: City, k: Kingdom, about: Kingdom | null): Tiding {
    const seat = s.cities.get(k.capital);
    const near = !seat || seat === c || Math.hypot(seat.x - c.x, seat.y - c.y) < RUMOR.sight;
    const way = near ? 0 : s.routes.between(s, c, seat);
    const sea = way === Infinity;
    const far = sea ? Math.hypot((seat?.x ?? c.x) - c.x, (seat?.y ?? c.y) - c.y) * RUMOR.sea : way * RUMOR.land;
    // Where papers are printed, everybody knows it sooner.
    const late = s.science.printing.has(k.id) ? PRINT.news : 1;
    const one: Tiding = {
      id: ++this.last, kind, city: c.id, name: c.name, realm: k.id, about: about?.id ?? 0, foe: about?.name ?? '', since: s.tick, rumor: s.tick + Math.round(far * late), sea,
      rider: 0, lost: false, heard: -1, by: '',
    };
    const kept = this.list.filter(({ realm, heard }) => realm === k.id && heard >= 0);
    if (kept.length >= RUMOR.most) this.list.splice(this.list.indexOf(kept[0]), 1);
    this.list.push(one);
    if (near) this.arrive(s, k, one, 'sight');
    // Whoever reads the letters of an enemy knows of a host before it has left.
    else if (about && (kind === 'host' || kind === 'war') && s.spies.reads(s, k.id, about.id)) this.arrive(s, k, one, 'letters');
    else if (!sea && c.locked === 0) one.rider = s.envoys.ride(s, k, c, one.id);
    return one;
  }

  /** Is there something of this kind a crown has not been told of yet? */
  unaware(realm: number, kind: TidingKey, of: { readonly city?: number; readonly about?: number }): boolean {
    for (const one of this.list) {
      if (one.heard < 0 && one.realm === realm && one.kind === kind && (of.city === undefined || one.city === of.city) && (of.about === undefined || one.about === of.about)) return true;
    }
    return false;
  }

  /** A rider stands before the throne. */
  deliver(s: Sim, errand: Errand): void {
    const one = this.list.find(({ id }) => id === errand.tiding);
    const k = one && s.kingdoms.get(one.realm);
    if (one && k && one.heard < 0) this.arrive(s, k, one, 'rider');
  }

  /** Now they know, and only now they can do something about it. */
  private arrive(s: Sim, k: Kingdom, one: Tiding, by: WordKey): void {
    one.heard = s.tick;
    one.by = by;
    one.rider = 0;
    const about = s.kingdoms.get(one.about);
    if (one.kind === 'revolt' || one.kind === 'returned') {
      if (about) {
        meet(k, about);
        remember(k, about, 'seceded');
      }
    }
    if (one.kind === 'famine') this.relieve(s, k, s.cities.get(one.city));
    if (by === 'sight') return;
    const days = s.tick - one.since;
    this.count.told++;
    if (by !== 'letters') this.count[by === 'rider' ? 'riders' : 'rumors']++;
    this.count.days += days;
    const seat = s.cities.get(k.capital);
    if (seat) s.effects.sound('horse', seat.x, seat.y, 0.6);
    const weight = one.kind === 'revolt' || one.kind === 'fallen' ? 2 : 1;
    s.events.emit('news.heard', weight, { news: one.kind, city: one.city, name: one.name, realm: k.name, realmId: k.id, seat: seat?.name ?? '', foe: one.foe, foeId: one.about, by, late: days, lost: one.lost ? 1 : 0 }, seat?.x, seat?.y);
  }

  /** Bread for a hungry town, if there is any to spare, and a way to bring it. */
  private relieve(s: Sim, k: Kingdom, c: City | null): void {
    const seat = s.cities.get(k.capital);
    if (!seat || !c || c === seat || c.realm !== k.id || !c.famine || seat.famine) return;
    const amount = Math.min(BREAD_AID.most, foodOf(seat) * BREAD_AID.share);
    if (amount < BREAD_AID.least) return;
    let good = 0;
    for (let g = 1; g < GOOD.wood; g++) if (seat.stock[g] > seat.stock[good]) good = g;
    if (s.envoys.send(s, k, k, 'aid', { good, amount: Math.min(amount, seat.stock[good]) }, { goal: c.id })) this.count.aid++;
  }
}
