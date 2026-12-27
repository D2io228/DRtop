import type { Sim } from '../engine/Sim';
import { t } from '../engine/strings';
import { aboard, weathers } from '../war/Crossing';
import type { Army } from '../war/Army';
import { flagshipOf, LEG } from '../war/Voyage';
import type { InspectorRow } from './model';

/** Where an army stands on its way over the sea; null = on foot like any other. */
export function crossing(s: Sim, army: Army): string | null {
  const { voyage } = army;
  if (!voyage) return null;
  const words = { goal: army.goalName, base: army.baseName };
  if ((voyage.leg === LEG.embark || voyage.leg === LEG.board) && weathers(s, army)) return t('armies.sea.storm');
  switch (voyage.leg) {
    case LEG.port:
      return t('armies.sea.port', words);
    case LEG.embark:
      return t('armies.sea.embark', { ...words, on: aboard(s, voyage), all: army.people });
    case LEG.sail:
      return t('armies.sea.sail', words);
    case LEG.land:
      return t('armies.sea.land', words);
    case LEG.back:
      return t('armies.sea.back');
    case LEG.board:
      return t('armies.sea.board');
    case LEG.home:
      return t('armies.sea.home', words);
    default:
      return null;
  }
}

/** The transports of an army. */
export function boatsRow(s: Sim, { voyage }: Army): InspectorRow[] {
  if (!voyage) return [];
  const { fleet } = s.boats;
  const left = voyage.boats.filter((handle) => fleet.resolve(handle) >= 0).length;
  const { far, beach } = voyage.lane;
  const why = left === 0 ? t('inspect.army.boats.none') : voyage.leg < LEG.land ? t('inspect.army.boats.sea', { n: Math.round(far), walk: Math.round(beach.walk) }) : voyage.leg === LEG.ashore ? t('inspect.army.boats.why') : undefined;
  return [{ label: t('inspect.army.boats'), value: String(left), why, tone: left === 0 ? 'bad' : undefined }];
}

/** What a soldier thinks between two shores; null = nothing out of the ordinary. */
export function seaward(s: Sim, i: number, army: Army, general: string): string | null {
  const { voyage } = army;
  if (!voyage) return null;
  const words = { goal: army.goalName, general };
  const on = s.animals.pool.boat[i] !== 0;
  switch (voyage.leg) {
    case LEG.port:
      return t('mind.march.port', words);
    case LEG.embark:
      return t('mind.march.board', words);
    case LEG.sail:
      return t('mind.ferry.sail', words);
    case LEG.land:
      return t(on ? 'mind.ferry.land' : 'mind.march.beach', words);
    case LEG.ashore:
      return on ? t('mind.ferry.wait') : null;
    case LEG.home:
      return t('mind.ferry.home');
    default:
      return t(on ? 'mind.ferry.wait' : flagshipOf(s.boats.fleet, army) >= 0 ? 'mind.march.boats' : 'mind.march.home');
  }
}
