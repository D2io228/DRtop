import { isAlive } from '../dragon/Dragon';
import { tell, toneOf } from '../inspect/course';
import type { IconId } from '../render/icons';
import type { RampId } from './config';
import type { EventData } from './EventBus';
import type { Game } from './Game';
import type { Sim } from './Sim';
import { t, type StrKey } from './strings';

interface Call {
  readonly text: StrKey;
  readonly ramp: RampId;
  /** Tiles above the place where it happens. */
  readonly above?: number;
}

/** What people call out on the spot. */
const CALLS = {
  'war.declared': { text: 'label.war.declared', ramp: 'danger' },
  'war.joined': { text: 'label.war.joined', ramp: 'danger' },
  'war.refused': { text: 'label.war.refused', ramp: 'wool' },
  'army.raised': { text: 'label.army.raised', ramp: 'gold' },
  'battle.begun': { text: 'label.battle.begun', ramp: 'danger', above: 2.4 },
  'army.routed': { text: 'label.army.routed', ramp: 'wool' },
  'general.fell': { text: 'label.general.fell', ramp: 'wool' },
  'siege.begun': { text: 'label.siege.begun', ramp: 'danger' },
  'siege.lifted': { text: 'label.siege.lifted', ramp: 'success' },
  'wall.breached': { text: 'label.wall.breached', ramp: 'danger' },
  'city.captured': { text: 'label.city.captured', ramp: 'danger' },
  'city.razed': { text: 'label.city.razed', ramp: 'danger' },
  'city.freed': { text: 'label.city.freed', ramp: 'success' },
  'refugees.fled': { text: 'label.refugees', ramp: 'wool', above: 1 },
  'peace.refused': { text: 'label.peace.refused', ramp: 'wool' },
  'city.ceded': { text: 'label.city.ceded', ramp: 'gold', above: 1.4 },
} as const satisfies Record<string, Call>;

type Topic = (d: EventData) => string;
const war: Topic = (d) => `war ${d.war}`;
const army: Topic = (d) => `army ${d.army}`;
const battle: Topic = (d) => `battle ${d.battle}`;
const siege: Topic = (d) => `siege ${d.siege}`;

/** Messages with the same topic take each other's place: whoever looks up reads how it stands now. */
const TOPICS = {
  'war.declared': war,
  'war.joined': (d) => `war ${d.war} ${d.name}`,
  'army.home': army,
  'battle.begun': battle,
  'battle.ended': battle,
  'general.fell': army,
  'siege.begun': siege,
  'siege.lifted': siege,
  'wall.breached': siege,
  'city.captured': siege,
  'city.razed': siege,
  'city.freed': siege,
  'peace.refused': war,
  'war.ended': war,
} as const satisfies Record<string, Topic>;

const keys = <K extends string>(table: Record<K, unknown>): K[] => Object.keys(table) as K[];

/** News of wars, from the declaration to the peace. */
export function reportWars(g: Game, sim: Sim): void {
  const quiet = (): boolean => g.forward.active || g.sim !== sim;
  const { labels } = g.stage.fx;

  for (const type of keys(CALLS)) {
    const { text, ramp, above = 1.8 }: Call = CALLS[type];
    sim.events.on(type, ({ data, x = 0, y = 0 }) => {
      if (!quiet()) labels.add(t(text, data), x, y - above, ramp);
    });
  }
  for (const type of keys(TOPICS)) {
    const icon: IconId = type === 'war.ended' ? 'pact' : 'swords';
    sim.events.on(type, ({ data = {}, x, y }) => {
      if (quiet()) return;
      const text = tell(type, data);
      g.toasts.push({ key: TOPICS[type](data), icon, tone: toneOf(type), text: () => text, action: x === undefined || y === undefined ? undefined : { x, y } });
    });
  }
  // Not every army marches against people.
  sim.events.on('army.marches', ({ data = {}, x = 0, y = 0 }) => {
    if (quiet()) return;
    const hunts = Number(data.prey) !== 0;
    const dragon = sim.dragons.get(Number(data.prey));
    const text = !hunts ? tell('army.marches', data) : t(dragon && isAlive(dragon) ? 'toast.dragon.hunt' : 'toast.dragon.fetch', data);
    g.toasts.push({ key: army(data), icon: hunts ? 'dragon' : 'swords', tone: 'warning', text: () => text, action: { x, y } });
  });
}
