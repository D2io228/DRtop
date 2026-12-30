import { EVENT_FLUSH_LIMIT, EVENT_HISTORY } from './config';

/** Grows with the game. High-volume facts (births, deaths) go to counters, not events. */
export type EventType =
  | 'world.begun' | 'age.passed' | 'season.changed' | 'year.changed' | 'fault.suspended'
  | 'fire.started' | 'fire.ended' | 'species.extinct' | 'species.returned' | 'species.arrived' | 'lake.formed' | 'meteor.impact'
  | 'building.finished' | 'building.lost'
  | 'city.founded' | 'city.grown' | 'city.abandoned' | 'city.famine' | 'trek.sent' | 'trade.made' | 'raid.sent' | 'raid.struck' | 'raid.beaten' | 'raid.home' | 'grudge.begun' | 'aura.faded' | 'vein.exhausted'
  | 'kingdom.founded' | 'kingdom.capital' | 'kingdom.fallen' | 'era.reached' | 'envoy.sent' | 'pact.signed' | 'pact.refused' | 'pact.ended' | 'court.gesture' | 'ruler.crowned' | 'ruler.died'
  | 'army.raised' | 'army.marches' | 'army.home' | 'army.routed' | 'battle.begun' | 'battle.ended' | 'general.fell'
  | 'siege.begun' | 'siege.lifted' | 'wall.breached' | 'city.captured' | 'city.razed' | 'city.freed' | 'refugees.fled'
  | 'war.declared' | 'war.joined' | 'war.refused' | 'war.ended' | 'peace.refused' | 'city.ceded'
  | 'city.murmurs' | 'city.revolted' | 'city.returned' | 'ruler.deposed' | 'kingdom.split' | 'kingdom.united'
  | 'state.formed' | 'law.passed' | 'law.refused' | 'war.blocked' | 'plot.found' | 'plot.failed' | 'crown.laid' | 'regent.named' | 'realm.divided'
  | 'discovery.made' | 'knowledge.lost'
  | 'army.melted' | 'captives.taken' | 'captives.exchanged' | 'captive.ransomed'
  | 'news.heard' | 'news.caught' | 'spy.caught' | 'spy.done' | 'coalition.formed' | 'coalition.ended' | 'city.bought' | 'crown.inherited' | 'crown.fed'
  | 'league.founded' | 'league.joined' | 'league.shuns' | 'league.ended' | 'company.founded' | 'company.post' | 'company.ended'
  | 'culture.custom' | 'culture.mixed' | 'city.feast' | 'city.rescued' | 'faith.reformed'
  | 'family.ennobled' | 'family.disgraced' | 'clan.head' | 'clan.ended' | 'clan.feud' | 'clan.peace' | 'faith.founded' | 'faith.split' | 'faith.lost' | 'city.faith' | 'crown.faith' | 'mission.sent' | 'house.ended' | 'house.wed' | 'culture.born' | 'culture.lost' | 'city.culture' | 'person.wed' | 'person.slew' | 'person.divorced' | 'family.ruined' | 'city.defaulted' | 'realm.coined' | 'realm.debased' | 'person.titled' | 'person.mastered' | 'ruler.maddened' | 'hero.fell'
  | 'plague.begun' | 'plague.reached' | 'plague.over' | 'city.locked' | 'city.unlocked' | 'trader.refused'
  | 'age.begun'
  | 'shock.over' | 'veil.began' | 'veil.over' | 'bridge.fell' | 'ice.broke' | 'dust.began' | 'smoke.over' | 'firewhirl' | 'dust.over' | 'hail.fell' | 'climate.turned' | 'climate.over' | 'drought.began' | 'river.flood' | 'river.cutoff' | 'river.captured' | 'sea.risen' | 'sea.fallen' | 'city.left'
  | 'sea.taken' | 'boat.lost' | 'dock.lost' | 'army.landed' | 'sea.battle'
  | 'route.opened' | 'route.closed' | 'caravan.robbed'
  | 'dragon.came' | 'dragon.raid' | 'dragon.left' | 'dragon.beaten' | 'dragon.slain' | 'dragon.hoard'
  | 'storm.hit' | 'snow.first' | 'tornado.began' | 'tornado.over' | 'gale.over' | 'blizzard.began' | 'blizzard.over'
  | 'quake.struck' | 'city.quaked' | 'volcano.born' | 'volcano.stirs' | 'volcano.woke' | 'volcano.ended' | 'city.scorched' | 'island.formed'
  | 'slide.fell' | 'tempest.began' | 'tempest.landed' | 'tempest.over' | 'wave.rose' | 'wave.over' | 'water.watch' | 'dike.closed' | 'state.broke' | 'canal.opened' | 'canal.dry' | 'canal.back';

/** 0 = internal, 1 = minor, 2 = notable, 3 = historic. The Chronicle filters by it. */
export type Importance = 0 | 1 | 2 | 3;
export type EventData = Record<string, number | string>;

export interface GameEvent {
  readonly type: EventType;
  readonly tick: number;
  readonly importance: Importance;
  readonly x?: number;
  readonly y?: number;
  readonly data?: EventData;
}

export type EventHandler = (event: GameEvent) => void;

/**
 * Events are queued by systems and delivered together at the end of the tick, so a handler
 * never sees a half-updated world and the order of systems does not matter to listeners.
 */
export class EventBus {
  /** Newest last. */
  readonly history: GameEvent[] = [];

  private queue: GameEvent[] = [];
  private readonly handlers = new Map<EventType, Set<EventHandler>>();

  constructor(
    private readonly now: () => number,
    private readonly onError: (error: unknown, type: EventType) => void,
  ) {}

  emit(type: EventType, importance: Importance, data?: EventData, x?: number, y?: number): void {
    this.queue.push({ type, tick: this.now(), importance, data, x, y });
  }

  /** Returns the unsubscribe function. */
  on(type: EventType, handler: EventHandler): () => void {
    let set = this.handlers.get(type);
    if (!set) {
      set = new Set();
      this.handlers.set(type, set);
    }
    set.add(handler);
    return () => set.delete(handler);
  }

  /** Delivers everything queued, including events emitted by handlers during the flush. */
  flush(): void {
    if (this.queue.length === 0) return;
    let handled = 0;
    for (; handled < this.queue.length && handled < EVENT_FLUSH_LIMIT; handled++) {
      const event = this.queue[handled];
      this.history.push(event);
      const set = this.handlers.get(event.type);
      if (!set) continue;
      for (const handler of set) {
        try {
          handler(event);
        } catch (error) {
          this.onError(error, event.type);
        }
      }
    }
    // A feedback loop between handlers hits the limit; the rest waits for the next flush.
    this.queue = handled === this.queue.length ? [] : this.queue.slice(handled);
    const extra = this.history.length - EVENT_HISTORY;
    if (extra > 0) this.history.splice(0, extra);
  }

  /** Forgets queued and past events; subscriptions stay. */
  reset(): void {
    this.queue = [];
    this.history.length = 0;
  }
}
