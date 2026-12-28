import { describe, expect, it } from 'vitest';
import { YEAR_TEST } from '../src/engine/config';
import { describeYear, judgeYear, YearTest, type YearResult } from '../src/engine/YearTest';

describe('yeartest', () => {
  const good: Omit<YearResult, 'seed' | 'verdict' | 'blows' | 'cities' | 'boats' | 'routes'> = {
    years: 10, snow: [0.2, 0.04, 0.08, 0.35], air: [10, 19, 12, 3], wet: [0.05, 0.04, 0.06, 0.05], round: 10, fronts: 40, travel: 1.1, people: 300, gone: 0,
  };

  it('wants seasons that turn every year, weather that travels, and somebody to live with it', () => {
    expect(judgeYear(good)).toEqual({ seasons: true, weather: true, alive: true, pass: true });
    expect(judgeYear({ ...good, round: 9 })).toMatchObject({ seasons: false, weather: true, pass: false });
    expect(judgeYear({ ...good, snow: [0.1, 0.1, 0.1, 0.12] })).toMatchObject({ seasons: false, pass: false });
    expect(judgeYear({ ...good, fronts: 10 * YEAR_TEST.fronts - 1 })).toMatchObject({ weather: false, pass: false });
    expect(judgeYear({ ...good, travel: 0.2 })).toMatchObject({ weather: false, pass: false });
    expect(judgeYear({ ...good, wet: [0.05, 0, 0.06, 0.05] })).toMatchObject({ weather: false, pass: false });
    expect(judgeYear({ ...good, gone: 1 })).toMatchObject({ alive: false, pass: false });
  });

  it('lets a world live through its weather and says what it was like', () => {
    const never = (_: unknown, error: unknown): never => {
      throw error;
    };
    const lines: string[] = [];
    const test = new YearTest(['eden 1'], 3, { onFault: never, onEventError: never }, (r) => lines.push(...describeYear(r)), () => {});
    for (let n = 0; n < 100_000 && !test.step(); n++);
    const [r] = test.results;
    expect(r.round).toBe(3);
    expect(r.snow[3]).toBeGreaterThan(r.snow[1]);
    expect(r.air[1]).toBeGreaterThan(r.air[3] + YEAR_TEST.warmer);
    expect(r.people).toBeGreaterThan(50);
    expect(r.verdict.seasons).toBe(true);
    expect(lines).toHaveLength(4);
    for (const line of lines) expect(line).not.toMatch(/[{}]|undefined|NaN/);
  }, 120_000);
});
