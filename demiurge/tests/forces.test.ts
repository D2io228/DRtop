import { describe, expect, it } from 'vitest';
import { describeForces, ForceTest, judgeForces } from '../src/engine/ForceTest';

describe('forcetest', () => {
  it('wants water that adds up, a sea that answers the wind, and somebody to live with it', () => {
    const good = { leak: 0.001, answer: 2, people: 200 };
    expect(judgeForces(good)).toEqual({ water: true, sea: true, alive: true, pass: true });
    expect(judgeForces({ ...good, leak: -0.05 })).toMatchObject({ water: false, pass: false });
    expect(judgeForces({ ...good, answer: 1.1 })).toMatchObject({ sea: false, pass: false });
    expect(judgeForces({ ...good, people: 0 })).toMatchObject({ alive: false, pass: false });
  });

  it('keeps the books of a world: no water gets lost, and waves are high where the wind is strong', () => {
    const never = (_: unknown, error: unknown): never => {
      throw error;
    };
    const lines: string[] = [];
    const test = new ForceTest(['eden 1'], 3, { onFault: never, onEventError: never }, (r) => lines.push(...describeForces(r)), () => {});
    for (let n = 0; n < 100_000 && !test.step(); n++);
    const [r] = test.results;
    expect(r.water).toBeGreaterThan(5);
    expect(Math.abs(r.leak)).toBeLessThan(0.001);
    expect(r.answer).toBeGreaterThan(1.5);
    expect(r.verdict.pass).toBe(true);
    expect(lines).toHaveLength(4);
    for (const line of lines) expect(line).not.toMatch(/[{}]|undefined|NaN/);
  });
});
