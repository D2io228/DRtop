import { CLAIMS, CREED, CROWN_DEBT, ESTATE, JOB, POLITICS, RIGHT, SKILL, TICKS_PER_YEAR } from '../engine/config';
import type { Kingdom } from '../civ/Kingdoms';
import type { Sim } from '../engine/Sim';
import { leansTo } from '../mind/Temper';
import { leanOf } from '../culture/Culture';
import { edgeIn } from '../folk/Skill';
import { sumOf, type Reason } from '../realm/Opinions';
import { rulerOf } from '../realm/Rulers';
import { heldFor } from '../realm/Houses';
import { shameOf } from './CrownDebts';
import { formOf, type State } from './State';

export type StandingKey = 'claim' | 'years' | 'old' | 'faith' | 'custom' | 'will' | 'craft' | 'wins' | 'chest' | 'army' | 'nobles' | 'commons' | 'fame' | 'warmth' | 'child' | 'plain' | 'merchants' | 'broke';
type Reasons = Array<Reason<StandingKey>>;

/** How rightful the crown is in the eyes of the people, 0..1: by claim, by years, by the age of the house, by the blessing of the priests. */
export function weighRight(s: Sim, k: Kingdom, st: State): Reasons {
  if (!k.ruler) return [];
  const years = (s.tick - k.ruler.since) / TICKS_PER_YEAR;
  return ([
    { key: 'claim', points: RIGHT[CLAIMS[k.ruler.claim]] },
    { key: 'years', points: Math.min(0.2, years * 0.015) },
    { key: 'old', points: Math.min(0.2, (heldFor(s, k) / TICKS_PER_YEAR) * 0.003) },
    { key: 'faith', points: (st.mood[ESTATE.clergy] / 100) * st.power[ESTATE.clergy] * 1.5 },
  ] as const).filter(({ points }) => Math.abs(points) >= 0.01);
}

/** How far the word of a ruler reaches, 0..1: will and craft, money, and who stands behind them. */
export function weighAuthority(s: Sim, k: Kingdom, st: State): Reasons {
  const i = rulerOf(s, k);
  const p = s.folk.get(k.ruler?.person ?? 0);
  if (i < 0 || !p) return [];
  return ([
    // The word of a king counts for more than that of a chairman.
    { key: 'plain', points: 0.04 + formOf(st).say[ESTATE.crown] * 0.22 },
    { key: 'will', points: (leansTo(p, 'ambition') + leansTo(p, 'courage') + leansTo(p, 'charisma')) * 0.22 },
    { key: 'craft', points: Math.min(0.2, edgeIn(s, i, JOB.ruler) * SKILL.statecraft * 0.02) },
    { key: 'claim', points: sumOf(weighRight(s, k, st)) * 0.22 },
    { key: 'chest', points: st.spent > 0 ? Math.min(0.12, (st.chest / Math.max(1, st.spent)) * 0.05) : 0 },
    { key: 'army', points: (st.mood[ESTATE.army] / 100) * 0.12 },
    { key: 'nobles', points: (st.mood[ESTATE.nobles] / 100) * st.power[ESTATE.nobles] * 0.5 },
    { key: 'custom', points: leanOf(s.cultures.of(s, k.id), 'martial') * CREED.martial.war * 0.002 },
    { key: 'child', points: st.regent !== 0 ? -0.15 : 0 },
    { key: 'broke', points: -shameOf(s, st) * CROWN_DEBT.weak },
  ] as const).filter(({ points }) => Math.abs(points) >= 0.01);
}

/** How much the people like the one who rules them, 0..1. */
export function weighLove(s: Sim, k: Kingdom, st: State): Reasons {
  const p = s.folk.get(k.ruler?.person ?? 0);
  if (!p) return [];
  return ([
    { key: 'plain', points: 0.35 },
    { key: 'commons', points: (st.mood[ESTATE.commons] / 100) * 0.4 },
    { key: 'merchants', points: (st.mood[ESTATE.merchants] / 100) * st.power[ESTATE.merchants] * 0.4 },
    { key: 'fame', points: Math.min(0.25, p.renown * 0.003) },
    { key: 'warmth', points: (leansTo(p, 'empathy') + leansTo(p, 'charisma')) * 0.25 },
  ] as const).filter(({ points }) => Math.abs(points) >= 0.01);
}

const clamp = (n: number): number => Math.max(0, Math.min(1, n));
export const authorityOf = (s: Sim, k: Kingdom, st: State): number => clamp(sumOf(weighAuthority(s, k, st)));
export const rightOf = (s: Sim, k: Kingdom, st: State): number => clamp(sumOf(weighRight(s, k, st)));
export const loveOf = (s: Sim, k: Kingdom, st: State): number => clamp(sumOf(weighLove(s, k, st)));
export const settled = (s: Sim, st: State): boolean => s.tick - st.since >= POLITICS.settled * TICKS_PER_YEAR;
