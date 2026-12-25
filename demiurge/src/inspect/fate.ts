import { AURAS, TICKS_PER_YEAR } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { t } from '../engine/strings';
import type { City } from '../civ/City';
import type { Aura } from '../sim/Auras';
import type { InspectorModel, InspectorRow } from './model';
import { percent, years } from './tile';

type Section = InspectorModel['sections'][number];

/** The change a factor makes, in percent with a sign. */
const change = (factor: number): string => added(factor - 1);
const added = (share: number): string => `${share < 0 ? '\u2212' : '+'}${Math.abs(Math.round(share * 100))}`;

/** What one kind does, in numbers. */
function effectOf(kind: number): string {
  const { key, soil, births, toil, harm, heal, might } = AURAS[kind];
  return t(`aura.${key}.why`, {
    soil: added(soil), births: key === 'curse' ? change(births) : births, toil: change(toil), harm: change(harm), heal, might: change(might),
  });
}

const left = (s: Sim, aura: Aura): string => years(Math.max(1, Math.ceil((aura.until - s.tick) / TICKS_PER_YEAR)));

/** What lies over one place. Nothing to say where no god has touched the land. */
export function fateSection(s: Sim, x: number, y: number, more: readonly InspectorRow[] = []): Section[] {
  const over = s.auras.over(x, y);
  if (over.length === 0 && more.length === 0) return [];
  const mask = s.auras.at(s.world, x, y);
  const rows = over.map((aura): InspectorRow => ({
    label: t(`aura.${AURAS[aura.kind].key}`),
    value: t('inspect.fate.years', { years: left(s, aura) }),
    why: (mask & (1 << aura.kind)) === 0 ? t('aura.cancelled') : effectOf(aura.kind),
  }));
  return [{ label: t('inspect.fate'), rows: [...more, ...rows] }];
}

/** How many people of a city live under each kind. */
export function cityFate(s: Sim, c: City): Section[] {
  const { list } = s.auras;
  if (list.length === 0 || c.members.length === 0) return [];
  const { x, y, alive } = s.animals.pool;
  const rows: InspectorRow[] = [];
  for (const [kind, { key }] of AURAS.entries()) {
    let n = 0;
    for (const i of c.members) if (alive[i] === 1 && (s.auras.at(s.world, x[i], y[i]) & (1 << kind)) !== 0) n++;
    if (n === 0) continue;
    const share = n / c.members.length;
    const last = list.filter((a) => a.kind === kind).reduce((a, b) => (Math.hypot(b.x - c.x, b.y - c.y) - b.radius < Math.hypot(a.x - c.x, a.y - c.y) - a.radius ? b : a));
    rows.push({
      label: t(`aura.${key}`), value: t('inspect.fate.share', { share: percent(share) }), bar: share, tone: key === 'curse' ? 'bad' : 'good',
      why: t('inspect.fate.city', { years: left(s, last), why: effectOf(kind) }),
    });
  }
  return rows.length === 0 ? [] : [{ label: t('inspect.fate'), rows }];
}

