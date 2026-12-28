import { LOST_WOODS, SLOPES, SNOWPACK, type LostWoodId, type SparkId } from '../engine/config';
import type { EventData } from '../engine/EventBus';
import type { Sim } from '../engine/Sim';
import { t } from '../engine/strings';
import { GROUND_KEYS } from '../physics/Steadiness';
import { SLID } from '../physics/Scars';
import { dateOf } from './course';
import type { InspectorModel, InspectorRow, Tone } from './model';
import { percent } from './tile';

type Section = InspectorModel['sections'][number];
/** Below this a slope is on its way down; below that one it only just holds. */
const GIVES = 1.04;
const HARDLY = 1.25;

/** Why ground gave way, back to the wood that once held it: "long rain, on a slope whose wood burned down in year 41". */
export function whySlide({ spark, wood, year }: Pick<EventData, 'spark' | 'wood' | 'year'>): string {
  const why = t(`slide.why.${spark as SparkId}`);
  return wood === 'none' ? why : t(`slide.wood.${wood as Exclude<LostWoodId, 'none'>}`, { why, year: Number(year) + 1 });
}

/** "A landslide", or "a landslide" in the middle of a sentence. */
export const whatFell = (kind: string, begins = false): string => {
  const text = t(`slide.a.${kind as 'earth'}`);
  return begins ? text.charAt(0).toUpperCase() + text.slice(1) : text;
};

const toneOf = (safety: number): Tone => (safety >= HARDLY ? 'good' : safety >= GIVES ? 'fair' : 'bad');
const share = (n: number): number => Math.max(0, Math.round(n * 100));

/** Does this slope hold, and what holds it? Only for ground steep enough to ask, and for the marks of a slide. */
export function slopeSections(s: Sim, i: number): Section[] {
  const { world, slopes } = s;
  const list: Section[] = [];
  const now = { ...slopes.weigh(s, i) };
  if (now.grade >= SLOPES.steep * 0.7 && !world.isDeep(i)) {
    const safety = slopes.steadiness(s, i);
    const rows: InspectorRow[] = [
      {
        label: t(safety >= HARDLY ? 'inspect.slope.holds' : safety >= GIVES ? 'inspect.slope.hardly' : 'inspect.slope.gives'), value: '',
        why: safety >= 1 ? t('inspect.slope.safety', { n: safety.toFixed(1) }) : t('inspect.slope.safety.less', { n: share(safety) }), bar: Math.min(1, safety / 2), tone: toneOf(safety),
      },
      { label: t('inspect.slope.steep'), value: t('inspect.slope.degrees', { n: Math.round((Math.atan(now.grade) * 180) / Math.PI) }), why: t('inspect.slope.steep.why', { n: share(now.pull) }) },
      { label: t('inspect.slope.ground'), value: t(`inspect.slope.ground.${GROUND_KEYS[now.ground]}`), why: t('inspect.slope.ground.why', { n: share(now.rub + now.water + now.stick) }) },
      { label: t('inspect.slope.water'), value: percent(now.soak), bar: now.soak, tone: now.soak > 0.7 ? 'bad' : now.soak > 0.45 ? 'fair' : 'good', why: t('inspect.slope.water.why', { n: share(now.water) }) },
      rootsRow(s, i, now.roots),
    ];
    if (now.frost > 0.01) rows.push({ label: t('inspect.slope.frost'), value: t('inspect.slope.frost.value'), tone: 'fair', why: t('inspect.slope.frost.why', { n: share(now.frost) }) });
    if (now.depth >= SNOWPACK.least) {
      rows.push({
        label: t('inspect.slope.snow'), value: t(now.snow >= HARDLY ? 'inspect.slope.snow.holds' : now.snow >= 1 ? 'inspect.slope.snow.hardly' : 'inspect.slope.snow.gives'),
        bar: Math.min(1, now.snow / 2), tone: toneOf(now.snow), why: t(now.thaw > 0.25 ? 'inspect.slope.snow.thaw' : 'inspect.slope.snow.why'),
      });
    }
    list.push({ label: t('inspect.slope'), rows });
  }
  const record = slopes.recordAt(world, i);
  if (record) {
    const { kind, tick, dead, ruined } = record;
    const rows: InspectorRow[] = [
      { label: t(world.slid[i] === SLID.scar ? 'inspect.slide.scar' : 'inspect.slide.fan'), value: t('inspect.slide.value', { what: whatFell(kind, true), date: dateOf(tick) }), why: t('inspect.slide.why', { why: whySlide(record) }) },
    ];
    if (dead + ruined > 0) rows.push({ label: t('inspect.slide.toll.label'), value: t('inspect.slide.toll', { dead, ruined }) });
    list.push({ label: t('inspect.slide'), rows });
  }
  return list;
}

function rootsRow({ slopes, world, tick }: Sim, i: number, roots: number): InspectorRow {
  const label = t('inspect.slope.roots');
  if (roots >= SLOPES.roots * 0.25) return { label, value: t('inspect.slope.roots.value', { n: share(roots) }), bar: roots / SLOPES.roots, tone: 'good', why: t('inspect.slope.roots.why') };
  const lost = slopes.hold.lost(world, i, tick);
  const why = lost ? t(`inspect.slope.roots.lost.${LOST_WOODS[lost[1]] as Exclude<LostWoodId, 'none'>}`, { year: lost[0] + 1 }) : t('inspect.slope.roots.never');
  return { label, value: t('inspect.slope.roots.none'), tone: lost ? 'bad' : 'plain', why };
}
