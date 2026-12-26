import type { Game } from '../Game';
import { t } from '../strings';

const HOURS = 24;

/** Clock time of an hour 0..1, as people write it. */
function clockTime(hour: number): string {
  const minutes = Math.floor(hour * HOURS * 60 + 0.001) % (HOURS * 60);
  return `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}`;
}

/** `daytime 21.5` holds the sun, `daytime run` lets it go. */
export function daytime(g: Game, [arg, ...rest]: string[]): boolean {
  const { day } = g.stage;
  if (arg === undefined || rest.length > 0) return false;
  if (arg === 'run') {
    day.run();
    g.console.print(t('cmd.daytime.runs', { time: clockTime(day.hour) }), 'info');
    return true;
  }
  const hour = Number(arg);
  if (arg === '' || !Number.isFinite(hour) || hour < 0 || hour > HOURS) return false;
  day.set(hour / HOURS);
  g.console.print(t('cmd.daytime.held', { time: clockTime(day.hour) }), 'info');
  return true;
}
