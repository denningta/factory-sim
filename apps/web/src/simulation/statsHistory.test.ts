import { describe, expect, it } from 'vitest';
import { createStatsHistory, type StatsSample } from './statsHistory';

const at = (t: number): StatsSample => ({ t, wip: {}, completed: 0, working: {} });

describe('UI-10 AC1: bounded history', () => {
  it('keeps every sample while under the bound', () => {
    const h = createStatsHistory(500);
    for (let i = 0; i < 201; i++) h.push(at(i * 10));
    expect(h.samples()).toHaveLength(201);
  });

  it('never holds more than the bound, and thins evenly so spacing stays constant', () => {
    const h = createStatsHistory(500);
    for (let i = 0; i < 3000; i++) h.push(at(i * 10));
    const t = h.samples().map((s) => s.t);
    expect(t.length).toBeLessThanOrEqual(500);
    expect(t.length).toBeGreaterThan(250);
    expect(t[0]).toBe(0);
    const gap = t[1]! - t[0]!;
    t.forEach((v, i) => i > 0 && expect(v - t[i - 1]!).toBe(gap));
  });

  it('appends the final sample even off the stride', () => {
    const h = createStatsHistory(4);
    for (let i = 0; i < 9; i++) h.push(at(i));
    h.pushFinal(at(8.5));
    expect(h.samples().at(-1)!.t).toBe(8.5);
  });
});
