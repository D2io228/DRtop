import { WAR } from '../engine/config';
import type { EventType, GameEvent } from '../engine/EventBus';
import type { War } from './Wars';

/** Events that make up the story of a war. Each of them carries the number of its war, or 0. */
export const CHAPTERS = [
  'war.declared', 'war.joined', 'war.refused', 'raid.struck', 'army.marches', 'army.home', 'battle.begun', 'battle.ended', 'general.fell',
  'siege.begun', 'siege.lifted', 'wall.breached', 'city.captured', 'city.razed', 'city.freed', 'refugees.fled', 'peace.refused', 'war.ended',
  'army.landed', 'sea.battle',
] as const satisfies readonly EventType[];
export type Chapter = (typeof CHAPTERS)[number];

/** What is said about something once it is over takes the place of what was said when it began. */
const REPLACES: Partial<Record<EventType, readonly [begun: EventType, id: string]>> = {
  'battle.ended': ['battle.begun', 'battle'],
};

/** Writes an event into the story of its war. Small things of long wars are forgotten first. */
export function record({ course }: War, event: GameEvent): void {
  const [begun, id] = REPLACES[event.type] ?? [];
  if (begun && id) {
    const at = course.findIndex((e) => e.type === begun && e.data?.[id] === event.data?.[id]);
    if (at >= 0) course.splice(at, 1);
  }
  course.push(event);
  if (course.length <= WAR.course) return;
  const small = course.findIndex(({ importance }) => importance < 2);
  course.splice(small > 0 ? small : 1, 1);
}
