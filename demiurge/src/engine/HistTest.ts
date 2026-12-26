import { FIRST_RACE, HIST_TEST, UNDEAD } from './config';
import { proofread, type FlawKey, type Proof } from '../inspect/proof';
import { settlePeoples } from './Peoples';
import type { Sim, SimHooks } from './Sim';
import { t } from './strings';
import { WorldTest } from './WorldTest';

export interface HistResult {
  seed: string;
  /** At the end. */
  people: number;
  /** Names of the ages, oldest first. */
  ages: string[];
  /** All there ever were. */
  realms: number;
  wars: number;
  faiths: number;
  cultures: number;
  plagues: number;
  proof: Proof;
  verdict: HistVerdict;
}

export interface HistVerdict {
  readable: boolean;
  coherent: boolean;
  clickable: boolean;
  traced: boolean;
  pass: boolean;
}

export function judgeHistory({ ages, realms, proof }: Pick<HistResult, 'ages' | 'realms' | 'proof'>): HistVerdict {
  const free = (...keys: FlawKey[]): boolean => !proof.flaws.some(({ key }) => keys.includes(key));
  const readable = proof.lines > 0 && free('text', 'echo');
  const coherent = ages.length >= HIST_TEST.ages && free('order', 'after', 'war');
  const clickable = proof.live >= proof.events * HIST_TEST.live && free('link');
  const traced = realms > 0 && proof.rulers > 0 && proof.legends > 0 && free('lost');
  return { readable, coherent, clickable, traced, pass: readable && coherent && clickable && traced };
}

/** Four peoples on a fresh default world for two hundred years: is there a story to tell, and does it hold together (`histtest`)? */
export class HistTest extends WorldTest<HistResult> {
  constructor(seeds: readonly string[], years: number, hooks: SimHooks, onResult: (result: HistResult) => void, onEnd: (ms: number, cancelled: boolean) => void) {
    super(seeds, years, hooks, onResult, onEnd);
  }

  protected open(sim: Sim): void {
    settlePeoples(sim);
  }

  protected sample(): void {
    // The world writes everything down on its own.
  }

  protected close(sim: Sim, seed: string): HistResult {
    const { chronicle, ecology, faiths, cultures, plagues } = sim;
    const facts = {
      seed, people: ecology.counts.slice(FIRST_RACE, UNDEAD).reduce((sum, n) => sum + n, 0),
      ages: chronicle.ages.list.map(({ name }) => name),
      realms: [...chronicle.annals.realms.values()].filter(({ of }) => of.proclaimed).length, wars: chronicle.tally.wars.length,
      faiths: faiths.all.filter((one) => one !== null).length, cultures: cultures.all.filter((one) => one !== null).length, plagues: plagues.all.filter((one) => one !== null).length,
      proof: proofread(sim),
    };
    return { ...facts, verdict: judgeHistory(facts) };
  }
}

/** What there is to read about a world, for the console, then the judgement. */
export function describeHistory(r: HistResult): string[] {
  const word = (ok: boolean): string => t(ok ? 'worldtest.ok' : 'worldtest.bad');
  const { proof, verdict, ages } = r;
  const { flaws } = proof;
  return [
    t('histtest.world', { seed: r.seed, events: proof.events, n: ages.length, ages: ages.join(', ') }),
    t('histtest.facts', { realms: r.realms, rulers: proof.rulers, wars: r.wars, faiths: r.faiths, cultures: r.cultures, plagues: r.plagues, people: r.people }),
    t('histtest.read', { lines: proof.lines, pages: proof.pages, links: proof.links, whys: proof.whys, legends: proof.legends }),
    ...flaws.slice(0, HIST_TEST.flaws).map(({ text }) => `  ${text}`),
    ...(flaws.length > HIST_TEST.flaws ? [t('histtest.more', { n: flaws.length - HIST_TEST.flaws })] : []),
    t('histtest.verdict', { readable: word(verdict.readable), coherent: word(verdict.coherent), clickable: word(verdict.clickable), traced: word(verdict.traced) }),
  ];
}
